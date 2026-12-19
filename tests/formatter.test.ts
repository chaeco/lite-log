import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LogEntry } from '../src/core/types';
import {
  FormatterSettings,
  formatConsoleMessage,
  formatMessage,
  safeStringify,
} from '../src/utils/formatter';

// 固定时区，避免测试结果依赖 CI / 开发机的本地时区
const originalTz = process.env.TZ;
beforeAll(() => {
  process.env.TZ = 'Asia/Shanghai';
});
afterAll(() => {
  process.env.TZ = originalTz;
});

const BASE: FormatterSettings = {
  colors: true,
  timestamp: true,
  timestampFormat: 'time',
  timeZone: 'local',
  includeStack: true,
  includeName: true,
};

function entry(overrides: Partial<LogEntry> = {}): LogEntry {
  return {
    level: 'info',
    message: 'hello',
    timestamp: '2024-01-02T03:04:05.678Z',
    name: 'app',
    file: 'src/app.ts',
    line: 42,
    ...overrides,
  };
}

function colorParts(parts: unknown[]): { format: string; styles: string[]; rest: unknown[] } {
  const format = String(parts[0]);
  const styleCount = (format.match(/%c/g) ?? []).length;
  return {
    format,
    styles: parts.slice(1, 1 + styleCount) as string[],
    rest: parts.slice(1 + styleCount),
  };
}

describe('formatTimestamp', () => {
  it('uses local time by default (not UTC)', () => {
    // 03:04 UTC -> 11:04 in Asia/Shanghai
    expect(formatMessage(entry(), { ...BASE, timeZone: 'local' })).toContain('[11:04:05.678]');
  });

  it('honours timeZone: utc', () => {
    expect(formatMessage(entry(), { ...BASE, timeZone: 'utc' })).toContain('[03:04:05.678]');
  });

  it('supports datetime format', () => {
    const plain = formatMessage(entry(), {
      ...BASE,
      timestampFormat: 'datetime',
      timeZone: 'utc',
    });
    expect(plain).toContain('[2024-01-02 03:04:05.678]');
  });

  it('returns the raw ISO string for timestampFormat: iso', () => {
    const plain = formatMessage(entry(), { ...BASE, timestampFormat: 'iso' });
    expect(plain).toContain('[2024-01-02T03:04:05.678Z]');
  });

  it('degrades gracefully on an invalid timestamp', () => {
    const plain = formatMessage(entry({ timestamp: 'not-a-date' }), BASE);
    expect(plain).toContain('[not-a-date]');
  });
});

describe('formatMessage (plain text)', () => {
  it('renders timestamp, name, level, location and message', () => {
    const text = formatMessage(entry(), BASE);
    expect(text).toMatch(/\[11:04:05\.678] \[app] INFO {2}\(src\/app\.ts:42\) hello$/);
  });

  it('omits name / location when disabled', () => {
    const text = formatMessage(entry(), { ...BASE, includeName: false, includeStack: false });
    expect(text).not.toContain('[app]');
    expect(text).not.toContain('src/app.ts');
  });

  it('omits the timestamp when disabled', () => {
    expect(formatMessage(entry(), { ...BASE, timestamp: false })).toMatch(/^\[app] INFO/);
  });

  it('serialises every data item', () => {
    const text = formatMessage(
      entry({ data: [{ a: 1 }, new Error('boom'), undefined, 42n] }),
      BASE
    );
    expect(text).toContain('{"a":1}');
    expect(text).toContain('[Error: boom]');
    expect(text).toContain('undefined');
    expect(text).toContain('42n');
  });

  it('does not interpret % in messages (no console formatting here)', () => {
    expect(formatMessage(entry({ message: 'value %s 100%' }), BASE)).toContain('value %s 100%');
  });
});

describe('formatConsoleMessage (color mode)', () => {
  it('keeps message and data outside the format string', () => {
    const payload = { userId: 1 };
    const parts = formatConsoleMessage(entry({ message: 'hello %s 100%', data: [payload] }), BASE);
    const { format, styles, rest } = colorParts(parts);

    // 每个 %c 都有对应样式，消息里的 % 不会多出一个占位符
    expect((format.match(/%c/g) ?? []).length).toBe(styles.length);
    expect(rest[0]).toBe('hello %s 100%');
    expect(rest[1]).toBe(payload);
  });

  it('routes data as separate console arguments so objects keep their identity', () => {
    const err = new Error('boom');
    const parts = formatConsoleMessage(entry({ level: 'error', data: [err] }), BASE);
    expect(parts[parts.length - 1]).toBe(err);
  });

  it('does not append a message placeholder for empty messages', () => {
    const parts = formatConsoleMessage(entry({ message: '', data: [{ a: 1 }] }), BASE);
    const { rest } = colorParts(parts);
    expect(rest).toEqual([{ a: 1 }]);
  });

  it('escapes % in library-generated segments (name, file)', () => {
    const parts = formatConsoleMessage(entry({ name: '100%app', file: 'src/50%/app.ts' }), BASE);
    const { format } = colorParts(parts);
    expect(format).toContain('100%%app');
    expect(format).toContain('src/50%%/app.ts');
  });

  it('includes no %c when colors are disabled', () => {
    const parts = formatConsoleMessage(entry(), { ...BASE, colors: false });
    expect(parts).toHaveLength(1);
    expect(String(parts[0])).not.toContain('%c');
  });

  it('renders the caller location without a line number', () => {
    const parts = formatConsoleMessage(entry({ line: undefined }), BASE);
    expect(colorParts(parts).format).toContain('(src/app.ts)');
  });
});

describe('formatConsoleMessage (no color mode)', () => {
  it('returns a single plain string', () => {
    const parts = formatConsoleMessage(entry(), { ...BASE, colors: false });
    expect(parts).toHaveLength(1);
    expect(parts[0]).toMatch(/INFO {2}\(src\/app\.ts:42\) hello/);
  });

  it('omits the timestamp when disabled', () => {
    const parts = formatConsoleMessage(entry(), { ...BASE, colors: false, timestamp: false });
    expect(String(parts[0])).not.toContain('11:04');
  });
});

describe('safeStringify', () => {
  it('handles primitives', () => {
    expect(safeStringify(undefined)).toBe('undefined');
    expect(safeStringify(null)).toBe('null');
    expect(safeStringify('x')).toBe('x');
    expect(safeStringify(1)).toBe('1');
    expect(safeStringify(false)).toBe('false');
  });

  it('handles Error without enumerable properties', () => {
    expect(safeStringify(new TypeError('bad'))).toBe('[TypeError: bad]');
  });

  it('serialises plain objects', () => {
    expect(safeStringify({ a: 1, b: [2] })).toBe('{"a":1,"b":[2]}');
  });

  it('only marks ancestor references as circular when BigInt triggers the fallback', () => {
    const shared = { id: 42n };
    const root: Record<string, unknown> = { a: shared, b: [shared] };
    root.self = root;
    expect(JSON.parse(safeStringify(root))).toEqual({
      a: { id: '42n' },
      b: [{ id: '42n' }],
      self: '[Circular]',
    });
  });

  it('handles circular references without throwing', () => {
    const circular: Record<string, unknown> = { a: 1 };
    circular.self = circular;
    expect(safeStringify(circular)).toBe('{"a":1,"self":"[Circular]"}');
  });

  it('handles BigInt', () => {
    expect(safeStringify({ big: 10n })).toBe('{"big":"10n"}');
  });

  it('falls back to a string when serialisation throws', () => {
    const hostile = {
      get boom(): never {
        throw new Error('nope');
      },
    };
    expect(safeStringify(hostile)).toBe('[object Object]');
  });
});
