import { useState } from "react";
import { ArrowUp, Mic, Sparkles, X } from "lucide-react";
import { motion } from "motion/react";
interface AtmosAIPageProps { reducedMotion: boolean; }
type OrbState = "idle" | "listening" | "thinking";
export function AtmosAIPage({ reducedMotion }: AtmosAIPageProps) {
 const [prompt,setPrompt]=useState(""); const [orbState,setOrbState]=useState<OrbState>("idle"); const [response,setResponse]=useState<string|null>(null);
 const submitPrompt=()=>{const value=prompt.trim();if(!value)return;setOrbState("thinking");setResponse("Atmos AI's action engine is not connected yet. This interface is the foundation; requests are not executed.");setPrompt("");window.setTimeout(()=>setOrbState("idle"),900);};
 return <section className="relative flex min-h-full flex-col items-center justify-center overflow-hidden px-4 py-8 text-center">
  <div aria-hidden="true" className="pointer-events-none absolute inset-0"><div className="absolute left-1/2 top-[42%] h-[min(74vw,620px)] w-[min(74vw,620px)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(40,95,255,.10),rgba(125,55,255,.07)_48%,transparent_72%)] blur-3xl"/></div>
  <div className="relative z-10 flex w-full max-w-3xl flex-col items-center">
   <motion.div aria-label={`Atmos AI ${orbState}`} className={`atmos-ai-orb atmos-ai-orb--${orbState} relative mb-12 aspect-square w-[min(66vw,440px)] rounded-full`} animate={reducedMotion?undefined:{scale:orbState==="thinking"?[1,1.012,1]:[1,1.006,1]}} transition={reducedMotion?undefined:{duration:orbState==="thinking"?1.2:5,repeat:Infinity,ease:"easeInOut"}}>
    <div className="atmos-ai-orb__core absolute inset-[8%] rounded-full"/><div className="atmos-ai-orb__ring absolute inset-0 rounded-full"/><div className="atmos-ai-orb__halo absolute -inset-[4%] rounded-full"/>
   </motion.div>
   <div className="mb-7 space-y-2"><div className="flex items-center justify-center gap-2 text-[11px] font-semibold uppercase tracking-[.28em] text-violet-200/75"><Sparkles className="h-3.5 w-3.5"/>Atmos Intelligence</div><h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">What can I help you create?</h1><p className="text-sm text-white/45">Your desktop, your music, your imagination.</p></div>
   {response&&<div className="mb-5 flex w-full max-w-xl items-start gap-3 rounded-2xl border border-white/10 bg-white/[.045] p-4 text-left text-sm text-white/70 backdrop-blur-xl"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-violet-300"/><p className="flex-1">{response}</p><button type="button" aria-label="Dismiss response" onClick={()=>setResponse(null)} className="text-white/40 hover:text-white"><X className="h-4 w-4"/></button></div>}
   <form className="flex w-full max-w-xl items-center gap-2 rounded-full border border-white/10 bg-[#111116]/85 p-2 pl-5 shadow-[0_12px_50px_rgba(0,0,0,.35)] backdrop-blur-2xl" onSubmit={e=>{e.preventDefault();submitPrompt();}}>
    <input value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="Ask Atmos anything..." aria-label="Ask Atmos anything" className="min-w-0 flex-1 bg-transparent py-2 text-sm text-white outline-none placeholder:text-white/35"/>
    <button type="button" aria-label="Voice input unavailable" title="Voice input is not enabled yet" onClick={()=>setOrbState("listening")} className="flex h-9 w-9 items-center justify-center rounded-full text-white/55 transition hover:bg-white/10 hover:text-white"><Mic className="h-4 w-4"/></button>
    <button type="submit" aria-label="Send prompt" disabled={!prompt.trim()} className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black transition disabled:cursor-not-allowed disabled:opacity-30"><ArrowUp className="h-4 w-4"/></button>
   </form>
  </div></section>;
}