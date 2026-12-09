#!/usr/bin/env node
/**
 * Miraveil local agent — approved commands only.
 *
 * This is a terminal tool the user runs. It is not a background computer-use
 * service and it cannot click, type, capture the screen or open applications.
 * Every command comes from the fixed table below. Writes need a typed "yes".
 *
 *   node agent/miraveil-agent.mjs --list
 *   node agent/miraveil-agent.mjs --run typecheck
 *   node agent/miraveil-agent.mjs --read package.json
 *   node agent/miraveil-agent.mjs --ls src/app
 *   node agent/miraveil-agent.mjs --write notes/todo.md --content "..." --yes
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import process from "node:process";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOG = path.join(ROOT, "agent", "activity.log");
const TSC = path.join(ROOT, "node_modules", "typescript", "bin", "tsc");

const COMMANDS = {
  "node-version": {
    label: "Print the Node version",
    command: process.execPath,
    args: ["--version"],
    writes: false,
  },
  "git-status": {
    label: "Show changed files (read-only)",
    command: "git",
    args: ["status", "--short"],
    writes: false,
  },
  "git-diff": {
    label: "Show the working-tree diff (read-only)",
    command: "git",
    args: ["diff", "--stat"],
    writes: false,
  },
  typecheck: {
    label: "Run the TypeScript compiler with no output files",
    command: process.execPath,
    args: [TSC, "--noEmit"],
    writes: false,
    timeout: 240_000,
  },
  "ffmpeg-version": {
    label: "Print the ffmpeg version",
    command: "ffmpeg",
    args: ["-version"],
    writes: false,
  },
  build: {
    label: "Run the production Next.js build (writes .next/)",
    command: process.platform === "win32" ? "npm.cmd" : "npm",
    args: ["run", "build"],
    writes: true,
    timeout: 600_000,
    shell: true,
  },
};

const BLOCKED_WRITE = [
  path.join(ROOT, ".git"),
  path.join(ROOT, "node_modules"),
  path.join(ROOT, "data"),
  path.join(ROOT, ".env"),
  path.join(ROOT, ".env.local"),
];

function usage() {
  console.log(`Miraveil local agent

Usage:
  node agent/miraveil-agent.mjs --list
  node agent/miraveil-agent.mjs --run <name> [--cwd <dir>] [--yes]
  node agent/miraveil-agent.mjs --read <file>
  node agent/miraveil-agent.mjs --ls <dir>
  node agent/miraveil-agent.mjs --write <file> --content <text> [--yes]

Safety:
  · The working folder must be inside ${ROOT}
  · Commands come from a fixed allowlist
  · Writes are refused in node_modules, .git, data and .env files
  · Writes and builds ask for a typed "yes" unless --yes is given
  · No screen capture, key presses, app control or background work

Allowed commands:`);
  for (const [name, meta] of Object.entries(COMMANDS)) {
    console.log(`  ${name.padEnd(16)} ${meta.label}`);
  }
}

function parseArgs(argv) {
  const out = { flags: {} };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith("--")) {
      out.flags[key] = next;
      i++;
    } else {
      out.flags[key] = true;
    }
  }
  return out;
}

function insideRoot(input, label) {
  if (!input || typeof input !== "string") throw new Error(`Missing ${label}.`);
  const resolved = path.resolve(ROOT, input);
  if (resolved !== ROOT && !resolved.startsWith(ROOT + path.sep)) {
    throw new Error(`${label} must stay inside the project folder.`);
  }
  return resolved;
}

function log(line) {
  try {
    fs.appendFileSync(LOG, `${new Date().toISOString()} ${line}\n`);
  } catch {
    // Logging is best-effort; never fail the action for it.
  }
}

async function confirm(question) {
  if (!process.stdin.isTTY) return false;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = (await rl.question(`${question} Type "yes" to continue: `)).trim().toLowerCase();
    return answer === "yes";
  } finally {
    rl.close();
  }
}

function runCommand(meta, cwd) {
  const result = spawnSync(meta.command, meta.args, {
    cwd,
    stdio: "inherit",
    timeout: meta.timeout ?? 120_000,
    shell: Boolean(meta.shell),
  });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

async function main() {
  const { flags } = parseArgs(process.argv.slice(2));

  if (flags.help || Object.keys(flags).length === 0) {
    usage();
    return 0;
  }

  if (flags.list) {
    usage();
    return 0;
  }

  if (flags.read) {
    const file = insideRoot(String(flags.read), "The file path");
    const stat = fs.statSync(file);
    if (!stat.isFile()) throw new Error("That path is not a file.");
    if (stat.size > 400_000) throw new Error("The file is larger than 400 KB. Read it in a normal editor.");
    const text = fs.readFileSync(file, "utf8");
    log(`read ${path.relative(ROOT, file)} (${stat.size} bytes)`);
    console.log(text);
    return 0;
  }

  if (flags.ls) {
    const dir = insideRoot(String(flags.ls), "The folder path");
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    log(`ls ${path.relative(ROOT, dir)}`);
    for (const entry of entries) {
      console.log(`${entry.isDirectory() ? "dir " : "file"}  ${entry.name}`);
    }
    return 0;
  }

  if (flags.write) {
    const file = insideRoot(String(flags.write), "The file path");
    if (BLOCKED_WRITE.some((blocked) => file === blocked || file.startsWith(blocked + path.sep))) {
      throw new Error("Writes to .git, node_modules, data and .env files are blocked.");
    }
    const content = typeof flags.content === "string" ? flags.content : "";
    if (!content) throw new Error("Add --content with the text to write.");
    if (!flags.yes) {
      const ok = await confirm(`Write ${content.length} characters to ${path.relative(ROOT, file)}?`);
      if (!ok) {
        console.log("Cancelled.");
        return 1;
      }
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content, "utf8");
    log(`wrote ${path.relative(ROOT, file)} (${content.length} chars)`);
    console.log(`Wrote ${path.relative(ROOT, file)}.`);
    return 0;
  }

  if (flags.run) {
    const name = String(flags.run);
    const meta = COMMANDS[name];
    if (!meta) {
      console.error(`Unknown command "${name}". Use --list.`);
      return 2;
    }
    const cwd = flags.cwd ? insideRoot(String(flags.cwd), "The working folder") : ROOT;
    if (!fs.statSync(cwd).isDirectory()) throw new Error("The working folder is not a directory.");
    if (meta.writes && !flags.yes) {
      const ok = await confirm(`Run "${name}" in ${path.relative(ROOT, cwd) || "."}? It writes files.`);
      if (!ok) {
        console.log("Cancelled.");
        return 1;
      }
    }
    console.log(`$ ${meta.command} ${meta.args.join(" ")}`);
    log(`run ${name} in ${path.relative(ROOT, cwd) || "."}`);
    const code = runCommand(meta, cwd);
    log(`exit ${code} for ${name}`);
    return code;
  }

  usage();
  return 0;
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
    log(`error ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
