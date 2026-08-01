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
}
/**
 * 控制台输出配置选项
 */
interface ConsoleOptions {
    /** 是否启用控制台输出，默认为 true */
    enabled?: boolean;
    /** 是否启用彩色输出，默认为 true */
    colors?: boolean;
    /** 是否显示时间戳，默认为 true */
    timestamp?: boolean;
}
/**
 * 日志条目接口
 */
interface LogEntry {
    /** 日志等级 */
    level: LogLevel;
    /** 日志消息内容 */
    message: string;
    /** 时间戳 */
    timestamp: string;
    /** Logger 名称 */
    name?: string;
    /** 调用者文件路径 */
    file?: string;
    /** 调用者行号 */
    line?: number;
    /** 附加数据 */
    data?: unknown;
}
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
    /** 事件发生的时间戳 */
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
    /** 自定义格式化函数 */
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
    /** 错误回调函数 */
    onError?: (error: Error, context: string) => void;
}

declare class CallerInfoHelper {
    private readonly cache;
    private readonly maxCacheSize;
    constructor(maxCacheSize?: number);
    /**
     * 判断栈帧行是否属于 Logger 内部调用
     * 使用正则提取方法名（不依赖类名前缀），兼容压缩后的生产构建
     */
    private isInternalFrame;
    /**
     * 获取当前调用者的文件路径和行号
     */
    getCallerInfo(): {
        file?: string;
        line?: number;
    };
    /** 清除缓存 */
    clearCache(): void;
    /** 获取缓存大小（调试用） */
    getCacheSize(): number;
    /**
     * 53 位非加密哈希（双 32 位混合）
     * 参考：https://stackoverflow.com/a/52171480
     */
    private simpleHash;
    /** LRU 缓存写入：满时淘汰最旧项 */
    private cacheResult;
}

/** 格式化器运行时配置 */
interface FormatterSettings {
    consoleTimestamp: boolean;
    consoleColors: boolean;
    /** logger 内部发生错误时的回调（如自定义 formatter 抛出异常） */
    onError?: (error: Error, context: string) => void;
    format: {
        timestampFormat: 'iso' | 'time' | 'datetime';
        formatter?: (entry: LogEntry) => string;
        includeStack: boolean;
        includeName: boolean;
    };
}
/**
 * 日志格式化器
 * @internal
 * 负责将 LogEntry 转换为可输出的字符串。
 * - `formatConsoleMessage`: 返回 `string[]`，第 0 项为
 *   带 %c 占位符的格式串，后续项为对应 CSS 样式字符串（浏览器彩色模式）；
 *   无色模式下返回单元素数组 `[plainText]`。
 * - `formatMessage`: 返回纯文本字符串，用于 MemoryTransport 等场景。
 */
declare class LogFormatter {
    private settings;
    constructor(settings: FormatterSettings);
    /** 获取控制台是否启用颜色 */
    get consoleColors(): boolean;
    /** 设置控制台是否启用颜色 */
    setConsoleColors(enabled: boolean): void;
    /** 获取控制台是否启用时间戳 */
    get consoleTimestamp(): boolean;
    /** 设置控制台是否启用时间戳 */
    setConsoleTimestamp(enabled: boolean): void;
    /** 获取格式化配置的只读快照 */
    getFormatSettings(): Readonly<FormatterSettings['format']>;
    /** 设置错误回调 */
    setOnError(handler: (error: Error, context: string) => void): void;
    /** 更新格式化选项（支持部分更新） */
    updateFormat(options: Partial<FormatOptions>): void;
    /**
     * 格式化为纯文本字符串（适合 MemoryTransport 等记录场景）
     */
    formatMessage(entry: LogEntry): string;
    /**
     * 格式化为控制台输出参数数组。
     * 彩色模式：`[formatStr, ...cssStyles]`，用于 `console.log(...parts)`。
     * 无色模式：`[plainText]`。
     */
    formatConsoleMessage(entry: LogEntry): unknown[];
    private buildPlainText;
    /** 安全 JSON 序列化，处理循环引用及 Error 对象的不可枚举属性 */
    private safeStringify;
}

/**
 * Logger 依赖注入接口
 */
interface LoggerDependencies {
    callerInfoHelper?: CallerInfoHelper;
    formatter?: LogFormatter;
}
/**
 * 日志器主类
 * @remarks
 * 扁平结构，无继承。支持多级别日志、浏览器彩色控制台输出、事件钩子与子 Logger。
 */
declare class Logger {
    private level;
    private readonly name;
    private consoleEnabled;
    private readonly formatter;
    private readonly callerInfoHelper;
    private errorHandling;
    private readonly eventHandlers;
    private readonly levelPriority;
    constructor(options?: LoggerOptions, deps?: LoggerDependencies);
    debug(...args: unknown[]): void;
    info(...args: unknown[]): void;
    warn(...args: unknown[]): void;
    error(...args: unknown[]): void;
    setLevel(level: LogLevel): void;
    getLevel(): LogLevel;
    configureFormat(options: Partial<FormatOptions>): void;
    configureErrorHandling(options: ErrorHandlingOptions): void;
    updateConfig(options: LoggerOptions): void;
    on(type: LoggerEventType, handler: LoggerEventHandler): void;
    off(type: LoggerEventType, handler: LoggerEventHandler): void;
    child(name: string, options?: Pick<LoggerOptions, 'level' | 'format' | 'errorHandling' | 'console'>): Logger;
    private callOnError;
    private shouldLog;
    private emitEvent;
    private createLogEntry;
    private writeToConsole;
    private log;
}

/**
 * @chaeco/lite-log - 轻量前端日志库
 *
 * @remarks
 * 基于 chaeco/logger 剥离文件系统后的纯前端版本。
 * 支持多级别日志、浏览器彩色控制台输出（%c CSS）、事件钩子与子 Logger，零运行时依赖。
 *
 * @packageDocumentation
 */

/**
 * 默认 Logger 实例（name: 'app'，level: 'info'）
 * 附带默认错误处理：开发环境下通过 console.warn 输出 logger 内部错误
 */
declare const logger: Logger;

export { Logger, logger as default, logger };
export type { ConsoleOptions, ErrorHandlingOptions, FormatOptions, LogEntry, LogLevel, LoggerDependencies, LoggerEvent, LoggerEventHandler, LoggerEventType, LoggerOptions };
