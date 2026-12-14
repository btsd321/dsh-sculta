# Git 分支管理与提交规范

本文档是 `dsh-sculta` 仓库的 Git 工作流约定。AI agent 与人类开发者在本仓库中创建分支、
提交、合并时必须遵循。

---

## 一、分支模型

采用短生命周期特性分支 + 主干发布模型。

| 分支 | 用途 | 保护规则 |
|---|---|---|
| `master` | 发布分支，始终可安装 | 只接受从 `develop` 的 `--no-ff` merge |
| `develop` | 集成分支 | 只接受从特性分支的 `--no-ff` merge |

合并方向单向：`develop → master`，禁止反向合并。master 上出现 develop 没有的改动时，
在 develop 上重做，不要反向 merge。

### 1.1 特性分支

命名 `<type>/<short-description>`，类型与提交类型一致：

```
feat/per-agent-mount
fix/guard-absolute-path
refactor/split-launch-config
docs/readme-limits
test/guard-boundaries
chore/bump-sculta-3d
```

规则：

1. 从 `develop` 最新 HEAD 创建。
2. 完成后 `git merge --no-ff` 回 `develop`，立即 `git branch -d` 删除。
3. 特性分支**不 push 到远程**：远程只保留 `develop`、`master` 与 tag。
4. 特性分支之间不互相 merge；有依赖就先合 develop 再 rebase。

### 1.2 发布

```
develop ──merge──→ master ──tag──→ v0.x.y（+ GitHub Release）
```

1. 确认 `npm run check` 与 `npm test` 通过，`docs/validation/` 里有本轮记录。
2. 在 develop 上更新 `package.json` 的 `version` 与 `CHANGELOG.md`。
3. `git checkout master && git merge --no-ff develop`。
4. `git tag -a v0.x.y -m "v0.x.y: <摘要>"`。
5. push `master` 与 tag，然后发 GitHub Release（附安装方式与主要变更）。

版本号规则：修复 +0.0.1；新增能力 +0.1.0；破坏性变更升主版本。

---

## 二、提交规范

Conventional Commits，描述用中文。

```
<类型>(<范围>): <中文描述>

[可选正文：解释为什么]
```

类型：`feat`、`fix`、`refactor`、`docs`、`test`、`chore`、`perf`、`style`、`ci`、`revert`。

范围取模块名：

| 范围 | 对应 |
|---|---|
| `plugin` | `src/index.mjs`、`src/config.mjs` |
| `engine` | `src/sculta/*` |
| `launcher` | `bin/sculta-mcp.mjs` |
| `workspace` | `src/workspace.mjs` |
| `guard` | `src/sculta/guard.mjs` |
| `test` | `test/**` |
| `docs` | `README*`、`docs/**`、`AGENTS.md` |
| `scripts` | `scripts/**` |

描述要求：祈使语气、不以句号结尾、一行说清做了什么。

示例：

```
fix(guard): 拒绝 resolve 后仍落在根目录之外的绝对路径

rootOf 只校验字符串前缀时，C:/work/project-evil 会被误判为根目录内。
改为按 relative 结果判断，并补充兄弟目录用例。
```

merge commit 同样用约定式：`merge: develop → master — <摘要>`。

---

## 三、Agent 检查清单

开始前：

- [ ] 当前在从 `develop` 拉出的特性分支上，不在 master/develop 直接改
- [ ] 改动范围与该分支命名一致

提交前：

- [ ] `npm run check` 通过
- [ ] `npm test` 通过（涉及工具面时先跑 `node scripts/make-snapshot.mjs`）
- [ ] 每个逻辑改动独立提交，不攒大提交
- [ ] 未把 `.agents/`、`node_modules/` 加入版本库

完成后：

- [ ] 向维护者报告改动摘要、验证命令与结果
- [ ] 不自行 merge 到 develop/master，不 push 特性分支
- [ ] 涉及运行时行为的改动，在 `docs/validation/` 补一条记录

---

## 四、禁止事项

| 禁止 | 原因 |
|---|---|
| 直接在 master/develop 上 commit | 所有改动必须经特性分支 |
| 从 master 创建特性分支 | 特性分支只从 develop 创建 |
| master → develop 反向 merge | 破坏单向合并 |
| push 特性分支 | 远程只保留 develop/master/tag |
| 提交 `.agents/`、`node_modules/` | 本地工作文件与依赖，已在 `.gitignore` |
| 提交信息用英文 | 本仓库统一中文 |
| 引入构建产物（`lib/`、`dist/`） | 本仓库零构建，DSH 直接加载 `.mjs` |
| 添加 `prepare`/`postinstall` 钩子 | 从 GitHub 安装时会执行，把 devDependencies 带进用户环境 |
