# lite-log

[![install via GitHub](https://img.shields.io/badge/install-github-4f46e5?logo=github)](https://github.com/chaeco/lite-log)
[![CI](https://github.com/chaeco/lite-log/actions/workflows/ci.yml/badge.svg)](https://github.com/chaeco/lite-log/actions/workflows/ci.yml)
[![npm bundle size](https://img.shields.io/bundlephobia/minzip/@chaeco/lite-log?color=06b6d4&label=minzipped)](https://bundlephobia.com/package/@chaeco/lite-log)
[![license](https://img.shields.io/github/license/chaeco/lite-log?color=10b981)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![zero deps](https://img.shields.io/badge/dependencies-zero-f59e0b)](./package.json)

基于 TypeScript 编写、零运行时依赖的轻量前端日志库。  
由 [@chaeco/logger](https://github.com/chaeco/logger) 剥离文件系统层而来，面向纯浏览器环境。

[English](./README.md) | [架构说明](./ARCHITECTURE.md)

## 特性

- **日志级别**：`debug` / `info` / `warn` / `error` / `silent`，运行时可变
- **浏览器彩色输出**：原生 `%c` CSS；非浏览器主线程（Node、Worker、SSR）自动降级为纯文本
- **调用位置**：按固定帧数跳过内部帧（不猜方法名），有界解析 + V8 `stackTraceLimit` 快速路径
- **子 Logger**：`logger.child('name')` 创建命名空间子 logger，配置**实时继承**——父级改等级/关控制台会作用于整棵树
- **事件钩子**：`on` / `off` 监听 `levelChange` 等内部事件
- **Sink（日志出口）**：`addSink()` 拿到结构化 `LogEntry`，用于上报、缓冲、脱敏，与控制台输出互不影响
- **自定义 formatter**：`format.formatter` 收到完整 `LogEntry`；运行时传 `formatter: undefined` 即可摘掉
- **默认本地时间**：`timeZone: 'local'`，需要机器可读时可用 `'utc'`
- **多份构建产物**：ESM / CJS / UMD（已压缩），附带 `.d.ts` + `.d.cts`，零运行时依赖

## 安装

```bash
npm install @chaeco/lite-log
```

CDN / script 标签（UMD 构建，全局变量 `LiteLog`）：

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
logger.debug('Fetched user', { userId: 123 });
logger.warn('Slow response detected');
logger.error('Request failed', new Error('timeout'));

// 直接传 Error：自动提取 message，并保留原始堆栈
logger.error(new Error('unexpected state'));
```

输出（浏览器彩色模式）：

```
[11:04:05.678] [app] INFO  (src/App.tsx:12) App started
```

## 创建独立 Logger

```ts
import { Logger } from '@chaeco/lite-log';

const log = new Logger({
  name: 'payment',
  level: 'debug',
  console: { colors: true, timestamp: true },
});

log.info('Payment request', { amount: 100 });
```

## 子 Logger

子 logger **不复制**父级配置，而是在调用时沿父链解析，因此父级后续的变更会实时生效：

```ts
const log = new Logger({ name: 'app', level: 'info' });
const httpLog = log.child('http');

log.setLevel('debug'); // httpLog 也变为 debug
log.updateConfig({ console: { enabled: false } }); // httpLog 一并静默

// 显式覆盖只固定在该子 logger 上，不受父级后续变更影响
const verbose = log.child('verbose', { level: 'debug' });
const silentChild = log.child('silent', { console: { enabled: false } });
```

名称前缀逐级拼接：`app:http:request`。

## 热路径

```ts
if (log.isLevelEnabled('debug')) {
  log.debug('expensive payload', buildPayload());
}
```

被等级过滤掉的日志开销约 0.1 µs：参数根本不会被处理。

## Sink（日志出口）

Sink 是让日志离开库的正确姿势（批量上报、环形缓冲、PII 脱敏……）。无论控制台是否开启，sink 都会收到同一条结构化日志：

```ts
const remove = log.addSink((entry) => {
  transport.enqueue({ ...entry, data: scrub(entry.data) });
});

// entry.data 始终是“消息之后的额外参数”数组
log.info('charged', { orderId }); // data: [{ orderId }]

remove(); // 取消注册
```

所有 sink 收到同一个 `entry` 对象——由不同模块维护时请先拷贝再修改。

某个 sink 抛错会经 `errorHandling.onError`（context 为 `'sink'`）上报，不会影响其它 sink。父级注册的 sink 会收到子 logger 的日志。

## 自定义 Formatter

```ts
import { Logger, LogEntry } from '@chaeco/lite-log';

const log = new Logger({
  name: 'app',
  format: {
    formatter: (entry: LogEntry) =>
      `[${entry.level.toUpperCase()}] ${entry.name} — ${entry.message}`,
  },
});

// 运行时恢复内置格式
log.configureFormat({ formatter: undefined });
```

提供 `format.formatter` 后会**完全替换**控制台输出。formatter 抛错时经 `onError`（context 为 `'formatter'`）上报，并回退内置格式，日志不会丢。

## 事件监听

```ts
const handler = (event) => {
  console.log('Level changed', event.data);
};

log.on('levelChange', handler);
log.setLevel('warn');

// 移除该 handler 的所有注册
log.off('levelChange', handler);
```

## 运行时更新配置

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

## LogEntry 接口

```ts
interface LogEntry {
  level: LogMethod; // 'debug' | 'info' | 'warn' | 'error'
  message: string; // 日志消息
  timestamp: string; // ISO 8601 时间戳（UTC——展示时按 timeZone 转换）
  name?: string; // Logger 名称
  file?: string; // 调用方文件路径（浏览器里是 URL pathname）
  line?: number; // 调用方行号
  data?: unknown[]; // 额外参数，见下表
}
```

`data` 始终是“消息之后的额外参数”数组；第一个参数不是字符串时，就是整个参数列表：

| 调用                    | `data`       |
| ----------------------- | ------------ |
| `log.info('msg')`       | `undefined`  |
| `log.info('msg', a, b)` | `[a, b]`     |
| `log.error(err)`        | `[err]`      |
| `log.error(err, ctx)`   | `[err, ctx]` |
| `log.info({ a: 1 })`    | `[{ a: 1 }]` |

## LoggerOptions 参考

| 选项                     | 类型                                      | 默认值        | 说明                                                                  |
| ------------------------ | ----------------------------------------- | ------------- | --------------------------------------------------------------------- |
| `name`                   | `string`                                  | —             | 输出中的 logger 名称（仅构造时设置）                                  |
| `level`                  | `LogLevel`                                | `'info'`      | 最低输出等级（非法值会告警并保留原等级）                              |
| `console.enabled`        | `boolean`                                 | `true`        | 是否输出到控制台                                                      |
| `console.colors`         | `boolean`                                 | 浏览器 `true` | `%c` 彩色输出；Node / Worker 默认 `false`                             |
| `console.timestamp`      | `boolean`                                 | `true`        | 是否显示时间戳前缀                                                    |
| `format.timestampFormat` | `'iso' \| 'time' \| 'datetime'`           | `'time'`      | 时间戳格式（`'time'` → `HH:mm:ss.mmm`）                               |
| `format.timeZone`        | `'local' \| 'utc'`                        | `'local'`     | `time` / `datetime` 的时区；`iso` 始终为 UTC                          |
| `format.formatter`       | `(entry: LogEntry) => string`             | —             | 自定义格式化；替换默认输出（传 `undefined` 清除）                     |
| `format.includeStack`    | `boolean`                                 | `true`        | 是否附加调用位置（仅在为 true 时计算调用栈）                          |
| `format.includeName`     | `boolean`                                 | `true`        | 是否附加 logger 名称                                                  |
| `format.enabled`         | `boolean`                                 | —             | **已废弃**——提供 `formatter` 即自动生效                               |
| `sinks`                  | `LogSink[]`                               | —             | 结构化日志出口，与控制台无关                                          |
| `errorHandling.onError`  | `(error: Error, context: string) => void` | —             | 内部错误：formatter / 事件监听器 / sink 抛错；传 `undefined` 停止继承 |

## Logger API

| 方法                     | 签名                                                                                        | 说明                              |
| ------------------------ | ------------------------------------------------------------------------------------------- | --------------------------------- |
| `debug`                  | `(...args: unknown[]) => void`                                                              | debug 级别（走 `console.debug`）  |
| `info`                   | `(...args: unknown[]) => void`                                                              | info 级别                         |
| `warn`                   | `(...args: unknown[]) => void`                                                              | warn 级别                         |
| `error`                  | `(...args: unknown[]) => void`                                                              | error 级别                        |
| `isLevelEnabled`         | `(level: LogLevel) => boolean`                                                              | 热路径判级，开销极低              |
| `setLevel`               | `(level: LogLevel) => void`                                                                 | 修改当前等级                      |
| `getLevel`               | `() => LogLevel`                                                                            | 读取生效等级（含继承）            |
| `child`                  | `(name: string, options?: { level?, format?, errorHandling?, console?, sinks? }) => Logger` | 创建命名空间子 logger（实时继承） |
| `on` / `off`             | `(type, handler) => void`                                                                   | 注册 / 移除事件监听               |
| `addSink`                | `(sink: LogSink) => () => void`                                                             | 注册日志出口                      |
| `formatEntry`            | `(entry: LogEntry) => string`                                                               | 将一条日志渲染为纯文本            |
| `updateConfig`           | `(options: LoggerOptions) => void`                                                          | 部分更新任意配置                  |
| `configureFormat`        | `(options: Partial<FormatOptions>) => void`                                                 | 仅更新格式化配置                  |
| `configureErrorHandling` | `(options: ErrorHandlingOptions) => void`                                                   | 仅更新错误处理                    |

## 性能提示

- **调用位置是主要开销。** `includeStack: true` 时每条日志要抓一次调用栈（笔记本约 10 µs，低端手机更高）。开发期值得开；生产请设 `includeStack: false`（或把 `level` 提到 `'warn'`）。
- 低于当前等级的日志约 0.1 µs——不格式化、不序列化。
- V8 上抓栈期间会临时降低 `Error.stackTraceLimit`（立即还原，且绝不会抬高你设置的更小值）。
- 纯文本模式会即时序列化 `data`；彩色模式则把对象原样交给 console。

## 构建

```bash
npm run build          # 生成 dist/（ESM + CJS + UMD + d.ts + d.cts）
npm run build:watch    # 监听模式
npm run typecheck      # 检查 src 与 tests
npm run test           # 运行测试
npm run test:coverage  # 带覆盖率
npm run lint           # eslint
npm run verify:pack    # publint —— 校验 package exports
```

开发环境要求 Node ≥ 22.12（vitest 5）。发布产物目标是 ES2018，零运行时依赖，不使用任何 Node 专有 API。

## 目录结构

```
src/
├── index.ts              # 公共出口与默认 logger（name: 'app'，level: 'info'）
├── core/
│   ├── logger.ts         # Logger 类
│   └── types.ts          # 全部对外类型定义
└── utils/
    ├── caller-info.ts    # 调用栈解析（有界 LRU 缓存）
    ├── color-utils.ts    # 浏览器 %c CSS 颜色常量
    └── formatter.ts      # 无状态格式化：控制台参数 / 纯文本
tests/
├── docs.test.ts          # 文档契约：公共 API、 bilingual 对齐、终端演示 JSON
└── …                     # 各模块行为测试
scripts/
└── finalize-dist.mjs     # 生成 index.d.cts 并打印产物体积
```

## AI 工具使用建议

当 AI 编码助手生成使用 lite-log 的代码时，遵循以下约定：

- **每个模块一个 logger** —— 用 `log.child('module-name')`，而不是一个全局实例到处用
- **生产等级** —— 生产构建把 `level` 设为 `'error'`（最多 `'warn'`）
- **直接传 Error 对象** —— `log.error(err)` 保留堆栈；不要只传 `.message`
- **热路径先判级** —— `if (log.isLevelEnabled('debug')) …`
- **自定义 formatter 返回字符串** —— 不要在 formatter 里调用 `console.log`
- **只改一个配置项时优先 `updateConfig()`**，不要重建 `new Logger()`
- **事件与 sink 要清理** —— 不用时调用 `off()` / `addSink()` 返回的取消函数

完整 API 见[快速开始](#快速开始)与 [LoggerOptions 参考](#loggeroptions-参考)。
