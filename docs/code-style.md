# 代码规范（零构建 ESM + JSDoc）

本仓库的源码是纯 ESM `.mjs`，由 DSH 直接 `import`，没有编译步骤。类型检查靠
`jsconfig.json` + `tsc --checkJs`。写任何代码前先读这一页。

核心原则：**一个文件一个职责、注释解释为什么、导出的契约写清楚**。

---

## 一、注释与文档

注释一律中文。解释"为什么"和"约束是什么"，不重复代码已说明的"做了什么"。

### 1.1 文件头（必需）

每个 `.mjs` 开头有文件级 JSDoc，含 `@file` 与 `@description`。`@description` 写清这个模块
在整体架构中的位置与职责边界，而不是罗列函数名。

```js
/**
 * @file 输出路径围栏
 * @description 拒绝把模型文件写到会话工作区之外的调用。
 *
 * 背景：sculta 的 npm/WASM 版 sculta-mcp 只实现了 --log，SCULTA_MCP_ROOT 不生效，
 * 因此限界必须由宿主侧在调用进入引擎之前完成。
 */
```

### 1.2 导出函数（必需）

公开函数必须写全 `@param`、`@returns`，会抛错的写 `@throws`。参数说明用 ` - ` 连接。

```js
/**
 * 解析输出根目录。
 *
 * @param {object} options - 解析输入
 * @param {string} options.root - 配置里的 root 取值
 * @returns {string} 绝对路径
 * @throws {Error} root=workspace 但拿不到会话工作区时
 */
export function resolveRoot({ root }) { /* ... */ }
```

内部辅助函数一行 JSDoc 即可。

### 1.3 类型标注

用 JSDoc 标注，不引入 `.ts`：

```js
/** @typedef {{ root: string, log: string, passthrough: string[] }} ParsedArgs */
```

- 不用 `any` 逃避类型。cordis 的 `ctx` 在 JS 里没有类型来源，用最小结构类型或
  `{ isolate(name: string): unknown }` 这类只描述用到的成员。
- 不用 `@ts-ignore`；必须压制时用 `@ts-expect-error` 并写明原因。
- 联合字面量优先：`@param {'agent' | 'host'} isolation`。

---

## 二、模块化

### 2.1 一个文件一个职责

文件名用 kebab-case，名字直接反映职责：`engine-path.mjs`、`launch-args.mjs`、`guard.mjs`。
单文件超过约 300 行就该考虑拆分。

### 2.2 分层与依赖方向

```
入口层   src/index.mjs
语义层   src/config.mjs、src/workspace.mjs
适配层   src/sculta/*（引擎与 DSH 的全部耦合都在这里）
进程侧   bin/sculta-mcp.mjs
```

适配层不得反向 import 入口层；纯函数模块（`launch-args`、`guard`、`workspace`）不得 import
DSH 包，否则单测就必须伪造整个 Harness。

### 2.3 导出约定

- 只用命名导出，不用 `export default`。
- 内部辅助函数不导出；"为了测试"不是导出理由——把纯逻辑拆到独立模块再测。

### 2.4 导入约定

- 相对导入一律带 `.mjs` 后缀。
- Node 内置模块带 `node:` 前缀。
- 导入顺序：第三方 → Node 内置 → 本仓库模块。
- 动态 `import()` 只在确实要延迟加载时使用，并注释原因。本仓库的两处：
  `src/sculta/mount.mjs` 的 DSH MCP 桥（让纯逻辑可在普通 Node 下单测）、
  `bin/sculta-mcp.mjs` 的引擎入口（同进程接管的实现方式）。

---

## 三、错误处理

- 错误消息用中文，并带定位信息：哪个路径、哪个选项、期望值与实际值。

  ```js
  throw new Error(`sculta: root 必须是 workspace、default 或绝对路径，收到 "${root}"`)
  ```

- `catch (e)` 后统一归一化，不假设捕获到的是 `Error`：

  ```js
  const reason = error instanceof Error ? error.message : String(error)
  ```

- 资源清理用 `try/finally`；实例挂载失败时把已创建的作用域收干净。
- 有意忽略的 Promise 用 `void` 或 `.catch(() => undefined)` 标注。

---

## 四、异步

- 一律 `async/await`，不写 `.then()` 链。
- 包装事件式 API 时同时处理成功与失败回调（见 `test/helpers/spawn-server.mjs`）。
- 长操作接受可选 `signal`，入口处 `signal?.throwIfAborted()`。

---

## 五、命名与格式

| 对象 | 约定 | 示例 |
|---|---|---|
| 文件 | kebab-case | `launch-args.mjs` |
| 类 / 类型 | PascalCase | `ParsedArgs` |
| 函数 / 变量 | camelCase | `resolveEngineEntry` |
| 模块级常量 | UPPER_SNAKE_CASE | `ENGINE_ROOT_ENV` |
| 布尔值 | `is`/`has` 前缀 | `isInside` |

- 缩进 2 空格，单引号，语句末加分号，不用 `==`。
- 数字字面量用下划线：`30_000`。
- 默认值用 `??`，不用 `||`（除非确实要把空串一起兜掉）。
- 提前 return 收窄分支，避免深层嵌套。
- 不引入魔法数字：超时、上限、路径片段都提成具名常量。

---

## 六、工程化约束

1. **零构建**。仓库里不出现 `lib/`、`dist/` 或编译配置；DSH 直接加载 `src/*.mjs`。
2. **不加 `prepare`/`postinstall`**。从 GitHub 安装时 pnpm 会执行它们，会把
   devDependencies 带进用户机器；本插件的运行时依赖只有 `sculta-3d`。
3. **运行时依赖必须写进 `dependencies` 并锁精确版本**（如 `sculta-3d: "0.4.6"`）。
   `peerDependenciesMeta.optional` 用于声明"由 DSH 提供的包"，避免 pnpm 装出第二份副本。
4. **DSH 提供的包不要声明为 dependency**：`@deepseek-ai/*` 由 DSH 的运行时拦截层解析，
   声明成依赖会引入与宿主不一致的副本。
5. **改动适配层后必须跑一遍真实子进程测试**（`npm test` 的 integration 层）：
   类型检查通过不代表引擎起得来。
6. **工具面变化要同时更新快照**：`node scripts/make-snapshot.mjs`，并在提交里说明原因。
7. **不要把秘密写进日志或错误消息**；本插件不接触凭据，但引擎会话日志可能含模型脚本，
   `log` 默认关闭。
8. **面向用户的文案写中文与英文两份**：`README.md`/`README.zh.md`，
   `docs/DETAIL.md`/`docs/DETAIL.zh.md`，`locale/en.json`/`locale/zh.json`。
9. **`docs/` 只放随包发布的内容**：`meta.detail` 指向的详情文档与其配图、长期约定的规范文档。
   验收记录不写文件；需要长期留存的结论记到 OpenViking 的项目目录。
   临时脚本与一次性报告放 `D:/tmp/` 或 `.agents/`（已 gitignore），不要写进 `docs/`。
