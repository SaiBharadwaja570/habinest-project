import mongoose from "mongoose"
import express from "express"
import {spawn} from "node:child_process"
import {mkdirSync} from "node:fs"
mongoose.set("autoCreate",false)
mongoose.set("autoIndex",false)
mkdirSync("public/temp",{recursive:true})
for(let attempt=1;attempt<=12;attempt++){
  try{
    const check=await mongoose.createConnection(process.env.LISTING_MONGO_URL,{serverSelectionTimeoutMS:8000,family:4}).asPromise()
    await check.close()
    console.log("Atlas ready")
    break
  }catch(e){
    console.warn("Atlas startup",attempt,e.name,e.code,Array.from(e.reason?.servers?.values()||[]).map(s=>s.error?.cause?.code||s.error?.name))
    if(attempt===12)process.exit(1)
    await new Promise(r=>setTimeout(r,2000))
  }
}
const {default:app}=await import("./app.js")
const ai=spawn("/opt/py/bin/python",["-m","uvicorn","main:app","--port","8122","--no-access-log"],{
 cwd:"/srv/ai",stdio:"inherit",env:{PATH:process.env.PATH,LIVE_CATALOG:"http://127.0.0.1:8080/api/pg",LANGSMITH_TRACING:"false"}})
ai.on("exit",()=>process.exit(1))
for(let i=0;i<120;i++){
  try{
    if((await fetch("http://127.0.0.1:8122/healthz")).ok) break
  }catch{}
  if(i===119)process.exit(1)
  await new Promise(r=>setTimeout(r,500))
}
let requests=0
setInterval(()=>{requests=0},60000).unref()
app.post(["/v1/ask","/v1/search"],async(req,res)=>{
 try{
 if(++requests>30)return res.status(429).json({detail:"Please retry in a minute."})
 const result=await fetch("http://127.0.0.1:8122"+req.path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(req.body)})
 res.status(result.status).json(await result.json())
 }catch{res.sendStatus(503)}
})
app.use(express.static("/srv/web"))
app.get("/{*path}",(req,res)=>res.sendFile("/srv/web/index.html"))
await new Promise(resolve=>app.listen(8080,resolve))



