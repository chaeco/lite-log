'use strict';

var colorUtils = require('./color-utils.cjs');

const pad2 = (value) => (value < 10 ? `0${value}` : String(value));
const pad3 = (value) => value.toString().padStart(3, '0');
/**
 * 按格式/时区输出时间戳
 * @remarks `iso` 始终是 UTC ISO 字符串；`time` / `datetime` 按时区输出人类可读时间。
 */
function formatTimestamp(timestamp, format, timeZone) {
    if (format === 'iso')
        return timestamp;
    if (timeZone === 'utc') {
        // ISO 字符串本身就是 UTC：直接切片比建 Date 更便宜
        return format === 'time' ? timestamp.slice(11, 23) : timestamp.slice(0, 23).replace('T', ' ');
    }
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime()))
        return timestamp;
    const time = `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}.${pad3(date.getMilliseconds())}`;
    if (format === 'time')
        return time;
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${time}`;
}
/**
 * 格式化为纯文本字符串（适合 sink / 测试 / 记录场景）
 */
function formatMessage(entry, settings) {
    return buildPlainText(entry, settings);
}
/**
 * 格式化为控制台输出参数数组
 * @remarks
 * 彩色模式返回 `[formatString, ...cssStyles, message, ...data]`。
 * **消息与数据不参与格式串拼接**，因此消息里出现 `%s` / `%c` 不会被 console
 * 当作格式指令消费掉；只有时间戳/名称/位置这些库自身生成的内容需要转义 `%`。
 * 无色模式返回 `[plainText]`。
 */
function formatConsoleMessage(entry, settings) {
    var _a;
    if (!settings.colors)
        return [buildPlainText(entry, settings)];
    const formatParts = [];
    const styles = [];
    if (settings.timestamp) {
        formatParts.push(`%c[${escapePlaceholders(formatTimestamp(entry.timestamp, settings.timestampFormat, settings.timeZone))}]`);
        styles.push(colorUtils.ColorUtils.timestampStyle);
    }
    if (settings.includeName && entry.name) {
        formatParts.push(`%c[${escapePlaceholders(entry.name)}]`);
        styles.push(colorUtils.ColorUtils.nameStyle);
    }
    formatParts.push(`%c${entry.level.toUpperCase().padEnd(5)}`);
    styles.push(colorUtils.ColorUtils.getLevelStyle(entry.level));
    const location = formatLocation(entry, settings);
    if (location) {
        formatParts.push(`%c${escapePlaceholders(location)}`);
        styles.push(colorUtils.ColorUtils.locationStyle);
    }
    if (entry.message) {
        formatParts.push('%c');
        styles.push(colorUtils.ColorUtils.getMessageStyle(entry.level));
    }
    const parts = [formatParts.join(' '), ...styles];
    if (entry.message)
        parts.push(entry.message);
    if ((_a = entry.data) === null || _a === void 0 ? void 0 : _a.length)
        parts.push(...entry.data);
    return parts;
}
// ─── 私有辅助 ──────────────────────────────────────────────
function formatLocation(entry, settings) {
    if (!settings.includeStack || !entry.file)
        return undefined;
    return entry.line ? `(${entry.file}:${entry.line})` : `(${entry.file})`;
}
function buildPlainText(entry, settings) {
    var _a;
    const parts = [];
    if (settings.timestamp) {
        parts.push(`[${formatTimestamp(entry.timestamp, settings.timestampFormat, settings.timeZone)}]`);
    }
    if (settings.includeName && entry.name)
        parts.push(`[${entry.name}]`);
    parts.push(entry.level.toUpperCase().padEnd(5));
    const location = formatLocation(entry, settings);
    if (location)
        parts.push(location);
    if (entry.message)
        parts.push(entry.message);
    for (const item of (_a = entry.data) !== null && _a !== void 0 ? _a : [])
        parts.push(safeStringify(item));
    return parts.join(' ');
}
/** console 的格式串会把 `%` 当占位符；库自己生成的内容需要转义 */
function escapePlaceholders(value) {
    return value.includes('%') ? value.replace(/%/g, '%%') : value;
}
/**
 * 安全字符串化
 * @remarks
 * 常见路径直接走原生 `JSON.stringify`（比逐节点 replacer 快，也不分配 WeakSet）；
 * 只有循环引用 / BigInt 等会抛错的情况才退到带保护的第二遍。
 * Error 的 name/message/stack 是不可枚举属性，需要单独处理。
 */
function safeStringify(value) {
    if (value === undefined)
        return 'undefined';
    if (value === null)
        return 'null';
    if (value instanceof Error)
        return `[${value.name}: ${value.message}]`;
    if (typeof value === 'bigint')
        return `${value.toString()}n`;
    if (typeof value !== 'object') {
        try {
            return String(value);
        }
        catch (_a) {
            return '[Unserializable]';
        }
    }
    try {
        const json = JSON.stringify(value);
        if (typeof json === 'string')
            return json;
    }
    catch (_b) {
        /* 循环引用 / BigInt 等，走下面的安全路径 */
    }
    try {
        // JSON 替换器的 this 是当前属性的容器；只把祖先链上的对象视作循环。
        const ancestors = [];
        const active = new WeakSet();
        const json = JSON.stringify(value, function (_key, item) {
            if (typeof item === 'bigint')
                return `${item.toString()}n`;
            if (item instanceof Error)
                return `[${item.name}: ${item.message}]`;
            if (typeof item === 'object' && item !== null) {
                while (ancestors.length && ancestors[ancestors.length - 1] !== this) {
                    active.delete(ancestors.pop());
                }
                if (active.has(item))
                    return '[Circular]';
                ancestors.push(item);
                active.add(item);
            }
            return item;
        });
        return typeof json === 'string' ? json : String(value);
    }
    catch (_c) {
        try {
            return String(value);
        }
        catch (_d) {
            return '[Unserializable]';
        }
    }
}

exports.formatConsoleMessage = formatConsoleMessage;
exports.formatMessage = formatMessage;
exports.formatTimestamp = formatTimestamp;
exports.safeStringify = safeStringify;
//# sourceMappingURL=formatter.cjs.map
