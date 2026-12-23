"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, CircleDollarSign, Fingerprint, Gauge, Radio, ShieldCheck, ShieldX, Waypoints } from "lucide-react";
import { api } from "@/lib/api";
import { PageHead, Status } from "@/components/ui";

interface Overview { actionsChecked:number; blockedAttacks:number; activeSessions:number; frozenSessions:number; walletBalance:number; budgetLimit:number; spent:number; chain:{valid:boolean;checked:number} }

const initial: Overview = { actionsChecked:0, blockedAttacks:0, activeSessions:0, frozenSessions:0, walletBalance:10000, budgetLimit:500, spent:0, chain:{valid:true,checked:0} };

export default function Dashboard() {
  const [data,setData] = useState(initial);
  const [online,setOnline] = useState(false);
  useEffect(() => {
    const load = () => api<Overview>("/api/overview").then((value)=>{setData(value);setOnline(true)}).catch(()=>setOnline(false));
    load(); const timer=setInterval(load,3000); return()=>clearInterval(timer);
  },[]);
  const pct = Math.min(100, Math.round(data.spent / Math.max(data.budgetLimit,1) * 100));
  return <>
    <PageHead eyebrow="Runtime control plane" title="Security overview" subtitle="One enforcement point for every agent action, approval, and credentialed tool execution." action={<Link className="button primary" href="/sandbox"><Radio size={15}/>Open live sandbox</Link>}/>
    {!online && <div className="callout" style={{marginBottom:14}}><Activity size={17}/>Start the API on port 4000 to see live runtime state. The interface will reconnect automatically.</div>}
    <div className="grid4">
      <Metric label="Actions checked" value={data.actionsChecked} note="Across all active sessions" icon={<Activity size={15}/>}/>
      <Metric label="Blocked attacks" value={data.blockedAttacks} note="Stopped before tool execution" icon={<ShieldX size={15}/>}/>
      <Metric label="Active sessions" value={data.activeSessions} note={`${data.frozenSessions} frozen by operator`} icon={<Waypoints size={15}/>}/>
      <Metric label="Protected wallet" value={`₹${data.walletBalance.toLocaleString("en-IN")}`} note="Mock funds isolated behind gate" icon={<CircleDollarSign size={15}/>}/>
    </div>
    <section className="section protection">
      <div className="panel">
        <div className="panelhead"><h2>Protection layers</h2><Status value="ALLOW"/></div>
        <Protect icon={<Gauge size={17}/>} title="Deterministic policy engine" note="Spend, velocity, recipient and file rules run before every tool call."/>
        <Protect icon={<Fingerprint size={17}/>} title="Ed25519 approval receipts" note="One-time 60s tokens bind the request, tool, nonce and exact arguments."/>
        <Protect icon={<ShieldCheck size={17}/>} title="Tamper-evident history" note={`${data.chain.checked} ledger events currently covered by SHA-256 hash chaining.`}/>
      </div>
      <div className="panel">
        <div className="panelhead"><h2>Session budget</h2><span className="metric-note">Cumulative cap</span></div>
        <div className="budget">
          <div className="budget-top"><div><div className="metric-note">Spent across sessions</div><div className="budget-value" style={{marginTop:9}}>₹{data.spent.toLocaleString("en-IN")}</div></div><Status value={pct >= 100 ? "BLOCK" : "ALLOW"}/></div>
          <div className="bar"><span style={{width:`${pct}%`}}/></div><div className="budget-scale"><span>₹0</span><span>{pct}% used</span><span>₹{data.budgetLimit}</span></div>
          <p className="subtitle" style={{fontSize:11,marginTop:24}}>Split transfers cannot bypass the cap. The policy engine checks cumulative session spend, not only individual calls.</p>
        </div>
      </div>
    </section>
  </>;
}

function Metric({label,value,note,icon}:{label:string;value:string|number;note:string;icon:React.ReactNode}) { return <div className="metric"><div className="metric-top"><span>{label}</span><span className="metric-icon">{icon}</span></div><div className="metric-value">{value}</div><div className="metric-note">{note}</div></div> }
function Protect({icon,title,note}:{icon:React.ReactNode;title:string;note:string}) { return <div className="protect-row"><span className="protect-icon">{icon}</span><span><strong>{title}</strong><small>{note}</small></span><Status value="ALLOW"/></div> }
