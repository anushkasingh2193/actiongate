import { CheckCircle2, OctagonX, Timer } from "lucide-react";
import type { ReactNode } from "react";

export function Status({ value }: { value: string }) {
  const normalized = value.toLowerCase();
  const Icon = /block|frozen|invalid/.test(normalized) ? OctagonX : /pending|approval/.test(normalized) ? Timer : CheckCircle2;
  return <span className={`status ${normalized}`}><Icon size={11}/>{value.replaceAll("_", " ")}</span>;
}

export function PageHead({ eyebrow, title, subtitle, action }: { eyebrow: string; title: string; subtitle: string; action?: ReactNode }) {
  return <div className="pagehead"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p className="subtitle">{subtitle}</p></div>{action}</div>;
}

export function short(value: string, length = 12) { return value.length > length ? `${value.slice(0, length)}…` : value; }
