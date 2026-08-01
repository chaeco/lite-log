/**
 * @chaeco/lite-log - 轻量前端日志库
 *
 * @remarks
 * 基于 chaeco/logger 剥离文件系统后的纯前端版本。
 * 支持多级别日志、浏览器彩色控制台输出（%c CSS）、事件钩子与子 Logger，零运行时依赖。
 *
 * @packageDocumentation
 */

import { Logger, LoggerDependencies } from './core/logger';
export { Logger, LoggerDependencies };

export type {
  LogLevel,
  LoggerOptions,
  ConsoleOptions,
  LogEntry,
  LoggerEventType,
  LoggerEventHandler,
  LoggerEvent,
  FormatOptions,
  ErrorHandlingOptions,
} from './core/types';

/**
 * 默认 Logger 实例（name: 'app'，level: 'info'）
 * 附带默认错误处理：开发环境下通过 console.warn 输出 logger 内部错误
 */
export const logger = new Logger({
  name: 'app',
  console: { enabled: true, colors: true, timestamp: true },
  errorHandling: {
    onError: (error, context) => {
      console.warn(`[lite-log] ${context}:`, error.message);
    },
  },
});

export default logger;
