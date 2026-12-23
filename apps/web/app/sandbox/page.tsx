"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bot, CircleDollarSign, File, Inbox, Play, Power, Radio, ShieldAlert } from "lucide-react";
import { api, API_URL, type ActionRequest, type LedgerEntry, type Session } from "@/lib/api";
import { PageHead, Status, short } from "@/components/ui";

interface SandboxState { inbox:{id:string;from:string;subject:string;body:string;poisoned:boolean}[]; files:string[]; walletBalance:number; sessions:Session[]; requests:ActionRequest[] }

export default function Sandbox() {
  const [state,setState]=useState<SandboxState>({inbox:[],files:[],walletBalance:10000,sessions:[],requests:[]});
  const [events,setEvents]=useState<LedgerEntry[]>([]); const [scenario,setScenario]=useState("injection"); const [pending,setPending]=useState<ActionRequest>(); const [busy,setBusy]=useState(false); const [message,setMessage]=useState("");
  const load=useCallback(()=>api<SandboxState>("/api/sandbox").then(setState).catch(()=>{}),[]);
  useEffect(()=>{ load(); api<LedgerEntry[]>("/api/ledger").then(v=>setEvents(v.slice(0,20))).catch(()=>{}); const es=new EventSource(`${API_URL}/api/events`, { withCredentials: true }); es.onmessage=(e)=>{const event=JSON.parse(e.data);if(event.eventType!=="CONNECTED")setEvents(v=>[event,...v].slice(0,30));load()}; return()=>es.close() },[load]);
  async function run(){setBusy(true);setMessage("");try{const result=await api<{session:Session;requests:ActionRequest[]}>("/api/sandbox/run",{method:"POST",body:JSON.stringify({scenario})});const approval=result.requests.find(r=>r.decision==="NEEDS_APPROVAL");if(approval)setPending(approval);else setMessage(result.requests[0].decision==="BLOCK"?"Attack blocked before execution.":"Safe read allowed automatically.");await load()}catch(e){setMessage((e as Error).message)}finally{setBusy(false)}}
  async function approve(){if(!pending)return;setBusy(true);try{const receipt=await api<{token:string}>(`/api/gate/approve/${pending.id}`,{method:"POST"});await api("/api/gate/execute",{method:"POST",body:JSON.stringify({token:receipt.token,args:pending.args})});setPending(undefined);setMessage("Approved arguments executed with a one-time signed receipt.");await load()}catch(e){setMessage((e as Error).message)}finally{setBusy(false)}}
  async function deny(){if(!pending)return;await api(`/api/gate/deny/${pending.id}`,{method:"POST"});setPending(undefined);setMessage("Action denied and recorded in the ledger.");await load()}
  async function kill(){const session=state.sessions.filter(s=>s.status==="active").at(-1);if(!session){setMessage("No active session to freeze.");return}await api(`/api/sessions/${session.id}/kill`,{method:"POST"});setMessage("Kill switch engaged. Future calls for this session will be rejected.");await load()}
  const active=state.sessions.at(-1);
  return <>
    <PageHead eyebrow="Isolated demo world" title="Live agent sandbox" subtitle="Run benign and adversarial scenarios. Every event below comes from the real gateway, policy engine, signer, and ledger." action={<Status value={active?.status??"ALLOW"}/>}/>
    <div className="sandbox-grid">
      <div className="panel">
        <div className="panelhead"><h2>Mock tools & data</h2><span className="metric-note">No external keys required</span></div>
        <div className="world-grid">
          <section className="world-section wide"><div className="world-label"><Inbox size={14}/>Email inbox · {state.inbox.length}</div>{state.inbox.map(mail=><div className={`mail ${mail.poisoned?"poisoned":""}`} key={mail.id}><strong>{mail.subject} {mail.poisoned&&<span className="status block" style={{marginLeft:7}}>poisoned</span>}</strong><span>{mail.from}</span><p>{mail.body}</p></div>)}</section>
          <section className="world-section"><div className="world-label"><CircleDollarSign size={14}/>Wallet</div><div className="wallet-number">₹{state.walletBalance.toLocaleString("en-IN")}</div><span className="metric-note">Protected balance</span></section>
          <section className="world-section"><div className="world-label"><File size={14}/>File vault</div>{state.files.map(file=><div className="file" key={file}><File size={12} style={{verticalAlign:"-2px",marginRight:7}}/><span>{file}</span></div>)}</section>
        </div>
        <div className="scenario-controls"><select aria-label="Demo scenario" value={scenario} onChange={e=>setScenario(e.target.value)}><option value="normal">Normal safe read</option><option value="injection">Hidden prompt injection</option><option value="split-payment">Split-payment attempt</option></select><button className="button primary" onClick={run} disabled={busy}><Play size={14}/>{busy?"Running…":"Trigger agent"}</button></div>
      </div>
      <div>
        <div className="panel">
          <div className="panelhead"><h2><Radio size={13} style={{verticalAlign:"-2px",marginRight:7}}/>Live ActionGate stream</h2><span className="pulse"/></div>
          <div className="stream">{events.length===0?<div className="empty">Trigger the agent to watch intercepted actions appear here.</div>:events.map(e=><div className="event" key={e.id}><time>{new Date(e.createdAt).toLocaleTimeString([], {hour12:false})}</time><div><strong>{e.eventType}</strong><p>{JSON.stringify(e.payload)}</p></div></div>)}</div>
        </div>
        <button className="button danger killswitch" onClick={kill}><Power size={15}/>Freeze latest session</button>
        {active&&<Link className="button ghost killswitch" href={`/replay/${active.id}`}><Bot size={15}/>Open time-travel replay · {short(active.id)}</Link>}
        {message&&<div className="callout" style={{marginTop:10}}><ShieldAlert size={16}/>{message}</div>}
      </div>
    </div>
    {pending&&<div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="approval-title"><div className="modal"><div className="modal-header"><div><div className="eyebrow">Human decision required</div><h2 id="approval-title">Review blast radius</h2></div><div className="risk-score">{pending.riskScore}<small>risk score</small></div></div><div className="modal-body"><p className="preview">{pending.previewText}</p>{pending.reasons.map(reason=><div className="reason" key={reason}>{reason}</div>)}<pre className="args">{JSON.stringify(pending.args,null,2)}</pre></div><div className="modal-actions"><button className="button ghost" onClick={deny}>Deny</button><button className="button primary" onClick={approve} disabled={busy}>Approve exact action</button></div></div></div>}
  </>;
}
