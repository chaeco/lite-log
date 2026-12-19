/**
 * 日志等级类型
 * @remarks
 * - debug: 调试信息，最详细的日志级别
 * - info: 一般信息，用于记录正常的系统操作
 * - warn: 警告信息，表示潜在的问题
 * - error: 错误信息，表示系统出现错误
 * - silent: 静默模式，不输出任何日志
 */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';

/**
 * 可输出的日志级别（`silent` 是阈值而不是级别，日志条目不会带有 `silent`）
 */
export type LogMethod = 'debug' | 'info' | 'warn' | 'error';

/**
 * Logger 配置选项
 */
export interface LoggerOptions {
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
export interface ConsoleOptions {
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
export interface LogEntry {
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
export type LogSink = (entry: LogEntry) => void;

/**
 * Logger 事件类型
 */
export type LoggerEventType = 'levelChange';

/**
 * Logger 事件处理程序
 */
export type LoggerEventHandler = (event: LoggerEvent) => void;

/**
 * Logger 事件接口
 */
export interface LoggerEvent {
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
export interface FormatOptions {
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
export interface ErrorHandlingOptions {
  /**
   * 错误回调函数
   * @remarks context 取值：'formatter'（自定义 formatter 抛错）、
   * 'eventHandler'（事件监听器抛错）、'sink'（日志出口抛错）。
   */
  onError?: (error: Error, context: string) => void;
}
