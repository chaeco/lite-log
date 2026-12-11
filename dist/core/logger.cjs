'use strict';

var callerInfo = require('../utils/caller-info.cjs');
var formatter = require('../utils/formatter.cjs');

const LEVEL_PRIORITY = {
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
const DEFAULT_CONSOLE_COLORS = typeof window !== 'undefined' && typeof window.document !== 'undefined';
const hasOwn = (target, key) => Object.prototype.hasOwnProperty.call(target, key);
function normalizeLevel(value) {
    if (typeof value !== 'string')
        return undefined;
    const level = value.toLowerCase();
    return hasOwn(LEVEL_PRIORITY, level) ? level : undefined;
}
function toError(value) {
    return value instanceof Error ? value : new Error(String(value));
}
function warnInvalidLevel(value) {
    if (typeof console !== 'undefined' && typeof console.warn === 'function') {
        console.warn(`[lite-log] Unknown log level "${String(value)}" — expected debug | info | warn | error | silent.`);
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
class Logger {
    constructor(options = {}, parent) {
        this.consoleOverride = {};
        this.formatOverride = {};
        this.errorHandling = {};
        this.eventHandlers = new Map();
        this.sinks = [];
        this.callerInfoHelper = new callerInfo.CallerInfoHelper();
        this.parent = parent;
        this.name = options.name;
        if (options.level !== undefined) {
            const level = normalizeLevel(options.level);
            if (level)
                this.levelOverride = level;
            else
                warnInvalidLevel(options.level);
        }
        if (options.console)
            this.applyConsoleOptions(options.console);
        if (options.format)
            this.configureFormat(options.format);
        if (options.errorHandling)
            this.configureErrorHandling(options.errorHandling);
        if (options.sinks) {
            for (const sink of options.sinks) {
                if (typeof sink === 'function')
                    this.sinks.push(sink);
            }
        }
    }
    // ─── 核心日志方法 ─────────────────────────────────────────
    debug(...args) {
        this.log('debug', ...args);
    }
    info(...args) {
        this.log('info', ...args);
    }
    warn(...args) {
        this.log('warn', ...args);
    }
    error(...args) {
        this.log('error', ...args);
    }
    // ─── 等级控制 ─────────────────────────────────────────────
    /**
     * 设置日志等级
     * @remarks 非法值会被忽略（保留原等级）并输出一次警告，避免 `process.env.LOG_LEVEL`
     * 这类拼写错误导致“线上一条日志都没有”。
     */
    setLevel(level) {
        const normalized = normalizeLevel(level);
        if (!normalized) {
            warnInvalidLevel(level);
            return;
        }
        const previous = this.resolveLevel();
        if (previous === normalized)
            return;
        this.levelOverride = normalized;
        this.emitEvent('levelChange', `Log level changed from ${previous} to ${normalized}`, {
            oldLevel: previous,
            newLevel: normalized,
        });
    }
    /** 获取当前生效的日志等级（含父级继承） */
    getLevel() {
        return this.resolveLevel();
    }
    /**
     * 判断某个级别是否会被输出
     * @remarks 热路径里用它先挡一层，连参数拼接都省掉：
     * `if (log.isLevelEnabled('debug')) log.debug('...', hugeObj);`
     */
    isLevelEnabled(level) {
        if (level === 'silent')
            return false;
        const priority = LEVEL_PRIORITY[level];
        if (priority === undefined)
            return false;
        return priority >= LEVEL_PRIORITY[this.resolveLevel()];
    }
    // ─── 配置 ─────────────────────────────────────────────────
    /** 更新格式化选项（支持部分更新；显式传 `undefined` 表示恢复默认值/清除） */
    configureFormat(options) {
        for (const key of Object.keys(options)) {
            // 用 hasOwn 而不是 `!== undefined`：否则自定义 formatter 永远摘不掉
            if (hasOwn(options, key))
                this.setFormatOption(key, options[key]);
        }
    }
    setFormatOption(key, value) {
        this.formatOverride[key] = value;
    }
    /** 更新错误处理（`onError: undefined` 表示本层不处理，也不继承父级） */
    configureErrorHandling(options) {
        if (hasOwn(options, 'onError'))
            this.errorHandling.onError = options.onError;
    }
    /** 部分更新任意配置项 */
    updateConfig(options) {
        if (options.level !== undefined)
            this.setLevel(options.level);
        if (options.console)
            this.applyConsoleOptions(options.console);
        if (options.format)
            this.configureFormat(options.format);
        if (options.errorHandling)
            this.configureErrorHandling(options.errorHandling);
        if (options.sinks) {
            for (const sink of options.sinks) {
                if (typeof sink === 'function')
                    this.sinks.push(sink);
            }
        }
        // name 仅在构造时确定：它会影响 child() 的前缀，运行时改名会让已存在的子 logger 错位
    }
    // ─── 事件 ────────────────────────────────────────────────
    on(type, handler) {
        const handlers = this.eventHandlers.get(type);
        if (!handlers) {
            this.eventHandlers.set(type, [handler]);
            return;
        }
        // 重复注册同一个 handler 会触发两次，通常是笔误
        if (!handlers.includes(handler))
            handlers.push(handler);
    }
    off(type, handler) {
        const handlers = this.eventHandlers.get(type);
        if (!handlers)
            return;
        const next = handlers.filter((candidate) => candidate !== handler);
        if (next.length)
            this.eventHandlers.set(type, next);
        else
            this.eventHandlers.delete(type);
    }
    // ─── 日志出口 ─────────────────────────────────────────────
    /**
     * 注册日志出口（上报、缓冲、脱敏……）
     * @returns 取消注册的函数
     * @remarks 父级注册的 sink 同时接收子 logger 的日志；sink 抛错不会影响其他 sink。
     */
    addSink(sink) {
        this.sinks.push(sink);
        return () => {
            const index = this.sinks.indexOf(sink);
            if (index > -1)
                this.sinks.splice(index, 1);
        };
    }
    /** 把一条日志渲染为纯文本（与 console 纯文本模式一致，供 sink 复用） */
    formatEntry(entry) {
        const format = this.resolveFormat();
        const custom = this.runCustomFormatter(entry, format);
        if (custom !== undefined)
            return custom;
        return formatter.formatMessage(entry, this.toFormatterSettings(format));
    }
    // ─── 子 Logger ───────────────────────────────────────────
    /**
     * 创建命名空间子 logger
     * @remarks 只保存显式覆盖项；父级后续的等级/console/format 变更会实时生效。
     */
    child(name, options) {
        const childOptions = {
            name: this.name ? `${this.name}:${name}` : name,
        };
        if ((options === null || options === void 0 ? void 0 : options.level) !== undefined)
            childOptions.level = options.level;
        if (options === null || options === void 0 ? void 0 : options.console)
            childOptions.console = options.console;
        if (options === null || options === void 0 ? void 0 : options.format)
            childOptions.format = options.format;
        if (options === null || options === void 0 ? void 0 : options.errorHandling)
            childOptions.errorHandling = options.errorHandling;
        if (options === null || options === void 0 ? void 0 : options.sinks)
            childOptions.sinks = [...options.sinks];
        return new Logger(childOptions, this);
    }
    // ─── 内部实现 ────────────────────────────────────────────
    applyConsoleOptions(options) {
        if (options.enabled !== undefined)
            this.consoleOverride.enabled = options.enabled;
        if (options.colors !== undefined)
            this.consoleOverride.colors = options.colors;
        if (options.timestamp !== undefined)
            this.consoleOverride.timestamp = options.timestamp;
    }
    resolveLevel() {
        var _a, _b, _c;
        return (_c = (_a = this.levelOverride) !== null && _a !== void 0 ? _a : (_b = this.parent) === null || _b === void 0 ? void 0 : _b.resolveLevel()) !== null && _c !== void 0 ? _c : 'info';
    }
    resolveConsole(key) {
        if (hasOwn(this.consoleOverride, key))
            return this.consoleOverride[key];
        if (this.parent)
            return this.parent.resolveConsole(key);
        return key === 'enabled' ? true : key === 'colors' ? DEFAULT_CONSOLE_COLORS : true;
    }
    resolveFormatOption(key) {
        var _a;
        if (hasOwn(this.formatOverride, key))
            return this.formatOverride[key];
        return (_a = this.parent) === null || _a === void 0 ? void 0 : _a.resolveFormatOption(key);
    }
    resolveFormat() {
        var _a, _b, _c, _d;
        return {
            timestampFormat: (_a = this.resolveFormatOption('timestampFormat')) !== null && _a !== void 0 ? _a : 'time',
            timeZone: (_b = this.resolveFormatOption('timeZone')) !== null && _b !== void 0 ? _b : 'local',
            includeStack: (_c = this.resolveFormatOption('includeStack')) !== null && _c !== void 0 ? _c : true,
            includeName: (_d = this.resolveFormatOption('includeName')) !== null && _d !== void 0 ? _d : true,
            formatter: this.resolveFormatOption('formatter'),
        };
    }
    resolveOnError() {
        var _a;
        if (hasOwn(this.errorHandling, 'onError'))
            return this.errorHandling.onError;
        return (_a = this.parent) === null || _a === void 0 ? void 0 : _a.resolveOnError();
    }
    callOnError(error, context) {
        const handler = this.resolveOnError();
        if (!handler)
            return;
        try {
            handler(error, context);
        }
        catch (_a) {
            /* 防止错误处理本身再次抛错造成递归 */
        }
    }
    emitEvent(type, message, data) {
        const handlers = this.eventHandlers.get(type);
        if (!(handlers === null || handlers === void 0 ? void 0 : handlers.length))
            return;
        const event = {
            type,
            message,
            data,
            timestamp: new Date().toISOString(),
        };
        for (const handler of [...handlers]) {
            try {
                handler(event);
            }
            catch (error) {
                this.callOnError(toError(error), 'eventHandler');
            }
        }
    }
    log(level, ...args) {
        if (!this.isLevelEnabled(level))
            return;
        let message = '';
        let data;
        if (args.length > 0) {
            const first = args[0];
            if (typeof first === 'string') {
                message = first;
                if (args.length > 1)
                    data = args.slice(1);
            }
            else if (first instanceof Error) {
                message = first.message || String(first);
                // 传 Error 对象本身而不是 message，console 里才能展开原始堆栈
                data = args;
            }
            else {
                data = args;
            }
        }
        const format = this.resolveFormat();
        const caller = format.includeStack
            ? this.callerInfoHelper.getCallerInfo(LOGGER_SKIP_FRAMES)
            : undefined;
        const entry = {
            level,
            message,
            timestamp: new Date().toISOString(),
            data,
        };
        if (this.name)
            entry.name = this.name;
        if (caller === null || caller === void 0 ? void 0 : caller.file)
            entry.file = caller.file;
        if (caller === null || caller === void 0 ? void 0 : caller.line)
            entry.line = caller.line;
        if (this.resolveConsole('enabled'))
            this.writeToConsole(entry, format);
        this.deliverToSinks(entry);
    }
    writeToConsole(entry, format) {
        var _a;
        if (typeof console === 'undefined')
            return;
        let parts;
        const custom = this.runCustomFormatter(entry, format);
        if (custom !== undefined) {
            parts = [custom];
        }
        else {
            parts = formatter.formatConsoleMessage(entry, this.toFormatterSettings(format));
        }
        // debug 走 console.debug：DevTools 里可以单独过滤 verbose 输出
        const method = entry.level === 'error'
            ? console.error
            : entry.level === 'warn'
                ? console.warn
                : entry.level === 'debug'
                    ? ((_a = console.debug) !== null && _a !== void 0 ? _a : console.log)
                    : console.log;
        if (typeof method === 'function')
            method(...parts);
    }
    /** 自定义 formatter 优先；抛错时回退默认格式并经 onError 上报 */
    runCustomFormatter(entry, format) {
        const formatter = format.formatter;
        if (!formatter)
            return undefined;
        try {
            return formatter(entry);
        }
        catch (error) {
            this.callOnError(toError(error), 'formatter');
            return undefined;
        }
    }
    toFormatterSettings(format) {
        return {
            colors: this.resolveConsole('colors') === true,
            timestamp: this.resolveConsole('timestamp') !== false,
            timestampFormat: format.timestampFormat,
            timeZone: format.timeZone,
            includeStack: format.includeStack,
            includeName: format.includeName,
        };
    }
    deliverToSinks(entry) {
        // 只有链上存在 sink 时才收集，避免每条日志都分配数组
        const chain = this.sinks.length > 0 ? [this] : [];
        let node = this.parent;
        while (node) {
            if (node.sinks.length > 0)
                chain.unshift(node);
            node = node.parent;
        }
        if (chain.length === 0)
            return;
        for (const owner of chain) {
            for (const sink of owner.sinks) {
                try {
                    sink(entry);
                }
                catch (error) {
                    this.callOnError(toError(error), 'sink');
                }
            }
        }
    }
}

exports.Logger = Logger;
//# sourceMappingURL=logger.cjs.map
