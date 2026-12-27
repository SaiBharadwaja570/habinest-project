import {createContext,lazy,Suspense,useContext,useLayoutEffect,useRef,useState} from "react"
import {useLocation} from "react-router-dom"
import {MessageCircle} from "lucide-react"

const Assistant=lazy(()=>import("./Assistant"))
const ListingContext=createContext(null)

// Publish the current page's visible order so "save the second one" stays meaningful.
export function useChatListings(listings,refresh,ownerPage=false){
  const publish=useContext(ListingContext)
  useLayoutEffect(()=>{
    publish({listings,refresh,ownerPage})
    return ()=>publish(null)
  },[publish,listings,refresh,ownerPage])
}

export default function ChatWidget({children}){
  const [context,publish]=useState(null)
  const [opened,setOpened]=useState(false)
  const [loaded,load]=useState(false)
  const launcher=useRef(null)
  const {pathname}=useLocation()
  useLayoutEffect(()=>setOpened(false),[pathname])
  function close(){
    setOpened(false)
    requestAnimationFrame(()=>launcher.current?.focus())
  }
  return <ListingContext.Provider value={publish}>
    {children}
    <button className="chat-launch" hidden={opened} ref={launcher} aria-label="Ask Habinest" aria-expanded={opened} aria-controls="assistant-panel" onClick={()=>{load(true);setOpened(true)}}>
      <MessageCircle size={23}/><span>Ask Habinest</span>
    </button>
    <aside id="assistant-panel" aria-label="Habinest assistant" hidden={!opened} onKeyDown={e=>{if(e.key==="Escape")close()}}>
      {loaded&&<Suspense fallback={<button className="btn" onClick={close}>Loading chat… Close</button>}>
        <Assistant listings={context?.listings||[]} refresh={context?.refresh||(()=>{})} ownerPage={context?.ownerPage||["/visits","/owner-form"].includes(pathname)||pathname.startsWith("/update-pg/")} opened={opened} close={close}/>
      </Suspense>}
    </aside>
  </ListingContext.Provider>
}
