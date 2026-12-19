---
title: lite-log architecture
summary: How @chaeco/lite-log is layered and what it does per log call — config resolution through the parent chain, the log pipeline, caller resolution, child loggers, build outputs and quality gates.
tags:
  - architecture
  - logging
  - browser
  - typescript
  - rollup
---

# Architecture / 架构说明

[English](#architecture-overview) | [中文](#架构说明)

---

## 架构说明

### 分层

```
src/index.ts                公共出口：默认 logger + 类型再导出
├── core/logger.ts          Logger：唯一的配置持有者 + 日志管线
│   ├── utils/caller-info.ts    调用位置解析（确定性帧跳过 / 有界解析 / LRU）
│   ├── utils/formatter.ts      无状态格式化（控制台参数 / 纯文本）
│   └── utils/color-utils.ts    %c CSS 颜色常量
└── core/types.ts           公共类型（LogLevel / LogMethod / LogEntry / LogSink …）
```

依赖方向只有一条：`logger → utils`。utils 不反向依赖 logger，因此可以单独测试（包括用伪造堆栈验证帧过滤）。

### 配置模型：只有一个配置持有者

配置不再由 Logger 和 Formatter 各持一半。`Logger` 保存自己的**覆盖项**，读取时沿父链解析：

```
child.level        → 自身 level        → 父级 level        → 'info'
child.console      → 自身 console 覆盖 → 父级 console 覆盖 → 环境默认值
child.format       → 自身 format 覆盖  → 父级 format 覆盖  → 内置默认值
child.onError      → 自身 onError      → 父级 onError      → 无
```

因此 `child()` 不复制配置快照：父级 `setLevel()` / `updateConfig({ console })` / `configureFormat()` 会实时作用于整棵子树；创建时显式传入的覆盖项固定在该子级上。调用 `setLevel()` 设置与当前相同的值不会改变继承关系。format 选项按 key 解析，所以"只覆盖颜色、其余继承"是成立的。

### 日志调用流程

```
用户代码
  │
  │ logger.info('message', a, b)
  ▼
Logger.log('info', ...)
  │
  ├─ 1. isLevelEnabled('info') ──► 低于阈值直接返回（不捕获堆栈、不格式化）
  │
  ├─ 2. 参数归一
  │       message = 首参数是字符串时取该字符串，是 Error 时取其消息，否则为空串
  │       data    = 首参数为字符串时只保留其余参数，否则全部保留；没有数据则为 undefined
  │
  ├─ 3. 调用位置（includeStack 为 true 时）
  │       CallerInfoHelper.getCallerInfo(3)
  │       · 固定跳过 getCallerInfo / log / info 三帧
  │       · 只解析目标帧附近的行（有界），LRU 缓存
  │       · V8 上临时降低 Error.stackTraceLimit（立即还原、只降不升）
  │
  ├─ 4. 构造 LogEntry { level, message, timestamp, name, file?, line?, data? }
  │       timestamp 始终是 UTC ISO 字符串；展示时按 format.timeZone 转换
  │
  ├─ 5. 控制台（console.enabled）
  │       自定义 formatter 优先 → 抛错则 onError('formatter') + 回退默认格式
  │       否则 formatConsoleMessage(entry, settings)
  │         ├── 无彩色：buildPlainText() → [string]
  │         └── 彩色：  [ '%c…' 格式串, ...样式, message, ...data ]
  │                      消息与数据不参与格式串拼接，% 不会被 console 解释
  │
  └─ 6. Sink（父链上通过 addSink 注册的所有 sink）
          按从父到子的顺序创建订阅快照，再逐一派发；增删从下一次派发生效。
          每次注册可单独取消；sink 抛错或返回的 Promise 被拒绝时走 onError('sink')，不影响其他 sink。
```

### 调用位置解析

```
getCallerInfo(skipFrames)
  ├─ 帧数是确定的：Logger 固定传 3，不按方法名匹配（用户函数叫 log/error 也不会错位）
  ├─ 缓存键 = skip + 目标帧所在的前缀行（有界）
  ├─ 只有“目标帧恰好落在理论位置”时才写缓存
  │     被 node_modules / node:internal 过滤过 → 不缓存（避免跨调用点污染）
  ├─ 目标帧缺位置信息时才向后扫描有限帧数
  └─ 路径处理：C:\… 原样保留；file:// 还原为文件路径；http(s):// 保留路径与查询串
```

### 子 Logger

```
new Logger({ name: 'app', level: 'info' })
  │
  ├─ .child('payment')            → name: 'app:payment'，无覆盖项
  │     父级 setLevel('debug')     → 子级实时变为 debug
  │
  └─ .child('payment', { level: 'error' })
        显式覆盖固定在该子级；父级后续变更不再影响它
```

### 构建产物

```
dist/
├── index.js          ESM（preserveModules，含 sourcemap）
├── index.cjs         CommonJS（preserveModules，含 sourcemap）
├── index.umd.js      UMD（已压缩，script 标签 / CDN）→ window.LiteLog
├── index.d.ts        ESM 类型声明
├── index.d.cts       CJS 类型声明（node16 的 require 侧）
└── **/*.js.map       sourcemap
```

`package.json` 用条件导出分别指向 `import` / `require` 的类型与实现；`unpkg` / `jsdelivr` 指向 UMD，`browser` 指向 ESM。

### 质量门槛

- `npm test` — 单元测试（含公共入口、伪造堆栈的帧过滤、文档一致性）
- `npm run typecheck` — `src` + `tests` 都检查
- `npm run lint` / `npm run format:check`
- `npx publint` — package exports 校验
- CI 构建后 `git status --porcelain dist` 必须为空 —— 提交的产物必须与源码一致

---

## Architecture Overview

### Layers

```
src/index.ts                Public entry: default logger + type re-exports
├── core/logger.ts          Logger: single config owner + log pipeline
│   ├── utils/caller-info.ts    Caller resolution (deterministic skip / bounded parse / LRU)
│   ├── utils/formatter.ts      Stateless formatting (console args / plain text)
│   └── utils/color-utils.ts    %c CSS colour constants
└── core/types.ts           Public types (LogLevel / LogMethod / LogEntry / LogSink …)
```

Dependencies point one way: `logger → utils`. Utils never import the logger, so they are testable in isolation (including fabricated stacks for frame filtering).

### Config model: a single owner

`Logger` stores its own **overrides** and resolves them through the parent chain:

```
child.level        → own level        → parent level        → 'info'
child.console      → own console      → parent console      → environment default
child.format       → own format       → parent format       → built-in default
child.onError      → own onError      → parent onError      → none
```

`child()` therefore stores no config snapshot: `setLevel()` / `updateConfig({ console })` / `configureFormat()` on the parent apply to the whole tree immediately, while explicit creation overrides stay pinned. Calling `setLevel()` with the current level does not change inheritance. Format options resolve per key, so "override only colours, inherit the rest" works.

### Log call flow

```
User code
  │
  │ logger.info('message', a, b)
  ▼
Logger.log('info', ...)
  │
  ├─ 1. isLevelEnabled('info') ──► below threshold → return (no stack capture or formatting)
  │
  ├─ 2. Argument normalisation
  │       message = leading string or leading Error's message, otherwise empty
  │       data    = args except a leading string; includes a leading Error; absent if empty
  │
  ├─ 3. Caller info (when includeStack is true)
  │       CallerInfoHelper.getCallerInfo(3)
  │       · skips getCallerInfo / log / info deterministically
  │       · parses only the frames near the target (bounded), LRU cached
  │       · lowers Error.stackTraceLimit on V8 (restored immediately, never raised)
  │
  ├─ 4. Build LogEntry { level, message, timestamp, name, file?, line?, data? }
  │       timestamp is always a UTC ISO string; rendering honours format.timeZone
  │
  ├─ 5. Console (console.enabled)
  │       custom formatter first → on throw: onError('formatter') + default format
  │       otherwise formatConsoleMessage(entry, settings)
  │         ├── plain:  buildPlainText() → [string]
  │         └── colour: [ '%c…' format string, ...styles, message, ...data ]
  │                      message/data are never spliced into the format string,
  │                      so user % sequences are not interpreted by console
  │
  └─ 6. Sinks (everything registered via addSink on the parent chain)
          snapshot all registrations from root to child before delivery; changes
          apply next time. Each registration has its own removal function.
          Report synchronous failures and returned promise rejections via onError('sink'); never await delivery.
```

### Caller resolution

```
getCallerInfo(skipFrames)
  ├─ deterministic frame count: Logger always passes 3 (no method-name matching,
  │     so user functions named log/error cannot shift attribution)
  ├─ cache key = skip + the leading stack lines up to the target (bounded)
  ├─ caches only when the target frame sits at its theoretical position
  │     filtered frames (node_modules / node:internal) → not cached (no cross-site pollution)
  ├─ scans a bounded number of extra frames only when the target lacks a position
  └─ paths: C:\… untouched; file:// restored to a file path; http(s):// keeps path and query
```

### Child loggers

```
new Logger({ name: 'app', level: 'info' })
  │
  ├─ .child('payment')            → name: 'app:payment', no overrides
  │     parent.setLevel('debug')   → child follows immediately
  │
  └─ .child('payment', { level: 'error' })
        the override is pinned to that child; later parent changes do not apply
```

### Build outputs

```
dist/
├── index.js          ESM (preserveModules, sourcemapped)
├── index.cjs         CommonJS (preserveModules, sourcemapped)
├── index.umd.js      UMD (minified, script tag / CDN) → window.LiteLog
├── index.d.ts        ESM type declarations
├── index.d.cts       CJS type declarations (for node16 `require`)
└── **/*.js.map       sourcemaps
```

`package.json` uses conditional exports to pair types and implementations for `import` / `require`; `unpkg` / `jsdelivr` point at the UMD bundle and `browser` at the ESM entry.

### Quality gates

- `npm test` — unit tests (public entry, fabricated-stack frame filtering, docs consistency)
- `npm run typecheck` — checks `src` **and** `tests`
- `npm run lint` / `npm run format:check`
- `npx publint` — package export validation
- After building, CI requires `git status --porcelain dist` to be empty — committed artifacts must match the source.
