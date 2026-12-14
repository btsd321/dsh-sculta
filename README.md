# dsh-sculta

Sculta 3D modeling inside [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness):
write a declarative `Sculta-Pipe` script, get a watertight part and a four-view studio preview
in the conversation.

中文说明见 [README.zh.md](README.zh.md)。

## What it does

- Adds four MCP tools to every session — `eval`, `inspect`, `tx`, `export` — backed by
  [sculta](https://github.com/wrong-nebula/sculta)'s pure-Rust WebAssembly kernel, so no
  external binary or npm download is needed at runtime.
- Returns the studio PNG inline: the preview appears in the conversation next to the tool call,
  not as a file you have to open.
- Gives each session its own engine process with the session workspace as its output root, so two
  sessions — or a session and its subagent — cannot overwrite each other's scene.

## Requirements

- DeepSeek Harness `0.3.0-rc.1` or newer.
- Node `^22.19.0 || >=24` (the version bundled with DSH is fine).

## Install

```sh
plugin_manager install_bundle github:btsd321/dsh-sculta
```

Without the tool: **Plugins** → **Add plugin** → install from
`github:btsd321/dsh-sculta`, then enable **Sculta 3D modeling**.

The plugin pins `sculta-3d@0.4.6`, which pnpm installs with the plugin the first time.

## Tools

| Tool | Use it for |
|---|---|
| `mcp__sculta__eval` | Build or edit parts. Pass `out: ["part.glb", "preview.png"]` to export and render in the same call. |
| `mcp__sculta__inspect` | Read scene invariants, one part's CAD features (`part: "name"`), the craftsmanship lint (`lint: true`), or a language topic (`topic: "curves"`). |
| `mcp__sculta__tx` | `checkpoint`, `rollback`, `undo`, `reset` — O(1) scene snapshots. |
| `mcp__sculta__export` | Re-export or re-render a scene in another format or view. |

## Usage

Ask for a part; the model writes Sculta-Pipe and calls `eval` once:

```text
flange = box(80, 40, 8) | cut(cyl(10, 20)) | cut(cyl(4, 20), at=[(-28,-12,0), (-28,12,0), (28,-12,0), (28,12,0)])
```

Supported exports: `.glb`, `.step`, `.3mf`, `.stl`, `.obj`, `.svg` (dimensioned blueprint) and
`.png` (studio render, view `quad|front|back|right|left|top|iso`). Files go to the session
workspace; the model sees every path it may write.

## Configuration

Edit the `dsh-sculta` row in your profile's `cordis.patch.yml`:

| Field | Default | Meaning |
|---|---|---|
| `isolation` | `agent` | `agent`: one engine per session (scenes isolated). `host`: one engine for the whole Host (saves processes, shares the scene). |
| `root` | `workspace` | Output root. `workspace` follows the session workspace, `default` uses the deployment default directory, anything else is an absolute path. |
| `serverName` | `sculta` | MCP server name, which becomes the `mcp__<name>__` tool prefix. |
| `nodePath` | `""` | Node executable used for the engine process. Empty reuses the running DSH process image. |
| `launchTimeoutMs` | `30000` | Budget from process start to tool synchronization. |
| `toolCallTimeoutMs` | `120000` | Per tool call timeout. |
| `log` | `false` | Write the engine's JSONL session journal to `<root>/.sculta/mcp.jsonl`. |

## Limits

- The engine is the WebAssembly build of sculta `0.4.6`. Mesh density can differ from the native
  binary for the same script; geometry, watertightness checks and export formats match.
- `.blend` export is unavailable: it needs sculta's native Blender bridge.
- Every session starts one engine process. With `isolation: agent` a large subagent fan-out starts
  one process per agent; switch to `host` if process count matters more than scene isolation.
- Write paths are checked before the call reaches the engine; a path outside the output root is
  refused with the root in the message.

## Development

```sh
npm install        # installs sculta-3d and the dev tooling
npm test           # node --test: unit, contract, integration
npm run check      # syntax + tsc --checkJs + packaging manifest
```

See [AGENTS.md](AGENTS.md) for the layout and the constraints that are easy to break, and
[docs/git-workflow.md](docs/git-workflow.md) / [docs/code-style.md](docs/code-style.md) for the
repository conventions.

## License

GPL-3.0-or-later, matching [sculta](https://github.com/wrong-nebula/sculta). See [LICENSE](LICENSE).
