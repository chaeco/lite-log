import {
  LogLevel,
  LogMethod,
  LoggerOptions,
  LogEntry,
  LogSink,
  LoggerEventType,
  LoggerEventHandler,
  LoggerEvent,
  FormatOptions,
  ConsoleOptions,
  ErrorHandlingOptions,
} from './types';
import { CallerInfoHelper } from '../utils/caller-info';
import { formatConsoleMessage, formatMessage } from '../utils/formatter';

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
  silent: 999,
};

/**
 * Logger.log → info/warn/error/debug 的帧数
 * @remarks 1 = getCallerInfo 自身，2 = log，3 = 对外的级别方法，之后才是用户代码。
 */
const LOGGER_SKIP_FRAMES = 3;

/** 浏览器主线程才有 CSS 控制台样式；Node / Worker 里 `%c` 只会输出垃圾字符 */
const DEFAULT_CONSOLE_COLORS =
  typeof window !== 'undefined' && typeof window.document !== 'undefined';

type OnErrorHandler = NonNullable<ErrorHandlingOptions['onError']>;

/** 解析后的格式化配置（父链 + 自身覆盖） */
interface ResolvedFormat {
  timestampFormat: NonNullable<FormatOptions['timestampFormat']>;
  timeZone: NonNullable<FormatOptions['timeZone']>;
  includeStack: boolean;
  includeName: boolean;
  formatter?: FormatOptions['formatter'];
}

const hasOwn = (target: object, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(target, key);

function normalizeLevel(value: unknown): LogLevel | undefined {
  if (typeof value !== 'string') return undefined;
  const level = value.toLowerCase();
  return hasOwn(LEVEL_PRIORITY, level) ? (level as LogLevel) : undefined;
}

function toError(value: unknown): Error {
  try {
    return value instanceof Error ? value : new Error(String(value));
  } catch {
    // 例如没有原型的对象不支持 String(value)，不能让错误上报打断其余回调。
    return new Error('Unprintable thrown value');
  }
}

/** 只观察返回的 Promise/thenable；普通返回值忽略，绝不等待或改变同步派发顺序。 */
function observeRejection(value: unknown, rejected: (reason: unknown) => void): void {
  if (value !== null && (typeof value === 'object' || typeof value === 'function')) {
    void Promise.resolve(value).catch(rejected);
  }
}

function warnInvalidLevel(value: unknown): void {
  if (typeof console !== 'undefined' && typeof console.warn === 'function') {
    console.warn(
      `[lite-log] Unknown log level "${String(value)}" — expected debug | info | warn | error | silent.`
    );
  }
}

/**
 * 日志器主类
 * @remarks
 * 扁平结构，无继承。支持多级别日志、浏览器彩色控制台输出、事件钩子、子 Logger 与自定义 sink。
 *
 * 配置采用“沿父链实时解析”：子 Logger 只保存自己的覆盖项，
 * 因此父级 `setLevel()` / `updateConfig({ console: { enabled: false } })`
 * 会立即作用于整棵树，而不是只影响创建时刻的快照。
 */
export class Logger {
  private readonly name?: string;
  private readonly parent?: Logger;

  private levelOverride?: LogLevel;
  private readonly consoleOverride: ConsoleOptions = {};
  private readonly formatOverride: FormatOptions = {};
  private readonly errorHandling: ErrorHandlingOptions = {};

  private readonly eventHandlers: Map<LoggerEventType, LoggerEventHandler[]> = new Map();
  private readonly sinks: LogSink[] = [];
  private readonly callerInfoHelper: CallerInfoHelper = new CallerInfoHelper();

  constructor(options: LoggerOptions = {}, parent?: Logger) {
    this.parent = parent;
    this.name = options.name;

    if (options.level !== undefined) {
      const level = normalizeLevel(options.level);
      if (level) this.levelOverride = level;
      else warnInvalidLevel(options.level);
    }

    if (options.console) this.applyConsoleOptions(options.console);
    if (options.format) this.configureFormat(options.format);
    if (options.errorHandling) this.configureErrorHandling(options.errorHandling);
    if (options.sinks) {
      for (const sink of options.sinks) {
        if (typeof sink === 'function') this.sinks.push(sink);
      }
    }
  }

  // ─── 核心日志方法 ─────────────────────────────────────────

  debug(...args: unknown[]): void {
    this.log('debug', ...args);
  }
  info(...args: unknown[]): void {
    this.log('info', ...args);
  }
  warn(...args: unknown[]): void {
    this.log('warn', ...args);
  }
  error(...args: unknown[]): void {
    this.log('error', ...args);
  }

  // ─── 等级控制 ─────────────────────────────────────────────

  /**
   * 设置日志等级
   * @remarks 非法值会被忽略（保留原等级）并输出一次警告，避免 `process.env.LOG_LEVEL`
   * 这类拼写错误导致“线上一条日志都没有”。
   */
  setLevel(level: LogLevel): void {
    const normalized = normalizeLevel(level);
    if (!normalized) {
      warnInvalidLevel(level);
      return;
    }

    const previous = this.resolveLevel();
    if (previous === normalized) return;

    this.levelOverride = normalized;
    this.emitEvent('levelChange', `Log level changed from ${previous} to ${normalized}`, {
      oldLevel: previous,
      newLevel: normalized,
    });
  }

  /** 获取当前生效的日志等级（含父级继承） */
  getLevel(): LogLevel {
    return this.resolveLevel();
  }

  /**
   * 判断某个级别是否会被输出
   * @remarks 热路径里用它先挡一层，连参数拼接都省掉：
   * `if (log.isLevelEnabled('debug')) log.debug('...', hugeObj);`
   */
  isLevelEnabled(level: LogLevel): boolean {
    if (level === 'silent') return false;
    const priority = LEVEL_PRIORITY[level];
    if (priority === undefined) return false;
    return priority >= LEVEL_PRIORITY[this.resolveLevel()];
  }

  // ─── 配置 ─────────────────────────────────────────────────

  /** 更新格式化选项（支持部分更新；显式传 `undefined` 表示恢复默认值/清除） */
  configureFormat(options: Partial<FormatOptions>): void {
    for (const key of Object.keys(options) as (keyof FormatOptions)[]) {
      // 用 hasOwn 而不是 `!== undefined`：否则自定义 formatter 永远摘不掉
      if (hasOwn(options, key)) this.setFormatOption(key, options[key]);
    }
  }

  private setFormatOption<K extends keyof FormatOptions>(key: K, value: FormatOptions[K]): void {
    if (value === undefined) delete this.formatOverride[key];
    else this.formatOverride[key] = value;
  }

  /** 更新错误处理（`onError: undefined` 表示本层不处理，也不继承父级） */
  configureErrorHandling(options: ErrorHandlingOptions): void {
    if (hasOwn(options, 'onError')) this.errorHandling.onError = options.onError;
  }

  /** 部分更新任意配置项 */
  updateConfig(options: LoggerOptions): void {
    if (options.level !== undefined) this.setLevel(options.level);
    if (options.console) this.applyConsoleOptions(options.console);
    if (options.format) this.configureFormat(options.format);
    if (options.errorHandling) this.configureErrorHandling(options.errorHandling);
    if (options.sinks) {
      for (const sink of options.sinks) {
        if (typeof sink === 'function') this.sinks.push(sink);
      }
    }
    // name 仅在构造时确定：它会影响 child() 的前缀，运行时改名会让已存在的子 logger 错位
  }

  // ─── 事件 ────────────────────────────────────────────────

  on(type: LoggerEventType, handler: LoggerEventHandler): void {
    const handlers = this.eventHandlers.get(type);
    if (!handlers) {
      this.eventHandlers.set(type, [handler]);
      return;
    }
    // 重复注册同一个 handler 会触发两次，通常是笔误
    if (!handlers.includes(handler)) handlers.push(handler);
  }

  off(type: LoggerEventType, handler: LoggerEventHandler): void {
    const handlers = this.eventHandlers.get(type);
    if (!handlers) return;

    const next = handlers.filter((candidate) => candidate !== handler);
    if (next.length) this.eventHandlers.set(type, next);
    else this.eventHandlers.delete(type);
  }

  // ─── 日志出口 ─────────────────────────────────────────────

  /**
   * 注册日志出口（上报、缓冲、脱敏……）
   * @returns 只取消本次注册的函数，可重复调用。
   * @remarks 按父级到子级派发；回调中增删的 sink 从下一次派发起生效。
   */
  addSink(sink: LogSink): () => void {
    // 每次注册有独立身份，避免误删构造参数或同一函数的其他注册。
    const subscription: LogSink = (entry) => sink(entry);
    this.sinks.push(subscription);
    return () => {
      const index = this.sinks.indexOf(subscription);
      if (index > -1) this.sinks.splice(index, 1);
    };
  }

  /** 把一条日志渲染为纯文本（与 console 纯文本模式一致，供 sink 复用） */
  formatEntry(entry: LogEntry): string {
    const format = this.resolveFormat();
    const custom = this.runCustomFormatter(entry, format);
    if (custom !== undefined) return custom;
    return formatMessage(entry, this.toFormatterSettings(format));
  }

  // ─── 子 Logger ───────────────────────────────────────────

  /**
   * 创建命名空间子 logger
   * @remarks 只保存显式覆盖项；父级后续的等级/console/format 变更会实时生效。
   */
  child(
    name: string,
    options?: Pick<LoggerOptions, 'level' | 'format' | 'errorHandling' | 'console' | 'sinks'>
  ): Logger {
    const childOptions: LoggerOptions = {
      name: this.name ? `${this.name}:${name}` : name,
    };

    if (options?.level !== undefined) childOptions.level = options.level;
    if (options?.console) childOptions.console = options.console;
    if (options?.format) childOptions.format = options.format;
    if (options?.errorHandling) childOptions.errorHandling = options.errorHandling;
    if (options?.sinks) childOptions.sinks = [...options.sinks];

    return new Logger(childOptions, this);
  }

  // ─── 内部实现 ────────────────────────────────────────────

  private applyConsoleOptions(options: ConsoleOptions): void {
    if (options.enabled !== undefined) this.consoleOverride.enabled = options.enabled;
    if (options.colors !== undefined) this.consoleOverride.colors = options.colors;
    if (options.timestamp !== undefined) this.consoleOverride.timestamp = options.timestamp;
  }

  private resolveLevel(): LogLevel {
    return this.levelOverride ?? this.parent?.resolveLevel() ?? 'info';
  }

  private resolveConsole<K extends keyof ConsoleOptions>(key: K): ConsoleOptions[K] | undefined {
    if (hasOwn(this.consoleOverride, key)) return this.consoleOverride[key];
    if (this.parent) return this.parent.resolveConsole(key);
    return key === 'enabled' ? true : key === 'colors' ? DEFAULT_CONSOLE_COLORS : true;
  }

  private resolveFormatOption<K extends keyof FormatOptions>(key: K): FormatOptions[K] | undefined {
    if (hasOwn(this.formatOverride, key)) return this.formatOverride[key];
    return this.parent?.resolveFormatOption(key);
  }

  private resolveFormat(): ResolvedFormat {
    return {
      timestampFormat: this.resolveFormatOption('timestampFormat') ?? 'time',
      timeZone: this.resolveFormatOption('timeZone') ?? 'local',
      includeStack: this.resolveFormatOption('includeStack') ?? true,
      includeName: this.resolveFormatOption('includeName') ?? true,
      formatter: this.resolveFormatOption('formatter'),
    };
  }

  private resolveOnError(): OnErrorHandler | undefined {
    if (hasOwn(this.errorHandling, 'onError')) return this.errorHandling.onError;
    return this.parent?.resolveOnError();
  }

  private callOnError(error: Error, context: string): void {
    const handler = this.resolveOnError();
    if (!handler) return;
    try {
      observeRejection(handler(error, context), () => {
        /* 错误处理器不可递归上报。 */
      });
    } catch {
      /* 防止错误处理本身再次抛错造成递归 */
    }
  }

  private emitEvent(type: LoggerEventType, message: string, data?: unknown): void {
    const handlers = this.eventHandlers.get(type);
    if (!handlers?.length) return;

    const event: LoggerEvent = {
      type,
      message,
      data,
      timestamp: new Date().toISOString(),
    };

    for (const handler of [...handlers]) {
      try {
        handler(event);
      } catch (error) {
        this.callOnError(toError(error), 'eventHandler');
      }
    }
  }

  private log(level: LogMethod, ...args: unknown[]): void {
    if (!this.isLevelEnabled(level)) return;

    let message = '';
    let data: unknown[] | undefined;

    if (args.length > 0) {
      const first = args[0];

      if (typeof first === 'string') {
        message = first;
        if (args.length > 1) data = args.slice(1);
      } else if (first instanceof Error) {
        message = first.message || String(first);
        // 传 Error 对象本身而不是 message，console 里才能展开原始堆栈
        data = args;
      } else {
        data = args;
      }
    }

    const format = this.resolveFormat();
    const caller = format.includeStack
      ? this.callerInfoHelper.getCallerInfo(LOGGER_SKIP_FRAMES)
      : undefined;

    const entry: LogEntry = {
      level,
      message,
      timestamp: new Date().toISOString(),
      data,
    };
    if (this.name) entry.name = this.name;
    if (caller?.file) entry.file = caller.file;
    if (caller?.line) entry.line = caller.line;

    if (this.resolveConsole('enabled')) this.writeToConsole(entry, format);
    this.deliverToSinks(entry);
  }

  private writeToConsole(entry: LogEntry, format: ResolvedFormat): void {
    if (typeof console === 'undefined') return;

    let parts: unknown[];
    const custom = this.runCustomFormatter(entry, format);
    if (custom !== undefined) {
      parts = [custom];
    } else {
      parts = formatConsoleMessage(entry, this.toFormatterSettings(format));
    }

    // debug 走 console.debug：DevTools 里可以单独过滤 verbose 输出
    const method =
      entry.level === 'error'
        ? console.error
        : entry.level === 'warn'
          ? console.warn
          : entry.level === 'debug'
            ? (console.debug ?? console.log)
            : console.log;

    if (typeof method !== 'function') return;
    try {
      method.call(console, ...parts);
    } catch {
      // 宿主可能替换了 console；不要再用它报告自身故障或中断 sink 派发。
    }
  }

  /** 自定义 formatter 优先；抛错时回退默认格式并经 onError 上报 */
  private runCustomFormatter(entry: LogEntry, format: ResolvedFormat): string | undefined {
    const formatter = format.formatter;
    if (!formatter) return undefined;

    try {
      return formatter(entry);
    } catch (error) {
      this.callOnError(toError(error), 'formatter');
      return undefined;
    }
  }

  private toFormatterSettings(format: ResolvedFormat) {
    return {
      colors: this.resolveConsole('colors') === true,
      timestamp: this.resolveConsole('timestamp') !== false,
      timestampFormat: format.timestampFormat,
      timeZone: format.timeZone,
      includeStack: format.includeStack,
      includeName: format.includeName,
    };
  }

  private deliverToSinks(entry: LogEntry): void {
    // 派发前冻结整条父链的订阅顺序；父级回调也可能修改子级订阅。
    let snapshots: LogSink[][] | undefined = this.sinks.length ? [this.sinks.slice()] : undefined;
    for (let node = this.parent; node; node = node.parent) {
      if (node.sinks.length) (snapshots ??= []).push(node.sinks.slice());
    }
    if (!snapshots) return;

    for (const group of snapshots.reverse()) {
      for (const sink of group) {
        try {
          observeRejection(sink(entry), (reason) => this.callOnError(toError(reason), 'sink'));
        } catch (error) {
          this.callOnError(toError(error), 'sink');
        }
      }
    }
  }
}
