import { describe, expect, it, vi } from 'vitest';
import {
  CallerInfoHelper,
  parseStackFrame,
  pickCallerFrame,
  simplifyStackPath,
} from '../src/utils/caller-info';

describe('simplifyStackPath', () => {
  it('keeps plain file system paths untouched', () => {
    expect(simplifyStackPath('/home/user/project/src/app.ts')).toBe(
      '/home/user/project/src/app.ts'
    );
  });

  it('keeps Windows paths untouched (no bogus URL parsing)', () => {
    // `new URL('C:\\dir')` 不会抛错，而是解析成 c: 协议并把反斜杠当转义符
    expect(simplifyStackPath('C:\\Users\\a\\project\\src\\app.ts')).toBe(
      'C:\\Users\\a\\project\\src\\app.ts'
    );
  });

  it('turns file:// URLs back into file system paths', () => {
    expect(simplifyStackPath('file:///home/user/app.ts')).toBe('/home/user/app.ts');
    expect(simplifyStackPath('file:///C:/Users/a/app.ts')).toBe('C:/Users/a/app.ts');
  });

  it('decodes percent-encoded file paths', () => {
    expect(simplifyStackPath('file:///C:/my%20project/app.ts')).toBe('C:/my project/app.ts');
  });

  it('keeps only the path of http(s) URLs', () => {
    expect(simplifyStackPath('http://localhost:5173/src/App.tsx?t=1')).toBe('/src/App.tsx?t=1');
    expect(simplifyStackPath('https://cdn.example.com/dist/app.js')).toBe('/dist/app.js');
  });

  it('handles bundler schemes', () => {
    expect(simplifyStackPath('webpack:///./src/index.ts')).toContain('src/index.ts');
  });

  it('falls back to the raw string for malformed URLs', () => {
    expect(simplifyStackPath('http://[')).toBe('http://[');
  });
});

describe('parseStackFrame', () => {
  it('parses V8 named frames', () => {
    expect(
      parseStackFrame('at Object.<anonymous> (http://localhost:3000/src/app.tsx:10:5)')
    ).toEqual({
      file: '/src/app.tsx',
      line: 10,
    });
  });

  it('parses V8 anonymous frames', () => {
    expect(parseStackFrame('at file:///C:/Users/a/file.ts:1:1')).toEqual({
      file: 'C:/Users/a/file.ts',
      line: 1,
    });
  });

  it('parses V8 anonymous frames with async', () => {
    expect(parseStackFrame('at async load (file:///home/a/load.ts:3:2)')).toEqual({
      file: '/home/a/load.ts',
      line: 3,
    });
  });

  it('parses Firefox / Safari frames', () => {
    expect(parseStackFrame('foo@http://localhost/src/app.js:12:4')).toEqual({
      file: '/src/app.js',
      line: 12,
    });
  });

  it('keeps Windows drive letters inside stack frames', () => {
    expect(parseStackFrame('at Object.<anonymous> (C:\\Users\\a\\file.js:7:3)')).toEqual({
      file: 'C:\\Users\\a\\file.js',
      line: 7,
    });
  });

  it('returns null for frames without a position', () => {
    expect(parseStackFrame('at <anonymous>')).toBeNull();
    expect(parseStackFrame('at native')).toBeNull();
  });
});

describe('pickCallerFrame', () => {
  const frame = (fn: string, file: string, line: number) => `    at ${fn} (${file}:${line}:1)`;

  it('returns the frame at the requested position', () => {
    const stack = [
      'Error',
      frame('CallerInfoHelper.getCallerInfo', 'src/utils/caller-info.ts', 1),
      frame('Logger.log', 'src/core/logger.ts', 2),
      frame('Logger.info', 'src/core/logger.ts', 3),
      frame('handler', 'src/app.ts', 10),
    ];

    expect(pickCallerFrame(stack, 3)).toEqual({
      frame: { file: 'src/app.ts', line: 10 },
      frameIndex: 3,
    });
  });

  it('reports the real frameIndex when an ignored frame is skipped', () => {
    // 典型场景：日志被 node_modules 里的拦截器包了一层
    const stack = [
      'Error',
      frame('CallerInfoHelper.getCallerInfo', 'src/utils/caller-info.ts', 1),
      frame('Logger.log', 'src/core/logger.ts', 2),
      frame('Logger.info', 'src/core/logger.ts', 3),
      frame('interceptor', 'node_modules/some-lib/index.js', 4),
      frame('placeA', 'src/a.ts', 5),
    ];

    const picked = pickCallerFrame(stack, 3);
    expect(picked?.frame).toEqual({ file: 'src/a.ts', line: 5 });
    // 关键：4 !== 3，说明结果不由“前 5 行”唯一决定，不能缓存
    expect(picked?.frameIndex).toBe(4);
  });

  it('keeps user frames with native in the filename', () => {
    const lines = [frame('tap', 'src/native-bridge.ts', 8), frame('wrapper', 'src/wrap.ts', 1)];
    expect(pickCallerFrame(lines, 0)?.frame).toEqual({ file: 'src/native-bridge.ts', line: 8 });
  });

  it('keeps Firefox frames with an Error prefix and a scoped URL', () => {
    const lines = ['ErrorBoundary@https://example.test/src/@app/view.js:12:2'];
    expect(pickCallerFrame(lines, 0)?.frame).toEqual({ file: '/src/@app/view.js', line: 12 });
  });

  it('returns null when the stack is shorter than requested', () => {
    const stack = ['Error', frame('CallerInfoHelper.getCallerInfo', 'src/x.ts', 1)];
    expect(pickCallerFrame(stack, 3)).toBeNull();
  });
});

describe('CallerInfoHelper.getCallerInfo()', () => {
  it('does not overwrite a read-only stack limit', () => {
    const original = globalThis.Error;
    class FrozenLimit extends original {}
    Object.defineProperty(FrozenLimit, 'stackTraceLimit', { value: 50, writable: false });
    try {
      vi.stubGlobal('Error', FrozenLimit);
      new CallerInfoHelper().getCallerInfo();
    } finally {
      vi.unstubAllGlobals();
    }
    expect(FrozenLimit.stackTraceLimit).toBe(50);
  });

  it('ignores structured stacks supplied by host instrumentation', () => {
    const original = globalThis.Error;
    try {
      vi.stubGlobal(
        'Error',
        class extends original {
          constructor() {
            super();
            Object.defineProperty(this, 'stack', { value: [] });
          }
        }
      );
      const caller = new CallerInfoHelper().getCallerInfo();
      expect(caller).toEqual({});
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('returns the calling file and line', () => {
    const result = new CallerInfoHelper().getCallerInfo();
    expect(result.file).toContain('caller-info.test.ts');
    expect(result.line).toBeGreaterThan(0);
  });

  it('follows the call chain for explicit skipFrames', () => {
    const helper = new CallerInfoHelper();

    function level0(): { file?: string; line?: number } {
      return helper.getCallerInfo(1);
    }
    function level1(): { file?: string; line?: number } {
      return helper.getCallerInfo(2);
    }

    const inner = level0();
    const outer = level1();

    expect(inner.file).toContain('caller-info.test.ts');
    expect(outer.file).toContain('caller-info.test.ts');
    // 1 = level0 函数体里的调用行，2 = level1 的调用点（测试函数体，更靠下）
    expect(inner.line).toBeLessThan(outer.line!);
  });

  it('returns {} when the stack has fewer frames than requested', () => {
    expect(new CallerInfoHelper().getCallerInfo(999)).toEqual({});
  });

  it('returns a copy, so callers cannot poison the cache', () => {
    const helper = new CallerInfoHelper();
    function sameSite(): { file?: string; line?: number } {
      return helper.getCallerInfo(1);
    }

    const first = sameSite();
    first.file = 'hacked';
    expect(sameSite().file).toContain('caller-info.test.ts');
  });

  it('restores Error.stackTraceLimit after capturing', () => {
    const original = Error.stackTraceLimit;
    new CallerInfoHelper().getCallerInfo(1);
    expect(Error.stackTraceLimit).toBe(original);
  });

  it('never raises a smaller user-configured stackTraceLimit', () => {
    const original = Error.stackTraceLimit;
    try {
      Error.stackTraceLimit = 2;
      const helper = new CallerInfoHelper();
      expect(() => helper.getCallerInfo(1)).not.toThrow();
      expect(Error.stackTraceLimit).toBe(2);
    } finally {
      Error.stackTraceLimit = original;
    }
  });

  it('returns {} when the Error stack is unavailable', () => {
    const helper = new CallerInfoHelper();
    const original = Error;
    try {
      // @ts-expect-error replacing Error for the test
      globalThis.Error = class extends original {
        stack = undefined;
      };
      expect(helper.getCallerInfo()).toEqual({});
    } finally {
      globalThis.Error = original;
    }
  });
});

describe('CallerInfoHelper caching', () => {
  it('starts empty', () => {
    expect(new CallerInfoHelper().getCacheSize()).toBe(0);
  });

  it('reuses entries for the same call site', () => {
    const helper = new CallerInfoHelper();
    function sameSite(): { file?: string; line?: number } {
      return helper.getCallerInfo(1);
    }

    const first = sameSite();
    const sizeAfterFirst = helper.getCacheSize();
    const second = sameSite();

    expect(helper.getCacheSize()).toBe(sizeAfterFirst);
    expect(second).toEqual(first);
  });

  it('keys include skipFrames (same call site, different skip)', () => {
    const helper = new CallerInfoHelper(10);
    helper.getCallerInfo(0);
    helper.getCallerInfo(1);
    expect(helper.getCacheSize()).toBe(2);
  });

  it('evicts the oldest entry when full', () => {
    const helper = new CallerInfoHelper(1);
    helper.getCallerInfo(0);
    helper.getCallerInfo(1);
    expect(helper.getCacheSize()).toBe(1);
  });

  it('clearCache() empties the cache', () => {
    const helper = new CallerInfoHelper();
    helper.getCallerInfo();
    expect(helper.getCacheSize()).toBeGreaterThan(0);
    helper.clearCache();
    expect(helper.getCacheSize()).toBe(0);
  });

  it('guards against non-positive cache sizes', () => {
    const helper = new CallerInfoHelper(0);
    helper.getCallerInfo(0);
    helper.getCallerInfo(1);
    expect(helper.getCacheSize()).toBe(1);
  });
});
