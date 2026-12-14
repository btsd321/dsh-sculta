# AGENTS.md

给在本仓库里工作的 AI agent 的项目说明。人类用户看 [README.zh.md](README.zh.md) / [README.md](README.md)。

## 这个项目是什么

`dsh-sculta` 是一个 DeepSeek Harness（DSH）插件：把
[sculta](https://github.com/wrong-nebula/sculta) 的无头三维建模引擎接成每个会话可用的
`mcp__sculta__*` 工具。插件自己**不实现建模**，只做三件事：

1. 在正确的 DSH 作用域里挂载 DSH 官方的 MCP 桥（`@deepseek-ai/dsh-mcp-client`）；
2. 决定引擎进程的输出根目录，并拦住越界写入；
3. 提供 `bin/sculta-mcp.mjs` 启动器，把宿主的参数约定翻译成引擎的环境变量约定。

## 目录

| 路径 | 职责 |
|---|---|
| `src/index.mjs` | 插件入口：注册路径守卫、按 `isolation` 挂载实例、卸载时回收 |
| `src/config.mjs` | schemastery 配置模式，字段全部有默认值 |
| `src/workspace.mjs` | `root` 语义 → 绝对目录，并负责创建 |
| `src/sculta/mount.mjs` | 通过 `McpClientHost` 挂载/释放实例（唯一接触 DSH MCP 桥的地方） |
| `src/sculta/launch.mjs` | 组装 stdio 服务器配置（命令、参数、环境、超时） |
| `src/sculta/launch-args.mjs` | 启动器参数契约，纯函数 |
| `src/sculta/engine-path.mjs` | 定位 `sculta-3d` 包内的 MCP 入口 |
| `src/sculta/guard.mjs` | 工具守卫：拒绝写出输出根目录 |
| `bin/sculta-mcp.mjs` | 被 DSH 拉起的子进程入口，同进程接管引擎 |
| `test/unit` | 纯函数：参数、路径、守卫、启动规格 |
| `test/contract` | 真实子进程 `tools/list` 与 `test/snapshots/tools.json` 比对 |
| `test/integration` | 真实握手、建模、导出、PNG 内联 |

`.agents/` 下放计划与任务清单，**不进版本库**（见 `.gitignore`）。

## 常用命令

```sh
npm install                                   # 装 sculta-3d 与 typescript
npm test                                      # node --test，全部三层测试
npm run check                                 # 语法 + tsc --checkJs + 打包清单
node scripts/make-snapshot.mjs                # 上游升级后重新生成工具面快照
node bin/sculta-mcp.mjs --root <dir>          # 手动起引擎，按 JSON-RPC 行协议交互
```

`npm test` 会真实拉起引擎进程（约 1 秒启动），不是纯单元测试；不要把它换成 mock，
这一层是唯一能证明"运行时不需要 npx"的地方。

## 容易踩坏的约束

- **`sculta-3d` 的 `exports` 不含 `./bin/*`，也不含 `./package.json`。**
  不要写 `import.meta.resolve('sculta-3d/bin/sculta-mcp.mjs')`，会抛
  `ERR_PACKAGE_PATH_NOT_EXPORTED`。入口一律经 `src/sculta/engine-path.mjs` 解析。
- **`sculta-mcp` 的 npm/WASM 版（0.4.6）只认 `--log`，不认 `--root` 与 `SCULTA_MCP_ROOT`。**
  限界由 `src/sculta/guard.mjs` 在工具调用进入引擎前完成；启动器仍然把根目录传下去，
  一旦上游实现该参数就会自动生效。改动这里必须同时更新 `test/unit/guard.test.mjs`。
- **`McpClientHost` 是以 `mcpClientHost` 为键的服务**，profile 里通常已由
  `dsh-mcp-manager` 提供同名服务。每个实例都必须在 `ctx.isolate('mcpClientHost')`
  出来的作用域里创建，否则会与全局那一份冲突。
- **挂载位置决定隔离**：在 `agent.ctx` 里挂 = 该会话一个进程（默认）；
  在插件 `ctx` 里挂 = 整个 Host 共用一个（`isolation: host`）。
- **启动失败不否决会话**：`agent/created` 里挂载失败只写 `ctx.logger.error`。
  建模是可选能力，不该让用户打不开工作区。
- **路径守卫失败即拒绝**：`rootOf` 拿不到根目录时守卫返回拒绝原因而不是放行；
  比较的是 `realpath` 后的根目录，符号链接逃逸也会被拦下。`isolation: host` 用
  `hostRoot` 兜底，别再退回“查不到就放行”的写法。
- **零构建**：仓库里没有编译产物，DSH 直接 import `.mjs`。类型检查靠
  `jsconfig.json` + `tsc --checkJs`，不要引入构建步骤或 `prepare` 钩子
  （从 GitHub 安装时 pnpm 会跑 `prepare`，那会把 devDependencies 带进用户机器）。

## 改动后的验收

1. `npm run check` 通过。
2. `npm test` 全绿；如果工具面变化，先跑 `node scripts/make-snapshot.mjs` 并检查 diff。
3. 安装到 profile 后，在**新会话**里调一次 `mcp__sculta__eval`（带 `out: ["preview.png"]`），
   确认对话里出现预览图。安装步骤见 README。
4. 把结论记进 `docs/validation/<日期>-<主题>.md`，只写实际验证到的内容。

## 约定

- 提交信息用中文，Conventional Commits，见 [docs/git-workflow.md](docs/git-workflow.md)。
- 代码风格见 [docs/code-style.md](docs/code-style.md)：文件头 `@file`/`@description`，
  导出函数写全 JSDoc，注释解释"为什么"。
- 上游 `sculta-3d` 升级时先读它的 `docs/reference/apis.md` 与 `tools/list` 快照，
  再决定是否改 `src/sculta/*`。
