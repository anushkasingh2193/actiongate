"use client";

import type { AuthChangeEvent, Session, User, UserResponse } from "@supabase/supabase-js";
import { LogIn, LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase";

export function AuthControl() {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const supabase = getSupabase();
    supabase.auth.getUser().then(({ data }: UserResponse) => setUser(data.user));
    const { data } = supabase.auth.onAuthStateChange((_event: AuthChangeEvent, session: Session | null) => setUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!user) return <Link className="auth-control" href="/login"><LogIn size={14}/>Sign in</Link>;
  return <div className="auth-user"><UserRound size={14}/><span>{user.email}</span><button aria-label="Sign out" onClick={() => getSupabase().auth.signOut()}><LogOut size={14}/></button></div>;
}
