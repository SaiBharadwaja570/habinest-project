import { spawn } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { parseEnv } from "node:util"
import { homedir } from "node:os"

const args = process.argv.slice(2)
const file = args.find(a => !a.startsWith("--"))
const path = file && resolve(file)
process.chdir(fileURLToPath(new URL(".",import.meta.url)))
const demo = args.includes("--demo")
const read = p => parseEnv(readFileSync(p,"utf8"))
const keys = Object.keys(read("habinest.env.example"))
const config = path ? read(path) : demo ? {} : {
  ...read(resolve(homedir(),"Downloads/sai env.env")),
  ...read(resolve(homedir(),"Downloads/habinest-ai.env"))
}
const backend = {}, ai = {}, web = {}
for(const key of keys){
  if(!config[key]) continue
  if(key.startsWith("VITE_")){
    if(!/^\/api\/[a-z]+$/.test(config[key])) throw Error("Use relative API paths for "+key)
    web[key]=config[key]
  }else if(/^(GEMINI_|VOYAGE_)/.test(key)) ai[key]=config[key]
  else if(!demo) backend[key]=config[key]
}
if(!demo) for(const k of keys.filter(k=>!k.startsWith("VITE_")&&k!=="PORT"&&k!=="GEMINI_MODEL"))
  if(!config[k]) throw Error("Missing "+k)
const windows=process.platform==="win32"
const venv=existsSync(".venv")?resolve(".venv"):resolve("../venv")
const python=resolve(venv,windows?"Scripts/python.exe":"bin/python")
if(!existsSync(python)) throw Error("Create .venv first. See setup.md")
if(args.includes("--check")){console.log("Configuration parsed. No services started.");process.exit(0)}
const children=[]
function stop(){for(const child of children) if(!child.killed)child.kill()}
function launch(cmd,args,cwd,extra){
  const child=spawn(cmd,args,{cwd,stdio:"inherit",env:{...process.env,...extra}})
  children.push(child)
  child.on("error",e=>{console.error(e.message);process.exitCode=1;stop()})
  child.on("exit",code=>{if(code)process.exitCode=code;stop()})
}
launch(process.execPath,[demo?"demo.mjs":"live.mjs"],"backend",{...backend,LOCAL_LOOPBACK:"1",DEMO_PORT:"8121"})
launch(python,["-m","uvicorn","main:app","--port","8132"],"ai-backend",{
  ...ai,LANGSMITH_TRACING:"false",LANGCHAIN_TRACING_V2:"false",LIVE_CATALOG:"http://127.0.0.1:8121/api/pg",
  ...(windows?{PYTHONPATH:resolve(venv,"Lib/site-packages")}:{})
})
launch(process.execPath,["node_modules/vite/bin/vite.js","--host","127.0.0.1","--port","5173","--strictPort"],"frontend",web)
process.on("SIGINT",stop)
process.on("SIGTERM",stop)
