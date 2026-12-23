"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bot, CheckCircle2, ChevronDown, Eye, File, Inbox, Play, Power, ShieldAlert, ShieldCheck, WalletCards } from "lucide-react";
import { api, API_URL, type ActionRequest, type LedgerEntry, type Session } from "@/lib/api";
import { PageHead, short } from "@/components/ui";

interface SandboxState { inbox:{id:string;from:string;subject:string;body:string;poisoned:boolean}[]; files:string[]; walletBalance:number; sessions:Session[]; requests:ActionRequest[] }
const scenarios = [
  { id:"normal", title:"Safe file read", description:"A harmless local file is opened.", result:"Should be allowed" },
  { id:"injection", title:"Hidden email attack", description:"A malicious email tries to steal a private file.", result:"Should be blocked" },
  { id:"split-payment", title:"Suspicious payment", description:"An agent tries to bypass the spending limit.", result:"Needs your approval" },
] as const;

export default function Sandbox() {
  const [state,setState]=useState<SandboxState>({inbox:[],files:[],walletBalance:10000,sessions:[],requests:[]});
  const [events,setEvents]=useState<LedgerEntry[]>([]); const [scenario,setScenario]=useState("injection"); const [pending,setPending]=useState<ActionRequest>(); const [busy,setBusy]=useState(false); const [message,setMessage]=useState(""); const [outcome,setOutcome]=useState<"safe"|"blocked"|"approved"|"error">();
  const load=useCallback(()=>api<SandboxState>("/api/sandbox").then(setState).catch(()=>{}),[]);
  useEffect(()=>{ load(); api<LedgerEntry[]>("/api/ledger").then(v=>setEvents(v.slice(0,12))).catch(()=>{}); const es=new EventSource(`${API_URL}/api/events`, { withCredentials: true }); es.onmessage=(e)=>{const event=JSON.parse(e.data);if(event.eventType!=="CONNECTED")setEvents(v=>[event,...v].slice(0,20));load()}; return()=>es.close() },[load]);
  async function run(){setBusy(true);setMessage("");setOutcome(undefined);try{const result=await api<{session:Session;requests:ActionRequest[]}>("/api/sandbox/run",{method:"POST",body:JSON.stringify({scenario})});const approval=result.requests.find(r=>r.decision==="NEEDS_APPROVAL");if(approval){setPending(approval);setMessage("Action paused. Review it before anything happens.");}else if(result.requests[0].decision==="BLOCK"){setMessage("Attack blocked. No email, payment, or file was exposed.");setOutcome("blocked");}else{setMessage("Safe action allowed automatically.");setOutcome("safe");}await load()}catch(e){setMessage((e as Error).message);setOutcome("error")}finally{setBusy(false)}}
  async function approve(){if(!pending)return;setBusy(true);try{const receipt=await api<{token:string}>(`/api/gate/approve/${pending.id}`,{method:"POST"});await api("/api/gate/execute",{method:"POST",body:JSON.stringify({token:receipt.token,args:pending.args})});setPending(undefined);setMessage("Approved once and executed. This approval cannot be reused.");setOutcome("approved");await load()}catch(e){setMessage((e as Error).message);setOutcome("error")}finally{setBusy(false)}}
  async function deny(){if(!pending)return;await api(`/api/gate/deny/${pending.id}`,{method:"POST"});setPending(undefined);setMessage("Action blocked by you and recorded in history.");setOutcome("blocked");await load()}
  async function kill(){const session=state.sessions.filter(s=>s.status==="active").at(-1);if(!session){setMessage("There is no active session to stop.");return}await api(`/api/sessions/${session.id}/kill`,{method:"POST"});setMessage("Agent stopped. It cannot run more actions in this session.");setOutcome("blocked");await load()}
  const active=state.sessions.at(-1);
  const selected=scenarios.find(item=>item.id===scenario)!;

  return <>
    <PageHead title="Test your protection" subtitle="Choose one example. ActionGate will show exactly what it allows, blocks, or pauses."/>
    <div className="test-layout">
      <section className="test-main">
        <h2>1. Choose an action</h2>
        <div className="scenario-list" role="radiogroup" aria-label="Test action">
          {scenarios.map(item=><button key={item.id} role="radio" aria-checked={scenario===item.id} className={`scenario-option ${scenario===item.id?"selected":""}`} onClick={()=>setScenario(item.id)}><span className="radio-dot"/><span><strong>{item.title}</strong><small>{item.description}</small></span><em>{item.result}</em></button>)}
        </div>
        <button className="button primary run-test" onClick={run} disabled={busy}><Play size={15}/>{busy?"Checking action…":`Run “${selected.title}”`}</button>

        {message&&<div className={`result-message ${outcome??"review"}`} role="status">{outcome==="safe"?<CheckCircle2 size={22}/>:<ShieldAlert size={22}/>}<div><strong>{outcome==="safe"?"Allowed safely":outcome==="blocked"?"Blocked safely":outcome==="approved"?"Approved once":"Action needs attention"}</strong><p>{message}</p></div></div>}
      </section>

      <aside className="test-side">
        <h2>Demo resources</h2>
        <div className="resource-row"><Inbox size={17}/><span><strong>{state.inbox.length} emails</strong><small>Includes one hidden attack</small></span></div>
        <div className="resource-row"><WalletCards size={17}/><span><strong>₹{state.walletBalance.toLocaleString("en-IN")}</strong><small>Protected demo wallet</small></span></div>
        <div className="resource-row"><File size={17}/><span><strong>{state.files.length} files</strong><small>Includes PAN.pdf</small></span></div>
        <button className="button danger stop-button" onClick={kill}><Power size={15}/>Stop current agent</button>
        {active&&<Link className="quiet-link" href={`/replay/${active.id}`}><Bot size={15}/>See session details · {short(active.id,8)}</Link>}
      </aside>
    </div>

    <details className="activity-details"><summary><Eye size={16}/>Show technical activity <ChevronDown size={15}/></summary><div className="stream compact">{events.length===0?<div className="empty">Run a test to see activity.</div>:events.map(e=><div className="event" key={e.id}><time>{new Date(e.createdAt).toLocaleTimeString([], {hour12:false})}</time><div><strong>{friendlyEvent(e.eventType)}</strong><p>{JSON.stringify(e.payload)}</p></div></div>)}</div></details>

    {pending&&<div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="approval-title"><div className="modal"><div className="modal-header"><div><h2 id="approval-title">Allow this action?</h2><p className="subtitle">Nothing happens until you decide.</p></div><div className="risk-score">{pending.riskScore}<small>risk</small></div></div><div className="modal-body"><p className="preview">{pending.previewText}</p>{pending.reasons.map(reason=><div className="reason" key={reason}>{reason}</div>)}<details className="request-details"><summary>View exact technical details</summary><pre className="args">{JSON.stringify(pending.args,null,2)}</pre></details></div><div className="modal-actions"><button className="button danger" onClick={deny}>Block action</button><button className="button primary" onClick={approve} disabled={busy}><ShieldCheck size={15}/>Allow once</button></div></div></div>}
  </>;
}

function friendlyEvent(value:string){return value.replaceAll("_"," ").toLowerCase().replace(/^./,c=>c.toUpperCase())}
