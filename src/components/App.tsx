"use client";
import { AnimatePresence, motion } from "motion/react";
import { Command } from "cmdk";
import dynamic from "next/dynamic";
import { useEffect, useState, type ReactNode } from "react";
import { openCase, reviewRing, exportCsv } from "@/lib/actions";
import { api, fmtClock, fmtDay, useLiveFeed, useStore, type AlertItem, type User, type View } from "@/lib/client";
import type { LandingStats } from "@/lib/landing";
import Landing from "./Landing";
import Login from "./Login";
import { Logo, Wordmark, useSpotlight } from "./ui";

// Heavy, browser-only views (canvas / d3-force) are code-split and never server-rendered.
const Radar = dynamic(() => import("./Radar"), { ssr: false });
const QueueView = dynamic(() => import("./QueueView"), { ssr: false });
const LedgerLabView = dynamic(() => import("./LedgerLabView"), { ssr: false });
const LabView = dynamic(() => import("./LabView"), { ssr: false });
const PlannerView = dynamic(() => import("./PlannerView"), { ssr: false });
const GovernanceView = dynamic(() => import("./GovernanceView"), { ssr: false });

const NAV: { id: View; label: string; key: string; icon: ReactNode }[] = [
  { id: "radar", label: "Radar", key: "1", icon: <path d="M12 3a9 9 0 1 0 9 9M12 12l6-6M12 7a5 5 0 1 0 5 5" /> },
  { id: "queue", label: "Queue", key: "2", icon: <path d="M4 6h16M4 12h16M4 18h10" /> },
  { id: "ledger", label: "Ledger Lab", key: "3", icon: <path d="M4 5h16v4H4zM4 11h16v8H4zM8 15h4" /> },
  { id: "lab", label: "Eval Lab", key: "4", icon: <path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8" /> },
  { id: "planner", label: "Planner", key: "5", icon: <path d="M5 21V10M12 21V4M19 21v-8M3 21h18" /> },
  { id: "governance", label: "Governance", key: "6", icon: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3zM9 12l2 2 4-4" /> },
];

export default function App({ landingStats = null }: { landingStats?: LandingStats | null }) {
  const user = useStore((s) => s.user);
  const setUser = useStore((s) => s.setUser);
  const [booting, setBooting] = useState(true);
  const [stage, setStage] = useState<"landing" | "login">("landing");
  useSpotlight();

  useEffect(() => {
    api<{ user: User }>("/api/auth/me")
      .then((r) => setUser(r.user))
      .catch(() => setUser(null))
      .finally(() => setBooting(false));
  }, [setUser]);

  if (booting) return <div className="grid h-full place-items-center"><div className="animate-pulse"><Logo size={44} /></div></div>;
  return (
    <AnimatePresence mode="wait">
      {user ? (
        <motion.div key="app" className="h-full" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }}><Shell user={user} onSignedOut={() => setStage("landing")} /></motion.div>
      ) : stage === "login" ? (
        <motion.div key="login" className="h-full" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}><Login onBack={() => setStage("landing")} /></motion.div>
      ) : (
        <motion.div key="landing" className="h-full" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}><Landing onEnter={() => setStage("login")} stats={landingStats} /></motion.div>
      )}
    </AnimatePresence>
  );
}

function Shell({ user, onSignedOut }: { user: User; onSignedOut: () => void }) {
  useLiveFeed(true);
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const metrics = useStore((s) => s.metrics);
  const conn = useStore((s) => s.conn);
  const setUser = useStore((s) => s.setUser);
  const palette = useStore((s) => s.palette);
  const setPalette = useStore((s) => s.setPalette);
  const select = useStore((s) => s.select);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette(!useStore.getState().palette);
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || useStore.getState().palette) return;
      const st = useStore.getState();
      const n = NAV.find((x) => x.key === e.key);
      if (n && !e.metaKey && !e.ctrlKey) return setView(n.id);
      if (e.key === "Escape") return select(null);
      const ring = st.selection.ringId;
      if (ring && ["r", "c", "f"].includes(e.key.toLowerCase()) && !e.metaKey && !e.ctrlKey) {
        void reviewRing(ring, e.key.toLowerCase() === "r" ? "reviewing" : e.key.toLowerCase() === "c" ? "confirmed" : "false_positive");
      }
      if (e.key === "j" || e.key === "k") {
        const rings = new Map<string, number>();
        for (const x of st.nodes.values()) if (x.r && x.s === "primary") rings.set(x.r, Math.max(rings.get(x.r) ?? 0, x.f ?? 0));
        const order = [...rings.entries()].sort((a, b) => b[1] - a[1]).map((x) => x[0]);
        if (!order.length) return;
        const i = ring ? order.indexOf(ring) : -1;
        const next = order[(i + (e.key === "j" ? 1 : -1) + order.length) % order.length];
        const hub = [...st.nodes.values()].find((x) => x.r === next && x.role === "hub");
        select({ ringId: next, account: hub?.id ?? null, alertId: hub?.a ?? null });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setPalette, setView, select]);

  const logout = async () => {
    await api("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    setUser(null);
    onSignedOut();
  };
  const live = conn === "live";

  return (
    <div className="grain relative flex h-full flex-col bg-[var(--ink-0)]">
      <div className="aurora soft"><i /><i /><i /></div>

      <header className="relative z-30 flex h-[64px] shrink-0 items-center justify-between gap-2 px-3 sm:gap-4 sm:px-4">
        <div className="flex items-center lg:min-w-[170px]"><Wordmark /></div>

        <nav className="relative flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-white/[0.08] bg-[rgba(12,14,19,.7)] p-1 shadow-[inset_0_1px_0_rgba(255,255,255,.06),0_16px_40px_-18px_#000] backdrop-blur-xl" aria-label="Primary">
          {NAV.map((n) => {
            const on = view === n.id;
            return (
              <button key={n.id} onClick={() => setView(n.id)} aria-current={on} title={`${n.label} (${n.key})`} className="focusable group relative flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors lg:px-3.5" style={{ color: on ? "#14110a" : "var(--mute)" }}>
                {on && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-gradient-to-b from-[#fffaf0] to-[#e1d9c3] shadow-[0_6px_20px_-6px_rgba(239,233,217,.6)]" transition={{ type: "spring", stiffness: 440, damping: 36 }} />}
                <svg className="relative" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{n.icon}</svg>
                <span className="relative hidden md:inline">{n.label}</span>
                <span className={`kbd relative hidden !px-1 !py-[2px] xl:inline ${on ? "!border-black/15 !bg-black/10 !text-black/55" : ""}`}>{n.key}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center justify-end gap-2 lg:min-w-[170px] lg:gap-3">
          <button onClick={() => setPalette(true)} className="focusable hidden h-9 items-center gap-2.5 rounded-full border border-white/[0.08] bg-white/[0.035] pl-3 pr-2 text-[12px] text-[var(--dim)] transition hover:border-white/20 hover:text-[var(--mute)] lg:flex" aria-label="Command palette">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            <span className="hidden xl:inline">Search rings, queries…</span>
            <span className="kbd">⌘K</span>
          </button>
          <div className="mono hidden text-right leading-tight 2xl:block">
            <div className="text-[14px] text-[var(--bone)]">{fmtClock(metrics?.t ?? 0)}</div>
            <div className="text-[9px] tracking-[0.2em] text-[var(--dim)]">{fmtDay(metrics?.t ?? 0)} · IST</div>
          </div>
          <div className="relative">
            <button onClick={() => setMenu((m) => !m)} aria-label="Account menu" className="focusable flex h-9 items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.035] py-1 pl-1 pr-2.5 transition hover:border-white/20">
              <span className="mono grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-[var(--hot-2)] to-[var(--hot)] text-[10px] font-bold uppercase text-black">{user.username.slice(0, 2)}</span>
              <span className="hidden text-[12px] sm:block">{user.username}</span>
            </button>
            <AnimatePresence>
              {menu && (
                <motion.div initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.15 }} className="panel absolute right-0 top-11 z-50 w-[210px] p-1.5" onMouseLeave={() => setMenu(false)}>
                  <div className="px-3 py-2"><div className="text-[13px] font-medium">{user.username}</div><div className="eyebrow mt-1 !text-[9px]">{user.role}</div></div>
                  <div className="hairline my-1" />
                  <button onClick={() => { setMenu(false); exportCsv(); }} className="w-full rounded-lg px-3 py-2 text-left text-[12.5px] text-[var(--mute)] transition hover:bg-white/5 hover:text-[var(--bone)]">Export alerts CSV</button>
                  <button onClick={logout} className="w-full rounded-lg px-3 py-2 text-left text-[12.5px] text-[var(--hot-2)] transition hover:bg-[var(--hot-soft)]">Sign out</button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </header>

      <main className="relative z-10 min-h-0 flex-1">
        <AnimatePresence mode="wait">
          <motion.div key={view} initial={{ opacity: 0, y: 10, filter: "blur(4px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }} className="absolute inset-0">
            {view === "radar" && <Radar />}
            {view === "queue" && <QueueView />}
            {view === "ledger" && <LedgerLabView />}
            {view === "lab" && <LabView />}
            {view === "planner" && <PlannerView />}
            {view === "governance" && <GovernanceView />}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="relative z-20 flex h-8 shrink-0 items-center justify-between gap-4 border-t border-white/[0.06] bg-black/40 px-4 backdrop-blur-xl">
        <div className="mono flex items-center gap-4 text-[10px] uppercase tracking-[0.14em] text-[var(--dim)]">
          <span className="flex items-center gap-2"><span className="live-dot !h-[6px] !w-[6px]" style={live ? undefined : { background: "var(--warn)", boxShadow: "0 0 10px var(--warn)" }} /><span className={live ? "text-[var(--flow)]" : "text-[var(--warn)]"}>{conn}</span></span>
          <span className="hidden sm:inline">cycle #{metrics?.cycle ?? 0}</span>
          <span className="hidden md:inline">{(metrics?.windows ?? [15, 60]).join(" / ")}m windows</span>
          <span className="hidden md:inline">45s cadence</span>
          {metrics?.paused && <span className="text-[var(--warn)]">paused</span>}
        </div>
        <div className="mono hidden items-center gap-3 text-[10px] text-[var(--dim)] lg:flex">
          {[["J K", "cycle rings"], ["R", "review"], ["C", "confirm"], ["F", "false +"], ["Esc", "close"]].map(([k, l]) => <span key={k} className="flex items-center gap-1.5"><span className="kbd !text-[9px]">{k}</span>{l}</span>)}
        </div>
        <div className="mono text-[10px] uppercase tracking-[0.14em] text-[var(--dim)]">×{metrics?.speed ?? 15} · simulated UPI stream</div>
      </footer>
      <Palette open={palette} onClose={() => setPalette(false)} user={user} />
    </div>
  );
}

function Palette({ open, onClose, user }: { open: boolean; onClose: () => void; user: User }) {
  const setView = useStore((s) => s.setView);
  const select = useStore((s) => s.select);
  const sel = useStore((s) => s.selection);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  useEffect(() => {
    if (open) api<{ alerts: AlertItem[] }>("/api/alerts?status=new,reviewing&limit=80").then((r) => setAlerts(r.alerts)).catch(() => undefined);
  }, [open]);
  const go = (fn: () => void) => () => {
    fn();
    onClose();
  };
  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[300] grid place-items-start justify-center bg-black/65 pt-[13vh] backdrop-blur-md" onMouseDown={onClose}>
          <motion.div initial={{ y: -16, scale: 0.97, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }} className="panel beam w-[640px] max-w-[92vw] overflow-hidden !rounded-3xl !bg-[rgba(10,12,16,.92)]" onMouseDown={(e) => e.stopPropagation()}>
            <Command label="Command palette" loop onKeyDown={(e) => e.key === "Escape" && onClose()}>
              <Command.Input autoFocus placeholder="Search ring, account, 'high risk', 'escalated', 'upload csv'…" />
              <Command.List>
                <Command.Empty>No match.</Command.Empty>
                <Command.Group heading="Navigate">
                  {NAV.map((n) => <Command.Item key={n.id} value={`go ${n.label} ${n.id === "ledger" ? "upload csv ibm paysim ethereum dataset" : ""}`} onSelect={go(() => setView(n.id))}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--mute)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{n.icon}</svg>{n.label}<span className="kbd ml-auto">{n.key}</span></Command.Item>)}
                </Command.Group>
                {sel.ringId && (
                  <Command.Group heading={`Selected ring ${sel.ringId}`}>
                    <Command.Item value="review ring" onSelect={go(() => void reviewRing(sel.ringId!, "reviewing"))}>Start review<span className="kbd ml-auto">R</span></Command.Item>
                    <Command.Item value="confirm ring" onSelect={go(() => void reviewRing(sel.ringId!, "confirmed"))}>Confirm ring<span className="kbd ml-auto">C</span></Command.Item>
                    <Command.Item value="false positive ring" onSelect={go(() => void reviewRing(sel.ringId!, "false_positive"))}>Mark false positive<span className="kbd ml-auto">F</span></Command.Item>
                    <Command.Item value="case file export paper trail" onSelect={go(() => openCase(sel.ringId!))}>Open case file (Paper Trail)</Command.Item>
                    <Command.Item value="export str json report" onSelect={go(() => window.open(`/api/cases/${sel.ringId!}/export?format=json`, "_blank", "noopener"))}>Download STR JSON</Command.Item>
                  </Command.Group>
                )}
                <Command.Group heading="Open alerts (filter by ring, account, confidence, escalated)">
                  {alerts.slice(0, 50).map((a) => (
                    <Command.Item
                      key={a.id}
                      value={`${a.ringId} ${a.account} ${a.confidence} risk ${a.kind} ${a.escalations > 0 ? "escalated" : ""} ${a.score >= 4 ? "top critical" : ""}`}
                      onSelect={go(() => { setView("radar"); select({ ringId: a.ringId, account: a.account, alertId: a.id }); })}
                    >
                      <span className="mono text-[var(--hot)]">{a.ringId}</span>
                      <span className="mono truncate">{a.account}</span>
                      <span className="pill ml-auto">{a.confidence}</span>
                      <span className="mono text-[var(--dim)]">{a.score.toFixed(2)}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
                <Command.Group heading="Actions">
                  <Command.Item value="export csv alerts" onSelect={go(() => exportCsv())}>Export alerts CSV</Command.Item>
                  {user.role === "admin" && <Command.Item value="pause resume engine" onSelect={go(async () => { const m = useStore.getState().metrics; await api("/api/settings", { method: "PUT", body: JSON.stringify({ paused: !m?.paused }) }); })}>Pause / resume stream</Command.Item>}
                </Command.Group>
              </Command.List>
            </Command>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
