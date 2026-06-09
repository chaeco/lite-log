# lite-log — 贡献者规则

## 门禁

每次修改代码后必须依次运行：

```bash
npm run typecheck      # 类型检查（tsc --noEmit）
npm run lint           # ESLint 检查
npm run test           # vitest 测试
```

三者全部通过才能声称任务完成。

## 代码约定

### TypeScript

- 禁止 `any`。已有 `eslint-disable` 是历史遗留，新代码不允许引入
- 所有 import 使用 ES Module 语法
- 类型定义集中在 `src/core/types.ts`，新增类型必须在此文件声明并导出

### 代码组织

- `src/core/` — 核心逻辑（Logger 类 + 类型定义）
- `src/utils/` — 工具模块（调用栈解析、颜色、格式化）
- `src/index.ts` — 公共入口，仅 re-export 和默认实例
- 文件命名 `kebab-case`，目录内不重复目录名前缀

### 注释

- 注释使用中文，公共 API 用 TSDoc 标注
- 不写复述代码行为的注释

### 测试

- 框架：Vitest，测试目录：`tests/`
- 修改核心逻辑（logger / formatter / caller-info）必须补充对应测试

## Git

- 提交格式：`type(scope): description`（如 `feat(logger): 添加缓冲功能`）
- 每个功能独立提交，提交前确认门禁通过
