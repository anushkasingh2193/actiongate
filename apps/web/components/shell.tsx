"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FlaskConical, History, House, PlugZap, ScrollText, Settings2, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { AuthControl } from "@/components/auth-control";

const nav = [
  ["/", "Home", House], ["/setup", "Connect agent", PlugZap], ["/sandbox", "Test protection", FlaskConical], ["/policies", "Safety rules", Settings2], ["/ledger", "Activity history", ScrollText],
] as const;

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  return <div className="shell">
    <header className="topbar">
      <Link href="/" className="brand"><span className="brandmark"><ShieldCheck size={18}/></span><span>ActionGate</span></Link>
      <div className="top-actions"><div className="top-status"><span className="pulse"/><span>Protected</span></div><AuthControl/></div>
    </header>
    <div className="workspace">
      <aside className="sidebar">
        <div className="navlabel">ACTIONGATE</div>
        {nav.map(([href,label,Icon]) => <Link key={href} href={href} className={`navlink ${path === href ? "active" : ""}`}><Icon size={16}/>{label}</Link>)}
        {path.startsWith("/replay/") && <span className="navlink active"><History size={16}/>Session replay</span>}
      </aside>
      <div className="mobile-nav-note" aria-hidden="true">Swipe navigation for more →</div>
      <main className="main">{children}</main>
    </div>
  </div>;
}
