'use strict';

Object.defineProperty(exports, '__esModule', { value: true });

var logger$1 = require('./core/logger.cjs');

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
const logger = new logger$1.Logger({
    name: 'app',
    errorHandling: {
        onError: (error, context) => {
            if (typeof console === 'undefined' || typeof console.warn !== 'function')
                return;
            console.warn(`[lite-log] ${context}:`, error.message);
        },
    },
});

exports.Logger = logger$1.Logger;
exports.default = logger;
exports.logger = logger;
//# sourceMappingURL=index.cjs.map
