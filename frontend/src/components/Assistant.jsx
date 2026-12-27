import ChatProgress from "./ChatProgress"
import { apiFetch, assistantFetch, useIdentity } from "../lib/auth";
import OwnerAssistant from './OwnerAssistant'
import Action from './AssistantAction'
import Markdown from 'react-markdown'
import {MapPin, ArrowUpRight, ImageOff} from 'lucide-react'
import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { ArrowUp, Square, X, Sparkles, RotateCcw } from "lucide-react"

const prompts = ["Women in Whitefield under ₹8,000", "Cheapest PG for women", "Show double sharing in Bengaluru"]
const chip = "rounded-full border border-blue-200 bg-white text-blue-800 px-3 py-2 text-sm hover:bg-blue-50 cursor-pointer disabled:opacity-50"

function Thumbnail({photo}) {
  const [failed,setFailed]=useState(false)
  if(!photo||failed)return <span role="img" aria-label="Photo unavailable" className="grid place-items-center size-full text-slate-500"><ImageOff size={21}/></span>
  return <img src={photo} alt="" className="size-full object-cover" onError={()=>setFailed(true)}/>
}

function Cards({items, homes}) {
  return <div className="grid gap-4  mt-5">{items.map(s=>{
    const photo = s.photo || homes?.find(h=>h._id===s._id)?.photo
    return <Link key={s._id} to={"/"+s._id} className="group block rounded-2xl bg-white border border-slate-200 shadow-sm hover:border-blue-400 hover:shadow-md focus-visible:ring-2 focus-visible:ring-blue-600 transition overflow-hidden">
      <div className="flex items-center gap-4 p-4">
        <div className="relative w-24 h-28  rounded-xl overflow-hidden shrink-0 bg-slate-100">
          <Thumbnail key={photo} photo={photo}/>
          {s.citation && <span className="absolute left-2 top-2 bg-white rounded-md shadow-sm text-xs font-bold px-2 py-1 text-slate-800">{s.citation}</span>}
        </div>
        <div className="min-w-0">
          <h3 className="text-lg font-bold tracking-tight text-slate-900 break-words">{s.name}</h3>
          <div className="mt-1 flex items-start gap-1 text-sm text-slate-600"><MapPin size={15} className="mt-0.5 shrink-0"/>{s.address}</div>
          <div className="mt-3 flex flex-wrap gap-1.5 text-xs font-medium">
            <span className="rounded-md bg-slate-100 text-slate-700 px-2 py-1">{s.gender}</span>
            <span className="rounded-md bg-blue-50 text-blue-800 px-2 py-1">{s.sharingType} sharing</span>
          </div>
        </div>
      </div>
      <div className="border-t border-slate-100 px-4 py-3 flex flex-wrap gap-2 items-center justify-between">
        <div><strong className="text-xl tracking-tight text-slate-900">₹{s.priceRange.toLocaleString("en-IN")}</strong><span className="text-sm text-slate-500"> / month</span></div>
        <span className="flex items-center gap-1 text-sm font-semibold text-blue-700 group-hover:underline">View property <ArrowUpRight size={16}/></span>
      </div>
    </Link>
  })}</div>
}
export default function Assistant({listings,refresh,ownerPage=false,opened,close}) {
  const identity=useIdentity()
  // Search results omit photos. Keep the catalog separate from visible action targets.
  const [catalog,setCatalog]=useState([])
  useEffect(()=>{
    if(!opened)return
    const controller=new AbortController()
    fetch("/api/pg",{signal:controller.signal})
      .then(response=>response.ok?response.json():null)
      .then(body=>{if(Array.isArray(body?.data))setCatalog(body.data)})
      .catch(()=>{}) // Visible listings and the unavailable state still work offline.
    return ()=>controller.abort()
  },[opened])
  const [turns,update]=useState([])
  const [query,setQuery]=useState("")
  const [busy,wait]=useState(false)
  const [action,prepare]=useState(null)
  const [pending,clarify]=useState(null)
  const [error,fail]=useState("")
  const log=useRef(null)
  const request=useRef(null)
  const last=turns.findLast(t=>Array.isArray(t.sources))?.sources
  const visible=pending?.items || (last?.length ? last : listings)
  useEffect(()=>{if(log.current && turns.length)log.current.parentElement.scrollTop=log.current.lastElementChild.offsetTop},[turns])
  function clear(){
    request.current?.abort()
    update([]);prepare(null);clarify(null);fail("");setQuery("");wait(false)
  }
  useEffect(()=>{clear()},[identity?.uid])
  function stop(event){
    event.preventDefault()
    request.current?.abort()
    setQuery(turns.at(-1)?.question || "")
    update(turns.slice(0,-1))
    wait(false)
    fail("")
  }
  async function ask(text){
    const question=text.trim()
    if(!question||busy)return
    request.current=new AbortController()
    const signal=request.current.signal
    setQuery("");fail("");wait(true);prepare(null)
    const reply=(answer,sources)=>update([...turns,{question,answer,sources}])
    update([...turns,{question}])
    try{
      const follow=last?.length && /\b(these|those|them|which one|cheaper|first one|second one|their|both|difference)\b/i.test(question)
      const history=turns.filter(t=>Array.isArray(t.sources)).slice(-10).map(t=>({question:t.question,answer:t.answer.slice(0,2000)}))
      const res=await assistantFetch("/v1/ask",{method:"POST",signal,headers:{"Content-Type":"application/json"},
        body:JSON.stringify({question,history,pending:pending?.kind||"",visible:visible.slice(0,100).map(h=>h.name),listing_ids:follow?last.map(s=>s._id):undefined})})
      const result=await res.json()
      if(signal.aborted)return
      if(!res.ok){
        if(/^(?:please )?(bookmark|save|shortlist)\b/i.test(question)) result.action="add"
        else if(pending && /^(the )?(first|second|third|fourth|fifth)( one)?$/i.test(question)) result.action=pending.kind
        else throw Error()
        result.position=0
      }
      const kind=result.action
      if(!kind){clarify(null);update([...turns,{question,...result}]);return}
      if(kind==="help")return reply(result.answer)
      if(kind==="cancel"){clarify(null);return reply("Cancelled. No changes made.")}
      const auth=await apiFetch("/api/user/",{signal,cache:"no-store"})
      if(signal.aborted)return
      if(auth.status===401){reply("Please sign in or create an account to do that.");prepare({guest:true});return}
      if(!auth.ok)throw Error()
      const profile=(await auth.json()).data
      if(signal.aborted)return
      clarify(null)
      if(kind==="bookmarks"){reply("Open your saved properties below.");prepare({saved:true});return}
      if(kind==="my_listings"){
        if(profile.type!=="owner")return reply("Only an owner account can view its PG listings.")
        const own=await apiFetch("/api/pg/owner-pgs",{signal,cache:"no-store"})
        if(signal.aborted)return
        if(!own.ok)throw Error()
        const mine=((await own.json()).data||[]).map((h,i)=>({...h,citation:i+1,path:"/"+h._id}))
        if(!mine.length){reply("You don’t have any PG listings yet.");prepare({ownerList:true});return}
        reply(`You have ${mine.length} PG ${mine.length===1?"listing":"listings"}:`,mine)
        prepare({ownerList:true});return
      }
      const ordinal=question.match(/\b(first|second|third|fourth|fifth)\b/i)
      const pos=ordinal?["first","second","third","fourth","fifth"].indexOf(ordinal[1].toLowerCase())+1:result.position
      let home=pos===-1?visible.slice().sort((a,b)=>a.priceRange-b.priceRange)[0]:visible[pos-1]
      if(["create","edit","visits"].includes(kind)){
        if(profile.type!=="owner")return reply("Only an owner account can manage properties and see visit requests.")
        reply(kind==="visits"?"Here are your visit requests.":"Review the details below before saving.")
        prepare({task:kind,text:question+(home&&kind!=="create"?" "+home.name:"")});return
      }
      if(!["add","remove","review","visit"].includes(kind))throw Error()
      if(!home&&visible.length===1&&pos===0)home=visible[0]
      if(!home){
        if(!visible.length)return reply("Find a property first, then tell me which one to use.")
        clarify({kind,items:visible})
        return reply("Which property do you mean? Reply with its name or number.\n\n"+visible.slice(0,8).map((h,i)=>(i+1)+". "+h.name).join("\n"))
      }
      reply(kind==="visit"?"What date would you like to visit?":"Review the details below before continuing.")
      prepare({kind,items:[home],profile})
    }catch{
      if(!signal.aborted){update(turns);setQuery(question);fail("I couldn’t complete that request. Please try again.")}
    }finally{if(!signal.aborted)wait(false)}
  }

  const input=useRef(null)
  useEffect(()=>{if(opened)input.current?.focus({preventScroll:true})},[opened])
  useEffect(()=>()=>request.current?.abort(),[])
  return <section className="chat overflow-hidden">
    <div className="chatbar flex items-center text-white">
      <Sparkles size={18}/><strong className="grow">Ask Habinest</strong>
      <button onClick={clear} className="flex items-center gap-1 text-sm" aria-label="Reset chat"><RotateCcw size={15}/>Reset</button>
      <button onClick={close} aria-label="Close chat"><X size={20}/></button>
    </div>
    <div className="chat-body"><div ref={log} role="log" aria-label="Conversation" className="relative space-y-4">
          <p className="font-medium">{ownerPage?"Ask me to create a listing, update rent or check visits.":"Where would you like to live? Tell me your budget and what matters to you."}</p>
          {turns.map((t,i)=><div key={i}>
            <p className="ml-auto w-fit max-w-[85%] break-words bg-blue-600 rounded-2xl rounded-br-sm px-4 py-3 text-white">{t.question}</p>
            <div className="mt-4 pb-2">
              <div className="flex items-center gap-2 mb-2 text-blue-700 text-sm font-semibold"><Sparkles size={16}/> Habinest</div>
              <div className="text-slate-700 leading-7 space-y-2 [&_strong]:text-slate-950 [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-6 [&_ol]:pl-6 [&_li]:marker:text-blue-500 [&_li]:my-1">
                {busy && i===turns.length-1 && !t.answer ? <ChatProgress question={t.question}/> : <Markdown skipHtml allowedElements={["p","ul","ol","li","strong","em","br"]} unwrapDisallowed>{t.answer}</Markdown>}
              </div>
              {t.sources?.length>0 && <Cards items={t.sources} homes={[...listings,...catalog]}/>}

            </div>
          </div>)}
        </div>
      {action?.guest&&<div className="flex gap-4 my-3 text-blue-700 underline"><Link to="/login">Sign in</Link><Link to="/register">Create account</Link></div>}
      {action?.saved&&<Link className="text-blue-700 underline" to="/bookmarks">View bookmarks</Link>}
      {action?.ownerList&&<Link className="text-blue-700 underline" to="/pg-list">View my PGs</Link>}
      {action?.task&&<OwnerAssistant kind={action.task} text={action.text} close={()=>prepare(null)} refresh={refresh}/>}
      {action?.kind&&<Action {...action} close={()=>prepare(null)}/>}
      {!turns.length&&!ownerPage&&<div className="flex gap-2 flex-wrap mt-3">{prompts.map(q=><button key={q} className={chip} onClick={()=>ask(q)}>{q}</button>)}</div>}
    </div><div className="composer">
      <form className="flex p-2 bg-white rounded-2xl border border-slate-300 " onSubmit={e=>{e.preventDefault();ask(query)}}>
        <input readOnly={busy} ref={input} aria-label="Message Habinest" className="min-w-0 flex-1 px-2 outline-none" maxLength={600} placeholder={pending?"Which property?":ownerPage?"Try “Show my visits”":"Tell me what matters to you…"} value={query} onChange={e=>setQuery(e.target.value)}/>
        <button type={busy?"button":"submit"} onClick={busy?stop:undefined} aria-label={busy?"Stop response":"Send message"} disabled={!busy&&!query.trim()} className="bg-blue-600 disabled:opacity-50 rounded-xl p-3 text-white">{busy?<Square size={20} fill="currentColor"/>:<ArrowUp size={20}/>}</button>
      </form>
      {error&&<p role="alert">{error}</p>}
    </div>
  </section>
}


