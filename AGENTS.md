# AGENTS.md

Repository guide for coding agents working on `@chaeco/lite-log`: a browser-first TypeScript logging library that writes leveled, timestamped, caller-located entries to the console and to sinks, with zero runtime dependencies and no filesystem or transport code.

## Repository map

| Path                        | Responsibility                                                                                                                                                                                                                                                        |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/index.ts`              | Public entry. Exports the `Logger` class, the default `logger` instance (`name: 'app'`, level `info`, `errorHandling.onError` that warns) and re-exports every public type. No logic belongs here.                                                                    |
| `src/core/logger.ts`        | `Logger` class: the single config holder (own overrides resolved through the parent chain), the log pipeline (threshold → argument normalisation → caller info → entry → console → sinks), level/format/error config setters, the `levelChange` event, sink registry. |
| `src/core/types.ts`         | Every public type: `LogLevel`, `LogMethod`, `LoggerOptions`, `ConsoleOptions`, `LogEntry`, `LogSink`, `LoggerEventType`, `LoggerEventHandler`, `LoggerEvent`, `FormatOptions`, `ErrorHandlingOptions`.                                                                |
| `src/utils/formatter.ts`    | Stateless formatters: `formatTimestamp` (iso / time / datetime × local / utc), `formatMessage` (plain text), `formatConsoleMessage` (colour `%c` argument array), `safeStringify` (JSON first, WeakSet fallback, `Error` / `BigInt` aware).                           |
| `src/utils/caller-info.ts`  | `CallerInfoHelper` plus pure helpers (`pickCallerFrame`, `parseStackFrame`, `simplifyStackPath`): deterministic frame skipping, bounded stack parsing, `Error.stackTraceLimit` fast path, 500-entry LRU.                                                              |
| `src/utils/color-utils.ts`  | `%c` CSS constants for level, message, timestamp, name and location.                                                                                                                                                                                                  |
| `tests/*.test.ts`           | Vitest suites, one per module plus `src/index.ts`; `tests/docs.test.ts` is the documentation contract (see Gotchas).                                                                                                                                                  |
| `scripts/build-llms.mjs`    | Concatenates a fixed doc list into `llms-full.txt` (`npm run docs:llms`); `--check` validates without writing.                                                                                                                                                        |
| `scripts/finalize-dist.mjs` | Post-build step: fails when an expected artifact is missing, copies `dist/index.d.ts` → `dist/index.d.cts`, prints sizes.                                                                                                                                             |
| `rollup.config.ts`          | Four outputs: ESM, CJS, UMD (terser) and the bundled `.d.ts`.                                                                                                                                                                                                         |
| `dist/`                     | Committed build output. Generated, never hand-edited.                                                                                                                                                                                                                 |
| `website/`                  | Static bilingual landing page (`index.html`, `index.en.html`, `lang.js`); also validated by `tests/docs.test.ts`.                                                                                                                                                     |
| `llms.txt`                  | Hand-written, LLM-facing index: quick facts, minimal example, doc links, API lines, constraints.                                                                                                                                                                      |
| `llms-full.txt`             | Generated from `llms.txt` + `README.md` + `ARCHITECTURE.md`. Never edit by hand.                                                                                                                                                                                      |

Dependency direction is one-way: `core/logger.ts` → `utils/*`. Utils never import the logger, which keeps them unit-testable in isolation (fabricated stacks, direct formatter calls).

## Commands

| Command                                   | What it does                                                                                          |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `npm run build`                           | Deletes `dist/`, bundles ESM + CJS + UMD + `.d.ts` via Rollup, then runs `scripts/finalize-dist.mjs`. |
| `npm run build:watch`                     | Rollup watch mode over all four outputs.                                                              |
| `npm run typecheck`                       | `tsc --noEmit` for `src`, then `tsc --noEmit -p tsconfig.test.json` for `src` + `tests`.              |
| `npm run lint`                            | ESLint flat config over `src` and `tests`.                                                            |
| `npm test`                                | Vitest run: 6 files, 154 cases.                                                                       |
| `npm run test:coverage`                   | Vitest with v8 coverage; thresholds lines/functions/statements 80, branches 70.                       |
| `npm run verify:pack`                     | `publint`, validating `exports`, `types`, `main`, `module`, `browser`.                                |
| `npm run docs:llms`                       | Regenerates `llms-full.txt`; deterministic — a second run produces an identical file.                 |
| `npm run docs:readme`                     | Validates both READMEs against the shared five-package template (sections, table headers, parity).    |
| `npm run docs:llms:check`                 | Exits 1 when `llms-full.txt` is stale (CI gate).                                                      |
| `npm run format:check` / `npm run format` | Prettier check / rewrite.                                                                             |

## Conventions

| Area                 | Rule                                                                                                                                                                                                                 | Source               |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| Formatting           | single quotes, semicolons, `printWidth: 100`, 2 spaces, `arrowParens: always`, `trailingComma: es5`.                                                                                                                 | `.prettierrc`        |
| TypeScript (`src`)   | `strict`, target `ES2018`, `lib: [ES2018, DOM]`, `moduleResolution: bundler`, `esModuleInterop`, `importHelpers`, `rootDir: ./src`.                                                                                  | `tsconfig.json`      |
| TypeScript (`tests`) | extends the above, target/lib `ES2022`, `types: [node]`, `noEmit`.                                                                                                                                                   | `tsconfig.test.json` |
| Lint                 | `@eslint/js` recommended + typescript-eslint recommended + prettier-compat; `no-explicit-any` is a warning; unused args/vars must be prefixed `_`; `no-console` is off; `dist`, `coverage` and `*.d.ts` are ignored. | `eslint.config.js`   |
| Module style         | ESM only (`import`/`export`), `kebab-case` file names, no directory-name prefix repeated inside a folder.                                                                                                            | `src/`               |
| Types                | New public types are declared in `src/core/types.ts` and re-exported from `src/index.ts`.                                                                                                                            | `src/index.ts`       |
| Comments             | Chinese prose, TSDoc on public APIs, no comments that restate the code.                                                                                                                                              | `src/`               |
| Commits              | `type(scope): description`, one feature per commit.                                                                                                                                                                  | `.claude/CLAUDE.md`  |
| Bilingual docs       | `README.md` and `README.zh-CN.md` must keep the same H2 sections, the same number of code-cell table rows and the same code blocks; `ARCHITECTURE.md` holds both languages in one file.                              | `tests/docs.test.ts` |

## Gotchas

- **`dist/` is generated but committed.** CI runs `npm run build` and fails when `git status --porcelain dist` is not empty, so any change under `src/` must be followed by a rebuild and a committed `dist/`. `npm run build` deletes the directory first — never hand-edit files in it.
- **Four build targets with different shapes.** ESM and CJS use `preserveModules`, so `dist/core/logger.js`, `dist/utils/formatter.js` and friends exist and `dist/index.js` imports `./core/logger.js`; UMD is one terser-minified bundle exposing the global `LiteLog`; declarations are bundled into a single `dist/index.d.ts` by `rollup-plugin-dts` (not `preserveModules`).
- **`dist/index.d.cts` is not a Rollup output.** `scripts/finalize-dist.mjs` copies `index.d.ts` onto it so `package.json`'s `require` branch has types under `moduleResolution: node16`. Deleting or renaming `index.d.ts` breaks that hop.
- **`package.json.files` decides what is published**: `dist`, `llms.txt`, `llms-full.txt`, `AGENTS.md`. A new top-level document stays local until it is added there.
- **`tests/docs.test.ts` is a contract test.** It fails when a public method is missing from either README or either website API table, when the two READMEs diverge in H2 count or code-cell table-row count, when a removed API name reappears (`LoggerDependencies`, `additionalData`, `MemoryTransport`, `LogFormatter`), or when `ARCHITECTURE.md` stops mentioning `index.d.cts`, `index.umd.js` and `addSink`. Fix the document, not the test, unless the API really changed.
- **A new public method touches five places**: the implementation in `src/core/logger.ts`, its type (if any) in `src/core/types.ts`, the re-export in `src/index.ts`, `PUBLIC_METHODS` in `tests/docs.test.ts`, and both READMEs plus both website API tables.
- **Frame counts are positional.** `CallerInfoHelper.getCallerInfo` is called with `LOGGER_SKIP_FRAMES = 3` (`getCallerInfo` → `log` → `info`), and the `Error` object must be constructed inside `getCallerInfo` — moving it into a helper inserts a frame and shifts every attribution.
- **`Error.stackTraceLimit` is lowered, then restored in `finally`.** It is only lowered (never raised), and the deep-rescan path deliberately skips the cache.
- **The library never throws.** Every new failure path (formatter, event listener, sink) must be caught and routed through `errorHandling.onError` with one of the documented contexts: `'formatter'`, `'eventHandler'`, `'sink'`.
- **`safeStringify` order matters**: try plain `JSON.stringify` first, and fall back to the WeakSet replacer only for cycles, `BigInt` or other throws.
- **Windows**: the build script uses `node -e "fs.rmSync"` rather than `rm -rf`, and strings containing `\` must never reach `new URL()` — `simplifyStackPath` only parses paths that contain `://`.
- **Docs must stay derivable**: `llms-full.txt` is byte-identical across runs on any machine (no timestamps, hashes or absolute paths), so documentation sources never embed generated metadata.

## Usage rules for generated code

When you write code that consumes this package:

- **One logger per module** — `log.child('module-name')` rather than one instance shared by every module.
- **Production level** — set `level: 'error'` (at most `'warn'`) in production builds.
- **Pass `Error` objects directly** — `log.error(err)` keeps the stack; never pass only `err.message`.
- **Guard hot paths** — `if (log.isLevelEnabled('debug')) …` before building expensive arguments.
- **A custom formatter returns a string** — never call `console.log` inside `format.formatter`.
- **Prefer `updateConfig()`** over constructing a new `Logger` when a single option changes.
- **Clean up listeners and sinks** — call `off()` and the function returned by `addSink()` when they are no longer needed.

## Verification checklist

Run these before reporting a change as done; all of them must pass.

1. `npm run typecheck` — `src` and `tests` both compile.
2. `npm run lint` — no ESLint errors.
3. `npm test` — all suites green, including `tests/docs.test.ts`.
4. `npm run format:check` — Prettier is satisfied (CI enforces it).
5. `npm run build` when anything under `src/` changed, then `git status --porcelain dist` must be empty once the new artifacts are staged.
6. `npm run docs:llms` when any doc changed, then a second run must leave `git diff --stat` empty.
7. `npm run verify:pack` — `publint` still accepts the package metadata.
8. If a public symbol moved: `PUBLIC_METHODS`, both READMEs, both website API tables, `ARCHITECTURE.md` and `llms.txt` are updated together.
