import { afterEach, beforeEach, describe, expect, it, MockInstance, vi } from 'vitest';
import { Logger } from '../src/core/logger';
import { LogEntry } from '../src/core/types';

let logSpy: MockInstance;
let debugSpy: MockInstance;
let warnSpy: MockInstance;
let errorSpy: MockInstance;

beforeEach(() => {
  logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
  debugSpy = vi.spyOn(console, 'debug').mockImplementation(() => {});
  warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** 取最近一次调用的第一个参数（纯文本模式下的整行输出） */
function outputOf(spy: MockInstance): string {
  const calls = spy.mock.calls;
  expect(calls.length).toBeGreaterThan(0);
  return String(calls[calls.length - 1][0]);
}

function argsOf(spy: MockInstance): unknown[] {
  const calls = spy.mock.calls;
  expect(calls.length).toBeGreaterThan(0);
  return calls[calls.length - 1];
}

describe('defaults', () => {
  it('defaults level to info', () => {
    expect(new Logger().getLevel()).toBe('info');
  });

  it('accepts a level option', () => {
    expect(new Logger({ level: 'debug' }).getLevel()).toBe('debug');
  });

  it('shows timestamp and name by default', () => {
    const log = new Logger({ name: 'app', console: { timestamp: true } });
    log.info('hello');
    expect(outputOf(logSpy)).toMatch(/^\[\d{2}:\d{2}:\d{2}\.\d{3}] \[app] INFO {2}\(.*?\) hello$/);
  });

  it('disables %c colours outside a browser main thread', () => {
    const log = new Logger();
    log.info('hello');
    expect(outputOf(logSpy)).not.toContain('%c');
  });

  it('attaches caller info by default', () => {
    const log = new Logger({ console: { colors: false, timestamp: false } });
    log.info('where');
    expect(outputOf(logSpy)).toContain('logger.test.ts');
  });
});

describe('level validation', () => {
  it('ignores an invalid constructor level and warns', () => {
    const log = new Logger({ level: 'verbose' as never });
    expect(log.getLevel()).toBe('info');
    expect(outputOf(warnSpy)).toContain('Unknown log level');
  });

  it('ignores an invalid runtime level instead of silencing everything', () => {
    const log = new Logger({ level: 'info', console: { colors: false } });
    log.setLevel('trace' as never);
    expect(log.getLevel()).toBe('info');
    expect(outputOf(warnSpy)).toContain('Unknown log level');

    log.info('still visible');
    expect(logSpy).toHaveBeenCalled();
  });

  it('normalises level casing', () => {
    const log = new Logger();
    log.setLevel('SILENT' as never);
    expect(log.getLevel()).toBe('silent');
  });
});

describe('level filtering', () => {
  it('suppresses logs below the configured level', () => {
    const log = new Logger({ level: 'warn' });
    log.debug('no');
    log.info('no');
    expect(logSpy).not.toHaveBeenCalled();
    expect(debugSpy).not.toHaveBeenCalled();
  });

  it('outputs at and above the configured level', () => {
    const log = new Logger({ level: 'warn' });
    log.warn('w');
    log.error('e');
    expect(warnSpy).toHaveBeenCalledOnce();
    expect(errorSpy).toHaveBeenCalledOnce();
  });

  it('silent suppresses everything', () => {
    const log = new Logger({ level: 'silent' });
    log.debug('x');
    log.info('x');
    log.warn('x');
    log.error('x');
    expect(logSpy).not.toHaveBeenCalled();
    expect(debugSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('exposes isLevelEnabled for hot paths', () => {
    const log = new Logger({ level: 'warn' });
    expect(log.isLevelEnabled('debug')).toBe(false);
    expect(log.isLevelEnabled('warn')).toBe(true);
    expect(log.isLevelEnabled('error')).toBe(true);
    expect(log.isLevelEnabled('silent')).toBe(false);
  });

  it('routes debug() to console.debug', () => {
    const log = new Logger({ level: 'debug' });
    log.debug('trace me');
    expect(debugSpy).toHaveBeenCalledOnce();
    expect(logSpy).not.toHaveBeenCalled();
  });
});

describe('argument handling', () => {
  it('keeps extra arguments as data', () => {
    const log = new Logger({
      console: { colors: false, timestamp: false },
      format: { includeStack: false },
    });
    log.info('numbers', 1, 'x');
    expect(outputOf(logSpy)).toBe('INFO  numbers 1 x');
  });

  it('treats a non-string first argument as data', () => {
    const log = new Logger({ console: { colors: false, timestamp: false } });
    log.info({ key: 'val' });
    log.info(undefined);
    expect(outputOf(logSpy)).toContain('undefined');
    expect(String(logSpy.mock.calls[0][0])).toContain('{"key":"val"}');
  });

  it('preserves Error objects as console arguments', () => {
    const log = new Logger({ console: { colors: true } });
    const err = new Error('boom');
    log.error(err);

    const args = argsOf(errorSpy);
    expect(args[args.length - 1]).toBe(err);
    expect(args).toContain('boom');
  });

  it('keeps additional args after an Error', () => {
    const log = new Logger({ console: { colors: true } });
    const err = new Error('boom');
    const context = { requestId: 'r1' };
    log.error(err, context);

    const args = argsOf(errorSpy);
    expect(args[args.length - 2]).toBe(err);
    expect(args[args.length - 1]).toBe(context);
  });

  it('never treats % in a message as a console placeholder', () => {
    const log = new Logger({ console: { colors: true, timestamp: false } });
    const payload = { progress: 80 };
    log.info('progress 80% %s', payload);

    const args = argsOf(logSpy);
    const format = String(args[0]);
    const placeholders = (format.match(/%c/g) ?? []).length;

    // 样式数与占位符数一致，消息/数据在样式之后原样传递
    expect(args.slice(1, 1 + placeholders).every((style) => typeof style === 'string')).toBe(true);
    expect(args[1 + placeholders]).toBe('progress 80% %s');
    expect(args[2 + placeholders]).toBe(payload);
  });
});

describe('console options', () => {
  it('suppresses console output without affecting sinks', () => {
    const sink = vi.fn();
    const log = new Logger({ level: 'debug', console: { enabled: false }, sinks: [sink] });
    log.info('only sink');
    expect(logSpy).not.toHaveBeenCalled();
    expect(sink).toHaveBeenCalledOnce();
  });

  it('can toggle colours and timestamps at runtime', () => {
    const log = new Logger({ console: { colors: true, timestamp: true } });
    log.info('colored');
    expect(outputOf(logSpy)).toContain('%c');

    log.updateConfig({ console: { colors: false, timestamp: false } });
    log.info('plain');
    expect(outputOf(logSpy)).not.toContain('%c');
    expect(outputOf(logSpy)).not.toMatch(/^\[\d{2}:/);
  });
});

describe('format configuration', () => {
  it('omits stack info when includeStack is false', () => {
    const log = new Logger({ console: { colors: false, timestamp: false } });
    log.configureFormat({ includeStack: false });
    log.info('x');
    expect(outputOf(logSpy)).not.toMatch(/\.ts:\d+/);
  });

  it('omits the name when includeName is false', () => {
    const log = new Logger({ name: 'app', console: { colors: false, timestamp: false } });
    log.configureFormat({ includeName: false });
    log.info('x');
    expect(outputOf(logSpy)).not.toContain('[app]');
  });

  it('uses a custom formatter verbatim', () => {
    const log = new Logger({ format: { formatter: (entry) => `CUSTOM ${entry.message}` } });
    log.info('hi');
    expect(argsOf(logSpy)).toEqual(['CUSTOM hi']);
  });

  it('reports formatter errors and falls back to the default format', () => {
    const onError = vi.fn();
    const log = new Logger({
      console: { colors: false, timestamp: false },
      errorHandling: { onError },
      format: {
        formatter: () => {
          throw new Error('bad formatter');
        },
      },
    });

    log.info('fallback');
    expect(onError).toHaveBeenCalledOnce();
    expect(onError.mock.calls[0][1]).toBe('formatter');
    expect(outputOf(logSpy)).toContain('fallback');
  });

  it('can clear a custom formatter at runtime', () => {
    const log = new Logger({
      console: { colors: false, timestamp: false },
      format: { formatter: (entry) => `CUSTOM ${entry.message}` },
    });
    log.info('one');
    expect(argsOf(logSpy)).toEqual(['CUSTOM one']);

    log.configureFormat({ formatter: undefined });
    log.info('two');
    expect(String(argsOf(logSpy)[0])).toContain('INFO');
  });

  it('applies partial format updates without losing the rest', () => {
    const log = new Logger({
      name: 'app',
      console: { colors: false, timestamp: false },
      format: { formatter: (entry) => `CUSTOM ${entry.message}` },
    });
    log.configureFormat({ includeName: false });
    log.info('still custom');
    expect(argsOf(logSpy)).toEqual(['CUSTOM still custom']);
  });
});

describe('sinks', () => {
  it('receives structured entries', () => {
    const entries: LogEntry[] = [];
    const log = new Logger({ level: 'debug', sinks: [(entry) => entries.push(entry)] });
    log.warn('careful', { a: 1 }, 2);

    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ level: 'warn', message: 'careful' });
    expect(entries[0].name).toBeUndefined();
    expect(entries[0].data).toEqual([{ a: 1 }, 2]);
    expect(typeof entries[0].timestamp).toBe('string');
    expect(entries[0].file).toContain('logger.test.ts');
  });

  it('can be removed', () => {
    const sink = vi.fn();
    const log = new Logger();
    const remove = log.addSink(sink);
    log.info('one');
    remove();
    log.info('two');
    expect(sink).toHaveBeenCalledOnce();
  });

  it('unregisters only the subscription returned by addSink, even with the same callback', () => {
    const calls: string[] = [];
    const shared = () => {
      calls.push('shared');
    };
    const log = new Logger({ sinks: [shared, () => calls.push('middle')] });
    const stop = log.addSink(shared);
    stop();
    log.info('once');
    stop();
    log.info('twice');
    expect(calls).toEqual(['shared', 'middle', 'shared', 'middle']);
  });

  it('takes one root-to-child snapshot before dispatching to sinks', () => {
    const calls: string[] = [];
    const parent = new Logger();
    const child = parent.child('checkout');
    const removeChild = child.addSink(() => calls.push('original'));
    const removeFirst = parent.addSink(() => {
      calls.push('first');
      removeFirst();
      removeChild();
      child.addSink(() => calls.push('replacement'));
    });
    parent.addSink(() => calls.push('second'));
    child.info('before');
    child.info('after');
    expect(calls).toEqual(['first', 'second', 'original', 'second', 'replacement']);
  });

  it('continues after a sink throws a value without a string representation', () => {
    const onError = vi.fn();
    const next = vi.fn();
    const log = new Logger({ errorHandling: { onError } });
    log.addSink(() => {
      throw Object.create(null);
    });
    log.addSink(next);
    log.warn('still delivered');
    expect(next).toHaveBeenCalledOnce();
    expect(onError).toHaveBeenCalledWith(expect.any(Error), 'sink');
  });

  it('keeps sinks independent of a throwing host console', () => {
    const sink = vi.fn();
    logSpy.mockImplementationOnce(() => {
      throw new Error('console offline');
    });
    new Logger({ sinks: [sink] }).info('saved');
    expect(sink).toHaveBeenCalledWith(expect.objectContaining({ message: 'saved' }));
  });

  it('isolates throwing sinks', () => {
    const onError = vi.fn();
    const healthy = vi.fn();
    const log = new Logger({
      errorHandling: { onError },
      sinks: [
        () => {
          throw new Error('sink down');
        },
        healthy,
      ],
    });

    log.info('x');
    expect(onError).toHaveBeenCalledOnce();
    expect(onError.mock.calls[0][1]).toBe('sink');
    expect(healthy).toHaveBeenCalledOnce();
  });

  it('delivers child logs to parent sinks', () => {
    const parentSink = vi.fn();
    const childSink = vi.fn();
    const parent = new Logger({ sinks: [parentSink] });
    const child = parent.child('db', { sinks: [childSink] });

    parent.info('from parent');
    child.info('from child');

    expect(parentSink).toHaveBeenCalledTimes(2);
    expect(childSink).toHaveBeenCalledOnce();
    expect(childSink.mock.calls[0][0].message).toBe('from child');
  });

  it('formats entries as plain text for sinks that need a string', () => {
    const log = new Logger({ console: { colors: true, timestamp: false } });
    const text = log.formatEntry({
      level: 'info',
      message: 'hello',
      timestamp: new Date().toISOString(),
    });
    expect(text).toBe('INFO  hello');
  });
});

describe('child()', () => {
  it('prefixes the parent name', () => {
    const parent = new Logger({ name: 'app', console: { colors: false, timestamp: false } });
    parent.child('http').info('test');
    expect(outputOf(logSpy)).toContain('[app:http]');
  });

  it('uses the child name alone when the parent is unnamed', () => {
    const parent = new Logger({ console: { colors: false, timestamp: false } });
    parent.child('svc').info('test');
    expect(outputOf(logSpy)).toContain('[svc]');
  });

  it('inherits level changes made after creation', () => {
    const parent = new Logger({ level: 'info' });
    const child = parent.child('c');

    parent.setLevel('debug');
    expect(child.getLevel()).toBe('debug');
    expect(child.isLevelEnabled('debug')).toBe(true);
  });

  it('keeps an explicit child level independent from the parent', () => {
    const parent = new Logger({ level: 'info' });
    const child = parent.child('c', { level: 'error' });

    parent.setLevel('debug');
    expect(child.getLevel()).toBe('error');
    expect(parent.getLevel()).toBe('debug');
  });

  it('keeps inheriting after an unchanged setLevel but honors a creation override', () => {
    const parent = new Logger();
    const child = parent.child('following');
    const pinned = parent.child('pinned', { level: 'info' });
    child.setLevel('info');
    parent.setLevel('warn');
    expect(child.getLevel()).toBe('warn');
    expect(pinned.getLevel()).toBe('info');
  });

  it('inherits console changes made after creation', () => {
    const parent = new Logger();
    const child = parent.child('c');
    child.info('before');
    expect(logSpy).toHaveBeenCalledOnce();

    parent.updateConfig({ console: { enabled: false } });
    child.info('after');
    expect(logSpy).toHaveBeenCalledOnce();
  });

  it('inherits format changes made after creation', () => {
    const parent = new Logger({ name: 'app', console: { colors: false, timestamp: false } });
    const child = parent.child('c');

    parent.configureFormat({ includeName: false });
    child.info('x');
    expect(outputOf(logSpy)).not.toContain('[app:c]');
  });

  it('inherits error handling from the parent', () => {
    const onError = vi.fn();
    const parent = new Logger({ errorHandling: { onError } });
    const child = parent.child('c');

    child.on('levelChange', () => {
      throw new Error('handler failed');
    });
    child.setLevel('warn');

    expect(onError).toHaveBeenCalled();
    expect(onError.mock.calls[0][1]).toBe('eventHandler');
  });

  it('allows the child to override error handling', () => {
    const parentOnError = vi.fn();
    const childOnError = vi.fn();
    const parent = new Logger({ errorHandling: { onError: parentOnError } });
    const child = parent.child('c', { errorHandling: { onError: childOnError } });

    child.on('levelChange', () => {
      throw new Error('handler failed');
    });
    child.setLevel('warn');

    expect(parentOnError).not.toHaveBeenCalled();
    expect(childOnError).toHaveBeenCalledOnce();
  });

  it('chains names for nested children', () => {
    const root = new Logger({ name: 'app', console: { colors: false, timestamp: false } });
    root.child('db').child('query').info('nested');
    expect(outputOf(logSpy)).toContain('[app:db:query]');
  });
});

describe('events', () => {
  it('emits levelChange with old and new level', () => {
    const log = new Logger();
    const handler = vi.fn();
    log.on('levelChange', handler);
    log.setLevel('warn');

    expect(handler).toHaveBeenCalledOnce();
    expect(handler.mock.calls[0][0]).toMatchObject({
      type: 'levelChange',
      data: { oldLevel: 'info', newLevel: 'warn' },
    });
  });

  it('does not emit when the effective level is unchanged', () => {
    const log = new Logger();
    const handler = vi.fn();
    log.on('levelChange', handler);
    log.setLevel('info');
    expect(handler).not.toHaveBeenCalled();
  });

  it('ignores duplicate registrations', () => {
    const log = new Logger();
    const handler = vi.fn();
    log.on('levelChange', handler);
    log.on('levelChange', handler);
    log.setLevel('warn');
    expect(handler).toHaveBeenCalledOnce();
  });

  it('off() removes every registration of the handler', () => {
    const log = new Logger();
    const handler = vi.fn();
    log.on('levelChange', handler);
    log.on('levelChange', handler);
    log.off('levelChange', handler);
    log.setLevel('error');
    expect(handler).not.toHaveBeenCalled();
  });

  it('is a no-op to remove an unknown handler', () => {
    expect(() => new Logger().off('levelChange', vi.fn())).not.toThrow();
  });

  it('continues notifying handlers after one throws', () => {
    const onError = vi.fn();
    const healthy = vi.fn();
    const log = new Logger({ errorHandling: { onError } });
    log.on('levelChange', () => {
      throw new Error('x');
    });
    log.on('levelChange', healthy);
    log.setLevel('warn');

    expect(onError).toHaveBeenCalledOnce();
    expect(healthy).toHaveBeenCalledOnce();
  });
});

describe('updateConfig()', () => {
  it('updates level and format together', () => {
    const log = new Logger({ console: { colors: false, timestamp: false } });
    log.updateConfig({ level: 'error', format: { includeName: false } });

    expect(log.getLevel()).toBe('error');
    log.warn('hidden');
    expect(logSpy).not.toHaveBeenCalled();
  });

  it('adds sinks', () => {
    const sink = vi.fn();
    const log = new Logger();
    log.updateConfig({ sinks: [sink] });
    log.info('x');
    expect(sink).toHaveBeenCalledOnce();
  });

  it('ignores an unknown name change', () => {
    const log = new Logger({ name: 'app' });
    log.updateConfig({ name: 'other' });
    expect(() => log.info('x')).not.toThrow();
  });
});

describe('caller attribution', () => {
  /** 当前行号（用于和日志输出的行号对比） */
  function callerLine(): number {
    const lines = new Error().stack?.split('\n') ?? [];
    const match = (lines[2] ?? '').match(/:(\d+):\d+\)?$/);
    return match ? Number(match[1]) : -1;
  }

  /** 上报的行号 */
  function reportedLine(spy: MockInstance): number {
    const match = outputOf(spy).match(/:(\d+)\)/);
    return match ? Number(match[1]) : -1;
  }

  it('does not confuse user functions named like logger internals', () => {
    const log = new Logger({ console: { colors: false, timestamp: false } });

    function error() {
      const expected = callerLine() + 1;
      log.info('from a function named error');
      return expected;
    }

    const expected = error();
    expect(reportedLine(logSpy)).toBe(expected);
  });

  it('reports the direct call site inside a wrapper', () => {
    const log = new Logger({ console: { colors: false, timestamp: false } });

    function wrapper() {
      const expected = callerLine() + 1;
      log.warn('wrapped');
      return expected;
    }

    function callWrapper() {
      return wrapper();
    }

    const expected = callWrapper();
    expect(reportedLine(warnSpy)).toBe(expected);
  });
});
