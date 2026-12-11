# @chaeco/lite-log

lite-log 是一个面向浏览器的日志库，把带级别、时间戳与调用位置的日志条目写入控制台和 sink，零运行时依赖。

[![install via GitHub](https://img.shields.io/badge/install-github-4f46e5?logo=github)](https://github.com/chaeco/lite-log)
[![CI](https://github.com/chaeco/lite-log/actions/workflows/ci.yml/badge.svg)](https://github.com/chaeco/lite-log/actions/workflows/ci.yml)
[![npm bundle size](https://img.shields.io/bundlephobia/minzip/@chaeco/lite-log?color=06b6d4&label=minzipped)](https://bundlephobia.com/package/@chaeco/lite-log)
[![license](https://img.shields.io/github/license/chaeco/lite-log?color=10b981)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![zero deps](https://img.shields.io/badge/dependencies-zero-f59e0b)](./package.json)

**[English](./README.md) · [简体中文](./README.zh-CN.md) · [更新日志](./CHANGELOG.md) · [llms.txt](./llms.txt) · [AGENTS.md](./AGENTS.md)**

## 安装

```bash
npm install @chaeco/lite-log
```

script 标签（UMD 构建，全局变量 `LiteLog`）：

```html
<script src="https://unpkg.com/@chaeco/lite-log/dist/index.umd.js"></script>
<script>
  LiteLog.logger.info('hello');
</script>
```

## 快速开始

```ts
import logger from '@chaeco/lite-log';

logger.info('App started');
logger.warn('Slow response detected');
logger.error('Request failed', new Error('timeout'));

// 第一个参数是 Error 时，它的 message 成为日志消息，原始堆栈保留在 `data` 里
logger.error(new Error('unexpected state'));
```

浏览器主线程的控制台输出（彩色模式用 `%c` 样式渲染同样的文本）：

```text
[11:04:05.678] [app] INFO  (src/App.tsx:12) App started
```

默认实例的 name 是 `app`，阈值是 `info`，因此在降低阈值之前 `debug()` 会被过滤掉：

```ts
import logger from '@chaeco/lite-log';

logger.debug('Fetched user', { userId: 123 }); // 被过滤：当前等级是 'info'
logger.setLevel('debug');
logger.debug('Fetched user', { userId: 123 }); // 输出
```

带独立阈值与控制台选项的独立 logger：

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({
  name: 'payment',
  level: 'debug',
  console: { colors: true, timestamp: true },
});

log.info('Payment request', { amount: 100 });
```

## API

导入默认实例或类：`import logger, { Logger } from '@chaeco/lite-log'`。本节先集中列出选项接口，然后每个公开运行时导出各占一节（类、方法、`logger` 常量），最后是其余导出类型。所有成员都是同步调用；`getLevel()` 是方法调用，不是 getter。

| 导出                     | 类型     | 作用                                    |
| ------------------------ | -------- | --------------------------------------- |
| `Logger`                 | class    | Logger 构造器；持有覆盖项，负责日志管线 |
| `logger`                 | `Logger` | 默认实例，`name: 'app'`，等级 `info`    |
| `debug`                  | 方法     | 以 `debug` 级别记录，走 `console.debug` |
| `info`                   | 方法     | 以 `info` 级别记录，走 `console.log`    |
| `warn`                   | 方法     | 以 `warn` 级别记录，走 `console.warn`   |
| `error`                  | 方法     | 以 `error` 级别记录，走 `console.error` |
| `setLevel`               | 方法     | 修改阈值                                |
| `getLevel`               | 方法     | 读取生效阈值                            |
| `isLevelEnabled`         | 方法     | 热路径上的廉价预判                      |
| `child`                  | 方法     | 创建带命名空间的子 logger               |
| `on`                     | 方法     | 订阅 `levelChange`                      |
| `off`                    | 方法     | 取消订阅                                |
| `addSink`                | 方法     | 注册结构化日志出口                      |
| `formatEntry`            | 方法     | 把条目渲染为纯文本                      |
| `updateConfig`           | 方法     | 部分更新配置                            |
| `configureFormat`        | 方法     | 仅更新格式化配置                        |
| `configureErrorHandling` | 方法     | 更新错误处理                            |

### 选项

构造器、`updateConfig()`、`configureFormat()` 与 `configureErrorHandling()` 接受的全部选项接口，所有字段都是可选的。

**`LoggerOptions`**

| 字段            | 类型                   | 必填 | 默认值   | 说明                                                                                            |
| --------------- | ---------------------- | ---- | -------- | ----------------------------------------------------------------------------------------------- |
| `name`          | `string`               | 否   | —        | logger 名称，用于渲染前缀和作为 `child()` 名称的基底。仅构造时生效；`updateConfig()` 会忽略它。 |
| `level`         | `LogLevel`             | 否   | `'info'` | 初始阈值。非法值告警并忽略。                                                                    |
| `console`       | `ConsoleOptions`       | 否   | `{}`     | 控制台输出选项。                                                                                |
| `format`        | `FormatOptions`        | 否   | `{}`     | 格式化选项。                                                                                    |
| `errorHandling` | `ErrorHandlingOptions` | 否   | `{}`     | 内部错误处理。                                                                                  |
| `sinks`         | `LogSink[]`            | 否   | `[]`     | 日志出口。追加到现有列表，不是替换。                                                            |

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

| 字段        | 类型      | 必填 | 默认值                                                          | 说明                                                 |
| ----------- | --------- | ---- | --------------------------------------------------------------- | ---------------------------------------------------- |
| `enabled`   | `boolean` | 否   | `true`                                                          | 是否把条目写入控制台。sink 不受此开关影响。          |
| `colors`    | `boolean` | 否   | `window` 与 `window.document` 同时存在时为 `true`，否则 `false` | 为时间戳、名称、级别、位置与消息输出 `%c` CSS 样式。 |
| `timestamp` | `boolean` | 否   | `true`                                                          | 在渲染结果前面加上时间戳。                           |

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({ name: 'app', console: { timestamp: false } });
log.formatEntry({ level: 'info', message: 'no timestamp', timestamp: new Date().toISOString() });
```

**`FormatOptions`**

| 字段              | 类型                            | 必填 | 默认值    | 说明                                                                                                 |
| ----------------- | ------------------------------- | ---- | --------- | ---------------------------------------------------------------------------------------------------- |
| `timestampFormat` | `'iso' \| 'time' \| 'datetime'` | 否   | `'time'`  | `'time'` → `HH:mm:ss.mmm`；`'datetime'` → `YYYY-MM-DD HH:mm:ss.mmm`；`'iso'` → 原始 UTC ISO 字符串。 |
| `timeZone`        | `'local' \| 'utc'`              | 否   | `'local'` | `'time'` 与 `'datetime'` 使用的时区。`'iso'` 始终是 UTC，忽略该字段。                                |
| `formatter`       | `(entry: LogEntry) => string`   | 否   | —         | 同时替换控制台与 `formatEntry()` 的内置文本。传 `undefined` 可清除。                                 |
| `includeStack`    | `boolean`                       | 否   | `true`    | 是否抓取并渲染 `file` / `line`。为 `false` 时完全不抓堆栈。                                          |
| `includeName`     | `boolean`                       | 否   | `true`    | 是否渲染 logger 名称。                                                                               |
| `enabled`         | `boolean`                       | 否   | —         | **已废弃且不会被读取**：设置它没有任何效果。替换内置格式的是 `formatter`。                           |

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

| 字段      | 类型                                      | 必填 | 默认值 | 说明                                                                                                                      |
| --------- | ----------------------------------------- | ---- | ------ | ------------------------------------------------------------------------------------------------------------------------- |
| `onError` | `(error: Error, context: string) => void` | 否   | —      | 接收内部失败。`context` 为 `'formatter'`、`'eventHandler'` 或 `'sink'`。传 `undefined` 会关掉该 logger 的处理并停止继承。 |

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({
  name: 'app',
  errorHandling: { onError: (error, context) => console.warn(context, error.message) },
});
```

### `new Logger(options?, parent?)`

| 参数      | 类型            | 必填 | 默认值 | 说明                                                                   |
| --------- | --------------- | ---- | ------ | ---------------------------------------------------------------------- |
| `options` | `LoggerOptions` | 否   | `{}`   | 初始配置，所有字段可选。                                               |
| `parent`  | `Logger`        | 否   | —      | 本 logger 未覆盖的字段沿它解析。`child()` 内部会传；业务代码通常不传。 |

**返回** `Logger` — 未覆盖项先查 `parent`，再落到内置默认值（`level: 'info'`、`console.enabled: true`、`format.timestampFormat: 'time'`、`format.timeZone: 'local'`）。

**抛出** — 从不抛出。无法识别的 `level` 经 `console.warn` 告警后被忽略。

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({ name: 'payment', level: 'warn' });

log.info('filtered out'); // 低于 warn 阈值
log.warn('kept', { orderId: 'A-1' });
```

### `debug(...args) => void`

| 参数      | 类型        | 必填 | 默认值 | 说明                                                                                                                               |
| --------- | ----------- | ---- | ------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `...args` | `unknown[]` | 否   | —      | 首个参数是字符串则成为 `message`；首个参数是 `Error` 则 `message` 取 `err.message` 且它仍留在 `data` 里；其余参数全部进入 `data`。 |

**返回** `void` — 通过 `console.debug` 写出（`console.debug` 不存在时回退 `console.log`），随后把条目交给 sink。

**抛出** — 从不抛出。

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({ name: 'app', level: 'debug' });
log.debug('Fetched user', { userId: 123 }); // data: [{ userId: 123 }]
```

### `info(...args) => void`

| 参数      | 类型        | 必填 | 默认值 | 说明                                                       |
| --------- | ----------- | ---- | ------ | ---------------------------------------------------------- |
| `...args` | `unknown[]` | 否   | —      | 归一规则与 `debug` 相同：首个字符串是消息，其余是 `data`。 |

**返回** `void` — 通过 `console.log` 写出，随后把条目交给 sink。

**抛出** — 从不抛出。

```ts
import logger from '@chaeco/lite-log';

logger.info('App started');
logger.info('Charged', { orderId: 'A-1' }, 99); // data: [{ orderId: 'A-1' }, 99]
```

### `warn(...args) => void`

| 参数      | 类型        | 必填 | 默认值 | 说明                      |
| --------- | ----------- | ---- | ------ | ------------------------- |
| `...args` | `unknown[]` | 否   | —      | 归一规则与 `debug` 相同。 |

**返回** `void` — 通过 `console.warn` 写出，随后把条目交给 sink。

**抛出** — 从不抛出。

```ts
import logger from '@chaeco/lite-log';

logger.warn('Slow response detected', { ms: 1200 });
```

### `error(...args) => void`

| 参数      | 类型        | 必填 | 默认值 | 说明                                                              |
| --------- | ----------- | ---- | ------ | ----------------------------------------------------------------- |
| `...args` | `unknown[]` | 否   | —      | 归一规则与 `debug` 相同；把 `Error` 放在首位可保留堆栈到 `data`。 |

**返回** `void` — 通过 `console.error` 写出，随后把条目交给 sink。

**抛出** — 从不抛出。

```ts
import logger from '@chaeco/lite-log';

logger.error('Request failed', new Error('timeout')); // message: 'Request failed'
logger.error(new Error('unexpected state')); // message: 'unexpected state'
```

### `setLevel(level) => void`

| 参数    | 类型       | 必填 | 默认值 | 说明                                                      |
| ------- | ---------- | ---- | ------ | --------------------------------------------------------- |
| `level` | `LogLevel` | 是   | —      | 新阈值；作用于本 logger 以及没有自带 `level` 的所有后代。 |

**返回** `void` — 新阈值对下一次调用即生效；把它设成已经生效的值是空操作，不会触发 `levelChange` 事件。

**抛出** — 从不抛出。不在联合类型里的值（例如 `'verbose'`）会被拒绝：保留当前等级，并向 `console.warn` 写出一行 `[lite-log] Unknown log level …`。

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({ name: 'app' });
log.setLevel('warn');
log.info('filtered out');
log.setLevel('verbose'); // 告警，等级仍是 'warn'
log.getLevel(); // 'warn'
```

### `getLevel() => LogLevel`

| 参数 | 类型 | 必填 | 默认值 | 说明     |
| ---- | ---- | ---- | ------ | -------- |
| —    | —    | —    | —      | 无参数。 |

**返回** `LogLevel` — 生效阈值：先看自身覆盖项，再沿父链，最后落到 `'info'`。

**抛出** — 从不抛出。

```ts
import { Logger } from '@chaeco/lite-log';

const parent = new Logger({ name: 'app', level: 'error' });
const child = parent.child('http');
child.getLevel(); // 'error'
```

### `isLevelEnabled(level) => boolean`

| 参数    | 类型       | 必填 | 默认值 | 说明                       |
| ------- | ---------- | ---- | ------ | -------------------------- |
| `level` | `LogLevel` | 是   | —      | 要对照生效阈值判断的等级。 |

**返回** `boolean` — 该等级是否会被输出。`'silent'` 与未知字符串始终返回 `false`。

**抛出** — 从不抛出。

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({ name: 'app', level: 'info' });
const buildPayload = () => ({ rows: 1000 });

if (log.isLevelEnabled('debug')) {
  log.debug('expensive payload', buildPayload()); // 等级为 info 时根本不会调用
}
```

### `child(name, options?) => Logger`

| 参数      | 类型                                                                                  | 必填 | 默认值 | 说明                                              |
| --------- | ------------------------------------------------------------------------------------- | ---- | ------ | ------------------------------------------------- |
| `name`    | `string`                                                                              | 是   | —      | 用 `:` 拼到父级名称后面的名称段。                 |
| `options` | `Pick<LoggerOptions, 'level' \| 'format' \| 'errorHandling' \| 'console' \| 'sinks'>` | 否   | —      | 固定在该子 logger 上的覆盖项。这里不接受 `name`。 |

**返回** `Logger` — 未覆盖的选项沿父链实时解析。

**抛出** — 从不抛出。`options.level` 非法时告警并忽略。

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({ name: 'app', level: 'info' });
const http = log.child('http');
const verbose = http.child('request', { level: 'debug' });

log.setLevel('error'); // verbose 仍是 'debug'：它的覆盖项是固定的
verbose.getLevel(); // 'debug'
```

### `on(type, handler) => void`

| 参数      | 类型                 | 必填 | 默认值 | 说明                             |
| --------- | -------------------- | ---- | ------ | -------------------------------- |
| `type`    | `LoggerEventType`    | 是   | —      | 事件类型，只有 `'levelChange'`。 |
| `handler` | `LoggerEventHandler` | 是   | —      | 接收 `LoggerEvent` 的监听器。    |

**返回** `void` — 监听器同步执行，且执行时新等级已经生效。同一个函数重复注册只保留一份。

**抛出** — 从不抛出。监听器抛错会以 `onError(error, 'eventHandler')` 上报，其余监听器继续执行。

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({ name: 'app' });
const handler = (event) => console.log(event.data); // { oldLevel: 'info', newLevel: 'warn' }

log.on('levelChange', handler);
log.setLevel('warn');
```

### `off(type, handler) => void`

| 参数      | 类型                 | 必填 | 默认值 | 说明                                           |
| --------- | -------------------- | ---- | ------ | ---------------------------------------------- |
| `type`    | `LoggerEventType`    | 是   | —      | 事件类型。                                     |
| `handler` | `LoggerEventHandler` | 是   | —      | 要移除的函数；它在该事件上的所有注册都会移除。 |

**返回** `void` — 移除一个从未注册过的函数是空操作。

**抛出** — 从不抛出。

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({ name: 'app' });
const handler = () => console.log('level changed');

log.on('levelChange', handler);
log.off('levelChange', handler);
log.setLevel('debug'); // 已无监听器
```

### `addSink(sink) => () => void`

| 参数   | 类型      | 必填 | 默认值 | 说明                                      |
| ------ | --------- | ---- | ------ | ----------------------------------------- |
| `sink` | `LogSink` | 是   | —      | 每条被输出的日志都会收到一个 `LogEntry`。 |

**返回** `() => void` — 取消注册的函数，重复调用无副作用。

**抛出** — 从不抛出。sink 抛错会以 `onError(error, 'sink')` 上报，其余 sink 继续执行。

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({ name: 'app' });
const entries = [];

const stop = log.addSink((entry) => entries.push(entry));
log.info('charged', { orderId: 'A-1' }); // entries[0].data 是 [{ orderId: 'A-1' }]
stop();
```

### `formatEntry(entry) => string`

| 参数    | 类型       | 必填 | 默认值 | 说明                                                              |
| ------- | ---------- | ---- | ------ | ----------------------------------------------------------------- |
| `entry` | `LogEntry` | 是   | —      | 要渲染的条目。logger 不会补自己的 name，渲染用的是 `entry.name`。 |

**返回** `string` — 与控制台纯文本模式完全一致，遵循 `console.timestamp`、`format.timestampFormat`、`format.timeZone`、`format.includeStack`、`format.includeName` 与 `format.formatter`。`console.colors` 被忽略：结果始终是纯文本。

**抛出** — 从不抛出。自定义 formatter 抛错会以 `onError(error, 'formatter')` 上报，并回退内置格式。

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

| 参数      | 类型            | 必填 | 默认值 | 说明                                                                |
| --------- | --------------- | ---- | ------ | ------------------------------------------------------------------- |
| `options` | `LoggerOptions` | 是   | —      | `level`、`console`、`format`、`errorHandling`、`sinks` 的任意子集。 |

**返回** `void` — 只应用你传入的键。`level` 与 `setLevel()` 一样校验，`sinks` 是追加，`name` 被忽略（它在构造时就固定了）。

**抛出** — 从不抛出。

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({ name: 'app', level: 'info' });
const child = log.child('http');

log.updateConfig({ level: 'error', console: { enabled: false } });
child.getLevel(); // 'error' —— 实时继承
```

### `configureFormat(options) => void`

| 参数      | 类型                     | 必填 | 默认值 | 说明                                     |
| --------- | ------------------------ | ---- | ------ | ---------------------------------------- |
| `options` | `Partial<FormatOptions>` | 是   | —      | 要设置的格式化选项；未传的键保留继承值。 |

**返回** `void` — 按 key 解析，因此只覆盖一项时其余项仍然继承。给某个键传 `undefined` 会恢复继承值/默认值，这也是摘掉自定义 `formatter` 的方式。

**抛出** — 从不抛出。

```ts
import { Logger, type LogEntry } from '@chaeco/lite-log';

const log = new Logger({ name: 'app' });

log.configureFormat({ formatter: (entry: LogEntry) => `[${entry.level}] ${entry.message}` });
log.info('custom'); // 控制台显示 '[info] custom'

log.configureFormat({ formatter: undefined }); // 回到内置格式
```

### `configureErrorHandling(options) => void`

| 参数      | 类型                   | 必填 | 默认值 | 说明                      |
| --------- | ---------------------- | ---- | ------ | ------------------------- |
| `options` | `ErrorHandlingOptions` | 是   | —      | 只有 `onError` 一个字段。 |

**返回** `void` — 替换本 logger 的生效处理器。传 `{ onError: undefined }` 会关掉本 logger 的处理，且**不再**继承父级处理器。

**抛出** — 从不抛出，包括你自己的 `onError` 抛错：它会被捕获，避免递归。

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({
  name: 'app',
  errorHandling: { onError: (error, context) => console.warn(context, error.message) },
});

log.configureErrorHandling({ onError: undefined }); // 从此内部错误被静默吞掉
```

### `logger`

默认的 `Logger` 实例。name 为 `app`，继承内置阈值 `info`，并自带一个 `errorHandling.onError`：把 `[lite-log] <context>: <message>` 写入 `console.warn`。它同时以默认导出和具名 `logger` 导出。

```ts
import logger, { logger as namedLogger, Logger } from '@chaeco/lite-log';

console.log(logger === namedLogger); // true
console.log(logger instanceof Logger); // true
```

### 类型

其余导出类型：等级联合类型、条目与事件的结构，以及 sink 与监听器的签名。

**`LogLevel`**

| 取值       | 含义                                                       |
| ---------- | ---------------------------------------------------------- |
| `'debug'`  | 最详细的级别。                                             |
| `'info'`   | 正常运行信息；默认阈值。                                   |
| `'warn'`   | 可恢复的问题。                                             |
| `'error'`  | 失败。                                                     |
| `'silent'` | 仅作阈值：压制所有条目。`LogEntry` 永远不会带 `'silent'`。 |

运行时比较顺序：`debug` < `info` < `warn` < `error` < `silent`。运行时按大小写不敏感匹配（`'WARN'` 可用），但 TypeScript 类型只接受小写。

**`LogMethod`**

`'debug' | 'info' | 'warn' | 'error'` — `LogEntry` 可能带的等级。`'silent'` 不在其中，因为它是阈值而不是等级。

**`LogEntry`**

| 字段        | 类型        | 必填 | 说明                                                                                                           |
| ----------- | ----------- | ---- | -------------------------------------------------------------------------------------------------------------- |
| `level`     | `LogMethod` | 是   | 条目等级。                                                                                                     |
| `message`   | `string`    | 是   | 消息字符串；首个参数既不是字符串也不是 `Error` 时为 `''`。                                                     |
| `timestamp` | `string`    | 是   | UTC ISO 8601 字符串（`new Date().toISOString()`）。渲染时按 `format.timeZone` 转换。                           |
| `name`      | `string`    | 否   | logger 名称；logger 没有 name 时该字段不出现。                                                                 |
| `file`      | `string`    | 否   | 调用方文件；`http(s)` 堆栈保留 pathname 与 query，`file://` 堆栈还原为文件系统路径。仅在抓取了调用位置时出现。 |
| `line`      | `number`    | 否   | 调用方行号，堆栈帧带行号时才有。                                                                               |
| `data`      | `unknown[]` | 否   | 消息之后的参数；没有额外参数时为 `undefined`。                                                                 |

`data` 始终是“消息之后的参数”，首个参数不是字符串时则是整个参数列表：

| 调用                    | `data`       |
| ----------------------- | ------------ |
| `log.info('msg')`       | `undefined`  |
| `log.info('msg', a, b)` | `[a, b]`     |
| `log.error(err)`        | `[err]`      |
| `log.error(err, ctx)`   | `[err, ctx]` |
| `log.info({ a: 1 })`    | `[{ a: 1 }]` |

**`LogSink`**

`(entry: LogEntry) => void` — 每条被输出的日志调用一次，作用范围是记录日志的 logger 以及所有注册了 sink 的祖先（祖先在前）。与 `console.enabled` 无关。

**`LoggerEventType`**

`'levelChange'` — 唯一的事件类型。由 `setLevel()` 和 `updateConfig({ level })` 在生效等级真的变化时触发。

**`LoggerEvent`**

| 字段        | 类型              | 必填 | 说明                                                   |
| ----------- | ----------------- | ---- | ------------------------------------------------------ |
| `type`      | `LoggerEventType` | 是   | 事件类型。                                             |
| `message`   | `string`          | 是   | 可读文案，例如 `Log level changed from info to warn`。 |
| `timestamp` | `string`          | 是   | UTC ISO 8601 字符串。                                  |
| `data`      | `unknown`         | 否   | 载荷；`levelChange` 下是 `{ oldLevel, newLevel }`。    |

**`LoggerEventHandler`**

`(event: LoggerEvent) => void` — `on()` 与 `off()` 接受的监听器签名。

## 行为

每次调用 `debug()` / `info()` / `warn()` / `error()` 都走同一条管线。下面每一节对应一个语义主题：调用管线、级别过滤、子 logger 继承、颜色与降级、sink 与 formatter 的顺序、时间戳与时区、运行时改配置，以及热路径开销。

### 调用管线

按以下顺序执行：

1. **阈值判断** — 先比较生效等级。低于阈值的条目在读取参数之前就返回，因此不格式化、不序列化。
2. **参数归一** — 首个字符串成为 `message`；首个 `Error` 让 `message` 取 `err.message` 且它仍留在 `data`；其余参数组成 `data`。
3. **调用位置解析** — 仅当 `format.includeStack` 为 `true`。固定跳过三帧（`getCallerInfo` → `log` → 级别方法），因此用户自己写的同名 `log` / `error` 包装函数不会让归属错位。
4. **条目构造** — `LogEntry.timestamp` 始终是 `new Date().toISOString()`，即 UTC ISO 8601 字符串。
5. **控制台输出** — 仅当 `console.enabled` 解析为 `true`。自定义 `format.formatter` 优先；否则由内置格式化器拼出 `[时间戳] [名称] LEVEL (文件:行) 消息 data…`。
6. **Sink** — 本 logger 与其所有祖先上的 sink，祖先在前，逐个 `try/catch` 调用。

### 级别过滤

阈值比较发生在最前面，因此被过滤的条目只花一次比较，不格式化、不序列化，也不抓堆栈。

| 主题         | 实际语义                                                                                                                                                                                   |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 级别变更时序 | `setLevel()` 对下一次调用即生效，包括没有自带 `level` 的后代发出的调用。`levelChange` 监听器在新等级生效之后执行——在监听器里调用 `getLevel()` 已经拿到新值；等级没有真正变化时不触发事件。 |

### 子 logger 继承

`child()` 只保存你传入的覆盖项，其余项在调用时沿父链解析。

| 主题           | 实际语义                                                                                                                                                                                                                                |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 子 logger 继承 | `child()` 只保存你传入的覆盖项。`level`、`console.*`、`format.*` 与 `errorHandling` 在调用时沿父链解析，因此父级之后的 `setLevel()` / `updateConfig()` / `configureFormat()` 立刻作用于整棵树。创建时传入的覆盖项固定在该子 logger 上。 |

### 颜色与降级

彩色模式通过 `%c` CSS 渲染，并把原始参数对象原样交给 console；纯文本模式把所有内容序列化成一行。

| 主题     | 实际语义                                                                                                                                                                                                                 |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 颜色降级 | 彩色输出是 `%c` CSS。`console.colors` 仅在 `window` 与 `window.document` 同时存在时默认为 `true`，所以 Node、Web Worker 与 SSR 都输出纯文本。在这些环境强行设置 `colors: true` 会把字面量 `%c` 与 CSS 字符串打进控制台。 |
| 数据渲染 | 纯文本模式即时序列化 `data`：对象变 JSON，`Error` 变 `[Error: message]`，`BigInt` 变 `1n`，循环引用变 `[Circular]`。彩色模式把原始对象原样交给 console。                                                                 |

### sink 与 formatter 的顺序

先写控制台，再依次调用所有 sink；自定义 formatter 决定两条路径上的控制台文本。

| 主题                 | 实际语义                                                                                                                                                                   |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 控制台与 sink 的顺序 | 先控制台，后 sink。无论 `console.enabled` 是否为 `true`，sink 都会执行；所有 sink 收到同一个 `LogEntry` 对象——由不同模块维护时请先拷贝再修改。                             |
| sink 注册            | 构造函数与 `updateConfig()` 里的 `sinks` 都是追加，不是替换。`child({ sinks })` 会把数组拷贝到子 logger，因此这些 sink 只看到该子 logger 的日志。                          |
| Formatter 优先级     | 自定义 `format.formatter` 同时替换控制台与 `formatEntry()` 的内置文本。它收到条目并必须返回字符串；抛错会以 `onError(error, 'formatter')` 上报，该条日志改用内置格式渲染。 |

### 时间戳与时区

条目始终携带 UTC ISO 8601 时间戳；展示格式与时区在渲染时才应用。

| 主题       | 实际语义                                                                                                                                                                                                                                            |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 时间戳时区 | `LogEntry.timestamp` 是 UTC ISO 8601。展示用 `format.timestampFormat`（默认 `'time'`，即 `HH:mm:ss.mmm`）与 `format.timeZone`（默认 `'local'`），因此 `'time'` 与 `'datetime'` 输出宿主本地时间；`'iso'` 始终输出 UTC 字符串，`timeZone` 对它无效。 |

### 运行时改配置

构造完成后仍可改配置，唯一不会变的是它的名称。

| 主题 | 实际语义                                                                                                                                    |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 名称 | 构造时固定。`updateConfig({ name })` 被忽略，因此已存在的子 logger 保留创建时的前缀。                                                       |
| 事件 | 只有一种：`levelChange`。同一处理器重复注册只保存一份；`off()` 移除该函数的所有注册；监听器从快照上调用，因此分发过程中增删监听器是安全的。 |

### 热路径开销

每次调用都由一次数值比较把关，真正输出的调用里主要开销是抓堆栈。

| 主题 | 实际语义                                                                                                                         |
| ---- | -------------------------------------------------------------------------------------------------------------------------------- |
| 开销 | `includeStack: true` 时每条被输出的日志都要抓一个 `Error` 堆栈，这是一次调用里的主要开销。低于阈值的条目只做一次数值比较就返回。 |

## 错误

本库从不抛异常：下面每种失败都通过 `errorHandling.onError` 或 `console.warn` 上报，日志流程继续。

| 报错 / 消息                                                                                   | 触发条件                                                                                  | 处理方式                                                                                                   |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `[lite-log] Unknown log level "<value>" — expected debug \| info \| warn \| error \| silent.` | `level` 选项、`setLevel()` 或 `updateConfig({ level })` 收到联合类型之外的值。            | 该值被拒绝：`setLevel()` 保留当前等级，构造函数保留继承值或默认的 `info`，并向 `console.warn` 写一行告警。 |
| `onError(error, 'formatter')`                                                                 | 自定义 `format.formatter` 抛错。                                                          | 该条日志改用内置格式；控制台与 sink 仍会收到它。                                                           |
| `onError(error, 'eventHandler')`                                                              | `on()` 注册的监听器抛错。                                                                 | 其余监听器继续执行；日志调用不受影响。                                                                     |
| `onError(error, 'sink')`                                                                      | `addSink()` 注册的 sink 抛错。                                                            | 其余 sink 继续执行；控制台输出不受影响。                                                                   |
| `[lite-log] <context>: <message>`                                                             | 内部错误到了默认 `logger` 实例，由它内置的 `onError` 打印。                               | 向 `console.warn` 打印一次，绝不重抛。自己 `new` 出来的 logger 在你传入处理器之前不会有任何处理。          |
| _无输出_                                                                                      | 发生内部错误，而 `errorHandling.onError` 未设置（或用 `{ onError: undefined }` 关掉了）。 | 设计上静默吞掉。开发期请提供 `onError` 以便看到内部失败。                                                  |

## 兼容性

| 项目               | 取值                                                                   | 说明                                                                                                        |
| ------------------ | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Node（运行时）     | `>=20`                                                                 | 写在 `engines.node` 里。运行时不使用任何 Node 专有 API。                                                    |
| Node（仓库工具链） | `^22.12 \|\| ^24 \|\| >=26`                                            | vitest 5 的要求；CI 跑 22.x、24.x、26.x。更老的 Node 不在工具链支持范围内，这限制的是开发环境而不是运行时。 |
| 浏览器             | 任何提供 `console`、`Map`、`WeakSet` 与 `Error.stackTraceLimit` 的引擎 | 构建目标是 ES2018。V8 与 SpiderMonkey 的堆栈格式都能解析。                                                  |
| Web Worker         | 支持                                                                   | 因为不存在 `window`，彩色模式默认关闭。                                                                     |
| SSR / 非浏览器     | 支持                                                                   | 输出纯文本，只依赖 `console` 与 `URL`。                                                                     |
| ESM                | `import logger, { Logger } from '@chaeco/lite-log'`                    | 产物是 `dist/index.js`。                                                                                    |
| CJS                | `const { Logger, logger } = require('@chaeco/lite-log')`               | 产物是 `dist/index.cjs`。                                                                                   |
| UMD                | `<script src="…/index.umd.js">`                                        | 暴露全局 `LiteLog`，含 `LiteLog.logger`、`LiteLog.Logger`、`LiteLog.default`。                              |
| 类型               | `dist/index.d.ts` 与 `dist/index.d.cts`                                | 自带类型：`.d.ts` 给 `import`，`.d.cts` 给 `require`。                                                      |
| 运行时依赖         | 零                                                                     | `package.json` 没有 `dependencies`，并标记 `sideEffects: false`。                                           |

## 文档

| 文件                               | 内容                                                                                      |
| ---------------------------------- | ----------------------------------------------------------------------------------------- |
| [README.md](README.md)             | 英文版 README：安装、快速开始、逐符号 API 契约、行为、错误、兼容性。                      |
| [README.zh-CN.md](README.zh-CN.md) | 中文版 README，章节、表格与代码块与英文版一一对应。                                       |
| [CHANGELOG.md](CHANGELOG.md)       | 版本历史与每个版本的破坏性变更。                                                          |
| [AGENTS.md](AGENTS.md)             | 仓库地图、命令、约定、坑点以及给编码 agent 的验证清单。                                   |
| [llms.txt](llms.txt)               | 手写、面向 LLM 的索引：快速事实、最小示例、文档链接、API 清单、约束。                     |
| [llms-full.txt](llms-full.txt)     | 由 `llms.txt`、`README.md`、`ARCHITECTURE.md` 拼接生成（`npm run docs:llms`），不要手改。 |
| [ARCHITECTURE.md](ARCHITECTURE.md) | 中英双语深入说明：模块分层、配置沿父链解析、日志管线、调用位置解析、构建产物、质量门槛。  |

## 许可证

MIT —— 见 [LICENSE](./LICENSE)。
