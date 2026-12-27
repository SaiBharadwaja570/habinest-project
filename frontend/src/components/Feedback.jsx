import { useEffect, useState } from "react";
import { CircleCheck, CircleAlert, X } from "lucide-react";

export function useNotice() {
  const [notice, setNotice] = useState(null);
  useEffect(() => {
    if (!notice || notice.error) return;
    const timer = setTimeout(() => setNotice(null), 6500);
    return () => clearTimeout(timer);
  }, [notice]);
  const notify = (message, error = false) => setNotice({ message, error });
  const feedback = notice && (
    <div className={"notice" + (notice.error ? " problem" : "")} role={notice.error ? "alert" : "status"}>
      {notice.error ? <CircleAlert size={21}/> : <CircleCheck size={21}/>}
      <span>{notice.message}</span>
      <button aria-label="Dismiss notification" onClick={() => setNotice(null)}><X size={18}/></button>
    </div>
  );
  return { notify, feedback };
}

export function Skeleton({kind = "rooms"}) {
  const count = kind === "detail" ? 1 : 3;
  return (
    <div role="status" className={"skeleton sk-"+kind}>
      <span className="sr-only">Loading…</span>
      {Array.from({length:count}, (_,i) => (
        <div aria-hidden="true" key={i}><i/><div><i/><i/><i/></div></div>
      ))}
    </div>
  );
}
