# dsh-sculta

在 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 里做三维建模：
写一段声明式 `Sculta-Pipe` 脚本，直接得到水密零件和对话内的四视图预览。

English: [README.md](README.md)

## 它做什么

- 给每个会话加上四个 MCP 工具：`eval`、`inspect`、`tx`、`export`，底层是
  [sculta](https://github.com/wrong-nebula/sculta) 的纯 Rust WebAssembly 内核，
  运行时不依赖外部二进制，也不需要联网拉包。
- 预览图内联返回：PNG 直接出现在工具调用旁边，不用再去开文件。
- 每个会话一个独立引擎进程，输出根目录就是该会话的工作区，因此两个会话（或会话与子 Agent）
  不能互相覆盖场景。

## 依赖

- DeepSeek Harness `0.3.0-rc.1` 或更新。
- Node `^22.19.0 || >=24`（DSH 自带的版本即可）。

## 安装

```sh
plugin_manager install_bundle github:btsd321/dsh-sculta
```

不用工具的话：**插件** → **添加插件** → 从 `github:btsd321/dsh-sculta` 安装，
然后启用 **Sculta 三维建模**。

插件锁定 `sculta-3d@0.4.6`，首次安装时随插件一起由 pnpm 装好。

## 工具

| 工具 | 用途 |
|---|---|
| `mcp__sculta__eval` | 建模与改模型。传 `out: ["part.glb", "preview.png"]` 可在同一次调用里导出并出图。 |
| `mcp__sculta__inspect` | 查看场景不变量、单件 CAD 特征（`part: "名字"`）、工艺 lint（`lint: true`）或语言专题（`topic: "curves"`）。 |
| `mcp__sculta__tx` | `checkpoint`、`rollback`、`undo`、`reset`，O(1) 场景快照。 |
| `mcp__sculta__export` | 换格式或换视角重新导出。 |

## 用法

直接描述零件，模型会写 Sculta-Pipe 并一次性调用 `eval`：

```text
flange = box(80, 40, 8) | cut(cyl(10, 20)) | cut(cyl(4, 20), at=[(-28,-12,0), (-28,12,0), (28,-12,0), (28,12,0)])
```

支持的导出格式：`.glb`、`.step`、`.3mf`、`.stl`、`.obj`、`.svg`（带尺寸标注的工程图）
和 `.png`（影棚渲染，视角 `quad|front|back|right|left|top|iso`）。文件落在会话工作区内。

## 配置

在 profile 的 `cordis.patch.yml` 里改 `dsh-sculta` 这一行：

| 字段 | 默认值 | 含义 |
|---|---|---|
| `isolation` | `agent` | `agent`：每会话一个引擎（场景隔离）；`host`：整个 Host 共用一个（省进程，场景共享）。 |
| `root` | `workspace` | 输出根目录。`workspace` 跟随会话工作区，`default` 用部署默认目录，其他值按绝对路径处理。 |
| `serverName` | `sculta` | MCP 服务器名，决定 `mcp__<名字>__` 工具前缀。 |
| `nodePath` | `""` | 引擎进程用的 Node 可执行文件；留空复用当前 DSH 进程映像。 |
| `launchTimeoutMs` | `30000` | 从进程启动到工具同步完成的时间预算。 |
| `toolCallTimeoutMs` | `120000` | 单次工具调用超时。 |
| `log` | `false` | 把引擎的 JSONL 会话日志写到 `<root>/.sculta/mcp.jsonl`。 |

## 限制

- 引擎是 sculta `0.4.6` 的 WebAssembly 版本。同一段脚本的网格密度可能与原生二进制不同，
  几何结果、水密性判定与导出格式一致。
- 不支持 `.blend` 导出：它依赖 sculta 的原生 Blender 桥。
- 每个会话启动一个引擎进程。`isolation: agent` 下大量子 Agent 会各起一个；更在意进程数时
  可切到 `host`。
- 写文件路径在进入引擎前就会被检查，超出输出根目录的路径会被拒绝，并在错误里给出根目录。

## 开发

```sh
npm install        # 安装 sculta-3d 与开发工具
npm test           # node --test：单元、契约、集成
npm run check      # 语法 + tsc --checkJs + 打包清单
```

目录结构与容易踩的约束见 [AGENTS.md](AGENTS.md)，仓库约定见
[docs/git-workflow.md](docs/git-workflow.md) 与 [docs/code-style.md](docs/code-style.md)。

## 许可

GPL-3.0-or-later，与 [sculta](https://github.com/wrong-nebula/sculta) 一致。见 [LICENSE](LICENSE)。
