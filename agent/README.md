# Miraveil local agent

A small terminal tool for approved work on this project. It is **not** a background
computer-use service and it cannot control your desktop.

## What it can do

| Command | Action | Writes files |
| --- | --- | --- |
| `--list` | Show the allowlist | No |
| `--run node-version` | Print the Node version | No |
| `--run git-status` | Show changed files | No |
| `--run git-diff` | Show a diff summary | No |
| `--run typecheck` | Run `tsc --noEmit` | No |
| `--run ffmpeg-version` | Print the ffmpeg version | No |
| `--run build` | Run `npm run build` | Yes (`.next/`) |
| `--read <file>` | Print a file inside the project | No |
| `--ls <dir>` | List a folder inside the project | No |
| `--write <file> --content "..."` | Write a file after confirmation | Yes |

## Safety rules

1. Every path must resolve inside `afterhour/`. Path traversal is refused.
2. Only the commands in the fixed table run. There is no shell string from the user.
3. Writes to `.git/`, `node_modules/`, `data/` and `.env*` are refused.
4. Writes and builds ask for a typed `yes` unless `--yes` is passed.
5. No screenshots, key presses, mouse moves, app launching or background tasks.
6. Every action is appended to `agent/activity.log` (paths and command names only,
   not file contents).

## Examples

```bash
node agent/miraveil-agent.mjs --list
node agent/miraveil-agent.mjs --run typecheck
node agent/miraveil-agent.mjs --read src/app/ai/page.tsx
node agent/miraveil-agent.mjs --write notes/plan.md --content "# Plan"
```

## What it does not replace

Full computer control — opening Blender or Unreal, clicking through software,
capturing the screen — is not implemented. The AI Studio page says so and never
pretends a step ran when it did not. A background computer-use agent would need a
separate, explicitly installed desktop helper with its own permission model.
