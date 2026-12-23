"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Eraser, RotateCcw } from "lucide-react";
import { api, type ActionRequest, type LedgerEntry, type Session } from "@/lib/api";
import { PageHead, Status } from "@/components/ui";

interface Replay { session:Session;source?:string;requests:ActionRequest[];events:LedgerEntry[] }
export default function ReplayPage({params}:{params:Promise<{sessionId:string}>}){
  const {sessionId}=use(params);const [data,setData]=useState<Replay>();const [message,setMessage]=useState("");const [error,setError]=useState("");
  useEffect(()=>{api<Replay>(`/api/replay/${sessionId}`).then(setData).catch(e=>setError(e.message))},[sessionId]);
  async function sanitize(){try{const result=await api<{session:Session;request:ActionRequest}>(`/api/replay/${sessionId}/sanitize`,{method:"POST"});setMessage(`Sanitized replay created. ${result.request.decision}: ${result.request.previewText}`)}catch(e){setError((e as Error).message)}}
  return <>
    <PageHead eyebrow="Forensic time travel" title="Session replay" subtitle="Trace the untrusted input through each policy decision, then remove the injection and re-run the sequence safely." action={<Link href="/sandbox" className="button"><ArrowLeft size={14}/>Back to sandbox</Link>}/>
    {error&&<p className="error">{error}</p>}
    {data&&<>
      <div className="section-title"><h2>Untrusted source</h2><Status value={data.session.status}/></div>
      <div className="sourcebox">{data.source||"No external source recorded for this session."}</div>
      <div className="section"><div className="section-title"><h2>Decision timeline</h2><button className="button primary" onClick={sanitize}><Eraser size={14}/>Sanitize & re-run</button></div><div className="timeline">
        <Step title="Input received" body="ActionGate preserves the session source so the trigger can be inspected without re-executing it." status="INTERCEPTED"/>
        {data.requests.map(r=><Step key={r.id} title={`${r.toolName} · ${r.decision}`} body={`${r.previewText} ${r.reasons.join(" ")}`} status={r.decision}/>) }
        {data.events.map(e=><Step key={e.id} title={e.eventType} body={JSON.stringify(e.payload)} status={e.eventType}/>) }
      </div></div>
      {message&&<div className="callout"><RotateCcw size={17}/>{message}</div>}
    </>}
  </>;
}
function Step({title,body,status}:{title:string;body:string;status:string}){return <div className="step"><span className="dot"/><div className="step-card"><div style={{display:"flex",justifyContent:"space-between",gap:12}}><strong>{title}</strong><Status value={status}/></div><p>{body}</p></div></div>}
