"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, RefreshCw, Search, ShieldX } from "lucide-react";
import { api, type LedgerEntry } from "@/lib/api";
import { PageHead, Status, short } from "@/components/ui";

interface Verification { valid:boolean;checked:number;head?:string;brokenAt?:string }
export default function Ledger(){
  const [entries,setEntries]=useState<LedgerEntry[]>([]);const [verify,setVerify]=useState<Verification>();const [q,setQ]=useState("");const [tamper,setTamper]=useState(false);
  const load=useCallback(()=>api<LedgerEntry[]>(`/api/ledger${q?`?q=${encodeURIComponent(q)}`:""}`).then(setEntries),[q]);
  const check=useCallback(()=>api<Verification>("/api/ledger/verify").then(setVerify),[]);
  useEffect(()=>{const id=setTimeout(()=>{load();check()},150);return()=>clearTimeout(id)},[load,check]);
  async function toggle(){const next=!tamper;setTamper(next);setVerify(await api<Verification>("/api/ledger/tamper",{method:"POST",body:JSON.stringify({enabled:next})}));await load()}
  return <>
    <PageHead eyebrow="Tamper-evident evidence" title="Audit ledger" subtitle="Every state transition is linked to the preceding event. Recompute the chain at any time to expose historical edits." action={<button className="button" onClick={check}><RefreshCw size={14}/>Verify chain integrity</button>}/>
    <div className="panel">
      {verify&&<div className={`verify-banner ${verify.valid?"valid":"invalid"}`}>{verify.valid?<CheckCircle2 size={17}/>:<ShieldX size={17}/>}<strong>{verify.valid?"Ledger integrity verified":"Tampering detected"}</strong><span>{verify.valid?`${verify.checked} events checked · head ${short(verify.head??"GENESIS",18)}`:`Chain broke at ${short(verify.brokenAt??"unknown",18)}`}</span></div>}
      <div className="panelhead"><div className="searchbar"><Search size={15} style={{alignSelf:"center",color:"var(--muted)"}}/><input className="input" placeholder="Search events, hashes, request IDs" value={q} onChange={e=>setQ(e.target.value)}/></div><div className="switchrow"><button className={`switch ${tamper?"on":""}`} onClick={toggle} role="switch" aria-checked={tamper}><span/></button>Simulate DB tamper</div></div>
      <div className="table-wrap"><table><thead><tr><th>Time</th><th>Event</th><th>Request</th><th>Previous hash</th><th>Current hash</th><th>Payload</th></tr></thead><tbody>{entries.map(e=><tr key={e.id}><td className="mono">{new Date(e.createdAt).toLocaleTimeString([], {hour12:false})}</td><td><Status value={e.eventType}/></td><td className="mono">{short(e.actionRequestId??"—")}</td><td className="mono">{short(e.prevHash,16)}</td><td className="mono">{short(e.currentHash,16)}</td><td className="mono">{short(JSON.stringify(e.payload),42)}</td></tr>)}{entries.length===0&&<tr><td colSpan={6}><div className="empty">No ledger events yet. Run a sandbox scenario first.</div></td></tr>}</tbody></table></div>
    </div>
  </>;
}
