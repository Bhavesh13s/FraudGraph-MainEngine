"use client";
import { motion } from "motion/react";
import { useState } from "react";
import { ApiError, api, useStore, type User } from "@/lib/client";
import { Logo, Wordmark } from "./ui";

const DEMO = [
  { u: "analyst", p: "fraudgraph-analyst-2026", role: "Analyst", note: "review, confirm, export" },
  { u: "admin", p: "fraudgraph-admin-2026", role: "Admin", note: "+ governance controls" },
];

export default function Login({ onBack }: { onBack: () => void }) {
  const setUser = useStore((s) => s.setUser);
  const [u, setU] = useState("analyst");
  const [p, setP] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);

  const signIn = async (user: string, pass: string) => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ user: User }>("/api/auth/login", { method: "POST", body: JSON.stringify({ username: user, password: pass }) });
      setUser(r.user);
    } catch (x) {
      setErr(x instanceof ApiError ? x.message : "Could not sign in");
      setShake((s) => s + 1);
    }
    setBusy(false);
  };

  return (
    <div className="grain relative grid h-full place-items-center overflow-hidden bg-[var(--ink-0)] p-6">
      <div className="aurora"><i /><i /><i /></div>
      <div className="dots pointer-events-none absolute inset-0" />
      <button onClick={onBack} className="btn btn-ghost absolute left-5 top-5 z-10"><span aria-hidden>←</span> Back</button>
      <div className="absolute right-6 top-6 z-10 hidden items-center gap-2 md:flex"><span className="live-dot" /><span className="eyebrow">engine online · simulated stream</span></div>

      <motion.form
        key={shake}
        onSubmit={(e) => { e.preventDefault(); void signIn(u, p); }}
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1, x: shake ? [0, -10, 9, -5, 0] : 0 }}
        transition={{ duration: shake ? 0.4 : 0.8, ease: [0.22, 1, 0.36, 1] }}
        className="panel beam relative z-10 w-full max-w-[440px] p-9"
      >
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-5 grid h-16 w-16 place-items-center rounded-2xl border border-white/10 bg-white/[0.04] shadow-[0_0_50px_-8px_rgba(255,77,46,.5)]"><Logo size={36} /></div>
          <h1 className="display text-[44px] leading-none">Welcome <em className="text-ember">back.</em></h1>
          <p className="mt-3 text-[13.5px] text-[var(--mute)]">Sign in to the Signal Room to see the stream.</p>
        </div>

        <div className="mb-6 grid grid-cols-2 gap-2.5">
          {DEMO.map((d) => (
            <button key={d.u} type="button" disabled={busy} onClick={() => { setU(d.u); setP(d.p); void signIn(d.u, d.p); }} className="spot focusable group relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 text-left transition hover:border-[var(--flow)]/50 hover:bg-white/[0.06]">
              <div className="flex items-center justify-between"><span className="text-[13px] font-semibold">{d.role}</span><span className="text-[var(--flow)] opacity-0 transition group-hover:opacity-100" aria-hidden>→</span></div>
              <div className="mono mt-1 text-[10px] text-[var(--dim)]">{d.note}</div>
              <div className="eyebrow mt-3 !text-[var(--flow)]">one-click demo</div>
            </button>
          ))}
        </div>

        <div className="mb-5 flex items-center gap-3"><div className="hairline flex-1" /><span className="eyebrow !text-[9px]">or with credentials</span><div className="hairline flex-1" /></div>

        <label className="eyebrow mb-2 block" htmlFor="u">Username</label>
        <input id="u" type="text" value={u} onChange={(e) => setU(e.target.value)} autoComplete="username" />
        <label className="eyebrow mb-2 mt-4 block" htmlFor="p">Password</label>
        <input id="p" type="password" value={p} onChange={(e) => setP(e.target.value)} autoComplete="current-password" placeholder="••••••••••••" />
        {err && <div role="alert" className="mono mt-4 rounded-xl border border-[var(--hot)]/40 bg-[var(--hot-soft)] px-3.5 py-2.5 text-[11.5px] text-[var(--hot-2)]">{err}</div>}
        <button className="btn btn-primary mt-6 w-full justify-center !h-12 !text-[14px]" disabled={busy || !p}>{busy ? "Verifying…" : "Enter the Signal Room"}</button>
        <p className="mono mt-5 text-center text-[10.5px] leading-relaxed text-[var(--dim)]">Demo workspace · production disables these accounts with <span className="text-[var(--mute)]">FG_DEMO_MODE=0</span></p>
      </motion.form>
      <div className="absolute bottom-6 z-10 hidden md:block"><Wordmark sub={false} size={14} /></div>
    </div>
  );
}
