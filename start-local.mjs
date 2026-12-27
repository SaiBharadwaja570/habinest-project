import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const root = fileURLToPath(new URL(".", import.meta.url));
const python = resolve(root, process.platform === "win32"
  ? ".venv/Scripts/python.exe"
  : ".venv/bin/python");
const backendEnv = resolve(root, "backend/.env");
const vite = resolve(root, "frontend/node_modules/vite/bin/vite.js");

for (const path of [python, backendEnv, vite, resolve(root, "backend/node_modules/express/package.json")]) {
  if (!existsSync(path)) throw new Error(`Missing ${path}. See setup.md.`);
}

const config = { ...parseEnv(readFileSync(backendEnv, "utf8")), ...process.env };
for (const key of ["USER_MONGO_URL", "LISTING_MONGO_URL", "VISIT_MONGO_URL", "FIREBASE_PROJECT_ID"]) {
  if (!config[key]) throw new Error(`Set ${key} in backend/.env or the environment.`);
}

if (process.argv.includes("--check")) {
  console.log("Local launcher prerequisites found. No services started.");
  process.exit(0);
}

const children = [];
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
}

function start(name, command, args, directory, extraEnv = {}) {
  const child = spawn(command, args, {
    cwd: resolve(root, directory),
    env: { ...process.env, ...extraEnv },
    stdio: "inherit",
  });
  children.push(child);
  child.on("error", error => {
    console.error(`${name}: ${error.message}`);
    stop(1);
  });
  child.on("exit", (code, signal) => {
    if (stopping) return;
    console.error(`${name} stopped (${signal || code}).`);
    stop(code || 1);
  });
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));

start("Express", process.execPath, ["--env-file=.env", "live.mjs"], "backend", { LOCAL_LOOPBACK: "1" });
start("AI", python, ["-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8132"], "ai-backend", {
  LIVE_CATALOG: "http://127.0.0.1:8121/api/pg",
  LANGSMITH_TRACING: "false",
  LANGCHAIN_TRACING_V2: "false",
});
start("React", process.execPath, [vite, "--host", "127.0.0.1", "--port", "5173", "--strictPort"], "frontend");
