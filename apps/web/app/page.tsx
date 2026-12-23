"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, ArrowRight, Check, CircleDollarSign, Settings2, ShieldCheck, ShieldX, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { PageHead } from "@/components/ui";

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
    <PageHead title="Your AI actions are protected" subtitle="ActionGate checks every email, payment, and file action before it happens." action={<Link className="button primary" href="/sandbox"><Sparkles size={15}/>Run a quick test</Link>}/>
    {!online && <div className="notice error-notice"><Activity size={17}/><span>The gateway is reconnecting. Risky actions stay blocked until it is available.</span></div>}

    <section className="protection-summary" aria-label="Protection status">
      <div className="protection-copy"><span className="shield-orb"><ShieldCheck size={28}/></span><div><strong>Protection is on</strong><p>Every tool call is checked against your safety rules.</p></div></div>
      <div className="summary-numbers">
        <Summary label="Checked" value={data.actionsChecked} icon={<Activity size={15}/>}/>
        <Summary label="Blocked" value={data.blockedAttacks} icon={<ShieldX size={15}/>}/>
        <Summary label="Balance" value={`₹${data.walletBalance.toLocaleString("en-IN")}`} icon={<CircleDollarSign size={15}/>}/>
      </div>
    </section>

    <section className="start-section">
      <div className="section-heading"><div><h2>Start here</h2><p>See how ActionGate works in less than a minute.</p></div></div>
      <div className="simple-steps">
        <Link href="/sandbox" className="simple-step"><span className="step-number">1</span><span><strong>Test an AI action</strong><small>Try a safe action or a simulated attack.</small></span><ArrowRight size={17}/></Link>
        <Link href="/policies" className="simple-step"><span className="step-number">2</span><span><strong>Choose your limits</strong><small>Set payment and email safety rules.</small></span><ArrowRight size={17}/></Link>
        <Link href="/ledger" className="simple-step"><span className="step-number">3</span><span><strong>Review what happened</strong><small>See every allowed, blocked, or approved action.</small></span><ArrowRight size={17}/></Link>
      </div>
    </section>

    <section className="budget-simple">
      <div><h2>Spending limit</h2><p>₹{data.spent.toLocaleString("en-IN")} used of ₹{data.budgetLimit.toLocaleString("en-IN")}</p></div>
      <div className="bar" aria-label={`${pct}% of spending limit used`}><span style={{width:`${pct}%`}}/></div>
      <Link href="/policies"><Settings2 size={14}/>Change limit</Link>
    </section>

    <details className="advanced-details"><summary>How ActionGate protects you</summary><div className="advanced-grid">
      <span><Check size={15}/><b>Checks clear rules</b><small>Limits cannot be overridden by an AI prompt.</small></span>
      <span><Check size={15}/><b>Asks before risky actions</b><small>Approvals expire after 60 seconds.</small></span>
      <span><Check size={15}/><b>Records every decision</b><small>{data.chain.checked} events are protected from hidden edits.</small></span>
    </div></details>
  </>;
}

function Summary({label,value,icon}:{label:string;value:string|number;icon:React.ReactNode}) { return <div className="summary-item"><span>{icon}{label}</span><strong>{value}</strong></div> }
