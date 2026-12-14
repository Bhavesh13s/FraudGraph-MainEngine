"use client";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { reviewAlert, reviewRing, openCase } from "@/lib/actions";
import { ago, api, fmtClock, inr, short, useStore } from "@/lib/client";
import { Gauge, Spark, Waterfall } from "./charts";
import { Conf, StatusPill } from "./ui";

interface Feat { key: string; label: string; raw: number; contribution: number; z: number }
interface Explanation {
  gdi: number; gdiPct: number; ringPct: number; fused: number; confidence: string; scale: number; shape: string; narrative: string; condition: number;
  features: Feat[];
  ring: { size: number; hub: string; hubConc: number; extRatio: number; recent: number; density: number; risk: number; isRingAlert: boolean } | null;
  counterfactual: { sentence: string; gdiThreshold: number | null; gdiCurrent: number; hubConcThreshold: number | null; hubConcCurrent: number | null; featureChanges: { label: string; from: number; to: number }[] };
  peripheral?: boolean; leg?: string; hubId?: string; scales?: number[];
}
interface RingAlert { id: number; account: string; status: string; kind: string; confidence: string; score: number; gdi: number | null; createdT: number; reviewer: string | null; escalations: number; explanation: Explanation | null }
interface RingDetail {
  t: number;
  ring: { ringId: string; hub: string; size: number; risk: number; hubConc: number; firstT: number; lastT: number; members: string[]; snapshot: { edges: { s: string; r: string; n: number; amt: number }[]; txs: { t: number; s: string; r: string; amt: number }[] } | null };
  alerts: RingAlert[];
}
interface AuditEv { id: number; event: string; fromStatus: string | null; toStatus: string | null; actor: string; t: number; hash: string; alertId: number | null }

export default function Inspector() {
  const sel = useStore((s) => s.selection);
  const select = useStore((s) => s.select);
  const tick = useStore((s) => s.alertsTick);
  const user = useStore((s) => s.user);
  const [d, setD] = useState<RingDetail | null>(null);
  const [audit, setAudit] = useState<AuditEv[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!sel.ringId) return;
    try {
      const [r, a] = await Promise.all([api<RingDetail>(`/api/rings/${sel.ringId}`), api<{ events: AuditEv[] }>(`/api/audit?ring=${sel.ringId}&limit=40`)]);
      setD(r);
      setAudit(a.events);
    } catch {
      setD(null);
    }
  }, [sel.ringId]);
  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);
  useEffect(() => {
    const h = setTimeout(load, 350);
    return () => clearTimeout(h);
  }, [tick, load]);

  const current = useMemo(() => {
    if (!d) return null;
    return d.alerts.find((a) => a.account === sel.account) ?? d.alerts.find((a) => a.account === d.ring.hub && a.kind === "primary") ?? d.alerts.find((a) => a.kind === "primary") ?? d.alerts[0] ?? null;
  }, [d, sel.account]);

  const plainBrief = useMemo(() => {
    if (!d) return null;
    const txs = d.ring.snapshot?.txs ?? [];
    const inTxs = txs.filter((x) => x.r === d.ring.hub);
    const outTxs = txs.filter((x) => x.s === d.ring.hub);
    const inAmt = inTxs.reduce((a, x) => a + x.amt, 0);
    const outAmt = outTxs.reduce((a, x) => a + x.amt, 0);
    const senders = new Set(inTxs.map((x) => x.s)).size;
    const recips = new Set(outTxs.map((x) => x.r)).size;
    const spanMin = txs.length ? Math.max(0.1, (Math.max(...txs.map((x) => x.t)) - Math.min(...txs.map((x) => x.t))) / 60) : 0;
    const pctOut = inAmt > 0 ? Math.min(100, Math.round((outAmt / inAmt) * 100)) : 0;
    if (!txs.length) return `Ring ${d.ring.ringId} links ${d.ring.size} accounts around hub ${short(d.ring.hub, 20)}.`;
    return `${senders} sender(s) routed ${inr(inAmt)} into hub ${short(d.ring.hub, 20)}, and ${pctOut}% (${inr(outAmt)}) dispersed to ${recips} recipient(s) within ${spanMin.toFixed(1)} min.`;
  }, [d]);

  const act = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(label);
    setMsg(null);
    try {
      const r = (await fn()) as { changed?: number; skipped?: number } | undefined;
      setMsg(r?.changed !== undefined ? `${r.changed} alert(s) updated${r.skipped ? `, ${r.skipped} skipped (already closed)` : ""}` : "Updated");
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Failed");
    }
    setBusy(null);
  };

  if (!sel.ringId) return null;
  const open = d?.alerts.filter((a) => a.status === "new" || a.status === "reviewing").length ?? 0;
  const ex = current?.explanation ?? null;

  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-[24px] border border-white/[0.07] bg-[linear-gradient(180deg,rgba(255,255,255,.05),rgba(255,255,255,.012)_60%),rgba(12,14,19,.92)] shadow-[inset_0_1px_0_rgba(255,255,255,.075),0_30px_60px_-30px_#000] backdrop-blur-2xl lg:ml-3 lg:w-[440px] xl:w-[460px]">
      <div className="relative flex items-start justify-between gap-3 border-b border-[var(--line)] p-5 pb-4">
        <div className="pointer-events-none absolute -right-10 -top-16 h-44 w-44 rounded-full bg-[var(--hot)] opacity-[0.13] blur-3xl" />
        <div className="min-w-0">
          <div className="eyebrow">Ring</div>
          <div className="display text-[46px] leading-[0.9] text-ember">{sel.ringId}</div>
          <div className="mono mt-1.5 truncate text-[11.5px] text-[var(--mute)]" title={d?.ring.hub}>hub · {d?.ring.hub ?? "…"}</div>
        </div>
        <button className="btn btn-ghost !px-2" onClick={() => select(null)} aria-label="Close inspector"><span className="kbd">Esc</span></button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-5">
        {!d && <div className="shimmer h-24 rounded-xl bg-white/[0.035]" />}
        {d && (
          <>
            {plainBrief && (
              <div className="rounded-xl border border-[var(--hot)]/30 bg-[var(--hot-soft)] p-3.5">
                <div className="eyebrow mb-1 !text-[var(--hot-2)]">Plain-English Brief</div>
                <p className="text-[12.5px] leading-relaxed text-[var(--bone)]">{plainBrief}</p>
              </div>
            )}

            <div className="grid grid-cols-4 gap-2.5">
              {[
                ["Accounts", d.ring.size, "Total accounts grouped into this ring"],
                ["Risk", d.ring.risk.toFixed(2), "Structural ring risk (0–4.5) from hub concentration, boundary ratio, and account recency"],
                ["Hub conc.", d.ring.hubConc.toFixed(2), "Share of internal ring edges touching the central hub"],
                ["Open", open, "Unresolved alerts inside this ring"],
              ].map(([k, v, tip]) => (
                <div key={k as string} title={tip as string} className="rounded-lg border border-[var(--line)] bg-white/[0.035] px-2.5 py-2">
                  <div className="eyebrow !text-[8.5px]">{k}</div>
                  <div className="mono mt-0.5 text-[16px]">{v}</div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <button className="btn" disabled={!open || !!busy} onClick={() => act("rev", () => reviewRing(d.ring.ringId, "reviewing"))}>Review <span className="kbd">R</span></button>
              <button className="btn btn-hot" disabled={!open || !!busy} onClick={() => act("conf", () => reviewRing(d.ring.ringId, "confirmed"))}>Confirm <span className="kbd !border-black/30 !bg-black/10 !text-black/70">C</span></button>
              <button className="btn" disabled={!open || !!busy} onClick={() => act("fp", () => reviewRing(d.ring.ringId, "false_positive"))}>False + <span className="kbd">F</span></button>
              <button className="btn btn-flow" onClick={() => openCase(d.ring.ringId)}>Case file ↗</button>
              <button className="btn btn-ghost" onClick={() => openCase(d.ring.ringId, true)}>PDF</button>
              <button className="btn btn-ghost" onClick={() => window.open(`/api/cases/${d.ring.ringId}/export?format=json`, "_blank", "noopener")}>STR JSON</button>
            </div>
            <AnimatePresence>{msg && <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mono rounded-md border border-[var(--line-2)] bg-white/[0.035] px-3 py-2 text-[11px] text-[var(--flow)]">{msg}</motion.div>}</AnimatePresence>
            <div className="text-[11px] leading-relaxed text-[var(--dim)]">FraudGraph only recommends. Reviewing a ring cascades to every open member and skips closed ones.</div>

            <div>
              <div className="eyebrow mb-2">Accounts in ring · {d.alerts.length} alerts</div>
              <div className="flex max-h-[104px] flex-wrap gap-1.5 overflow-y-auto">
                {d.alerts.map((a) => (
                  <button key={a.id} onClick={() => select({ account: a.account, alertId: a.id })} className={`mono rounded-md border px-2 py-1 text-[10.5px] transition ${current?.id === a.id ? "border-[var(--flow)] bg-[var(--flow-soft)] text-[var(--flow)]" : "border-[var(--line)] text-[var(--mute)] hover:border-[var(--line-2)]"} ${a.kind !== "primary" ? "border-dashed" : ""}`} title={a.kind !== "primary" ? "peripheral · association only" : "scored independently"}>
                    {a.account === d.ring.hub ? "◉ " : ""}{short(a.account, 16)}
                  </button>
                ))}
              </div>
            </div>

            {current && ex && (
              <motion.div key={current.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="space-y-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mono text-[13px] text-[var(--bone)]">{current.account}</span>
                  <StatusPill s={current.status} />
                  <Conf c={current.confidence} />
                  {current.escalations > 0 && <span className="pill pill-medium">↑ escalated ×{current.escalations}</span>}
                </div>

                {current.kind !== "primary" ? (
                  <div className="rounded-lg border border-dashed border-[var(--line-2)] bg-white/[0.035] p-3.5 text-[12.5px] leading-relaxed text-[var(--mute)]">
                    <div className="eyebrow mb-1 !text-[var(--warn)]">Peripheral · association only</div>
                    {ex.narrative}
                  </div>
                ) : (
                  <>
                    <p className="text-[13px] leading-relaxed text-[var(--bone)]/90">{ex.narrative}</p>
                    <div className="flex items-end justify-between gap-2 rounded-xl border border-[var(--line)] bg-white/[0.035] px-3 pb-1 pt-3" title="GDI = Graph Drift Index (anomaly score vs peers). FUSED = 50/50 percentile blend of GDI + Louvain Ring Risk.">
                      <Gauge value={ex.gdi} min={0.5} max={5} threshold={ex.counterfactual.gdiThreshold} label="GDI" />
                      <Gauge value={ex.fused} min={0} max={5} label="FUSED" color="var(--warn)" />
                      <div className="mono space-y-1 pb-2 text-[10.5px] text-[var(--mute)]">
                        <div>GDI pct <b className="text-[var(--bone)]">{(ex.gdiPct * 100).toFixed(0)}</b></div>
                        <div>Ring pct <b className="text-[var(--bone)]">{(ex.ringPct * 100).toFixed(0)}</b></div>
                        <div>Window <b className="text-[var(--bone)]">{ex.scale}m</b></div>
                      </div>
                    </div>
                    <div>
                      <div className="eyebrow mb-2">Why flagged · per-feature contribution to squared distance</div>
                      <Waterfall rows={ex.features.slice(0, 7).map((f) => ({ label: f.label, value: f.contribution, raw: f.raw }))} />
                      <div className="mono mt-2 text-[10px] text-[var(--dim)]">exact additive split of Mahalanobis d² · condition {ex.condition.toFixed(0)}</div>
                    </div>
                    <Counterfactual key={`${ex.gdi}:${ex.gdiPct}:${ex.ringPct}`} ex={ex} />
                  </>
                )}
                {ex.ring && (
                  <div className="grid grid-cols-3 gap-2 text-[11px]">
                    {[["hub concentration", ex.ring.hubConc], ["external edges", ex.ring.extRatio], ["recent accounts", ex.ring.recent]].map(([k, v]) => (
                      <div key={k as string} className="rounded-md border border-[var(--line)] p-2">
                        <div className="text-[var(--dim)]">{k}</div>
                        <div className="mono mt-1 text-[14px]">{(v as number).toFixed(2)}</div>
                        <div className="mt-1 h-[3px] rounded bg-[var(--ink-3)]"><div className="h-full rounded bg-[var(--hot)]" style={{ width: `${Math.min(100, (v as number) * 100)}%` }} /></div>
                      </div>
                    ))}
                  </div>
                )}
                {(current.status === "new" || current.status === "reviewing") && (
                  <div className="flex items-center gap-2 text-[11.5px] text-[var(--dim)]">
                    Only this account:
                    <button className="btn !h-7" disabled={!!busy} onClick={() => act("a1", () => reviewAlert(current.id, "confirmed").then(() => undefined))}>Confirm</button>
                    <button className="btn !h-7" disabled={!!busy} onClick={() => act("a2", () => reviewAlert(current.id, "false_positive").then(() => undefined))}>False positive</button>
                  </div>
                )}
              </motion.div>
            )}

            <div>
              <div className="eyebrow mb-2">Money-flow timeline · inflow to hub ↑ · outflow ↓</div>
              <FlowTimeline txs={d.ring.snapshot?.txs ?? []} hub={d.ring.hub} />
            </div>

            {current && <AccountPanel key={current.account} account={current.account} />}

            <div>
              <div className="eyebrow mb-2">Audit trail · hash-chained</div>
              <div className="space-y-1">
                {audit.length === 0 && <div className="text-[12px] text-[var(--dim)]">No events yet.</div>}
                {audit.slice(0, 12).map((e) => (
                  <div key={e.id} className="mono grid grid-cols-[62px_1fr_auto] items-center gap-2 text-[10.5px]">
                    <span className="text-[var(--dim)]">{fmtClock(e.t)}</span>
                    <span className="truncate text-[var(--mute)]">{e.event}{e.toStatus ? ` → ${e.toStatus}` : ""} · {e.actor}</span>
                    <span className="text-[var(--dim)]">{e.hash.slice(0, 8)}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="mono pb-6 text-[10px] text-[var(--dim)]">first seen {ago(d.t, d.ring.firstT)} · {inr(d.ring.snapshot?.txs.filter((x) => x.r === d.ring.hub).reduce((a, x) => a + x.amt, 0) ?? 0)} into hub · reviewer {user?.username}</div>
          </>
        )}
      </div>
    </div>
  );
}

function Counterfactual({ ex }: { ex: Explanation }) {
  const cf = ex.counterfactual;
  const [v, setV] = useState(ex.gdi);
  const fires = cf.gdiThreshold === null ? true : v > cf.gdiThreshold;
  return (
    <div className="rounded-xl border border-[var(--line-2)] bg-white/[0.035] p-4">
      <div className="mb-2 flex items-center justify-between">
        <div className="eyebrow !text-[var(--flow)]">Counterfactual · what would stop this alert?</div>
        <AnimatePresence mode="wait">
          <motion.span key={String(fires)} initial={{ scale: 1.5, opacity: 0, rotate: -10 }} animate={{ scale: 1, opacity: 1, rotate: -4 }} exit={{ opacity: 0 }} className={`mono rounded border px-2 py-0.5 text-[10px] tracking-widest ${fires ? "border-[var(--hot)] text-[var(--hot)]" : "border-[var(--flow)] text-[var(--flow)]"}`}>
            {fires ? "FIRES" : "WOULD NOT FIRE"}
          </motion.span>
        </AnimatePresence>
      </div>
      <p className="text-[12.5px] leading-relaxed text-[var(--bone)]/90">{cf.sentence}</p>
      {cf.gdiThreshold !== null && (
        <div className="mt-3">
          <input type="range" min={0.5} max={5} step={0.01} value={v} onChange={(e) => setV(Number(e.target.value))} aria-label="Hypothetical GDI" />
          <div className="mono mt-1.5 flex justify-between text-[10px] text-[var(--dim)]">
            <span>0.5</span>
            <span style={{ color: "var(--flow)" }}>threshold {cf.gdiThreshold.toFixed(2)}</span>
            <span>hypothetical GDI {v.toFixed(2)}</span>
            <span>5.0</span>
          </div>
        </div>
      )}
      {cf.featureChanges.length > 0 && (
        <div className="mono mt-2 text-[10.5px] text-[var(--mute)]">
          {cf.featureChanges.map((c) => `${c.label}: ${Math.round(c.from * 100) / 100} → ≤ ${c.to}`).join("  ·  ")}
        </div>
      )}
    </div>
  );
}

function FlowTimeline({ txs, hub }: { txs: { t: number; s: string; r: string; amt: number }[]; hub: string }) {
  const W = 410;
  const H = 150;
  if (!txs.length) return <div className="text-[12px] text-[var(--dim)]">No transactions captured for this ring yet.</div>;
  const sorted = txs.slice().sort((a, b) => a.t - b.t);
  const t0 = sorted[0].t;
  const t1 = sorted[sorted.length - 1].t;
  const X = (t: number) => 8 + ((t - t0) / Math.max(1, t1 - t0)) * (W - 16);
  const tin = sorted.filter((x) => x.r === hub).reduce((a, x) => a + x.amt, 0) || 1;
  const point = (i: number, direction: "in" | "out") => sorted
    .slice(0, i + 1)
    .filter((x) => direction === "in" ? x.r === hub : x.s === hub)
    .reduce((sum, x) => sum + x.amt, 0);
  const stepIn = [`M8 ${H / 2}`, ...sorted.map((x, i) => `L${X(x.t).toFixed(1)} ${(H / 2 - (point(i, "in") / tin) * 52).toFixed(1)}`)];
  const stepOut = [`M8 ${H / 2}`, ...sorted.map((x, i) => `L${X(x.t).toFixed(1)} ${(H / 2 + (point(i, "out") / tin) * 52).toFixed(1)}`)];
  const cout = point(sorted.length - 1, "out");
  const dots = sorted.map((x, i) => {
    const kind = x.r === hub ? "in" : x.s === hub ? "out" : "mid";
    const rad = Math.max(2, Math.min(6, Math.sqrt(x.amt) / 45));
    return <circle key={i} cx={X(x.t)} cy={H / 2 + (kind === "in" ? -64 : kind === "out" ? 64 : 0) + ((i * 7) % 11) - 5} r={rad} fill={kind === "in" ? "var(--flow)" : kind === "out" ? "var(--out, #ff8a5e)" : "var(--mute)"} fillOpacity=".75" />;
  });
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-lg border border-[var(--line)] bg-white/[0.035]">
      <line x1="8" x2={W - 8} y1={H / 2} y2={H / 2} stroke="var(--line-2)" strokeDasharray="2 3" />
      <path d={stepIn.join(" ")} fill="none" stroke="var(--flow)" strokeWidth="1.4" strokeOpacity=".7" />
      <path d={stepOut.join(" ")} fill="none" stroke="#ff8a5e" strokeWidth="1.4" strokeOpacity=".7" />
      {dots}
      <text x="8" y="12" fontSize="9" className="mono" fill="var(--flow)">in {inr(tin)}</text>
      <text x="8" y={H - 5} fontSize="9" className="mono" fill="#ff8a5e">out {inr(cout)} ({Math.round((cout / tin) * 100)}%)</text>
      <text x={W - 8} y={H / 2 - 4} fontSize="9" className="mono" textAnchor="end" fill="var(--dim)">{((t1 - t0) / 60).toFixed(1)} min span</text>
    </svg>
  );
}

function AccountPanel({ account }: { account: string }) {
  const [d, setD] = useState<{ account: { kind: string; ageDays: number | null }; history: { gdi: number | null; fused: number | null }[]; current: { features: { key: string; label: string; value: number }[] | null; note?: string } | null } | null>(null);
  const [txs, setTxs] = useState<{ id: number; t: number; s: string; r: string; amt: number }[] | null>(null);
  useEffect(() => {
    api<typeof d>(`/api/accounts/${encodeURIComponent(account)}`).then(setD).catch(() => setD(null));
  }, [account]);
  if (!d) return null;
  return (
    <div>
      <div className="eyebrow mb-2">Account forensics · {account}</div>
      <div className="rounded-lg border border-[var(--line)] bg-white/[0.035] p-3">
        <div className="mb-2 flex items-center justify-between text-[11px] text-[var(--mute)]">
          <span>{d.account.kind} · {d.account.ageDays !== null ? `${d.account.ageDays.toFixed(0)}d old` : "age n/a"}</span>
          <Spark data={d.history.map((h) => h.fused ?? 0)} w={110} h={24} color="var(--warn)" />
        </div>
        {d.current?.features ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-1">
            {d.current.features.slice(0, 14).map((f) => (
              <div key={f.key} className="flex justify-between text-[11px]"><span className="truncate text-[var(--dim)]">{f.label}</span><span className="mono">{Number.isInteger(f.value) ? f.value : f.value.toFixed(2)}</span></div>
            ))}
          </div>
        ) : (
          <div className="text-[11.5px] text-[var(--dim)]">{d.current?.note ?? "No window features."}</div>
        )}
        <button className="btn btn-ghost mt-2 !h-7 !px-0 text-[11px]" onClick={() => api<{ txs: typeof txs }>(`/api/accounts/${encodeURIComponent(account)}/timeline`).then((r) => setTxs(r.txs))}>
          {txs ? "" : "Load transaction timeline →"}
        </button>
        {txs && (
          <div className="mono mt-1 max-h-32 space-y-0.5 overflow-y-auto text-[10.5px]">
            {txs.slice(0, 30).map((x) => (
              <div key={x.id} className="flex justify-between gap-2 text-[var(--mute)]"><span>{fmtClock(x.t)}</span><span className="truncate">{x.s === account ? "→ " + short(x.r, 16) : "← " + short(x.s, 16)}</span><span className="text-[var(--bone)]">{inr(x.amt)}</span></div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
