# 变更日志

格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循语义化版本。

## [0.1.0] - 2026-12-14

### 新增

- 把 sculta 的建模能力接入 DSH：`eval`、`inspect`、`tx`、`export` 四个工具，
  工具前缀 `mcp__sculta__`。
- 每个 Agent 一个引擎进程，挂载在该 Agent 自己的作用域里，场景与子 Agent 隔离。
- 输出根目录跟随会话工作区，并在工具调用进入引擎前拦截越界写入。
- `bin/sculta-mcp.mjs` 启动器：把宿主的 `--root` 归一化成引擎的环境变量约定，
  依赖自带的 `sculta-3d`，运行时不经过 npx。
- 预览图内联返回，四视图或单视图预览直接在对话中显示。

### 已知限制

- 引擎使用 WebAssembly 版本，网格密度与原生二进制可能不同。
- 不支持 `.blend` 导出。
