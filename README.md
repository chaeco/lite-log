# @chaeco/lite-log

Use lite-log to send browser logs to the console and structured sinks with zero runtime dependencies. Each entry includes a level, a UTC timestamp and an optional call site.

[![install via GitHub](https://img.shields.io/badge/install-github-4f46e5?logo=github)](https://github.com/chaeco/lite-log)
[![npm version](https://img.shields.io/badge/version-0.0.13-blue.svg)](https://github.com/chaeco/lite-log/releases/tag/v0.0.13)
[![CI](https://github.com/chaeco/lite-log/actions/workflows/ci.yml/badge.svg)](https://github.com/chaeco/lite-log/actions/workflows/ci.yml)
[![npm bundle size](https://img.shields.io/bundlephobia/minzip/@chaeco/lite-log?color=06b6d4&label=minzipped)](https://bundlephobia.com/package/@chaeco/lite-log)
[![license](https://img.shields.io/github/license/chaeco/lite-log?color=10b981)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![zero deps](https://img.shields.io/badge/dependencies-zero-f59e0b)](./package.json)

**[English](./README.md) · [简体中文](./README.zh-CN.md) · [CHANGELOG](./CHANGELOG.md) · [llms.txt](./llms.txt) · [AGENTS.md](./AGENTS.md)**

## Install

<details open>
<summary>Install with npm</summary>

```bash
npm install @chaeco/lite-log
```

</details>

## Quick start

<details open>
<summary>Write your first log</summary>

```ts
import logger from '@chaeco/lite-log';

logger.info('App started');
```

Example output in a browser:

```text
[11:04:05.678] [app] INFO  (src/App.tsx:12) App started
```

The default logger is named `app` and starts at `info`. For debug output, call `logger.setLevel('debug')` first.

</details>

<details open>
<summary><strong>Architecture</strong></summary>

The logger checks the effective level before collecting caller information. Disabling console output does not disable sinks.

```mermaid
flowchart TD
  Logger["Logger or child logger"] --> Level{"Level enabled?"}
  Level -->|No| Skip["Skip without a LogEntry"]
  Level -->|Yes| Entry["LogEntry with optional caller"]
  Entry -->|if enabled| Format["Format for console"]
  Format --> Output["console"]
  Entry -->|raw entry| Sinks["Sinks from root to child"]
```

</details>

## API

<details>
<summary>Options, signatures and types</summary>

Import `logger` for the default instance or `Logger` to create your own. All methods are synchronous.

| Export                   | Kind     | Role                                                      |
| ------------------------ | -------- | --------------------------------------------------------- |
| `Logger`                 | class    | Logger factory; holds overrides and owns the log pipeline |
| `logger`                 | `Logger` | Default instance, `name: 'app'`, level `info`             |
| `debug`                  | method   | Log at `debug` through `console.debug`                    |
| `info`                   | method   | Log at `info` through `console.log`                       |
| `warn`                   | method   | Log at `warn` through `console.warn`                      |
| `error`                  | method   | Log at `error` through `console.error`                    |
| `setLevel`               | method   | Change the threshold                                      |
| `getLevel`               | method   | Read the effective threshold                              |
| `isLevelEnabled`         | method   | Cheap pre-check for hot paths                             |
| `child`                  | method   | Create a namespaced logger                                |
| `on`                     | method   | Subscribe to `levelChange`                                |
| `off`                    | method   | Unsubscribe                                               |
| `addSink`                | method   | Register a structured outlet                              |
| `formatEntry`            | method   | Render an entry as plain text                             |
| `updateConfig`           | method   | Partial config update                                     |
| `configureFormat`        | method   | Format-only update                                        |
| `configureErrorHandling` | method   | Error-handler update                                      |

### Options

Every option interface accepted by the constructor, `updateConfig()`, `configureFormat()` and `configureErrorHandling()`. All fields are optional.

**`LoggerOptions`**

| Field           | Type                   | Required | Default  | Description                                                                                                                  |
| --------------- | ---------------------- | -------- | -------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `name`          | `string`               | No       | —        | Logger name, used in the rendered prefix and as the base of `child()` names. Construction only; `updateConfig()` ignores it. |
| `level`         | `LogLevel`             | No       | `'info'` | Initial threshold. An unknown value warns and is ignored.                                                                    |
| `console`       | `ConsoleOptions`       | No       | `{}`     | Console output options.                                                                                                      |
| `format`        | `FormatOptions`        | No       | `{}`     | Format options.                                                                                                              |
| `errorHandling` | `ErrorHandlingOptions` | No       | `{}`     | Internal error handling.                                                                                                     |
| `sinks`         | `LogSink[]`            | No       | `[]`     | Log outlets. Appended to the existing list, never a replacement.                                                             |

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({
  name: 'payment',
  level: 'warn',
  console: { colors: false, timestamp: false },
  format: { timestampFormat: 'datetime', timeZone: 'utc' },
});
```

**`ConsoleOptions`**

| Field       | Type      | Required | Default                                                                   | Description                                                            |
| ----------- | --------- | -------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `enabled`   | `boolean` | No       | `true`                                                                    | Write entries to the console. Sinks run regardless of this flag.       |
| `colors`    | `boolean` | No       | `true` where `window` and `window.document` both exist, otherwise `false` | Emit `%c` CSS styles for timestamp, name, level, location and message. |
| `timestamp` | `boolean` | No       | `true`                                                                    | Prefix the rendered line with the timestamp.                           |

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({ name: 'app', console: { timestamp: false } });
log.formatEntry({ level: 'info', message: 'no timestamp', timestamp: new Date().toISOString() });
```

**`FormatOptions`**

| Field             | Type                            | Required | Default   | Description                                                                                                        |
| ----------------- | ------------------------------- | -------- | --------- | ------------------------------------------------------------------------------------------------------------------ |
| `timestampFormat` | `'iso' \| 'time' \| 'datetime'` | No       | `'time'`  | `'time'` → `HH:mm:ss.mmm`; `'datetime'` → `YYYY-MM-DD HH:mm:ss.mmm`; `'iso'` → the raw UTC ISO string.             |
| `timeZone`        | `'local' \| 'utc'`              | No       | `'local'` | Zone used by `'time'` and `'datetime'`. `'iso'` is always UTC and ignores this field.                              |
| `formatter`       | `(entry: LogEntry) => string`   | No       | —         | Replaces the built-in text for the console and for `formatEntry()`. Pass `undefined` to clear it.                  |
| `includeStack`    | `boolean`                       | No       | `true`    | Capture and render `file` / `line`. When `false` no stack is captured at all.                                      |
| `includeName`     | `boolean`                       | No       | `true`    | Render the logger name.                                                                                            |
| `enabled`         | `boolean`                       | No       | —         | **Deprecated and unread**: setting it changes nothing. Supplying `formatter` is what replaces the built-in format. |

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({ name: 'app', format: { timestampFormat: 'datetime', timeZone: 'utc' } });

log.formatEntry({
  level: 'info',
  message: 'UTC datetime',
  timestamp: '2020-01-02T03:04:05.678Z',
  name: 'app',
});
// '[2020-01-02 03:04:05.678] [app] INFO  UTC datetime'
```

**`ErrorHandlingOptions`**

| Field     | Type                                      | Required | Default | Description                                                                                                                                                |
| --------- | ----------------------------------------- | -------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `onError` | `(error: Error, context: string) => void` | No       | —       | Receives internal failures. `context` is `'formatter'`, `'eventHandler'` or `'sink'`. `undefined` disables handling for that logger and stops inheritance. |

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({
  name: 'app',
  errorHandling: { onError: (error, context) => console.warn(context, error.message) },
});
```

### `new Logger(options?, parent?)`

| Param     | Type            | Required | Default | Description                                                                                                                |
| --------- | --------------- | -------- | ------- | -------------------------------------------------------------------------------------------------------------------------- |
| `options` | `LoggerOptions` | No       | `{}`    | Initial configuration; every field is optional.                                                                            |
| `parent`  | `Logger`        | No       | —       | Parent used to resolve fields this logger does not override. `child()` passes it; application code normally leaves it out. |

**Returns** `Logger` — resolved through `parent` first, then the built-in defaults (`level: 'info'`, `console.enabled: true`, `format.timestampFormat: 'time'`, `format.timeZone: 'local'`).

**Throws** — never. An unknown `level` is reported with `console.warn` and ignored.

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({ name: 'payment', level: 'warn' });

log.info('filtered out'); // below the warn threshold
log.warn('kept', { orderId: 'A-1' });
```

### `debug(...args) => void`

| Param     | Type        | Required | Default | Description                                                                                                                                           |
| --------- | ----------- | -------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `...args` | `unknown[]` | No       | —       | A leading string becomes `message`; a leading `Error` becomes `message` (`err.message`) and stays in `data`; every remaining argument becomes `data`. |

**Returns** `void` — writes through `console.debug`, falling back to `console.log` when `console.debug` is unavailable, then delivers the entry to sinks.

**Throws** — never.

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({ name: 'app', level: 'debug' });
log.debug('Fetched user', { userId: 123 }); // data: [{ userId: 123 }]
```

### `info(...args) => void`

| Param     | Type        | Required | Default | Description                                                                                |
| --------- | ----------- | -------- | ------- | ------------------------------------------------------------------------------------------ |
| `...args` | `unknown[]` | No       | —       | Same normalisation as `debug`: a leading string is the message, everything else is `data`. |

**Returns** `void` — writes through `console.log`, then delivers the entry to sinks.

**Throws** — never.

```ts
import logger from '@chaeco/lite-log';

logger.info('App started');
logger.info('Charged', { orderId: 'A-1' }, 99); // data: [{ orderId: 'A-1' }, 99]
```

### `warn(...args) => void`

| Param     | Type        | Required | Default | Description                    |
| --------- | ----------- | -------- | ------- | ------------------------------ |
| `...args` | `unknown[]` | No       | —       | Same normalisation as `debug`. |

**Returns** `void` — writes through `console.warn`, then delivers the entry to sinks.

**Throws** — never.

```ts
import logger from '@chaeco/lite-log';

logger.warn('Slow response detected', { ms: 1200 });
```

### `error(...args) => void`

| Param     | Type        | Required | Default | Description                                                                       |
| --------- | ----------- | -------- | ------- | --------------------------------------------------------------------------------- |
| `...args` | `unknown[]` | No       | —       | Same normalisation as `debug`; pass an `Error` first to keep its stack in `data`. |

**Returns** `void` — writes through `console.error`, then delivers the entry to sinks.

**Throws** — never.

```ts
import logger from '@chaeco/lite-log';

logger.error('Request failed', new Error('timeout')); // message: 'Request failed'
logger.error(new Error('unexpected state')); // message: 'unexpected state'
```

### `setLevel(level) => void`

| Param   | Type       | Required | Default | Description                                                                        |
| ------- | ---------- | -------- | ------- | ---------------------------------------------------------------------------------- |
| `level` | `LogLevel` | Yes      | —       | New threshold, applied to this logger and to descendants that have no own `level`. |

**Returns** `void`. The threshold applies to the next call. Setting the current effective level is a no-op: no `levelChange` event fires, and an inheriting child continues to follow its parent. To pin the same level, pass it when creating the child.

**Throws** — never. A value outside the union (for example `'verbose'`) is rejected: the current level is kept and one `[lite-log] Unknown log level …` line is written to `console.warn`.

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({ name: 'app' });
log.setLevel('warn');
log.info('filtered out');
log.setLevel('verbose'); // warns, level stays 'warn'
log.getLevel(); // 'warn'
```

### `getLevel() => LogLevel`

| Param | Type | Required | Default | Description    |
| ----- | ---- | -------- | ------- | -------------- |
| —     | —    | —        | —       | No parameters. |

**Returns** `LogLevel` — the effective threshold after resolving own override, then the parent chain, then `'info'`.

**Throws** — never.

```ts
import { Logger } from '@chaeco/lite-log';

const parent = new Logger({ name: 'app', level: 'error' });
const child = parent.child('http');
child.getLevel(); // 'error'
```

### `isLevelEnabled(level) => boolean`

| Param   | Type       | Required | Default | Description                                    |
| ------- | ---------- | -------- | ------- | ---------------------------------------------- |
| `level` | `LogLevel` | Yes      | —       | Level to test against the effective threshold. |

**Returns** `boolean` — `true` when an entry at `level` would be emitted. `'silent'` and unknown strings always return `false`.

**Throws** — never.

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({ name: 'app', level: 'info' });
const buildPayload = () => ({ rows: 1000 });

if (log.isLevelEnabled('debug')) {
  log.debug('expensive payload', buildPayload()); // never called at level info
}
```

### `child(name, options?) => Logger`

| Param     | Type                                                                                  | Required | Default | Description                                                 |
| --------- | ------------------------------------------------------------------------------------- | -------- | ------- | ----------------------------------------------------------- |
| `name`    | `string`                                                                              | Yes      | —       | Segment appended to the parent name with `:`.               |
| `options` | `Pick<LoggerOptions, 'level' \| 'format' \| 'errorHandling' \| 'console' \| 'sinks'>` | No       | —       | Overrides pinned to the child. `name` is not accepted here. |

**Returns** `Logger` — a logger whose unset options resolve live through the parent chain.

**Throws** — never. An unknown `options.level` warns and is ignored.

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({ name: 'app', level: 'info' });
const http = log.child('http');
const verbose = http.child('request', { level: 'debug' });

log.setLevel('error'); // verbose keeps 'debug': its override is pinned
verbose.getLevel(); // 'debug'
```

### `on(type, handler) => void`

| Param     | Type                 | Required | Default | Description                                  |
| --------- | -------------------- | -------- | ------- | -------------------------------------------- |
| `type`    | `LoggerEventType`    | Yes      | —       | Event type. `'levelChange'` is the only one. |
| `handler` | `LoggerEventHandler` | Yes      | —       | Listener receiving a `LoggerEvent`.          |

**Returns** `void` — listeners are called synchronously, after the new level is already active. The same function registered twice is stored once.

**Throws** — never. A listener that throws is reported as `onError(error, 'eventHandler')` and the remaining listeners still run.

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({ name: 'app' });
const handler = (event) => console.log(event.data); // { oldLevel: 'info', newLevel: 'warn' }

log.on('levelChange', handler);
log.setLevel('warn');
```

### `off(type, handler) => void`

| Param     | Type                 | Required | Default | Description                                              |
| --------- | -------------------- | -------- | ------- | -------------------------------------------------------- |
| `type`    | `LoggerEventType`    | Yes      | —       | Event type.                                              |
| `handler` | `LoggerEventHandler` | Yes      | —       | Function to remove; every registration of it is removed. |

**Returns** `void` — removing a function that was never registered is a no-op.

**Throws** — never.

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({ name: 'app' });
const handler = () => console.log('level changed');

log.on('levelChange', handler);
log.off('levelChange', handler);
log.setLevel('debug'); // no listener left
```

### `addSink(sink) => () => void`

| Param  | Type      | Required | Default | Description                                |
| ------ | --------- | -------- | ------- | ------------------------------------------ |
| `sink` | `LogSink` | Yes      | —       | Receives one `LogEntry` per emitted entry. |

**Returns** `() => void`. Each registration is independent, even for the same function. Calling the returned function repeatedly removes only that registration.

**Throws** — never. A sink that throws or returns a rejected promise is reported as `onError(error, 'sink')` and the remaining sinks still run.

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({ name: 'app' });
const entries = [];

const stop = log.addSink((entry) => entries.push(entry));
log.info('charged', { orderId: 'A-1' }); // entries[0].data is [{ orderId: 'A-1' }]
stop();
```

### `formatEntry(entry) => string`

| Param   | Type       | Required | Default | Description                                                                          |
| ------- | ---------- | -------- | ------- | ------------------------------------------------------------------------------------ |
| `entry` | `LogEntry` | Yes      | —       | Entry to render. The logger does not add its own name — rendering uses `entry.name`. |

**Returns** `string` — the same text the console prints in plain mode, honouring `console.timestamp`, `format.timestampFormat`, `format.timeZone`, `format.includeStack`, `format.includeName` and `format.formatter`. `console.colors` is ignored: the result is always plain text.

**Throws** — never. A custom formatter that throws is reported as `onError(error, 'formatter')` and the built-in format is used instead.

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({ name: 'app', format: { timestampFormat: 'iso', timeZone: 'utc' } });

log.formatEntry({
  level: 'info',
  message: 'Charged',
  timestamp: '2020-01-02T03:04:05.678Z',
  name: 'app',
  file: 'src/app.ts',
  line: 12,
});
// '[2020-01-02T03:04:05.678Z] [app] INFO  (src/app.ts:12) Charged'
```

### `updateConfig(options) => void`

| Param     | Type            | Required | Default | Description                                                           |
| --------- | --------------- | -------- | ------- | --------------------------------------------------------------------- |
| `options` | `LoggerOptions` | Yes      | —       | Any subset of `level`, `console`, `format`, `errorHandling`, `sinks`. |

**Returns** `void` — applies only the keys you pass. `level` is validated like `setLevel()`, `sinks` are appended, and `name` is ignored because it is fixed at construction.

**Throws** — never.

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({ name: 'app', level: 'info' });
const child = log.child('http');

log.updateConfig({ level: 'error', console: { enabled: false } });
child.getLevel(); // 'error' — live inheritance
```

### `configureFormat(options) => void`

| Param     | Type                     | Required | Default | Description                                                      |
| --------- | ------------------------ | -------- | ------- | ---------------------------------------------------------------- |
| `options` | `Partial<FormatOptions>` | Yes      | —       | Format options to set. Keys you omit keep their inherited value. |

**Returns** `void` — resolves per key, so overriding one option leaves the rest inherited. Passing `undefined` for a key restores the inherited/default value, which is the way to remove a custom `formatter`.

**Throws** — never.

```ts
import { Logger, type LogEntry } from '@chaeco/lite-log';

const log = new Logger({ name: 'app' });

log.configureFormat({ formatter: (entry: LogEntry) => `[${entry.level}] ${entry.message}` });
log.info('custom'); // console shows '[info] custom'

log.configureFormat({ formatter: undefined }); // back to the built-in format
```

### `configureErrorHandling(options) => void`

| Param     | Type                   | Required | Default | Description                  |
| --------- | ---------------------- | -------- | ------- | ---------------------------- |
| `options` | `ErrorHandlingOptions` | Yes      | —       | `onError` is the only field. |

**Returns** `void` — replaces the effective handler for this logger. Passing `{ onError: undefined }` disables handling for this logger **without** inheriting the parent handler.

**Throws** — never, including from your own `onError`: a throwing handler is caught so it cannot recurse.

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({
  name: 'app',
  errorHandling: { onError: (error, context) => console.warn(context, error.message) },
});

log.configureErrorHandling({ onError: undefined }); // internal errors are swallowed from now on
```

### `logger`

The default `Logger` instance. It is named `app`, inherits the built-in `info` threshold, and ships one `errorHandling.onError` that writes `[lite-log] <context>: <message>` to `console.warn`. It is exported both as the default export and as the named `logger`.

```ts
import logger, { logger as namedLogger, Logger } from '@chaeco/lite-log';

console.log(logger === namedLogger); // true
console.log(logger instanceof Logger); // true
```

### Types

The remaining exported types: the level unions, the entry and event shapes, and the sink and handler signatures.

**`LogLevel`**

| Value      | Meaning                                                                        |
| ---------- | ------------------------------------------------------------------------------ |
| `'debug'`  | Most verbose level.                                                            |
| `'info'`   | Normal operations; the default threshold.                                      |
| `'warn'`   | Recoverable problems.                                                          |
| `'error'`  | Failures.                                                                      |
| `'silent'` | Threshold only: suppresses every entry. No `LogEntry` ever carries `'silent'`. |

Runtime comparison order: `debug` < `info` < `warn` < `error` < `silent`. Values are matched case-insensitively at runtime (`'WARN'` is accepted), although the TypeScript type is lowercase only.

**`LogMethod`**

`'debug' | 'info' | 'warn' | 'error'` — the levels a `LogEntry` can carry. `'silent'` is excluded because it is a threshold, not a level.

**`LogEntry`**

| Field       | Type        | Required | Description                                                                                                                                      |
| ----------- | ----------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `level`     | `LogMethod` | Yes      | Level of the entry.                                                                                                                              |
| `message`   | `string`    | Yes      | Message string; `''` when the first argument was neither a string nor an `Error`.                                                                |
| `timestamp` | `string`    | Yes      | UTC ISO 8601 string (`new Date().toISOString()`). Rendering converts it with `format.timeZone`.                                                  |
| `name`      | `string`    | No       | Logger name; omitted when the logger has no name.                                                                                                |
| `file`      | `string`    | No       | Caller file; `http(s)` stacks keep the pathname and query, `file://` stacks become filesystem paths. Present only when caller info was captured. |
| `line`      | `number`    | No       | Caller line number, when the stack frame carried one.                                                                                            |
| `data`      | `unknown[]` | No       | Arguments that followed the message; `undefined` when there were none.                                                                           |

`data` is always the arguments after the message, or the whole argument list when the first argument is not a string:

| Call                    | `data`       |
| ----------------------- | ------------ |
| `log.info('msg')`       | `undefined`  |
| `log.info('msg', a, b)` | `[a, b]`     |
| `log.error(err)`        | `[err]`      |
| `log.error(err, ctx)`   | `[err, ctx]` |
| `log.info({ a: 1 })`    | `[{ a: 1 }]` |

**`LogSink`**

`(entry: LogEntry) => void` — called once per emitted entry, on the logger that logged and on every ancestor with sinks registered (ancestors first). Independent of `console.enabled`.

**`LoggerEventType`**

`'levelChange'` — the only event type. Emitted by `setLevel()` and by `updateConfig({ level })` when the effective level actually changes.

**`LoggerEvent`**

| Field       | Type              | Required | Description                                                             |
| ----------- | ----------------- | -------- | ----------------------------------------------------------------------- |
| `type`      | `LoggerEventType` | Yes      | Event type.                                                             |
| `message`   | `string`          | Yes      | Human-readable text, for example `Log level changed from info to warn`. |
| `timestamp` | `string`          | Yes      | UTC ISO 8601 string.                                                    |
| `data`      | `unknown`         | No       | Payload; for `levelChange` it is `{ oldLevel, newLevel }`.              |

**`LoggerEventHandler`**

`(event: LoggerEvent) => void` — listener signature accepted by `on()` and `off()`.

</details>

## Behavior

<details>
<summary>How it works</summary>

All four logging methods use the same pipeline.

### Call pipeline

In this order:

1. **Threshold check** — the effective level is compared first. An entry below the threshold returns before its arguments are read, so nothing is formatted or serialised.
2. **Argument normalisation** — a leading string becomes `message`; a leading `Error` becomes `message` (`err.message`) and stays in `data`; all remaining arguments become `data`.
3. **Caller resolution** — only when `format.includeStack` is `true`. Three fixed frames are skipped (`getCallerInfo` → `log` → the level method), so a user function named `log` or `error` cannot shift attribution.
4. **Entry construction** — `LogEntry.timestamp` is always `new Date().toISOString()`, a UTC ISO 8601 string.
5. **Console output** — only when `console.enabled` resolves to `true`. A custom `format.formatter` wins; otherwise the built-in formatter renders `[timestamp] [name] LEVEL (file:line) message data…`.
6. **Sinks** — every sink of this logger and of its ancestors, ancestors first, each call wrapped in `try/catch`.

### Level filtering

```ts
import logger from '@chaeco/lite-log';

logger.debug('Fetched user', { userId: 123 }); // filtered: level is 'info'
logger.setLevel('debug');
logger.debug('Fetched user', { userId: 123 }); // emitted
```

Filtered calls skip formatting, serialization and stack capture. JavaScript still evaluates arguments before calling the logger. Use `isLevelEnabled()` to guard expensive work.

| Topic               | Actual behaviour                                                                                                                                                                                                                                                                                         |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Level change timing | `setLevel()` is effective for the very next call, including calls made by descendants without their own `level`. The `levelChange` listener runs after the new level is active — `getLevel()` inside it already returns the new value — and no event is emitted when the level does not actually change. |

### Child inheritance

A standalone logger with its own threshold and console options:

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({
  name: 'payment',
  level: 'debug',
  console: { colors: true, timestamp: true },
});

log.info('Payment request', { amount: 100 });
```

`child()` keeps only the overrides you hand it; everything else is resolved through the parent chain at call time.

| Topic             | Actual behaviour                                                                                                                                                                                                                                                                                                              |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Child inheritance | `child()` stores only the overrides you pass. `level`, `console.*`, `format.*` and `errorHandling` are resolved through the parent chain at call time, so a later parent `setLevel()` / `updateConfig()` / `configureFormat()` applies to the whole tree immediately. Overrides passed at creation stay pinned to that child. |

### Colour and fallback

Colour mode renders through `%c` CSS and hands the original argument objects to the console; plain mode serialises everything into one text line.

| Topic           | Actual behaviour                                                                                                                                                                                                                                                      |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Colour fallback | Colour output is `%c` CSS. `console.colors` defaults to `true` only where `window` and `window.document` both exist, so Node, Web Workers and SSR render plain text. Forcing `colors: true` there emits the literal `%c` directives and CSS strings into the console. |
| Data rendering  | Plain text serialises `data` eagerly: objects become JSON, `Error` becomes `[Error: message]`, `BigInt` becomes `1n`, cycles become `[Circular]`. Colour mode passes the original objects to the console untouched.                                                   |

### Sink and formatter order

The console gets formatted output. Sinks receive the original entry, even when console output is disabled or the host console method throws.

| Topic                 | Actual behaviour                                                                                                                                                                                                                                          |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Console vs sink order | Console first, sinks second. Sinks run whether or not `console.enabled` is `true`, and every sink receives the same `LogEntry` object; clone it before mutating when sinks belong to different modules.                                                   |
| Sink registration     | Constructor and `updateConfig()` sinks are appended. A sink passed to `child(name, { sinks })` receives that child’s entries and those of its descendants.                                                                                                |
| Dispatch              | Subscriptions are captured before the first sink runs. Changes inside a sink apply to the next dispatch, including changes to a child’s sinks.                                                                                                            |
| Formatter precedence  | A custom `format.formatter` replaces the built-in text for both the console and `formatEntry()`. It receives the entry and must return a string; a throw is reported as `onError(error, 'formatter')` and the built-in format renders that entry instead. |

### Timestamps and time zones

Entries always carry a UTC ISO 8601 timestamp; the display format and zone are applied at render time.

| Topic          | Actual behaviour                                                                                                                                                                                                                                                                            |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Timestamp zone | `LogEntry.timestamp` is UTC ISO 8601. Display uses `format.timestampFormat` (default `'time'`, i.e. `HH:mm:ss.mmm`) and `format.timeZone` (default `'local'`), so `'time'` and `'datetime'` print host-local time; `'iso'` always prints the UTC string and `timeZone` has no effect on it. |

### Runtime reconfiguration

A logger can be reconfigured after construction, and the only thing that never changes is its name.

| Topic  | Actual behaviour                                                                                                                                                                                                                 |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name   | Fixed at construction. `updateConfig({ name })` is ignored, so existing children keep the prefix they were created with.                                                                                                         |
| Events | One type: `levelChange`. Registering the same handler twice stores it once; `off()` removes every registration of that function; listeners are invoked from a snapshot, so adding or removing listeners during dispatch is safe. |

### Hot path cost

A single numeric comparison guards every call, and the stack capture dominates the cost of the calls that get through.

| Topic | Actual behaviour                                                                                                  |
| ----- | ----------------------------------------------------------------------------------------------------------------- |
| Cost  | `includeStack: true` captures a stack for each emitted entry. Set it to `false` when the call site is not needed. |

</details>

## Errors

<details>
<summary>Causes and remedies</summary>

Sinks are called synchronously in registration order. If a sink returns a promise or thenable, rejection is reported through `onError(error, 'sink')`; delivery never waits. Detached asynchronous work must handle its own errors.

| Code / message                                                                                | When it is raised                                                                                                | How to handle                                                                                                                                                    |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `[lite-log] Unknown log level "<value>" — expected debug \| info \| warn \| error \| silent.` | `level` option, `setLevel()` or `updateConfig({ level })` received a value outside the union.                    | The value is rejected: `setLevel()` keeps the current level, the constructor keeps the inherited or default `info`, and one warning line goes to `console.warn`. |
| `onError(error, 'formatter')`                                                                 | A custom `format.formatter` threw.                                                                               | The built-in format renders that entry; console output and sinks still receive it.                                                                               |
| `onError(error, 'eventHandler')`                                                              | An `on()` listener threw.                                                                                        | The remaining listeners still run; the log call is unaffected.                                                                                                   |
| `onError(error, 'sink')`                                                                      | An `addSink()` sink threw.                                                                                       | The remaining sinks still run; console output is unaffected.                                                                                                     |
| `[lite-log] <context>: <message>`                                                             | An internal error reached the default `logger` instance, whose built-in `onError` prints it.                     | Printed once to `console.warn`, never rethrown. A logger you construct yourself has no handler until you pass one.                                               |
| _no output_                                                                                   | An internal error occurred and `errorHandling.onError` is unset (or was disabled with `{ onError: undefined }`). | Swallowed by design. Provide `onError` while developing to see internal failures.                                                                                |

</details>

## Compatibility

<details>
<summary>Supported environments</summary>

| Item                      | Value                                                                   | Notes                                                                                                                                          |
| ------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Node (runtime)            | `>=20`                                                                  | Declared in `engines.node`. No Node-only API is used.                                                                                          |
| Node (repository tooling) | `^22.12 \|\| ^24 \|\| >=26`                                             | vitest 5 requires this range; CI runs 22.x, 24.x and 26.x. Older Node versions are outside the toolchain support range, not the runtime range. |
| Browsers                  | Any engine with `console`, `Map`, `WeakSet` and `Error.stackTraceLimit` | The build targets ES2018. V8 and SpiderMonkey stack formats are parsed.                                                                        |
| Web Workers               | Supported                                                               | Colour mode is off by default because `window` does not exist there.                                                                           |
| SSR / non-browser         | Supported                                                               | Output is plain text; only `console` and `URL` are required.                                                                                   |
| ESM                       | `import logger, { Logger } from '@chaeco/lite-log'`                     | Resolves to `dist/index.js`.                                                                                                                   |
| CJS                       | `const { Logger, logger } = require('@chaeco/lite-log')`                | Resolves to `dist/index.cjs`.                                                                                                                  |
| UMD                       | `<script src="…/index.umd.js">`                                         | Exposes the global `LiteLog` with `LiteLog.logger`, `LiteLog.Logger` and `LiteLog.default`.                                                    |
| Types                     | `dist/index.d.ts` and `dist/index.d.cts`                                | Bundled: `.d.ts` for `import`, `.d.cts` for `require`.                                                                                         |
| Runtime dependencies      | Zero                                                                    | `package.json` has no `dependencies`, and the package is marked `sideEffects: false`.                                                          |

Script tag (UMD build, global `LiteLog`):

```html
<script src="https://unpkg.com/@chaeco/lite-log/dist/index.umd.js"></script>
<script>
  LiteLog.logger.info('hello');
</script>
```

</details>

## Docs

<details>
<summary>Related files</summary>

| File                               | Contents                                                                                                                                              |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| [README.md](README.md)             | This file: install, quick start, per-symbol API contracts, behaviour, errors, compatibility.                                                          |
| [README.zh-CN.md](README.zh-CN.md) | Chinese edition with the same sections, tables and code blocks.                                                                                       |
| [CHANGELOG.md](CHANGELOG.md)       | Release history and the breaking changes of each version.                                                                                             |
| [AGENTS.md](AGENTS.md)             | Coding, compatibility and verification rules for contributors.                                                                                        |
| [llms.txt](llms.txt)               | Hand-written, LLM-facing index: quick facts, minimal example, doc links, API lines, constraints.                                                      |
| [llms-full.txt](llms-full.txt)     | Generated concatenation of `llms.txt`, `README.md` and `ARCHITECTURE.md` (`npm run docs:llms`); never edit by hand.                                   |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Bilingual deep dive: module layout, config resolution through the parent chain, the log pipeline, caller resolution, build outputs and quality gates. |

</details>

## License

<details>
<summary>License terms</summary>

MIT — see [LICENSE](./LICENSE).

</details>
