# lite-log

[![install via GitHub](https://img.shields.io/badge/install-github-4f46e5?logo=github)](https://github.com/chaeco/lite-log)
[![CI](https://github.com/chaeco/lite-log/actions/workflows/ci.yml/badge.svg)](https://github.com/chaeco/lite-log/actions/workflows/ci.yml)
[![npm bundle size](https://img.shields.io/bundlephobia/minzip/@chaeco/lite-log?color=06b6d4&label=minzipped)](https://bundlephobia.com/package/@chaeco/lite-log)
[![license](https://img.shields.io/github/license/chaeco/lite-log?color=10b981)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![zero deps](https://img.shields.io/badge/dependencies-zero-f59e0b)](./package.json)

A lightweight frontend logging library written in TypeScript with zero runtime dependencies.  
Derived from [@chaeco/logger](https://github.com/chaeco/logger) with the filesystem layer stripped out for pure browser use.

[中文](./README.zh-CN.md) | [Architecture](./ARCHITECTURE.md)

## Features

- **Log levels**: `debug` / `info` / `warn` / `error` / `silent` — adjustable at runtime
- **Browser colour output**: native `%c` CSS syntax — automatically falls back to plain text outside a browser main thread (Node, Workers, SSR)
- **Caller location tracking**: deterministic frame skipping (no method-name guessing), bounded parsing and a V8 `stackTraceLimit` fast path
- **Child loggers**: `logger.child('name')` creates a namespaced child that **inherits live** — changing the parent level or console config affects the whole tree
- **Event hooks**: `on` / `off` listeners for internal events such as `levelChange`
- **Sinks**: `addSink()` receives structured `LogEntry` objects for shipping, buffering or redaction — independent of the console
- **Custom formatter**: `format.formatter` receives a full `LogEntry`; clear it at runtime with `formatter: undefined`
- **Local timestamps by default**: `timeZone: 'local'`, with `'utc'` available for machine-readable logs
- **Multiple build outputs**: ESM / CJS / UMD (minified) with bundled `.d.ts` + `.d.cts` declarations — zero runtime dependencies

## Installation

```bash
npm install @chaeco/lite-log
```

CDN / script tag (UMD build, global `LiteLog`):

```html
<script src="https://unpkg.com/@chaeco/lite-log/dist/index.umd.js"></script>
<script>
  LiteLog.logger.info('hello');
</script>
```

## Quick Start

```ts
import logger from '@chaeco/lite-log';

logger.info('App started');
logger.debug('Fetched user', { userId: 123 });
logger.warn('Slow response detected');
logger.error('Request failed', new Error('timeout'));

// Pass an Error directly — message is extracted automatically, stack is preserved
logger.error(new Error('unexpected state'));
```

Output (browser, colour mode):

```
[11:04:05.678] [app] INFO  (src/App.tsx:12) App started
```

## Create a Standalone Logger

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({
  name: 'payment',
  level: 'debug',
  console: { colors: true, timestamp: true },
});

log.info('Payment request', { amount: 100 });
```

## Child Logger

Children **do not copy** the parent config — they resolve it at call time, so later changes on the parent apply to the whole tree:

```ts
const log = new Logger({ name: 'app', level: 'info' });
const httpLog = log.child('http');

log.setLevel('debug'); // httpLog is now debug too
log.updateConfig({ console: { enabled: false } }); // silences httpLog as well

// Explicit overrides are pinned to that child and survive parent changes
const verbose = log.child('verbose', { level: 'debug' });
const silentChild = log.child('silent', { console: { enabled: false } });
```

Prefixes chain: `app:http:request`.

## Hot Paths

```ts
if (log.isLevelEnabled('debug')) {
  log.debug('expensive payload', buildPayload());
}
```

Disabled levels cost ~0.1 µs: the arguments are never touched.

## Sinks

Sinks are the way to get logs out of the library (HTTP batching, ring buffer, PII scrubbing…). They receive the same structured entry regardless of whether the console is enabled:

```ts
const remove = log.addSink((entry) => {
  transport.enqueue({ ...entry, data: scrub(entry.data) });
});

// entry.data is always an array of the extra arguments
log.info('charged', { orderId }); // data: [{ orderId }]

remove(); // unregister
```

All sinks receive the same `entry` object — clone it before mutating if sinks are owned by different modules.

A throwing sink is reported through `errorHandling.onError` (context `'sink'`) and never blocks the other sinks. Parent sinks receive child logs.

## Custom Formatter

```ts
import { Logger, LogEntry } from '@chaeco/lite-log';

const log = new Logger({
  name: 'app',
  format: {
    formatter: (entry: LogEntry) =>
      `[${entry.level.toUpperCase()}] ${entry.name} — ${entry.message}`,
  },
});

// Back to the built-in format at runtime
log.configureFormat({ formatter: undefined });
```

When `format.formatter` is provided it **replaces the console output**. If it throws, the error is reported via `onError` (`context: 'formatter'`) and the default format is used so the log is not lost.

## Event Listeners

```ts
const handler = (event) => {
  console.log('Level changed', event.data);
};

log.on('levelChange', handler);
log.setLevel('warn');

// Removes every registration of this handler
log.off('levelChange', handler);
```

## Runtime Config Updates

```ts
log.updateConfig({
  level: 'error',
  console: { colors: false },
});

log.configureFormat({
  timestampFormat: 'datetime',
  timeZone: 'utc',
  includeStack: false,
});

log.configureErrorHandling({ onError: (error, context) => report(error, context) });
```

## LogEntry Interface

```ts
interface LogEntry {
  level: LogMethod; // 'debug' | 'info' | 'warn' | 'error'
  message: string; // Log message string
  timestamp: string; // ISO 8601 timestamp (UTC — formatting is timezone-aware)
  name?: string; // Logger name
  file?: string; // Caller file path (URL pathname in browsers)
  line?: number; // Caller line number
  data?: unknown[]; // Extra arguments — see below
}
```

`data` is always the array of arguments that followed the message (or the whole
argument list when the first argument is not a string):

| Call                    | `data`       |
| ----------------------- | ------------ |
| `log.info('msg')`       | `undefined`  |
| `log.info('msg', a, b)` | `[a, b]`     |
| `log.error(err)`        | `[err]`      |
| `log.error(err, ctx)`   | `[err, ctx]` |
| `log.info({ a: 1 })`    | `[{ a: 1 }]` |

## LoggerOptions Reference

| Option                   | Type                                      | Default         | Description                                                                                     |
| ------------------------ | ----------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------- |
| `name`                   | `string`                                  | —               | Logger name shown in output (construction only)                                                 |
| `level`                  | `LogLevel`                                | `'info'`        | Minimum log level (invalid values warn and keep the current level)                              |
| `console.enabled`        | `boolean`                                 | `true`          | Whether to write to the console                                                                 |
| `console.colors`         | `boolean`                                 | browser: `true` | Enable `%c` CSS colour output; Node/Worker default is `false`                                   |
| `console.timestamp`      | `boolean`                                 | `true`          | Show timestamp prefix                                                                           |
| `format.timestampFormat` | `'iso' \| 'time' \| 'datetime'`           | `'time'`        | Timestamp format (`'time'` → `HH:mm:ss.mmm`)                                                    |
| `format.timeZone`        | `'local' \| 'utc'`                        | `'local'`       | Timezone for `time` / `datetime`; `'iso'` is always UTC                                         |
| `format.formatter`       | `(entry: LogEntry) => string`             | —               | Custom format function; replaces default output (`undefined` clears it)                         |
| `format.includeStack`    | `boolean`                                 | `true`          | Append caller file and line number (caller info is only computed when true)                     |
| `format.includeName`     | `boolean`                                 | `true`          | Append logger name                                                                              |
| `format.enabled`         | `boolean`                                 | —               | **Deprecated** — providing `formatter` is sufficient                                            |
| `sinks`                  | `LogSink[]`                               | —               | Structured log outlets, independent of the console                                              |
| `errorHandling.onError`  | `(error: Error, context: string) => void` | —               | Internal errors: `formatter`, `eventHandler` or `sink` throws; `undefined` disables inheritance |

## Logger API

| Method                   | Signature                                                                                   | Description                                        |
| ------------------------ | ------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `debug`                  | `(...args: unknown[]) => void`                                                              | Log at debug level (`console.debug`)               |
| `info`                   | `(...args: unknown[]) => void`                                                              | Log at info level                                  |
| `warn`                   | `(...args: unknown[]) => void`                                                              | Log at warn level                                  |
| `error`                  | `(...args: unknown[]) => void`                                                              | Log at error level                                 |
| `isLevelEnabled`         | `(level: LogLevel) => boolean`                                                              | Cheap hot-path guard                               |
| `setLevel`               | `(level: LogLevel) => void`                                                                 | Change the active log level                        |
| `getLevel`               | `() => LogLevel`                                                                            | Return the effective level                         |
| `child`                  | `(name: string, options?: { level?, format?, errorHandling?, console?, sinks? }) => Logger` | Create a namespaced child logger (live-inheriting) |
| `on` / `off`             | `(type, handler) => void`                                                                   | Register / remove event listeners                  |
| `addSink`                | `(sink: LogSink) => () => void`                                                             | Register a log outlet                              |
| `formatEntry`            | `(entry: LogEntry) => string`                                                               | Render an entry as plain text                      |
| `updateConfig`           | `(options: LoggerOptions) => void`                                                          | Partial update of any config option                |
| `configureFormat`        | `(options: Partial<FormatOptions>) => void`                                                 | Update format options only                         |
| `configureErrorHandling` | `(options: ErrorHandlingOptions) => void`                                                   | Update error handling only                         |

## Performance Notes

- **Caller info is the expensive part.** With `includeStack: true` every log captures a stack (~10 µs on a laptop, more on low-end mobile). It is worth it in development; set `includeStack: false` (or `level: 'warn'`) in production.
- Logs below the configured level cost ~0.1 µs — nothing is formatted or serialised.
- On V8, `Error.stackTraceLimit` is temporarily lowered while capturing (restored immediately, never raised above a value you configured).
- Plain-text mode serialises `data` eagerly; colour mode hands objects to the console untouched.

## Build

```bash
npm run build          # generate dist/ (ESM + CJS + UMD + d.ts + d.cts)
npm run build:watch    # watch mode
npm run typecheck      # type check src and tests
npm run test           # run tests
npm run test:coverage  # run tests with coverage report
npm run lint           # eslint
npm run verify:pack    # publint — validate package exports
```

Development requires Node ≥ 22.12 (vitest 5). The published package targets ES2018, has
zero runtime dependencies and uses no Node-only APIs.

## Project Structure

```
src/
├── index.ts              # Public entry & default logger (name: 'app', level: 'info')
├── core/
│   ├── logger.ts         # Logger class
│   └── types.ts          # All exported type definitions
└── utils/
    ├── caller-info.ts    # Error stack parser with a bounded LRU cache
    ├── color-utils.ts    # Browser %c CSS colour constants
    └── formatter.ts      # Stateless formatters — console args or plain text
tests/
├── docs.test.ts          # Docs contract: public API, README parity, demo JSON
└── …                     # Behaviour tests per module
scripts/
└── finalize-dist.mjs     # Emits index.d.cts and reports bundle sizes
```

## AI Tool Usage

When an AI coding assistant generates code that uses lite-log, follow these best practices:

- **One logger per module** — use `log.child('module-name')` instead of a single global instance
- **Production level** — set `level` to `'error'` (or `'warn'` at most) in production builds
- **Pass Error objects directly** — `log.error(err)` preserves the stack; never pass only `.message`
- **Guard hot paths** — `if (log.isLevelEnabled('debug')) …`
- **Custom formatter returns a string** — never call `console.log` inside a formatter function
- **Prefer `updateConfig()`** over recreating `new Logger()` when only one option changes
- **Event listeners and sinks clean-up** — always call `off()` / the `addSink()` remover when no longer needed

See the [Quick Start](#quick-start) and [LoggerOptions Reference](#loggeroptions-reference) for the full API.
