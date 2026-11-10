// Hand-rolled dev runner: spawns server + client, prefixes output, dies together.
import { type ChildProcess, spawn } from "node:child_process";
import type { Readable } from "node:stream";

const workspaces = ["@journal/server", "@journal/client"];

let shuttingDown = false;
let exitCode = 0;
const procs: ChildProcess[] = [];
const exited = new Set<ChildProcess>();

// Each workspace runs `yarn` -> a watcher -> the real server, so killing only
// the direct child orphans the rest. `detached` makes each its own process
// group; a negative pid signals the whole group.
const killGroup = (p: ChildProcess) => {
  try {
    process.kill(-p.pid!, "SIGTERM");
  } catch {
    // group already gone
  }
};

const shutdown = (code: number) => {
  if (shuttingDown) return;
  shuttingDown = true;
  exitCode = code;
  for (const p of procs) if (!exited.has(p)) killGroup(p);
  if (exited.size === procs.length) process.exit(exitCode);
};

for (const ws of workspaces) {
  const name = ws.split("/")[1];
  const p = spawn("yarn", ["workspace", ws, "dev"], {
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  });

  const prefix = (stream: Readable, out: NodeJS.WritableStream) => {
    let buf = "";
    stream.on("data", (chunk) => {
      buf += chunk;
      const lines = buf.split("\n");
      buf = lines.pop() ?? "";
      for (const line of lines) out.write(`[${name}] ${line}\n`);
    });
  };
  prefix(p.stdout!, process.stdout);
  prefix(p.stderr!, process.stderr);

  p.on("exit", (code) => {
    exited.add(p);
    shutdown(code ?? 0);
    if (shuttingDown && exited.size === procs.length) process.exit(exitCode);
  });
  procs.push(p);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
