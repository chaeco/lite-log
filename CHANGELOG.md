# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.0.13] - 2026-12-19

### Fixed

- 子 logger 清除本层格式配置后恢复父级当前值，而非跳过父级直接回到内置默认值。
- sink 返回的 Promise 或 thenable 拒绝时走 `onError(error, 'sink')`，不阻塞其他 sink；错误处理器自身的异步失败不会重复上报。
- 同一次日志派发使用固定的订阅顺序，并只取消指定的一次订阅；回调中增删订阅从下一次派发生效。
- 修正浏览器调用栈包含 `@` 的路径、宿主不允许更改栈深时的回退，以及控制台输出异常不应中断 sink 的情况。

## [0.0.12] - 2026-12-11

> 本版仅包含开发工具链与包元数据（`engines`、README、CI）调整，运行时代码与 0.0.11 一致。

### Changed

- **开发工具链** — `vitest` / `@vitest/coverage-v8` 升级到 5.1.2（修复 devDependencies 中 2 个 critical、4 个 moderate 漏洞）、`@rollup/plugin-terser` 升级到 1.1.0（修复 serialize-javascript 的 high）、`eslint-config-prettier` 升级到 10；`npm audit`（含 devDependencies）归零。
- **CI / 运行时声明** — 测试矩阵调整为 Node 22 / 24 / 26（vitest 5 要求 Node ≥ 22.12）；`engines.node` 提升到 `>=20`。

## [0.0.11] - 2026-12-11

### Breaking Changes

- **`LogEntry.data` 变为数组** — 始终是“消息之后的额外参数”：`info('m', a, b)` → `[a, b]`，`error(err, ctx)` → `[err, ctx]`。旧的 `{ error, additionalData }` 包装与三套形状全部移除。
- **移除依赖注入** — `Logger` 构造函数不再接受 `deps`；`LoggerDependencies` 类型删除，`CallerInfoHelper` / `LogFormatter` 不再是公共 API。自定义输出统一走 `format.formatter` 与 `addSink()`。
- **子 logger 改为实时继承** — `child()` 只保存显式覆盖项，父级后续 `setLevel()` / `updateConfig({ console })` / `configureFormat()` 会实时作用于子树（此前是创建时快照）。
- **时间戳时区** — `time` / `datetime` 默认输出本地时间（此前实为 UTC）；新增 `format.timeZone: 'local' | 'utc'`。`LogEntry.timestamp` 仍是 UTC ISO 字符串。
- **`debug()` 走 `console.debug`**（不可用时回退 `console.log`），DevTools 可单独过滤 verbose 输出。
- **`console.colors` 默认值随环境** — 浏览器主线程为 `true`，Node / Worker 为 `false`（此前在 Node 下会打印 `%c` 与 CSS 字符串）。

### Added

- **Sink（日志出口）** — `addSink(sink)` 返回取消函数；与 console 是否开启无关，父级 sink 接收子 logger 日志；sink 抛错经 `onError(error, 'sink')` 上报且不影响其它 sink。新增 `formatEntry(entry)` 将条目渲染为纯文本。
- **`isLevelEnabled(level)`** — 热路径判级，被过滤的日志约 0.1 µs。
- **打包** — 生成 `dist/index.d.cts`（`moduleResolution: node16` 的 require 侧不再报 Masquerading as ESM）；新增 `unpkg` / `jsdelivr` / `browser` 字段；UMD 接入 terser（25.5 KB → 10.7 KB）并输出 sourcemap；CI 增加 `publint` 校验；Node 矩阵更新为 20/22/24。
- **类型/测试** — `tsconfig.test.json` 让 `typecheck` 覆盖测试代码；新增 154 条用例，包含公共入口（`src/index.ts`）、Windows 路径、`%` 注入、等级校验、子 logger 继承等回归测试。

### Fixed

1. **时间戳偏差** — 此前所有 `time` / `datetime` 输出都是 UTC 切片，非 UTC 时区的用户看到的时间最多偏差 12 小时。
2. **Windows 路径被 `new URL()` 破坏** — `C:\dir\app.ts` 会被解析成 `c:` 协议并丢失盘符；现在只对包含 `://` 的字符串做 URL 解析，`file://` 会还原为文件系统路径。
3. **消息中的 `%` 被 console 当作占位符** — `info('100%c done')` 会多出一个 `%c` 并吞掉样式或 `data`。消息与数据不再拼进格式串（库自身生成的名称/路径仍转义 `%`）。
4. **调用者归属错位** — 帧过滤曾按方法名匹配，用户自己的 `log()` / `error()` 包装函数会被误判为内部帧。改为固定帧数跳过 + 目标帧缺失时才向后扫描。
5. **非法等级静默吞日志** — `level: process.env.LOG_LEVEL` 拼错会使所有日志消失；现在告警并保留原等级。`setLevel` 同样校验。
6. **自定义 formatter 无法清除** — `configureFormat({ formatter: undefined })` 现在生效；其余 format 选项传 `undefined` 可恢复默认值。
7. **`safeStringify` 把共享引用误判为 `[Circular]`** — 常见路径改用原生 `JSON.stringify`，仅循环引用 / BigInt 等失败场景才走保护性重试。
8. **跨平台构建** — `build` 脚本不再使用 `rm -rf`（Windows cmd/PowerShell 会失败）。
9. **测试覆盖不到公共出口** — 所有测试都直接引用内部模块，`src/index.ts` 零覆盖；现已补充入口测试并纳入覆盖率。

### Changed

- **格式化器改为无状态函数** — 配置由 `Logger` 单一持有并沿父链解析；`formatter` / `logger` 不再各自持有一部分运行时配置。
- **调用栈解析重写** — 有界读取（只解析目标帧附近）替代“整条堆栈 hash”，V8 上利用 `Error.stackTraceLimit` 临时降限（立即还原、只降不升）；默认 `includeStack: true` 的单条日志开销从 ~34 µs 降到 ~11 µs，关闭调用栈约 2 µs。
- **事件文案英文化** — `levelChange` 的 `message` 不再硬编码中文；重复注册同一 handler 会被忽略，`off()` 移除该 handler 的所有注册。
- **文档与网站统一** — README / README.zh-CN / ARCHITECTURE / 官网文案与示例全部对齐当前实现：修掉网站示例里未定义的 `log`、旧 `data: { error }` 形状与缺失的调用位置；网站新增 Sink、实时继承、`isLevelEnabled` 三张卡片与 Sink/热路径示例，API 表补齐全部公共方法。
- **官网双语** — 新增 `website/index.en.html`，与中文页结构完全一致（同一套 id / Tab / 演示脚本），带 `hreflang` 交替链接与导航语言切换，并纳入文档契约测试。
- **语言自动识别** — `website/lang.js`：首次访问按 `navigator.languages` 跳到英文页；手动切换会在 `localStorage` 记住选择，之后不再自动跳转；`?lang=zh|en` 可强制切换。仅默认页加载，避免来回重定向。
- **文档契约测试** — 新增 `tests/docs.test.ts`：校验每个公共方法都出现在两份 README 与两个语言的网站 API 表、双语章节/表格/站点结构一致、终端演示 JSON 可解析、锚点与 Tab 配对、架构文档描述与构建产物一致。

## [0.0.10] - 2026-08-24

### Removed

- **Husky & lint-staged** — removed `husky` and `lint-staged` devDependencies, `.husky/` directory, `prepare` script, and `lint-staged` config. Reset `core.hooksPath` git configuration.

## [0.0.9] - 2026-08-19

### Changed

- **Build convention aligned** — `moduleResolution` is `bundler`, matching the other Chaeco projects (the ESM/CJS/UMD/preserveModules Rollup pipeline itself is unchanged).

## [0.0.8] - 2026-08-14

### Changed

- **Install docs** — READMEs (EN/ZH) now document `npm install @chaeco/lite-log` (the package is published to npm); the previous "not yet published — install from GitHub" note was removed.
- **package-lock version sync** — the lockfile self-version was stale (0.0.4) and is now aligned with the package version.

### Added

- **Project website** — `website/` landing page (unified Chaeco dark-terminal style) with live terminal demo, API reference, and install CTA.
- **GitHub Pages workflow** — `.github/workflows/pages.yml` deploys `website/` to GitHub Pages.

## [0.0.7] - 2026-08-02

### Fixed

1. **CallerInfoHelper 栈帧过滤在生产构建中失效** (#1)
   - 改用正则提取方法名（不依赖类名前缀），兼容压缩后 `Logger.log` → `N.log` 的场景
   - 新增 `isInternalFrame()` 方法，通过 `INTERNAL_METHODS` 集合匹配

2. **Error 参数 additionalData 形状不一致** (#2)
   - `logger.error(err, data)` 的 `additionalData` 现在始终为数组 `[data]`
   - 统一 `logger.error(err, 'a', 'b')` → `{ error, additionalData: ['a', 'b'] }`

3. **child() 中 format 合并丢失父级自定义 formatter** (#3)
   - `child('sub', { format: { includeStack: false } })` 现在保留父级的 `formatter` 函数
   - 改为 `{ ...parentFormat, ...childOptions }` 合并而非替换

4. **FormatterSettings.settings 公开可变** (#4)
   - `settings` 字段改为 `private`，通过 `setConsoleColors`/`setConsoleTimestamp` 方法访问
   - `Logger.updateConfig()` 不再直接操作 `formatter.settings`

5. **LRU 缓存键哈希碰撞理论风险** (#5)
   - 缓存键改为 `hash + 前 3 行栈帧原文` 的组合键，消除碰撞窗口

### Improved

- **类型安全**：移除所有 `eslint-disable @typescript-eslint/no-explicit-any`，`any` 替换为 `unknown`
  - `LogEntry.data` 类型从 `any` 改为 `unknown`
  - 所有 Logger 方法参数从 `...args: any[]` 改为 `...args: unknown[]`
  - 仅在 `JSON.stringify` replacer 和 `console.*` 调用处保留最小化 `any`
- **child() 支持 console 配置覆盖**：`child('sub', { console: { enabled: false } })`
- **移除 dead code**：`safeStringify` 未使用的 `indent` 参数已删除
- **依赖注入支持**：Logger 构造函数新增 `deps?: LoggerDependencies` 参数，可注入自定义 `CallerInfoHelper` 或 `LogFormatter`
- **默认错误处理**：默认 `logger` 实例现附带 `console.warn` 错误回调，开发阶段可见 logger 内部错误
- **测试补充**：新增 4 条 Error 参数完整链路集成测试，验证 message 提取、additionalData 数组形状、彩色模式 Error 对象传递

### Test Coverage

- Total tests: 140 → 144 (+4)
- All gates pass: typecheck 0 errors, lint 0 errors, coverage 92.55% statements / 89.79% branches

### Added

- **AI tool usage guide**: Added best-practice instructions for AI coding assistants in README.md and README.zh-CN.md
- **Contributor rules**: Added `.claude/CLAUDE.md` with gate checks, TypeScript conventions, and commit format

## [0.0.5] - 2026-06-09

### Changed

- Version bump for release workflow synchronization

## [0.0.4] - 2026-03-24

### Fixed

- **Dependency resolution in CI/local clean installs**:
  - Upgraded ESLint to `^10.0.0` to align with `@eslint/js@^10.0.1`
  - Restored `npm ci` compatibility by syncing lockfile

- **Husky auto-installation for fresh clones**:
  - Added `prepare` script so git hooks are installed after dependency install

- **Release trigger coverage**:
  - Added dedicated release workflow for push tags (`v*`) and manual dispatch
  - Kept default CI focused on branch push and pull request validation

### Improved

- **ESLint configuration consistency**:
  - Consolidated onto flat config (`eslint.config.js`) and removed legacy `.eslintrc.json`

### Test Coverage

- **Target vs Achieved**:
  - Statements: 80% → 94.22% ✓
  - Branches: 70% → 93.12% ✓
  - Functions: 80% → 100% ✓

## [0.0.3] - 2025-03-24

### Added

- **Comprehensive test coverage expansion**: Added 86 new test cases across all modules
  - Logger tests: +22 tests covering Error scenarios, configureErrorHandling method, nested child loggers
  - Formatter tests: +30 tests for Error serialization, all log levels, color modes, data type handling
  - Caller-info tests: +7 tests for stack filtering, deep call stacks, frame skipping
  - Color-utils tests: 27 new tests covering all style methods and CSS format validation
- **Code quality infrastructure**:
  - ESLint configuration with TypeScript support and strict rules
  - Prettier code formatter with consistent style rules
  - Husky + lint-staged for pre-commit code quality checks
  - GitHub Actions CI workflow with quality, test, and build checks

### Fixed

1. **Error serialization in safeStringify**: Fixed non-enumerable Error properties (name, message, stack)
   - Added `instanceof Error` check for direct Error data
   - Added Error handling in JSON replacer for nested Error objects
   - Now outputs `[ErrorName: message]` format instead of `{}`

2. **Error + parameter handling asymmetry**: Fixed inconsistent data wrapping
   - `logger.error(err)` → data = err
   - `logger.error(err, {x})` → data = {x} (not wrapped in array)
   - Single vs multiple parameter behavior is now consistent

3. **ESLint disable scope leak**: Fixed block-level comment affecting entire file
   - Changed from `/* eslint-disable */` to line-level `// eslint-disable-next-line`
   - Affects only `any` type properties in LogEntry and LoggerEvent

4. **Dead code in updateFormat**: Removed unreachable null coalescing operator
   - Removed `?? 'time'` fallback after undefined check in timestampFormat assignment

### Improved

- **Documentation**: Updated README.md, README.zh-CN.md, and ARCHITECTURE.md with fixes and removals
- **Type safety**: Maintained 100% TypeScript strict mode compliance
- **Performance**: Optimized callerInfo computation (only computed when includeStack is true)
- **Removed code**: Deleted unused `resetStyle` static getter from ColorUtils

### Test Coverage

- **Target vs Achieved**:
  - Statements: 80% → 95.1% ✓
  - Branches: 70% → 93.12% ✓
  - Functions: 80% → 100% ✓
  - Lines: 95.1% (from 552B ESM, 681B CJS outputs)

## [0.0.2] - Previous releases

See git history for details on earlier versions.
