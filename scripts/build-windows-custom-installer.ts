// oxlint-disable effecttsgo/node-builtin-import, effecttsgo/global-console -- standalone Action script: prepares PATH, streams the desktop build, prints the installer path.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

const repoRoot = NodePath.dirname(import.meta.dirname);
const pathEntries = [
  NodePath.join(repoRoot, "node_modules", ".bin"),
  NodePath.join(NodeOS.homedir(), ".cargo", "bin"),
  process.env.Path ?? process.env.PATH ?? "",
];
const joinedPath = pathEntries.filter((entry) => entry.length > 0).join(NodePath.delimiter);
const env = {
  ...process.env,
  Path: joinedPath,
  PATH: joinedPath,
};

console.log("[custom-installer] Building a side-by-side Windows installer.");
console.log("[custom-installer] Output directory: release/");
console.log("[custom-installer] Official T3 Code install is left untouched.");

const child = NodeChildProcess.spawn(
  process.execPath,
  [
    NodePath.join(repoRoot, "scripts", "build-desktop-artifact.ts"),
    "--platform",
    "win",
    "--target",
    "nsis",
    "--side-by-side",
    "--verbose",
  ],
  {
    cwd: repoRoot,
    env,
    stdio: "inherit",
  },
);

child.on("exit", (code, signal) => {
  if (signal) {
    console.error(`[custom-installer] Stopped by ${signal}.`);
    process.exit(1);
  }
  if (code !== 0) {
    console.error(`[custom-installer] Build failed with exit code ${String(code)}.`);
    process.exit(code ?? 1);
  }
  const releaseDir = NodePath.join(repoRoot, "release");
  const artifacts = NodeFS.existsSync(releaseDir)
    ? NodeFS.readdirSync(releaseDir).filter((name) => name.endsWith(".exe"))
    : [];
  if (artifacts.length === 0) {
    console.error("[custom-installer] Build finished but release/ has no .exe.");
    process.exit(1);
  }
  for (const artifact of artifacts) {
    console.log(`[custom-installer] ${NodePath.join(releaseDir, artifact)}`);
  }
});
