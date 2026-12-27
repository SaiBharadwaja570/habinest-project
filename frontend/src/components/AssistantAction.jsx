import { apiFetch } from "../lib/auth";
import { useState } from "react"
import { Link } from "react-router-dom"

const labels = {add:"Save to bookmarks",remove:"Remove bookmark",visit:"Request visit",review:"Publish review"}
export default function Action({kind,items,close,profile}) {
  const [id,choose]=useState(items.length===1?items[0]._id:"")
  const [status,set]=useState("")
  const [sending,send]=useState(false)
  const [done,finish]=useState(false)
  const [user,login]=useState(profile)
  const [guest,signIn]=useState(false)
  const [loaded,ready]=useState(true)
  const home=items.find(h=>h._id===id)
  const today=new Date()
  today.setMinutes(today.getMinutes()-today.getTimezoneOffset())
  async function submit(e) {
    e.preventDefault()
    if(!home||sending||done)return
    const fields=Object.fromEntries(new FormData(e.currentTarget))
    send(true);set("")
    try {
      const auth=await apiFetch("/api/user/",{cache:"no-store"})
      if(auth.status===401){signIn(true);return}
      if(!auth.ok)throw Error()
      const profile=(await auth.json()).data
      if(!loaded || profile._id!==user?._id){
        login(profile);ready(true);return
      }
      const saved=profile.bookmarks?.includes(id)
      if((kind==="add"&&saved)||(kind==="remove"&&!saved)){
        set(saved?"Already bookmarked.":"This property isn’t bookmarked.");return
      }
      const [url,body]=kind==="visit"?["visits/book/"+id,{name:profile.name,email:profile.email,phone:profile.phone,date:fields.date}]:
        kind==="review"?["ratings/"+id,{rating:Number(fields.rating),comment:fields.comment}]:
        ["bookmarks/"+kind,{listingId:id}]
      const res=await apiFetch("/api/"+url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})
      if(res.status===401){signIn(true);return}
      if(!res.ok)throw Error()
      finish(true)
      set({visit:"Visit requested for "+fields.date,review:"Review published",add:"Bookmark saved",remove:"Bookmark removed"}[kind]+" · "+home.name)
    } catch {set("Could not verify the change. Check your account before retrying.")}
    finally{send(false)}
  }
  return <form onSubmit={submit} className="mt-4 rounded-2xl border border-blue-200 bg-white p-4 space-y-3 text-sm">
    <strong>{labels[kind]}</strong>
    {guest?<p><Link className="text-blue-700 underline" to="/login">Sign in</Link> to continue.</p>:!done&&<>
      
      {loaded&&<p>Signed in as {user.name} · {home?.name}</p>}
      {loaded&&kind==="visit"&&<>
        <p>The owner will receive your name, email and phone number. This is a request, not a confirmed appointment.</p>
        <label>Visit date <input required className="border rounded p-2" type="date" name="date" min={today.toISOString().slice(0,10)}/></label>
      </>}
      {loaded&&kind==="review"&&<>
        <p>This public review replaces any previous review you wrote for this property.</p>
        <select name="rating" required aria-label="Rating" className="border rounded p-2"><option value="">Choose rating</option>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} / 5</option>)}</select>
        <textarea className="block border rounded w-full p-2" name="comment" maxLength={600} required placeholder="Write your review"/>
      </>}
      <button disabled={sending||!id} className="rounded-lg bg-blue-700 text-white px-4 py-2 disabled:opacity-50">{sending?"Checking…":loaded?"Confirm · "+labels[kind]:"Continue"}</button>
    </>}
    <button type="button" disabled={sending} onClick={close} className="ml-3 underline">{done?"Done":"Cancel"}</button>
    <p role="status">{status}</p>
    {done&&kind==="add"&&<Link to="/bookmarks" className="text-blue-700 underline">View bookmarks</Link>}
  </form>
}

