import { setTimeout } from 'node:timers';
import { describe, expect, it, vi } from 'vitest';
import { Logger, type LogEntry } from '../src/index';

const entry: LogEntry = { level: 'info', message: 'test', timestamp: '2026-01-01T00:00:00Z' };
describe('格式继承与异步出口', () => {
  it('清除本层 formatter 后继续继承父链的当前值', () => {
    const parent = new Logger({ format: { formatter: () => 'parent' } });
    const child = parent.child('child', { format: { formatter: () => 'child' } });
    const grandchild = child.child('grandchild');
    expect(grandchild.formatEntry(entry)).toBe('child');
    child.configureFormat({ formatter: undefined });
    expect(grandchild.formatEntry(entry)).toBe('parent');
    parent.configureFormat({ formatter: () => 'new parent' });
    expect(grandchild.formatEntry(entry)).toBe('new parent');
    parent.configureFormat({ formatter: undefined });
    expect(grandchild.formatEntry(entry)).toContain('test');
  });
  it('同步派发全部 sink，异步拒绝单独上报', async () => {
    const onError = vi.fn(),
      delivered: string[] = [];
    const root = new Logger({ console: { enabled: false }, errorHandling: { onError } });
    const fail = Promise.reject(new Error('cannot write'));
    void fail.catch(() => undefined);
    root.addSink(() => {
      delivered.push('parent');
      return fail;
    });
    const child = root.child('child', {
      sinks: [
        () => {
          delivered.push('child');
        },
      ],
    });
    child.info('test');
    expect(delivered).toEqual(['parent', 'child']);
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    expect(onError).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ message: 'cannot write' }),
      'sink'
    );
  });
});

it('观察跨实现 thenable；忽略只有 catch 的对象，不重复读取 then', async () => {
  const seen: string[] = [];
  const onError = vi.fn((err: Error) => {
    seen.push(err.message);
    return Promise.reject('handler failed');
  });
  const root = new Logger({ console: { enabled: false }, errorHandling: { onError } });
  const catchOnly = vi.fn(),
    thenGetter = vi.fn(
      () => (_resolve: unknown, reject: (reason: string) => void) => reject('thenable')
    );
  root.addSink(() => ({ catch: catchOnly }));
  root.addSink(() => Object.defineProperty({}, 'then', { get: thenGetter }));
  root.addSink(() =>
    Object.defineProperty({}, 'then', {
      get() {
        throw Error('getter');
      },
    })
  );
  root.addSink(() => 123);
  root.info('test');
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  expect(seen.sort()).toEqual(['getter', 'thenable']);
  expect(thenGetter).toHaveBeenCalledTimes(1);
  expect(catchOnly).not.toHaveBeenCalled();
});
