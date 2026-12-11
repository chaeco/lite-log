import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import defaultLogger, { logger, Logger } from '../src/index';

/**
 * 公共出口测试
 * @remarks 其它测试文件都直接引用 src/core|utils；这里保证 package 入口本身可用，
 * 否则发布出去的包可能整体是坏的而单元测试全绿。
 */
describe('public entry', () => {
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('exposes a default logger and a named logger', () => {
    expect(defaultLogger).toBe(logger);
    expect(defaultLogger).toBeInstanceOf(Logger);
  });

  it('defaults to info level', () => {
    expect(logger.getLevel()).toBe('info');
    expect(logger.isLevelEnabled('info')).toBe(true);
    expect(logger.isLevelEnabled('debug')).toBe(false);
  });

  it('logs with the app namespace', () => {
    logger.info('hello from the entry point');
    const output = String(logSpy.mock.calls[0][0]);
    expect(output).toContain('[app]');
    expect(output).toContain('hello from the entry point');
  });

  it('creates standalone loggers with the same class', () => {
    const log = new Logger({ name: 'payment' });
    log.info('charged');
    expect(String(logSpy.mock.calls[0][0])).toContain('[payment]');
  });
});
