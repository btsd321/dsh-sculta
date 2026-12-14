# 2026-12-14 首次安装与真实会话验证

## 环境

| 项 | 值 |
|---|---|
| DSH | `0.3.0-rc.1`（Desktop profile `desktop`） |
| Electron / Node | `44.11.5` / `24.22.3` |
| 系统 | Windows 11，Node 从 DSH 进程映像启动（`ELECTRON_RUN_AS_NODE=1`） |
| 上游引擎 | `sculta-3d@0.4.6`（WASM） |

## 自动化测试

```
npm run check   # 语法 21/21、tsc --checkJs 无错误、打包清单 21 个文件齐全
npm test        # 33 passed / 0 failed（unit + contract + integration）
```

契约层记录的工具面：`eval`、`inspect`、`tx`、`export`；schema 体积基线见
`test/snapshots/tools.json`（约 866 token）。

## 安装

`plugin_manager install_bundle` 指向本地目录（`D:/Project/dsh-sculta`）：

- 第一次失败：`ERR_MODULE_NOT_FOUND: Cannot find package '@deepseek-ai/schemastery'`。
  原因：本地链接安装时，DSH 的运行时拦截层按插件声明的 **peerDependencies** 决定把
  `@deepseek-ai/*` 路由到 profile 副本；当时只声明了 `dsh-mcp-client`。
- 修正：把 `@deepseek-ai/schemastery` 也声明为 optional peer 后，
  `plugin_manager set_bundle` 返回 `application: applied`，`Config.listConfigs` 显示
  条目 `include:dsh-sculta` 状态 `schema`，字段默认值全部正确。

## 真实会话验证

在一个**安装之后新建**的 Agent（子 Agent 探针）里调用工具：

| 检查 | 结果 |
|---|---|
| 工具可见性 | `mcp__sculta__eval / inspect / tx / export` 四个都在 |
| `eval` 建模 | 返回 `OK [24.42ms]`，`WT=ok NM=0`，`vol=2.888`，`size=[4.00,2.00,0.40]` |
| 内联预览 | 结果里含 `image/png`（256×256，9488 字节），附件引用已持久化 |
| 落盘 | `.sculta-probe/probe.png` 9488 字节、`probe.glb` 5284 字节，都在会话工作区内 |
| 越界拦截 | `export` 传 `path:"../escape.glb"` 被拒绝，错误原文含根目录：`sculta: 写入路径 "../escape.glb" 超出了本会话的输出根目录 D:\Project\dsh-sculta。` |

## 本轮未验证

- 对话里工具卡片的**视觉呈现**（只确认了结果含 image 内容块与附件引用，未看渲染后的卡片）。
- 两个会话并发的场景隔离（`isolation: agent` 的进程与场景不会互相覆盖，仅由挂载位置推断，
  未做并发实测）。
- `isolation: host` 分支未在真实 Host 上跑过。
- 上游 `.step` / `.3mf` / `.svg` 导出未在插件链路上逐一实测（引擎自身格式能力未变）。
