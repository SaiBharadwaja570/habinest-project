import { apiFetch } from "../lib/auth";
import { useEffect, useState } from "react"
import { Link } from "react-router-dom"

const field="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2"
const button="rounded-lg bg-blue-700 px-4 py-2 text-white disabled:opacity-50"
async function read(path) {
  const res=await apiFetch("/api/"+path,{cache:"no-store"})
  if(!res.ok) throw Error("Sign in with an owner account to continue.")
  return (await res.json()).data
}
export default function OwnerAssistant({kind,text,close,refresh}) {
  const [data,set]=useState(null)
  const [id,pick]=useState("")
  const [error,fail]=useState("")
  const [draft,review]=useState(null)
  const [busy,wait]=useState(false)
  const [saved,finish]=useState(null)
  const [sharingTypes,setSharingTypes]=useState([])
  const editing=kind==="edit"
  const visits=kind==="visits"
  useEffect(()=>{
    let alive=true
    async function load(){
      const user=await read("user/")
      if(user.type!=="owner")throw Error("This action requires an owner account.")
      const list=await read("pg/owner-pgs")
      const matches=list.filter(h=>text.toLowerCase().includes(h.name.toLowerCase()))
      const entries=visits?await read("visits/show"):[]
      if(!alive)return
      if(matches.length===1)pick(matches[0]._id)
      else if(editing && list.length===1)pick(list[0]._id)
      set({list,entries:Array.isArray(entries)?entries:[],user})
    }
    load().catch(e=>{if(alive)fail(e.message)})
    return ()=>{alive=false}
  },[text,editing,visits])
  const home=data?.list.find(h=>h._id===id)
  useEffect(()=>{
    const fromText=["Single","Double","Triple"].filter(o=>text.toLowerCase().split(/\W+/).includes(o.toLowerCase()))
    const fromHome=(home?.sharingType||"").split(",").map(s=>s.trim()).filter(Boolean)
    setSharingTypes(fromText.length?fromText:fromHome)
  },[home?.sharingType,text,id])
  const price=text.replaceAll(",","").match(/(?:₹|rs\.?\s*|to\s+|rent\s+(?:of\s+)?|for\s+)(\d+(?:\.\d+)?)\s*(k)?\b/i)
  const amount=price?Number(price[1])*(price[2]?1000:1):home?.priceRange
  const name=text.match(/(?:called|named)\s+(.+?)(?=\s+(?:in|at|for|with)\s|,|$)/i)?.[1]
  const address=text.match(/\b(?:in|at)\s+(.+?)(?=\s+(?:for|with|under)\s|,|$)/i)?.[1]
  const rows=(data?.entries||[]).filter(v=>!id||v.pgId===id).sort((a,b)=>a.date.localeCompare(b.date))
  async function submit(){
    if(busy||!draft)return
    wait(true);fail("")
    try{
      const user=await read("user/")
      if(user._id!==data.user._id)throw Error("Account changed. Please start again.")
      const res=await apiFetch("/api/pg"+(editing?"/"+id:""),{method:editing?"PUT":"POST",body:draft})
      if(!res.ok)throw Error(res.status===409?"That name is already taken.":"Unable to save. Check the listing details and photo.")
      const result=(await res.json()).data
      finish(result.list||result);refresh()
    }catch(e){fail(e.message)}finally{wait(false)}
  }
  return <section className="my-4 rounded-2xl border border-blue-200 bg-white p-5 space-y-4 text-sm">
    <div className="flex justify-between gap-3"><h3 className="font-semibold text-lg">{visits?"Visit requests":editing?"Edit listing":"Create listing"}</h3>
      <button disabled={busy} onClick={close} className="text-blue-700">{saved||visits?"Close":"Cancel"}</button></div>
    {error&&<p role="alert" className="text-red-700">{error}</p>}
    {!data&&!error&&"Checking owner account…"}
    {saved?<p role="status">Listing saved. <Link className="text-blue-700 underline" to={"/"+saved._id}>View {saved.name}</Link></p>:data&&<>
      {(visits||editing)&&!draft&&<label className="block">Property<select className={field} value={id} onChange={e=>{pick(e.target.value);fail("")}}>
        <option value="">{visits?"All properties":"Choose your property"}</option>
        {data.list.map(h=><option key={h._id} value={h._id}>{h.name}</option>)}</select></label>}
      {visits? <div className="max-h-72 overflow-auto divide-y divide-slate-200">
        {!rows.length&&"No visit requests for these properties."}
        {rows.map(v=><article key={v._id} className="py-3">
          <strong>{data.list.find(h=>h._id===v.pgId)?.name} · {v.date}</strong>
          <p>{v.name} · {v.phone} · {v.email}</p></article>)}
      </div>:editing&&!home? <p>{data.list.length?"Select a listing to edit.":"Create your first listing before editing."}</p>:<>
        <form key={id} hidden={!!draft} onSubmit={e=>{
          e.preventDefault()
          if(!sharingTypes.length)return fail("Select at least one sharing type.")
          const body=new FormData(e.currentTarget)
          body.set("sharingType",sharingTypes.join(", "))
          if(!body.get("photo").size)body.delete("photo")
          else if(body.get("photo").size>5000000)return fail("Choose an image smaller than 5 MB.")
          fail("");review(body)
        }}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>Property name<input required className={field} name="name" defaultValue={home?.name||name||""}/></label>
            <label>Monthly rent (₹)<input required min="1" type="number" className={field} name="priceRange" defaultValue={amount||""}/></label>
            <label className="sm:col-span-2">Address<input required className={field} name="address" defaultValue={home?.address||address||""}/></label>
            <fieldset>
              <legend>Sharing</legend>
              <div className="mt-2 flex flex-wrap gap-3">
                {["Single","Double","Triple"].map(o=><label key={o} className="inline-flex items-center gap-1.5 font-normal">
                  <input type="checkbox" checked={sharingTypes.includes(o)} onChange={e=>setSharingTypes(prev=>e.target.checked?[...prev,o]:prev.filter(x=>x!==o))}/>
                  {o}
                </label>)}
              </div>
            </fieldset>
            <label>Residents<select required name="gender" className={field} defaultValue={["Women","Gents","Coliving"].find(o=>text.toLowerCase().split(/\W+/).includes(o.toLowerCase()))||home?.gender||""}>
              <option value="">Choose</option>{["Women","Gents","Coliving"].map(o=><option key={o}>{o}</option>)}</select></label>
            <label className="sm:col-span-2">Photo {editing?"(optional)":""}<input type="file" accept="image/*" name="photo" className={field} required={!editing}/></label>
          </div>
          {import.meta.env.DEV&&<p className="my-2 text-slate-500">Publishing updates the live catalog.</p>}
          <button className={button}>Review listing</button>
        </form>
        {draft&&<div className="space-y-2">
          <strong>{draft.get("name")} · ₹{draft.get("priceRange")} / month</strong>
          <p>{draft.get("address")} · {draft.get("sharingType")} · {draft.get("gender")}</p>
          <p>{draft.get("photo")?.name||"Keep current photo"}</p>
          <button disabled={busy} onClick={submit} className={button}>{busy?"Saving…":editing?"Confirm changes":"Publish listing"}</button>
          <button disabled={busy} className="ml-4 underline" onClick={()=>review(null)}>Back</button>
        </div>}
      </>}
    </>}
  </section>
}


