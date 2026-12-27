import { CalendarDays, CircleCheck } from "lucide-react"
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

  return <form onSubmit={submit} className="chat-action">
    {done ? <strong role="status"><CircleCheck size={20}/>{status}</strong> :
      guest ? <p><Link className="textlink" to="/login">Sign in</Link> to continue.</p> : <>
        <header>
          {kind==="visit" && <CalendarDays size={20}/>}
          <div><strong>{home?.name}</strong><small>Signed in as {user.name}</small></div>
        </header>
        {kind==="visit" && <>
          <label>Visit date
            <input required type="date" name="date" min={today.toISOString().slice(0,10)}/>
          </label>
          <small>The owner will receive your name, email and phone number. Your visit still needs their confirmation.</small>
        </>}
        {kind==="review" && <>
          <small>This public review replaces any previous review you wrote for this property.</small>
          <select name="rating" required aria-label="Rating"><option value="">Choose rating</option>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} / 5</option>)}</select>
          <textarea name="comment" maxLength={600} required placeholder="Write your review" aria-label="Review"/>
        </>}
        {status && <p role="status">{status}</p>}
      </>}
    <div className="action-buttons">
      {!done&&!guest&&<button disabled={sending||!id} className="btn">{sending?"Checking…":labels[kind]}</button>}
      {done&&kind==="add"&&<Link to="/bookmarks" className="textlink">View bookmarks</Link>}
      <button type="button" disabled={sending} onClick={close}>{done?"Done":"Cancel"}</button>
    </div>
  </form>
}