import { spawn } from "node:child_process"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
process.chdir(fileURLToPath(new URL(".",import.meta.url)))
const env={...process.env,LANGSMITH_TRACING:"false",LANGCHAIN_TRACING_V2:"false",LIVE_CATALOG:"http://127.0.0.1:8121/api/pg",PYTHONPATH:resolve("../venv/Lib/site-packages")}
const children=[
 spawn(process.execPath,["--env-file="+resolve(process.env.USERPROFILE,"Downloads/sai env.env"),"live.mjs"],{cwd:"backend",env:{...process.env,LOCAL_LOOPBACK:"1"},stdio:"inherit"}),
 spawn(resolve("../venv/Scripts/python.exe"),["-m","uvicorn","main:app","--port","8132"],{cwd:"ai-backend",env,stdio:"inherit"}),
 spawn(process.execPath,["node_modules/vite/bin/vite.js","--host","127.0.0.1","--port","5173","--strictPort"],{cwd:"frontend",stdio:"inherit"})
]
process.on("SIGINT",()=>children.forEach(c=>c.kill()))


