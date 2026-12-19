'use strict';

/**
 * 调用栈解析工具
 * @internal
 * 负责从 Error 堆栈中提取调用日志方法的文件路径和行号，并带 LRU 缓存。
 * 兼容浏览器与 Node.js 运行时（V8 / SpiderMonkey / JavaScriptCore）。
 */
/**
 * 默认跳过一个帧，即 `getCallerInfo` 自身。
 * @remarks 使用固定帧数而不是"方法名匹配"：
 * 方法名匹配会把用户自己的 `log()` / `error()` 包装函数误判成内部帧，
 * 且依赖压缩构建后的行为；帧数是确定的，不会被压缩或重命名影响。
 */
const DEFAULT_SKIP_FRAMES = 1;
/** 目标帧缺少位置信息时，最多继续向后扫描的帧数 */
const MAX_EXTRA_FRAMES = 8;
/** 只匹配依赖目录的完整路径段，避免跳过同名的业务文件。 */
const NODE_MODULES_PATH = /(?:^|[\\/])node_modules(?:[\\/]|$)/;
const V8_NAMED_FRAME = /^at\s+.*?\s+\((.+):(\d+):(\d+)\)$/;
const V8_ANONYMOUS_FRAME = /^at\s+(?:async\s+)?(.+):(\d+):(\d+)$/;
// Firefox / Safari 的首个 @ 分隔函数名；后续 @ 可能属于 URL 中的包名。
const LEGACY_FRAME = /^(?:[^@/\\]*@)?(.+):(\d+):(\d+)$/;
/**
 * 简化堆栈里的路径
 * @remarks
 * - `http(s)://`：保留 origin 之后的路径部分（浏览器里更有意义）
 * - `file://`：还原为文件系统路径（Windows 盘符去掉前导 `/`）
 * - 其它协议优先取 pathname，普通路径原样返回
 *
 * 注意：只有包含 `://` 的字符串才会被当作 URL 解析。
 * `C:\Users\a.ts` 这类 Windows 路径传给 `new URL()` 不会抛错，
 * 而是被解析成 `c:` 协议并把反斜杠当成转义符——必须提前拦截。
 */
function simplifyStackPath(rawPath) {
    if (!rawPath.includes('://'))
        return rawPath;
    try {
        const url = new URL(rawPath);
        if (url.protocol === 'file:') {
            let path = url.pathname;
            try {
                path = decodeURIComponent(path);
            }
            catch (_a) {
                /* 保留未解码路径 */
            }
            // Windows: file:///C:/dir/file.ts -> C:/dir/file.ts
            if (/^\/[A-Za-z]:/.test(path))
                path = path.slice(1);
            return path;
        }
        if (url.protocol === 'http:' || url.protocol === 'https:') {
            return url.pathname + url.search;
        }
        // webpack:// / vite: / chrome-extension:// ...
        return url.pathname || rawPath;
    }
    catch (_b) {
        return rawPath;
    }
}
/** 解析单帧堆栈行，兼容 V8 / SpiderMonkey / JavaScriptCore 格式 */
function parseStackFrame(line) {
    var _a, _b;
    const match = (_b = (_a = line.match(V8_NAMED_FRAME)) !== null && _a !== void 0 ? _a : line.match(V8_ANONYMOUS_FRAME)) !== null && _b !== void 0 ? _b : line.match(LEGACY_FRAME);
    if (!match || !match[1] || !match[2])
        return null;
    return { file: simplifyStackPath(match[1]), line: parseInt(match[2], 10) };
}
function isIgnoredPath(file) {
    if (!file)
        return true;
    return (file === 'native' ||
        file === '<anonymous>' ||
        file.startsWith('node:internal') ||
        NODE_MODULES_PATH.test(file));
}
/**
 * 从已拆分的堆栈行中选出目标帧
 * @remarks 纯函数，便于用伪造堆栈验证 node_modules / node:internal 过滤行为。
 * `frameIndex` 是“包含被过滤帧”的原始序号——缓存只应在它等于 skip 时使用。
 */
function pickCallerFrame(lines, skip) {
    let frameIndex = 0;
    for (const raw of lines) {
        const line = raw.trim();
        if (!line || line === 'Error' || line.startsWith('Error:'))
            continue;
        const frame = parseStackFrame(line);
        if (!frame)
            continue;
        if (frameIndex < skip) {
            frameIndex++;
            continue;
        }
        if (isIgnoredPath(frame.file)) {
            frameIndex++;
            continue;
        }
        return { frame, frameIndex };
    }
    return null;
}
class CallerInfoHelper {
    constructor(maxCacheSize = 500) {
        this.cache = new Map();
        this.maxCacheSize = Math.max(1, maxCacheSize);
    }
    /**
     * 获取当前调用者的文件路径和行号
     * @param skipFrames 跳过多少帧（默认 1：跳过 `getCallerInfo` 自身）
     * @remarks
     * Logger 内部调用时固定传 3（`getCallerInfo` → `log` → `info/warn/error/debug`），
     * 因此不会因为用户代码里有同名方法而错位。
     */
    getCallerInfo(skipFrames = DEFAULT_SKIP_FRAMES) {
        const skip = Number.isFinite(skipFrames) ? Math.max(0, Math.floor(skipFrames)) : 0;
        // 第一遍只采集目标帧及一个备用帧，避免解析整条堆栈。
        //
        // 两个坑：
        // 1. V8 在 `new Error()` 构造时就采集帧，所以 limit 必须在构造前设置、在 finally 里还原。
        // 2. Error 必须直接在这里构造：放进辅助函数会多出一帧，调用者归属就会错位。
        const fastLimit = skip + 2;
        const previousLimit = typeof Error.stackTraceLimit === 'number' ? Error.stackTraceLimit : undefined;
        let fastStack;
        const fastLowered = previousLimit !== undefined &&
            previousLimit > fastLimit &&
            Reflect.set(Error, 'stackTraceLimit', fastLimit);
        try {
            fastStack = new Error().stack;
        }
        catch (_a) {
            return {};
        }
        finally {
            if (fastLowered)
                Reflect.set(Error, 'stackTraceLimit', previousLimit);
        }
        if (typeof fastStack !== 'string' || !fastStack)
            return {};
        const fastLines = fastStack.split('\n', fastLimit + 1);
        const key = `${skip}|${hashLines(fastLines.slice(0, skip + 2))}`;
        const cached = this.cache.get(key);
        if (cached) {
            // 刷新 LRU 顺序
            this.cache.delete(key);
            this.cache.set(key, cached);
            return { ...cached };
        }
        const fastFound = pickCallerFrame(fastLines, skip);
        if (fastFound) {
            // 只有“目标帧恰好落在理论位置”时才可缓存：
            // 若目标帧被 node_modules / node:internal 过滤掉，答案取决于更深的帧，
            // 而缓存键只覆盖到目标帧位置——两个不同调用点会共享该键并互相污染。
            if (fastFound.frameIndex === skip)
                this.cacheResult(key, fastFound.frame);
            return { ...fastFound.frame };
        }
        // 目标帧可能被过滤掉：用更深的限制重抓一次（此路径不缓存，避免键截断问题）
        const deepLimit = skip + 2 + MAX_EXTRA_FRAMES;
        let deepStack;
        const deepLowered = previousLimit !== undefined &&
            previousLimit > deepLimit &&
            Reflect.set(Error, 'stackTraceLimit', deepLimit);
        try {
            deepStack = new Error().stack;
        }
        catch (_b) {
            return {};
        }
        finally {
            if (deepLowered)
                Reflect.set(Error, 'stackTraceLimit', previousLimit);
        }
        if (typeof deepStack !== 'string' || !deepStack)
            return {};
        const deepFound = pickCallerFrame(deepStack.split('\n', deepLimit + 1), skip);
        if (!deepFound)
            return {};
        return { ...deepFound.frame };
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
    /** LRU 缓存写入：满时淘汰最旧项 */
    cacheResult(key, info) {
        if (this.cache.size >= this.maxCacheSize) {
            const firstKey = this.cache.keys().next().value;
            if (firstKey !== undefined)
                this.cache.delete(firstKey);
        }
        this.cache.set(key, info);
    }
}
/**
 * 53 位非加密哈希（双 32 位混合）
 * 参考：https://stackoverflow.com/a/52171480
 * @remarks 只用于把“目标帧及之前几行”压成缓存键，避免在 Map 里存整段堆栈文本。
 */
function hashLines(lines) {
    const str = lines.join('\n');
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        h1 = Math.imul(h1 ^ char, 2654435761);
        h2 = Math.imul(h2 ^ char, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

exports.CallerInfoHelper = CallerInfoHelper;
exports.parseStackFrame = parseStackFrame;
exports.pickCallerFrame = pickCallerFrame;
exports.simplifyStackPath = simplifyStackPath;
//# sourceMappingURL=caller-info.cjs.map
