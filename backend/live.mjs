import mongoose from "mongoose"
import {mkdirSync} from "node:fs"
mongoose.set("autoIndex",false)
mongoose.set("autoCreate",false)
mkdirSync("public/temp",{recursive:true})
const {default:app}=await import("./app.js")
app.listen(8121,"127.0.0.1",()=>console.log("Atlas API ready"))
