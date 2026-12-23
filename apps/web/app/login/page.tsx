"use client";

import { ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { getSupabase } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");
    const name = String(form.get("name") ?? "");
    const supabase = getSupabase();
    const result = mode === "login"
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password, options: { data: { name } } });
    setBusy(false);
    if (result.error) return setMessage(result.error.message);
    if (!result.data.session) return setMessage("Check your email to confirm your account, then sign in.");
    router.push("/"); router.refresh();
  }

  return <div className="auth-page"><div className="auth-card">
    <div className="brandmark auth-mark"><ShieldCheck size={22}/></div>
    <div className="eyebrow">Supabase protected access</div>
    <h1>{mode === "login" ? "Sign in to ActionGate" : "Create your workspace"}</h1>
    <p className="subtitle">Your policies, sessions, approvals and audit trail are isolated with database row-level security.</p>
    <form onSubmit={submit} className="auth-form">
      {mode === "signup" && <label>Name<input className="input" name="name" required minLength={2}/></label>}
      <label>Email<input className="input" name="email" type="email" required autoComplete="email"/></label>
      <label>Password<input className="input" name="password" type="password" required minLength={8} autoComplete={mode === "login" ? "current-password" : "new-password"}/></label>
      <button className="button primary" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</button>
    </form>
    {message && <p className="error">{message}</p>}
    <button className="auth-switch" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setMessage(""); }}>{mode === "login" ? "New here? Create an account" : "Already registered? Sign in"}</button>
  </div></div>;
}
