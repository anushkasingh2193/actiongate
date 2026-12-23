"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, FlaskConical, History, LayoutDashboard, ScrollText, Settings2, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { AuthControl } from "@/components/auth-control";

const nav = [
  ["/", "Overview", LayoutDashboard], ["/sandbox", "Live sandbox", FlaskConical], ["/policies", "Policies", Settings2], ["/ledger", "Audit ledger", ScrollText],
] as const;

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  return <div className="shell">
    <header className="topbar">
      <Link href="/" className="brand"><span className="brandmark"><ShieldCheck size={18}/></span><span>ActionGate</span></Link>
      <div className="top-actions"><div className="top-status"><span className="pulse"/><span>Gateway protection active</span></div><AuthControl/></div>
    </header>
    <div className="workspace">
      <aside className="sidebar">
        <div className="navlabel">CONTROL PLANE</div>
        {nav.map(([href,label,Icon]) => <Link key={href} href={href} className={`navlink ${path === href ? "active" : ""}`}><Icon size={16}/>{label}</Link>)}
        {path.startsWith("/replay/") && <span className="navlink active"><History size={16}/>Session replay</span>}
        <div className="sidecard"><strong><Activity size={12} style={{verticalAlign:"-2px",marginRight:6}}/>Runtime enforcement</strong><span>Every tool call is intercepted before credentials are released.</span></div>
      </aside>
      <main className="main">{children}</main>
    </div>
  </div>;
}
