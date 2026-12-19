/**
 * 日志等级类型
 * @remarks
 * - debug: 调试信息，最详细的日志级别
 * - info: 一般信息，用于记录正常的系统操作
 * - warn: 警告信息，表示潜在的问题
 * - error: 错误信息，表示系统出现错误
 * - silent: 静默模式，不输出任何日志
 */
type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';
/**
 * 可输出的日志级别（`silent` 是阈值而不是级别，日志条目不会带有 `silent`）
 */
type LogMethod = 'debug' | 'info' | 'warn' | 'error';
/**
 * Logger 配置选项
 */
interface LoggerOptions {
    /** 日志等级，默认为 'info' */
    level?: LogLevel;
    /** 控制台输出配置 */
    console?: ConsoleOptions;
    /** Logger 名称，用于区分不同的 logger 实例 */
    name?: string;
    /** 日志格式化配置 */
    format?: FormatOptions;
    /** 错误处理配置 */
    errorHandling?: ErrorHandlingOptions;
    /** 日志出口（transport / sink），与 console 输出相互独立 */
    sinks?: LogSink[];
}
/**
 * 控制台输出配置选项
 */
interface ConsoleOptions {
    /** 是否启用控制台输出，默认为 true */
    enabled?: boolean;
    /**
     * 是否启用彩色输出
     * @remarks 默认值取决于宿主环境：浏览器主线程为 true，Node/Worker 等无 CSS 环境下为 false
     */
    colors?: boolean;
    /** 是否显示时间戳，默认为 true */
    timestamp?: boolean;
}
/**
 * 日志条目接口
 */
interface LogEntry {
    /** 日志等级 */
    level: LogMethod;
    /** 日志消息内容 */
    message: string;
    /** 时间戳（ISO 8601，UTC） */
    timestamp: string;
    /** Logger 名称 */
    name?: string;
    /** 调用者文件路径 */
    file?: string;
    /** 调用者行号 */
    line?: number;
    /**
     * 附加数据
     * @remarks
     * 始终是"消息后的额外参数"组成的数组：
     * - `log.info('msg', a, b)` → `[a, b]`
     * - `log.error(err)` → `[err]`（保留原始堆栈）
     * 没有额外参数时为 `undefined`。
     */
    data?: unknown[];
}
/**
 * 日志出口：每条通过等级过滤的日志都会调用一次，与 console 是否启用无关
 * @remarks 同步抛错及返回的 Promise/thenable 拒绝均交给 `errorHandling.onError`（context 为 'sink'），不影响其他 sink。
 */
type LogSink = (entry: LogEntry) => void;
/**
 * Logger 事件类型
 */
type LoggerEventType = 'levelChange';
/**
 * Logger 事件处理程序
 */
type LoggerEventHandler = (event: LoggerEvent) => void;
/**
 * Logger 事件接口
 */
interface LoggerEvent {
    /** 事件类型 */
    type: LoggerEventType;
    /** 事件消息 */
    message: string;
    /** 事件发生的时间戳（ISO 8601，UTC） */
    timestamp: string;
    /** 事件的附加数据 */
    data?: unknown;
}
/**
 * 日志格式化配置选项
 */
interface FormatOptions {
    /** @deprecated 提供 `formatter` 函数即自动生效，无需单独设置此项 */
    enabled?: boolean;
    /** 时间戳输出格式：'iso' | 'time' | 'datetime'，默认 'time' */
    timestampFormat?: 'iso' | 'time' | 'datetime';
    /**
     * 时间戳时区：'local' | 'utc'，默认 'local'
     * @remarks 日志是给人看的，默认本地时间；'iso' 格式始终输出 UTC ISO 字符串。
     */
    timeZone?: 'local' | 'utc';
    /**
     * 自定义格式化函数
     * @remarks 传入 `undefined` 清除本层覆盖，继续继承父级；没有上级时回到内置格式。
     */
    formatter?: (entry: LogEntry) => string;
    /** 是否包含调用栈信息，默认为 true */
    includeStack?: boolean;
    /** 是否包含 logger 名称，默认为 true */
    includeName?: boolean;
}
/**
 * 错误处理配置选项
 */
interface ErrorHandlingOptions {
    /**
     * 错误回调函数
     * @remarks context 取值：'formatter'（自定义 formatter 抛错）、
     * 'eventHandler'（事件监听器抛错）、'sink'（日志出口抛错）。
     */
    onError?: (error: Error, context: string) => void;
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
declare class Logger {
    private readonly name?;
    private readonly parent?;
    private levelOverride?;
    private readonly consoleOverride;
    private readonly formatOverride;
    private readonly errorHandling;
    private readonly eventHandlers;
    private readonly sinks;
    private readonly callerInfoHelper;
    constructor(options?: LoggerOptions, parent?: Logger);
    debug(...args: unknown[]): void;
    info(...args: unknown[]): void;
    warn(...args: unknown[]): void;
    error(...args: unknown[]): void;
    /**
     * 设置日志等级
     * @remarks 非法值会被忽略（保留原等级）并输出一次警告，避免 `process.env.LOG_LEVEL`
     * 这类拼写错误导致“线上一条日志都没有”。
     */
    setLevel(level: LogLevel): void;
    /** 获取当前生效的日志等级（含父级继承） */
    getLevel(): LogLevel;
    /**
     * 判断某个级别是否会被输出
     * @remarks 热路径里用它先挡一层，连参数拼接都省掉：
     * `if (log.isLevelEnabled('debug')) log.debug('...', hugeObj);`
     */
    isLevelEnabled(level: LogLevel): boolean;
    /** 更新格式化选项（支持部分更新；显式传 `undefined` 表示恢复默认值/清除） */
    configureFormat(options: Partial<FormatOptions>): void;
    private setFormatOption;
    /** 更新错误处理（`onError: undefined` 表示本层不处理，也不继承父级） */
    configureErrorHandling(options: ErrorHandlingOptions): void;
    /** 部分更新任意配置项 */
    updateConfig(options: LoggerOptions): void;
    on(type: LoggerEventType, handler: LoggerEventHandler): void;
    off(type: LoggerEventType, handler: LoggerEventHandler): void;
    /**
     * 注册日志出口（上报、缓冲、脱敏……）
     * @returns 只取消本次注册的函数，可重复调用。
     * @remarks 按父级到子级派发；回调中增删的 sink 从下一次派发起生效。
     */
    addSink(sink: LogSink): () => void;
    /** 把一条日志渲染为纯文本（与 console 纯文本模式一致，供 sink 复用） */
    formatEntry(entry: LogEntry): string;
    /**
     * 创建命名空间子 logger
     * @remarks 只保存显式覆盖项；父级后续的等级/console/format 变更会实时生效。
     */
    child(name: string, options?: Pick<LoggerOptions, 'level' | 'format' | 'errorHandling' | 'console' | 'sinks'>): Logger;
    private applyConsoleOptions;
    private resolveLevel;
    private resolveConsole;
    private resolveFormatOption;
    private resolveFormat;
    private resolveOnError;
    private callOnError;
    private emitEvent;
    private log;
    private writeToConsole;
    /** 自定义 formatter 优先；抛错时回退默认格式并经 onError 上报 */
    private runCustomFormatter;
    private toFormatterSettings;
    private deliverToSinks;
}

/**
 * @chaeco/lite-log - 轻量前端日志库
 *
 * @remarks
 * 基于 chaeco/logger 剥离文件系统后的纯前端版本。
 * 支持多级别日志、浏览器彩色控制台输出（%c CSS）、事件钩子、子 Logger 与 sink，零运行时依赖。
 *
 * @packageDocumentation
 */

/**
 * 默认 Logger 实例（name: 'app'，level: 'info'）
 * 附带默认错误处理：将 logger 内部错误（formatter / 事件监听器 / sink 抛错）输出到 console.warn
 */
declare const logger: Logger;

export { Logger, logger as default, logger };
export type { ConsoleOptions, ErrorHandlingOptions, FormatOptions, LogEntry, LogLevel, LogMethod, LogSink, LoggerEvent, LoggerEventHandler, LoggerEventType, LoggerOptions };
