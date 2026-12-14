"use client";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { GEdge, GNode } from "@/lib/client";
import { ago, api, fmtClock, inr, short, useStore, type AlertItem, type Frame } from "@/lib/client";
import GraphCanvas from "./GraphCanvas";
import Inspector from "./Inspector";
import { Spark } from "./charts";
import { Conf, Kpi, Num } from "./ui";

const TYPOLOGIES = [
  { id: "standard", label: "Standard 9→9 Ring", desc: "Classic collect-and-disperse mule hub" },
  { id: "structuring", label: "Sub-₹10k Structuring", desc: "14+ small transfers below reporting threshold" },
  { id: "diluted_hub", label: "Diluted Co-Mule Hub", desc: "Splits funds across 2–4 coordinated hubs" },
  { id: "layering_chain", label: "Multi-Hop Layering", desc: "2–4 hop relay chain before dispersal" },
  { id: "dormant_awakening", label: "Dormant Awakening", desc: "Sleeper account dormant 60–180d bursts awake" },
  { id: "straddle_60", label: "Straddle-60 Evasion", desc: "Spreads transfers across the 60m boundary" },
  { id: "minimal_ring", label: "Minimal 4→4 Ring", desc: "Smallest collect-and-disperse ring" },
];

export default function Radar() {
  const nodesMap = useStore((s) => s.nodes);
  const edgesMap = useStore((s) => s.edges);
  const metrics = useStore((s) => s.metrics);
  const history = useStore((s) => s.history);
  const sel = useStore((s) => s.selection);
  const select = useStore((s) => s.select);
  const txSample = useStore((s) => s.txSample);
  const setView = useStore((s) => s.setView);
  const [focus, setFocus] = useState(0);
  const [fitSig, setFitSig] = useState(0);
  const [replay, setReplay] = useState<{ frames: Frame[]; i: number; playing: boolean } | null>(null);
  const [railOpen, setRailOpen] = useState(false);
  const [injectorOpen, setInjectorOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(() => {
    try {
      return !localStorage.getItem("fg_tour_seen");
    } catch {
      return false;
    }
  });
  const [atkType, setAtkType] = useState("structuring");
  const [atkN, setAtkN] = useState(10);
  const [atkM, setAtkM] = useState(8);
  const [atkBusy, setAtkBusy] = useState(false);
  const [atkMsg, setAtkMsg] = useState<string | null>(null);

  const closeTour = () => {
    setTourOpen(false);
    try {
      localStorage.setItem("fg_tour_seen", "1");
    } catch {
      /* ignore */
    }
  };

  const live = useMemo(() => ({ nodes: [...nodesMap.values()], edges: [...edgesMap.values()] }), [nodesMap, edgesMap]);

  const shown = useMemo(() => {
    if (!replay) return live;
    const f = replay.frames[replay.i];
    if (!f) return live;
    const nodes: GNode[] = f.nodes.map(([id, fused, ring, s]) => {
      const ex = nodesMap.get(id);
      return ex ? { ...ex, f: fused, r: ring, s: s as GNode["s"] } : { id, k: "user", g: null, f: fused, c: null, r: ring, s: s as GNode["s"], a: null, st: null, in: 0, out: 0, role: "other", age: 0 };
    });
    const edges: GEdge[] = f.edges.map(([s, r, n, amt]) => ({ s, r, n, amt, t0: f.t, t1: f.t }));
    return { nodes, edges };
  }, [replay, live, nodesMap]);

  useEffect(() => {
    if (!replay?.playing) return;
    const h = setInterval(() => setReplay((r) => (r ? (r.i >= r.frames.length - 1 ? { ...r, playing: false } : { ...r, i: r.i + 1 }) : r)), 260);
    return () => clearInterval(h);
  }, [replay?.playing]);

  const openReplay = async () => {
    const r = await api<{ frames: Frame[] }>("/api/graph/timeline");
    if (r.frames.length) setReplay({ frames: r.frames, i: r.frames.length - 1, playing: false });
  };

  const injectAttack = async () => {
    setAtkBusy(true);
    setAtkMsg(null);
    try {
      const r = await api<{ attackId: number; type: string; hubs: string[]; ringId: string | null; detected: boolean }>("/api/live/attack", {
        method: "POST",
        body: JSON.stringify({ type: atkType, params: { n: atkN, m: atkM }, advanceCycles: 7 }),
      });
      useStore.setState((s) => ({ alertsTick: s.alertsTick + 1 }));
      if (r.ringId) {
        select({ ringId: r.ringId, account: r.hubs[0] ?? null, alertId: null });
        setFocus((x) => x + 1);
        setAtkMsg(`Attack #${r.attackId} (${r.type}) caught → ${r.ringId}`);
      } else {
        setAtkMsg(`Attack #${r.attackId} (${r.type}) injected — ${r.detected ? "hub flagged" : "accumulating across cycles (watch feed)"}`);
      }
    } catch (e) {
      setAtkMsg(e instanceof Error ? e.message : "Injection failed");
    }
    setAtkBusy(false);
  };

  const onPick = useCallback(
    (n: GNode | null) => {
      if (!n) return select(null);
      select({ ringId: n.r, account: n.id, alertId: n.a });
      if (n.r) setFocus((x) => x + 1);
    },
    [select],
  );

  const openSeries = history.map((h) => h.open);
  const frame = replay?.frames[replay.i];

  return (
    <div className="relative flex h-full min-h-0 gap-3 px-3 pb-3">
      {/* Desktop Alert Rail */}
      <div className="hidden lg:flex">
        <AlertRail onFocus={() => setFocus((x) => x + 1)} onOpenInjector={() => setInjectorOpen(true)} />
      </div>

      {/* Mobile/Tablet Slide-over Alert Rail */}
      <AnimatePresence>
        {railOpen && (
          <motion.div initial={{ x: -360, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -360, opacity: 0 }} transition={{ duration: 0.25 }} className="fixed inset-y-16 left-3 z-40 flex lg:hidden">
            <AlertRail
              onFocus={() => {
                setFocus((x) => x + 1);
                setRailOpen(false);
              }}
              onOpenInjector={() => {
                setInjectorOpen(true);
                setRailOpen(false);
              }}
              onClose={() => setRailOpen(false)}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <div className="panel relative min-w-0 flex-1 overflow-hidden !rounded-[24px] !bg-[rgba(6,7,10,.55)]">
        <div className="grid-bg pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-[var(--flow)] opacity-[0.06] blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 right-10 h-80 w-80 rounded-full bg-[var(--hot)] opacity-[0.08] blur-3xl" />
        <GraphCanvas nodes={shown.nodes} edges={shown.edges} selectedRing={sel.ringId} selectedAccount={sel.account} onPick={onPick} focusSignal={focus} fitSignal={fitSig} replayLabel={frame ? fmtClock(frame.t) : null} />

        {/* HUD */}
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.5 }} className="pointer-events-none absolute left-3 right-3 top-3 flex flex-wrap items-start justify-between gap-2 sm:left-4 sm:right-4 sm:top-4">
          <div className="pointer-events-auto flex flex-wrap items-center gap-4 rounded-2xl border border-white/[0.08] bg-[rgba(8,9,12,.72)] px-4 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,.07),0_24px_50px_-24px_#000] backdrop-blur-xl sm:gap-6 sm:px-5">
            <button type="button" onClick={() => setRailOpen((v) => !v)} className="btn !h-8 !px-3 lg:hidden">Rings</button>
            <Kpi label="Open alerts" tone="hot" hint={<Spark data={openSeries} w={74} h={16} color="var(--hot)" />}>
              <Num value={metrics?.open ?? 0} />
            </Kpi>
            <Kpi label="Rings"><Num value={metrics?.rings ?? 0} /></Kpi>
            <div className="hidden sm:block">
              <Kpi label="Tx / sec" tone="flow" hint={`pop ${metrics?.population ?? 0}`}><Num value={metrics?.tps ?? 0} digits={2} /></Kpi>
            </div>
            <div className="hidden md:block">
              <Kpi label="Cycle" hint={`cond ${(metrics?.condition ?? 0).toFixed(0)}`}><Num value={metrics?.cycleMs ?? 0} digits={0} suffix="ms" /></Kpi>
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            <button type="button" onClick={() => setInjectorOpen((v) => !v)} className={`btn !h-9 ${injectorOpen ? "btn-hot" : "btn-flow"}`}>
              ⚡ Inject Attack
            </button>
            <button type="button" onClick={() => setView("ledger")} className="btn !h-9 hidden sm:inline-flex">
              Upload CSV
            </button>
            <button type="button" onClick={() => setTourOpen((v) => !v)} aria-label="Judge quick guide" className="btn btn-ghost !h-9 !w-9 !justify-center !p-0 mono">
              ?
            </button>
          </div>
        </motion.div>

        {/* Live Payments Feed (XL only when inspector closed and injector closed) */}
        <div className={`pointer-events-none absolute right-4 top-24 ${sel.ringId || injectorOpen ? "!hidden" : ""} hidden w-[290px] space-y-1.5 rounded-2xl border border-white/[0.08] bg-[rgba(8,9,12,.6)] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,.07)] backdrop-blur-xl xl:block`}>
          <div className="eyebrow mb-1 flex items-center gap-2"><span className="live-dot" /> live payments</div>
          {txSample.slice(0, 5).map((x) => (
            <div key={x.id} className="mono flex justify-between gap-2 text-[10px] text-[var(--mute)]">
              <span className="truncate">{short(x.s, 13)} → {short(x.r, 13)}</span>
              <span className="text-[var(--bone)]">{inr(x.amt)}</span>
            </div>
          ))}
        </div>

        {/* Red-Team Attack Injector Drawer */}
        <AnimatePresence>
          {injectorOpen && (
            <motion.div initial={{ opacity: 0, y: -12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10, scale: 0.98 }} className="panel beam absolute right-4 top-20 z-30 w-[340px] max-w-[calc(100%-2rem)] p-4">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <div className="eyebrow !text-[var(--hot)]">Live Red-Team Sandbox</div>
                  <div className="display text-[24px] leading-tight">Inject mule ring</div>
                </div>
                <button type="button" onClick={() => setInjectorOpen(false)} className="btn btn-ghost !h-7 !px-2 mono">✕</button>
              </div>
              <div className="space-y-3">
                <label className="block">
                  <span className="eyebrow !text-[9px] mb-1 block">Attack typology</span>
                  <select value={atkType} onChange={(e) => setAtkType(e.target.value)} className="!h-9 !w-full !rounded-xl !text-[12px]">
                    {TYPOLOGIES.map((t) => (
                      <option key={t.id} value={t.id}>{t.label}</option>
                    ))}
                  </select>
                </label>
                <p className="text-[11.5px] text-[var(--mute)]">{TYPOLOGIES.find((t) => t.id === atkType)?.desc}</p>
                <div className="grid grid-cols-2 gap-3">
                  <label>
                    <span className="eyebrow !text-[9px] mb-1 block">Senders ({atkN})</span>
                    <input type="range" min={4} max={16} value={atkN} onChange={(e) => setAtkN(Number(e.target.value))} />
                  </label>
                  <label>
                    <span className="eyebrow !text-[9px] mb-1 block">Receivers ({atkM})</span>
                    <input type="range" min={3} max={14} value={atkM} onChange={(e) => setAtkM(Number(e.target.value))} />
                  </label>
                </div>
                <button type="button" disabled={atkBusy} onClick={injectAttack} className="btn btn-hot w-full justify-center !h-9">
                  {atkBusy ? "Injecting & scanning…" : "Launch Attack & Detect Now"}
                </button>
                {atkMsg && <div className="mono rounded-lg border border-[var(--flow)]/30 bg-[var(--flow-soft)] px-2.5 py-2 text-[11px] text-[var(--flow)]">{atkMsg}</div>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Judge Guided Tour Banner */}
        <AnimatePresence>
          {tourOpen && !injectorOpen && (
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} className="panel absolute bottom-20 left-1/2 z-30 w-[560px] max-w-[calc(100%-2rem)] -translate-x-1/2 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="eyebrow !text-[var(--flow)]">Quick Walkthrough · Signal Room</div>
                  <div className="mt-1.5 grid grid-cols-1 gap-1.5 text-[12px] text-[var(--mute)] sm:grid-cols-2">
                    <span><b className="text-[var(--bone)]">1. Flow Lens:</b> Senders (mint) → Hub (red) → Cash-out (orange)</span>
                    <span><b className="text-[var(--bone)]">2. Inject Attack:</b> Click <span className="mono text-[var(--flow)]">⚡ Inject Attack</span> to test live</span>
                    <span><b className="text-[var(--bone)]">3. Explainability:</b> Click any ring for Plain-English & Counterfactual</span>
                    <span><b className="text-[var(--bone)]">4. Real Ledgers:</b> Open <span className="mono text-[var(--bone)]">Ledger Lab (3)</span> to upload CSVs</span>
                  </div>
                </div>
                <button type="button" onClick={closeTour} className="btn !h-7 !px-2.5 shrink-0">Got it</button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* time machine */}
        <div className="absolute inset-x-3 bottom-3 flex justify-center sm:inset-x-4 sm:bottom-4">
          <div className="pointer-events-auto flex w-full max-w-[740px] items-center gap-2.5 rounded-full border border-white/[0.09] bg-[rgba(10,12,16,.82)] px-3 py-2 shadow-[inset_0_1px_0_rgba(255,255,255,.07),0_20px_50px_-20px_#000] backdrop-blur-xl">
            {!replay ? (
              <>
                <button className="btn" onClick={openReplay}>⟲ Time machine</button>
                <button className="btn btn-ghost" onClick={() => setFitSig((x) => x + 1)}>Fit view</button>
                <span className="hidden truncate text-[11.5px] text-[var(--dim)] sm:inline">Replay how rings formed over the last {Math.min(history.length, 240)} detection cycles.</span>
              </>
            ) : (
              <>
                <button className="btn" onClick={() => setReplay({ ...replay, playing: !replay.playing, i: replay.i >= replay.frames.length - 1 ? 0 : replay.i })}>{replay.playing ? "❚❚" : "▶"}</button>
                <input type="range" min={0} max={replay.frames.length - 1} value={replay.i} onChange={(e) => setReplay({ ...replay, i: Number(e.target.value), playing: false })} aria-label="Replay position" />
                <span className="mono w-[150px] shrink-0 text-[10.5px] text-[var(--warn)]">REPLAY {fmtClock(frame?.t ?? 0)} · {frame?.open ?? 0} open</span>
                <button className="btn btn-flow" onClick={() => setReplay(null)}>● LIVE</button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Desktop Inspector */}
      <AnimatePresence>
        {sel.ringId && (
          <motion.div initial={{ width: 0, opacity: 0 }} animate={{ width: 452, opacity: 1 }} exit={{ width: 0, opacity: 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} className="hidden shrink-0 overflow-hidden lg:block xl:w-[472px]">
            <Inspector />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile / Tablet Inspector Overlay */}
      <AnimatePresence>
        {sel.ringId && (
          <motion.div initial={{ x: 400, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 400, opacity: 0 }} transition={{ duration: 0.25 }} className="fixed inset-y-16 right-3 z-40 w-[min(460px,calc(100vw-1.5rem))] lg:hidden">
            <Inspector />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function AlertRail({ onFocus, onOpenInjector, onClose }: { onFocus: () => void; onOpenInjector: () => void; onClose?: () => void }) {
  const tick = useStore((s) => s.alertsTick);
  const sel = useStore((s) => s.selection);
  const select = useStore((s) => s.select);
  const feed = useStore((s) => s.feed);
  const metrics = useStore((s) => s.metrics);
  const [items, setItems] = useState<AlertItem[]>([]);
  const [t, setT] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        const r = await api<{ alerts: AlertItem[]; t: number }>("/api/alerts?status=new,reviewing&limit=250");
        setItems(r.alerts);
        setT(r.t);
        setLoaded(true);
      } catch {
        /* ignore */
      }
    }, 200);
  }, [tick]);

  const groups = useMemo(() => {
    const g = new Map<string, AlertItem[]>();
    for (const a of items) (g.get(a.ringId) ?? g.set(a.ringId, []).get(a.ringId)!).push(a);
    return [...g.entries()]
      .map(([ringId, list]) => ({ ringId, list: list.sort((a, b) => b.score - a.score), top: Math.max(...list.map((x) => x.score)), upd: Math.max(...list.map((x) => x.updatedT)) }))
      .sort((a, b) => b.top - a.top);
  }, [items]);

  return (
    <div className="panel flex h-full w-[320px] shrink-0 flex-col overflow-hidden !rounded-[24px] xl:w-[340px]">
      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <div>
          <div className="eyebrow">Review queue</div>
          <div className="display mt-0.5 text-[28px] leading-none">{groups.length} rings <em className="text-[var(--mute)]">· {items.length} open</em></div>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="pill">top {((metrics?.topShare ?? 0.05) * 100).toFixed(1)}%</span>
          {onClose && <button type="button" onClick={onClose} className="btn btn-ghost !h-7 !px-2 mono">✕</button>}
        </div>
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto px-3 pb-3">
        {!loaded && [0, 1, 2].map((i) => <div key={i} className="shimmer h-20 rounded-2xl bg-white/[0.04]" />)}
        {loaded && groups.length === 0 && (
          <div className="rounded-2xl border border-dashed border-[var(--line-2)] p-5 text-center text-[12.5px] text-[var(--mute)]">
            <p>No open alerts yet.</p>
            <button type="button" onClick={onOpenInjector} className="btn btn-flow mt-3 !h-8">⚡ Inject an Attack Now</button>
          </div>
        )}
        <AnimatePresence initial={false}>
          {groups.map((g, gi) => {
            const hub = g.list.find((a) => a.account === a.hubId) ?? g.list[0];
            const active = sel.ringId === g.ringId;
            return (
              <motion.div key={g.ringId} layout initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.35, delay: Math.min(gi, 6) * 0.03 }}>
                <button
                  onClick={() => {
                    select({ ringId: g.ringId, account: hub.account, alertId: hub.id });
                    onFocus();
                  }}
                  className={`focusable group relative w-full overflow-hidden rounded-2xl border p-3.5 text-left transition duration-300 ${active ? "border-[var(--hot)]/60 bg-gradient-to-br from-[rgba(255,77,46,.16)] to-[rgba(255,77,46,.03)] shadow-[0_0_0_1px_rgba(255,77,46,.15),0_14px_40px_-18px_var(--hot)]" : "border-white/[0.07] bg-white/[0.025] hover:border-white/[0.16] hover:bg-white/[0.045]"}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="mono text-[12px] text-[var(--hot)]">{g.ringId}</span>
                    <span className="mono text-[10.5px] text-[var(--dim)]">{ago(t, g.upd)}</span>
                  </div>
                  <div className="mono mt-1 truncate text-[12.5px] text-[var(--bone)]">{short(hub.hubId ?? hub.account, 30)}</div>
                  <div className="mt-2 flex items-center gap-2">
                    <Conf c={hub.confidence} />
                    <span className="mono text-[11px] text-[var(--mute)]">{g.list.length} acct{g.list.length > 1 ? "s" : ""}</span>
                    {g.list.some((a) => a.status === "reviewing") && <span className="pill pill-medium">reviewing</span>}
                    {g.list.some((a) => a.escalations > 0) && <span className="mono text-[11px] text-[var(--warn)]">↑</span>}
                    <div className="ml-auto flex items-center gap-1.5">
                      <div className="h-[4px] w-14 rounded-full bg-white/[0.07]"><div className="h-full rounded-full" style={{ width: `${(g.top / 5) * 100}%`, background: "linear-gradient(90deg,var(--warn),var(--hot))" }} /></div>
                      <span className="mono text-[11px]">{g.top.toFixed(2)}</span>
                    </div>
                  </div>
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
      <div className="max-h-[160px] overflow-hidden border-t border-[var(--line)] px-4 py-3">
        <div className="eyebrow mb-2">Event feed</div>
        <div className="space-y-1">
          {feed.slice(0, 5).map((f) => (
            <motion.div key={f.id} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="mono flex gap-2 text-[10.5px] text-[var(--mute)]">
              <span className="text-[var(--dim)]">{fmtClock(f.t)}</span>
              <span className={`truncate ${f.kind === "new" ? "text-[var(--bone)]" : f.kind === "up" ? "text-[var(--warn)]" : ""}`}>{f.text}</span>
            </motion.div>
          ))}
          {feed.length === 0 && <div className="text-[11px] text-[var(--dim)]">Waiting for events…</div>}
        </div>
      </div>
    </div>
  );
}
