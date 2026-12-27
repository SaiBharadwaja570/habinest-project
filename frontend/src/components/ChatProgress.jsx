import { useEffect, useState } from "react";
import { Brain, Search, CalendarDays, Bookmark, House, Scale, Clock3 } from "lucide-react";

function activity(question) {
  if (/\b(visit[s]?|schedule|appointment|tour)\b/i.test(question))
    return [CalendarDays, "Checking your visit request"];
  if (/\b(save|saved|bookmark[s]?|shortlist|remove)\b/i.test(question))
    return [Bookmark, "Checking your selection"];
  if (/\b(create|edit|update|publish|change)\b/i.test(question))
    return [House, "Reviewing listing details"];
  if (/\b(compare|cheaper|cheapest|difference|both)\b/i.test(question))
    return [Scale, "Comparing options"];
  if (/₹|\b(rent|budget|under|below|price)\b/i.test(question))
    return [Search, "Finding PGs in your budget"];
  return [Search, "Looking into your request"];
}

export default function ChatProgress({ question }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timers = [1250, 7500, 18000].map((delay, i) =>
      setTimeout(() => setStep(i + 1), delay),
    );
    return () => timers.forEach(clearTimeout);
  }, []);
  const [Icon, label] = [
    [Brain, "Thinking"],
    activity(question),
    [Clock3, "Still working on it"],
    [Clock3, "Taking longer than usual"],
  ][step];

  return (
    <div className="chat-progress" role="status" aria-atomic="true">
      <span className="progress-label" key={step}>
        <Icon size={17} aria-hidden="true" />
        {label}
      </span>
      <span className="progress-dots" aria-hidden="true"><i/><i/><i/></span>
    </div>
  );
}
