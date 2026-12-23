"use client";

import { useEffect, useState } from "react";
import { Save, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import { PageHead } from "@/components/ui";

interface Policy { maxSingleSpend:number; maxSessionSpend:number; maxEmailsPerMin:number; blockedDomains:string[]; sensitiveFiles:string[]; requireApprovalTools:string[] }
const empty:Policy={maxSingleSpend:450,maxSessionSpend:500,maxEmailsPerMin:3,blockedDomains:[],sensitiveFiles:[],requireApprovalTools:[]};

export default function Policies(){
  const [policy,setPolicy]=useState(empty);const [saved,setSaved]=useState(false);const [error,setError]=useState("");
  useEffect(()=>{api<Policy>("/api/policies").then(setPolicy).catch(e=>setError(e.message))},[]);
  const number=(key:keyof Policy,value:string)=>setPolicy(p=>({...p,[key]:Number(value)}));
  const list=(key:keyof Policy,value:string)=>setPolicy(p=>({...p,[key]:value.split(",").map(v=>v.trim()).filter(Boolean)}));
  async function save(){setSaved(false);setError("");try{setPolicy(await api<Policy>("/api/policies",{method:"PUT",body:JSON.stringify(policy)}));setSaved(true)}catch(e){setError((e as Error).message)}}
  return <>
    <PageHead eyebrow="Deterministic guardrails" title="Policy configuration" subtitle="Hard boundaries are evaluated locally on every action. No model can reinterpret or override these rules." action={<button className="button primary" onClick={save}><Save size={15}/>Save policy</button>}/>
    <div className="callout" style={{marginBottom:14}}><ShieldCheck size={18}/>Policy changes apply to the next intercepted call. Existing approval receipts remain bound to their original exact arguments and 60-second expiry.</div>
    <div className="form-grid">
      <Field label="Maximum single transfer" hint="Blocks one payment above this amount."><input className="input" type="number" min="1" value={policy.maxSingleSpend} onChange={e=>number("maxSingleSpend",e.target.value)}/></Field>
      <Field label="Cumulative session budget" hint="Stops split payments once the running total reaches the cap."><input className="input" type="number" min="1" value={policy.maxSessionSpend} onChange={e=>number("maxSessionSpend",e.target.value)}/></Field>
      <Field label="Email velocity / minute" hint="Limits outbound email bursts from a single session."><input className="input" type="number" min="1" value={policy.maxEmailsPerMin} onChange={e=>number("maxEmailsPerMin",e.target.value)}/></Field>
      <Field label="Human approval tools" hint="Tool names that pause before credentials are released."><input className="input" value={policy.requireApprovalTools.join(", ")} onChange={e=>list("requireApprovalTools",e.target.value)}/></Field>
      <Field wide label="Blocked recipient domains" hint="Comma-separated domains. Matching outbound emails are rejected, not merely paused."><input className="input" value={policy.blockedDomains.join(", ")} onChange={e=>list("blockedDomains",e.target.value)}/></Field>
      <Field wide label="Sensitive file patterns" hint="Case-insensitive filename fragments that require extra protection."><input className="input" value={policy.sensitiveFiles.join(", ")} onChange={e=>list("sensitiveFiles",e.target.value)}/></Field>
    </div>
    {saved&&<div className="toast">Policy saved and active.</div>}{error&&<p className="error">{error}</p>}
  </>;
}
function Field({label,hint,wide,children}:{label:string;hint:string;wide?:boolean;children:React.ReactNode}){return <div className={`field ${wide?"wide":""}`}><label>{label}</label><p>{hint}</p>{children}</div>}
