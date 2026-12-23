import { AlertCircle, CheckCircle2, CircleHelp, OctagonX, Settings2, Timer } from "lucide-react";
import type { ReactNode } from "react";

export function Status({ value }: { value: string }) {
  const normalized = value.toLowerCase();
  const semantic = normalized === "not connected" ? "neutral" : /connected|allow|executed|valid|ready|admin|reviewer|developer|auditor/.test(normalized) ? "success" : /block|frozen|invalid|error|denied/.test(normalized) ? "danger" : /pending|approval|shadow/.test(normalized) ? "warning" : /needs.configuration|configure/.test(normalized) ? "configuration" : "neutral";
  const Icon = semantic === "success" ? CheckCircle2 : semantic === "danger" ? OctagonX : semantic === "warning" ? Timer : semantic === "configuration" ? Settings2 : normalized === "not tested" ? CircleHelp : AlertCircle;
  return <span className={`status ${semantic} ${normalized}`}><Icon size={11}/>{value.replaceAll("_", " ")}</span>;
}

export function PageHead({ title, subtitle, action }: { eyebrow?: string; title: string; subtitle: string; action?: ReactNode }) {
  return <div className="pagehead"><div><h1>{title}</h1><p className="subtitle">{subtitle}</p></div>{action}</div>;
}

export function short(value: string, length = 12) { return value.length > length ? `${value.slice(0, length)}…` : value; }
