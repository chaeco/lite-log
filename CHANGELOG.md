# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
