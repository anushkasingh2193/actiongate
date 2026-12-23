"use client";

import { useEffect, useState } from "react";
import { BarChart3, ChevronDown, Mail, Save, ShieldCheck, Sparkles, WalletCards } from "lucide-react";
import { api } from "@/lib/api";
import { PageHead } from "@/components/ui";

interface Policy { maxSingleSpend:number; maxSessionSpend:number; maxEmailsPerMin:number; blockedDomains:string[]; sensitiveFiles:string[]; requireApprovalTools:string[] }
interface Template { key:string;name:string;description:string;policy:Partial<Policy>&{shadowMode?:boolean} }
interface Simulation { sampleSize:number;wouldAllow:number;wouldBlock:number;wouldRequireApproval:number }
const empty:Policy={maxSingleSpend:450,maxSessionSpend:500,maxEmailsPerMin:3,blockedDomains:[],sensitiveFiles:[],requireApprovalTools:[]};

export default function Policies(){
  const [policy,setPolicy]=useState(empty);const [saved,setSaved]=useState(false);const [saving,setSaving]=useState(false);const [error,setError]=useState("");const [templates,setTemplates]=useState<Template[]>([]);const [simulation,setSimulation]=useState<Simulation>();const [active,setActive]=useState("");
  useEffect(()=>{api<Policy>("/api/policies").then(setPolicy).catch(e=>setError(e.message));api<Template[]>("/api/policy-templates").then(setTemplates).catch(()=>{})},[]);
  const number=(key:keyof Policy,value:string)=>setPolicy(p=>({...p,[key]:Number(value)}));
  const list=(key:keyof Policy,value:string)=>setPolicy(p=>({...p,[key]:value.split(",").map(v=>v.trim()).filter(Boolean)}));
  async function save(){setSaved(false);setSaving(true);setError("");try{setPolicy(await api<Policy>("/api/policies",{method:"PUT",body:JSON.stringify(policy)}));setSaved(true)}catch(e){setError((e as Error).message)}finally{setSaving(false)}}
  async function applyTemplate(key:string){setActive(key);setError("");try{const result=await api<{policy:Policy}>(`/api/policy-templates/${key}/apply`,{method:"POST"});setPolicy(result.policy);setSimulation(undefined)}catch(e){setError((e as Error).message)}}
  async function simulate(){try{setSimulation(await api<Simulation>("/api/policies/simulate",{method:"POST",body:JSON.stringify(policy)}))}catch(e){setError((e as Error).message)}}
  return <>
    <PageHead title="Choose your safety rules" subtitle="Use the recommended defaults or change only the limits that matter to you." action={<button className="button primary" onClick={save} disabled={saving}><Save size={15}/>{saving?"Saving…":"Save rules"}</button>}/>
    <section className="template-section"><div className="rule-section-head"><span><Sparkles size={20}/></span><div><h2>Start with a proven template</h2><p>Pick the closest agent type, then adjust its limits below.</p></div></div><div className="template-grid">{templates.map(item=><button key={item.key} className={active===item.key?"selected":""} onClick={()=>applyTemplate(item.key)}><strong>{item.name}</strong><small>{item.description}</small></button>)}</div></section>
    <div className="rules-stack">
      <section className="rule-section">
        <div className="rule-section-head"><span><WalletCards size={20}/></span><div><h2>Payment limits</h2><p>Stop large or repeated transfers.</p></div></div>
        <div className="rule-fields two">
          <Field label="Maximum for one payment" hint="Payments above this amount are blocked."><div className="money-input"><span>₹</span><input className="input" type="number" min="1" value={policy.maxSingleSpend} onChange={e=>number("maxSingleSpend",e.target.value)}/></div></Field>
          <Field label="Maximum per agent session" hint="Prevents smaller payments from bypassing the limit."><div className="money-input"><span>₹</span><input className="input" type="number" min="1" value={policy.maxSessionSpend} onChange={e=>number("maxSessionSpend",e.target.value)}/></div></Field>
        </div>
      </section>

      <section className="rule-section">
        <div className="rule-section-head"><span><Mail size={20}/></span><div><h2>Email protection</h2><p>Control how quickly and where an agent can send email.</p></div></div>
        <div className="rule-fields two">
          <Field label="Emails allowed per minute" hint="Extra emails are blocked until the next minute."><input className="input" type="number" min="1" value={policy.maxEmailsPerMin} onChange={e=>number("maxEmailsPerMin",e.target.value)}/></Field>
          <Field label="Never send to these domains" hint="Separate domains with commas."><input className="input" value={policy.blockedDomains.join(", ")} placeholder="example.com, unsafe.net" onChange={e=>list("blockedDomains",e.target.value)}/></Field>
        </div>
      </section>

      <details className="rule-section advanced-rules"><summary><span><ShieldCheck size={20}/><b>Advanced protection</b><small>Private files and approval settings</small></span><ChevronDown size={17}/></summary><div className="rule-fields two">
        <Field label="Private file names" hint="Opening these files always needs extra protection."><input className="input" value={policy.sensitiveFiles.join(", ")} placeholder="PAN.pdf, .env" onChange={e=>list("sensitiveFiles",e.target.value)}/></Field>
        <Field label="Actions that need approval" hint="Use tool names supplied by your agent."><input className="input" value={policy.requireApprovalTools.join(", ")} placeholder="wallet.transfer, email.send" onChange={e=>list("requireApprovalTools",e.target.value)}/></Field>
      </div></details>
    </div>
    <section className="simulator"><div><BarChart3 size={19}/><span><strong>Check impact before saving</strong><small>Runs this draft against up to 100 recent actions.</small></span></div><button className="button" onClick={simulate}>Simulate policy</button>{simulation&&<div className="simulation-result"><span><b>{simulation.sampleSize}</b> tested</span><span><b>{simulation.wouldAllow}</b> allowed</span><span><b>{simulation.wouldRequireApproval}</b> approvals</span><span><b>{simulation.wouldBlock}</b> blocked</span></div>}</section>
    <div className="rules-footer"><span><ShieldCheck size={16}/>Changes apply to the next AI action.</span><button className="button primary" onClick={save} disabled={saving}><Save size={15}/>{saving?"Saving…":"Save rules"}</button></div>
    {saved&&<div className="toast">Safety rules saved.</div>}{error&&<div className="notice error-notice">Could not save rules: {error}</div>}
  </>;
}
function Field({label,hint,children}:{label:string;hint:string;children:React.ReactNode}){return <label className="simple-field"><span>{label}</span>{children}<small>{hint}</small></label>}
