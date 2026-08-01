import {
  LogLevel,
  LoggerOptions,
  LogEntry,
  LoggerEventType,
  LoggerEventHandler,
  LoggerEvent,
  FormatOptions,
  ErrorHandlingOptions,
} from './types';
import { CallerInfoHelper } from '../utils/caller-info';
import { LogFormatter } from '../utils/formatter';

/**
 * Logger 依赖注入接口
 */
export interface LoggerDependencies {
  callerInfoHelper?: CallerInfoHelper;
  formatter?: LogFormatter;
}

/**
 * 日志器主类
 * @remarks
 * 扁平结构，无继承。支持多级别日志、浏览器彩色控制台输出、事件钩子与子 Logger。
 */
export class Logger {
  private level: LogLevel;
  private readonly name: string | undefined;
  private consoleEnabled: boolean;
  private readonly formatter: LogFormatter;
  private readonly callerInfoHelper: CallerInfoHelper;
  private errorHandling: ErrorHandlingOptions = {};
  private readonly eventHandlers: Map<LoggerEventType, LoggerEventHandler[]> = new Map();
  private readonly levelPriority: Record<LogLevel, number> = {
    debug: 0,
    info: 1,
    warn: 2,
    error: 3,
    silent: 999,
  };

  constructor(options: LoggerOptions = {}, deps?: LoggerDependencies) {
    this.level = options.level ?? 'info';
    this.name = options.name;

    this.consoleEnabled = options.console?.enabled ?? true;

    this.callerInfoHelper = deps?.callerInfoHelper ?? new CallerInfoHelper();

    this.formatter =
      deps?.formatter ??
      new LogFormatter({
        consoleColors: options.console?.colors ?? true,
        consoleTimestamp: options.console?.timestamp ?? true,
        onError: (e, ctx) => this.callOnError(e, ctx),
        format: {
          timestampFormat: options.format?.timestampFormat ?? 'time',
          formatter: options.format?.formatter,
          includeStack: options.format?.includeStack ?? true,
          includeName: options.format?.includeName ?? true,
        },
      });

    if (options.errorHandling) this.configureErrorHandling(options.errorHandling);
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

  setLevel(level: LogLevel): void {
    const old = this.level;
    this.level = level;
    this.emitEvent('levelChange', `日志等级已从 ${old} 更改为 ${level}`, {
      oldLevel: old,
      newLevel: level,
    });
  }

  getLevel(): LogLevel {
    return this.level;
  }

  // ─── 配置 ─────────────────────────────────────────────────

  configureFormat(options: Partial<FormatOptions>): void {
    this.formatter.updateFormat(options);
  }

  configureErrorHandling(options: ErrorHandlingOptions): void {
    if (options.onError !== undefined) this.errorHandling.onError = options.onError;
  }

  updateConfig(options: LoggerOptions): void {
    if (options.level !== undefined) this.setLevel(options.level);
    if (options.console !== undefined) {
      this.consoleEnabled = options.console.enabled ?? this.consoleEnabled;
      if (options.console.colors !== undefined)
        this.formatter.setConsoleColors(options.console.colors);
      if (options.console.timestamp !== undefined)
        this.formatter.setConsoleTimestamp(options.console.timestamp);
    }
    if (options.format) this.configureFormat(options.format);
    if (options.errorHandling) this.configureErrorHandling(options.errorHandling);
  }

  // ─── 事件 ────────────────────────────────────────────────

  on(type: LoggerEventType, handler: LoggerEventHandler): void {
    if (!this.eventHandlers.has(type)) this.eventHandlers.set(type, []);
    this.eventHandlers.get(type)!.push(handler);
  }

  off(type: LoggerEventType, handler: LoggerEventHandler): void {
    const handlers = this.eventHandlers.get(type);
    if (!handlers) return;
    const i = handlers.indexOf(handler);
    if (i > -1) handlers.splice(i, 1);
  }

  // ─── 子 Logger ───────────────────────────────────────────

  child(
    name: string,
    options?: Pick<LoggerOptions, 'level' | 'format' | 'errorHandling' | 'console'>
  ): Logger {
    const format = this.formatter.getFormatSettings();
    return new Logger({
      level: options?.level ?? this.level,
      name: this.name ? `${this.name}:${name}` : name,
      console: {
        enabled: options?.console?.enabled ?? this.consoleEnabled,
        colors: options?.console?.colors ?? this.formatter.consoleColors,
        timestamp: options?.console?.timestamp ?? this.formatter.consoleTimestamp,
      },
      // 合并父级格式，避免子 Logger 的 `{ format: { includeStack: false } }` 丢失父级自定义 formatter
      format: options?.format ? { ...format, ...options.format } : { ...format },
      errorHandling: options?.errorHandling ?? { ...this.errorHandling },
    });
  }

  // ─── 内部实现 ────────────────────────────────────────────

  private callOnError(error: Error, context: string): void {
    if (this.errorHandling.onError) {
      try {
        this.errorHandling.onError(error, context);
      } catch {
        /* 防止递归 */
      }
    }
  }

  private shouldLog(level: LogLevel): boolean {
    return this.levelPriority[level] >= this.levelPriority[this.level];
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
    for (const h of handlers) {
      try {
        h(event);
      } catch (e) {
        this.callOnError(e instanceof Error ? e : new Error(String(e)), 'eventHandler');
      }
    }
  }

  private createLogEntry(
    level: LogLevel,
    message: string,
    data?: unknown,
    callerInfo?: { file?: string; line?: number }
  ): LogEntry {
    const { file, line } = callerInfo ?? {};
    const entry: LogEntry = {
      level,
      message,
      timestamp: new Date().toISOString(),
      data,
    };
    if (this.name) entry.name = this.name;
    if (file) entry.file = file;
    if (line) entry.line = line;
    return entry;
  }

  private writeToConsole(entry: LogEntry): void {
    if (!this.consoleEnabled) return;
    const parts = this.formatter.formatConsoleMessage(entry);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const fn: (...a: any[]) => void =
      entry.level === 'error' ? console.error : entry.level === 'warn' ? console.warn : console.log;
    fn(...parts);
  }

  private log(level: LogLevel, ...args: unknown[]): void {
    if (!this.shouldLog(level)) return;

    let message: string;
    let data: unknown;

    if (args.length === 0) {
      message = '';
      data = undefined;
    } else if (typeof args[0] === 'string') {
      message = args[0];
      data = args.length === 2 ? args[1] : args.length > 2 ? args.slice(1) : undefined;
    } else if (args[0] instanceof Error) {
      message = args[0].message || String(args[0]);
      data = args.length > 1 ? { error: args[0], additionalData: args.slice(1) } : args[0];
    } else {
      message = '';
      data = args.length === 1 ? args[0] : args;
    }

    const includeStack = this.formatter.getFormatSettings().includeStack;
    const callerInfo = includeStack ? this.callerInfoHelper.getCallerInfo() : undefined;
    const entry = this.createLogEntry(level, message, data, callerInfo);
    this.writeToConsole(entry);
  }
}
