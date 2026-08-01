'use strict';

/**
 * 调用栈解析工具
 * @internal
 * 负责从 Error 堆栈中提取调用日志方法的文件路径和行号，并带 LRU 缓存。
 * 兼容浏览器与 Node.js 运行时。
 */
/** Logger 内部方法集合（用于栈帧过滤，无需类名前缀以兼容压缩构建） */
const INTERNAL_METHODS = new Set([
    'getCallerInfo',
    'createLogEntry',
    'log',
    'info',
    'warn',
    'error',
    'debug',
]);
class CallerInfoHelper {
    constructor(maxCacheSize = 500) {
        this.cache = new Map();
        this.maxCacheSize = maxCacheSize;
    }
    /**
     * 判断栈帧行是否属于 Logger 内部调用
     * 使用正则提取方法名（不依赖类名前缀），兼容压缩后的生产构建
     */
    isInternalFrame(line) {
        // V8 格式: "at ClassName.methodName (file:line:col)" 或 "at methodName (file:line:col)"
        const match = line.match(/at\s+(?:\w+\.)?(\w+)\s*\(/);
        return match ? INTERNAL_METHODS.has(match[1]) : false;
    }
    /**
     * 获取当前调用者的文件路径和行号
     */
    getCallerInfo() {
        var _a;
        const error = new Error();
        const stack = error.stack;
        if (!stack)
            return {};
        const stackLines = stack.split('\n');
        // 缓存键：哈希 + 前 3 行栈帧原文，消除哈希碰撞窗口
        const cacheKey = this.simpleHash(stack) + '|' + stackLines.slice(0, 3).join('|');
        const cached = this.cache.get(cacheKey);
        if (cached) {
            // refresh order for LRU
            this.cache.delete(cacheKey);
            this.cache.set(cacheKey, cached);
            return cached;
        }
        for (let i = 0; i < stackLines.length; i++) {
            const line = (_a = stackLines[i]) === null || _a === void 0 ? void 0 : _a.trim();
            if (!line)
                continue;
            if (line.startsWith('Error'))
                continue;
            // 跳过所有 logger 内部帧（方法名匹配，不依赖类名前缀）
            if (this.isInternalFrame(line)) {
                continue;
            }
            // 匹配文件路径和行号（支持 V8 和 SpiderMonkey 格式）
            const match = line.match(/\((.+?):(\d+):\d+\)$/) || line.match(/at (.+?):(\d+):\d+$/);
            if (match && match[1] && match[2]) {
                const filePath = match[1];
                const lineNumber = parseInt(match[2], 10);
                if (filePath && !filePath.includes('node:internal') && !filePath.includes('node_modules')) {
                    // 浏览器：保留 URL 中 origin 之后的路径部分，使其简洁
                    let simplifiedPath = filePath;
                    try {
                        const url = new URL(filePath);
                        simplifiedPath = url.pathname + (url.search || '');
                    }
                    catch (_b) {
                        // 非 URL（如 Node.js 绝对路径），保持原样
                    }
                    const result = { file: simplifiedPath, line: lineNumber };
                    this.cacheResult(cacheKey, result);
                    return result;
                }
            }
        }
        return {};
    }
    /** 清除缓存 */
    clearCache() {
        this.cache.clear();
    }
    /** 获取缓存大小（调试用） */
    getCacheSize() {
        return this.cache.size;
    }
    // ─── 私有方法 ─────────────────────────────────────────────
    /**
     * 53 位非加密哈希（双 32 位混合）
     * 参考：https://stackoverflow.com/a/52171480
     */
    simpleHash(str) {
        let h1 = 0xdeadbeef;
        let h2 = 0x41c6ce57;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            h1 = Math.imul(h1 ^ char, 2654435761);
            h2 = Math.imul(h2 ^ char, 1597334677);
        }
        h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
        h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
        const hash = 4294967296 * (2097151 & h2) + (h1 >>> 0);
        return hash.toString(36);
    }
    /** LRU 缓存写入：满时淘汰最旧项 */
    cacheResult(key, info) {
        if (this.cache.size >= this.maxCacheSize) {
            const firstKey = this.cache.keys().next().value;
            if (firstKey !== undefined) {
                this.cache.delete(firstKey);
            }
        }
        this.cache.set(key, info);
    }
}

exports.CallerInfoHelper = CallerInfoHelper;
