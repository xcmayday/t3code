// oxlint-disable effecttsgo/node-builtin-import, effecttsgo/global-console -- Action terminals may not have vp on PATH.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

const repoRoot = NodePath.dirname(import.meta.dirname);
const mode = process.argv[2] === "desktop" ? "dev:desktop" : "dev";
const pathEntries = [
  NodePath.join(repoRoot, "node_modules", ".bin"),
  NodePath.join(NodeOS.homedir(), ".cargo", "bin"),
  process.env.Path ?? process.env.PATH ?? "",
];
const joinedPath = pathEntries.filter((entry) => entry.length > 0).join(NodePath.delimiter);
const vpCmd = NodePath.join(repoRoot, "node_modules", ".bin", "vp.cmd");
const vp = NodeFS.existsSync(vpCmd) ? vpCmd : NodePath.join(repoRoot, "node_modules", ".bin", "vp");
const useShell = NodeFS.existsSync(vpCmd);

console.log(`[isolated-dev] Starting ${mode} with home-dir .t3`);

const child = NodeChildProcess.spawn(vp, ["run", mode, "--home-dir", ".t3", "--no-seed"], {
  cwd: repoRoot,
  env: {
    ...process.env,
    Path: joinedPath,
    PATH: joinedPath,
  },
  stdio: "inherit",
  shell: useShell,
});

child.on("exit", (code, signal) => {
  if (signal) {
    console.error(`[isolated-dev] Stopped by ${signal}.`);
    process.exit(1);
  }
  process.exit(code ?? 1);
});
