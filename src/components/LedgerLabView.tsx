"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ColumnMapping, LedgerAnalysisResult } from "@/engine/adapters";
import { api, fmtClock, inr, short } from "@/lib/client";
import GraphCanvas from "./GraphCanvas";
import { Waterfall } from "./charts";
import { Conf, Kpi, Num, Section } from "./ui";

interface SampleMeta {
  id: string;
  title: string;
  subtitle: string;
  sourceNote: string;
}

export default function LedgerLabView() {
  const [samples, setSamples] = useState<SampleMeta[]>([]);
  const [activeSample, setActiveSample] = useState<string>("ibm-aml");
  const [customCsv, setCustomCsv] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [mapping, setMapping] = useState<Partial<ColumnMapping>>({});
  const [topShare, setTopShare] = useState(5);
  const [minGdi, setMinGdi] = useState(2.8);
  const [res, setRes] = useState<LedgerAnalysisResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [selRing, setSelRing] = useState<string | null>(null);
  const [selAcct, setSelAcct] = useState<string | null>(null);
  const [focusSig, setFocusSig] = useState(0);
  const [fitSig, setFitSig] = useState(0);
  const [dragOver, setDragOver] = useState(false);

  const runAnalysis = useCallback(
    async (opts: { sampleId?: string; csv?: string; map?: Partial<ColumnMapping>; share?: number; gdi?: number }) => {
      setBusy(true);
      setErr(null);
      try {
        const r = await api<{ sample: SampleMeta | null; analysis: LedgerAnalysisResult }>("/api/datasets/analyze", {
          method: "POST",
          body: JSON.stringify({
            sampleId: opts.csv ? undefined : opts.sampleId,
            csv: opts.csv,
            mapping: opts.map,
            topSharePct: opts.share ?? topShare,
            minGdi: opts.gdi ?? minGdi,
          }),
        });
        setRes(r.analysis);
        setMapping(r.analysis.mapping);
        const first = r.analysis.rings[0] ?? null;
        setSelRing(first?.ringId ?? null);
        setSelAcct(first?.hub ?? null);
        setFocusSig((x) => x + 1);
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Failed to analyze dataset");
      }
      setBusy(false);
    },
    [topShare, minGdi],
  );

  useEffect(() => {
    api<{ samples: SampleMeta[] }>("/api/datasets/analyze")
      .then((r) => setSamples(r.samples))
      .catch(() => undefined);
    const h = window.setTimeout(() => void runAnalysis({ sampleId: "ibm-aml" }), 0);
    return () => window.clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFile = async (file: File) => {
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      setErr("File exceeds 6 MB browser cap. Use `npm run eval:external <path>` for multi-million-row datasets.");
      return;
    }
    const text = await file.text();
    setCustomCsv(text);
    setFileName(file.name);
    setActiveSample("custom");
    setMapping({});
    await runAnalysis({ csv: text });
  };

  const activeRing = useMemo(() => res?.rings.find((r) => r.ringId === selRing) ?? res?.rings[0] ?? null, [res, selRing]);
  const activeAcct = useMemo(
    () => activeRing?.accounts.find((a) => a.id === selAcct) ?? activeRing?.accounts[0] ?? null,
    [activeRing, selAcct],
  );

  return (
    <div className="h-full overflow-y-auto p-4 lg:p-5">
      <div className="mx-auto max-w-[1380px] space-y-4">
        {/* Header & Dataset Picker */}
        <Section
          title="Universal Ledger Lab"
          kicker="External & real-schema CSV forensic runner"
          right={
            <label className="btn btn-primary cursor-pointer">
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFile(f);
                }}
              />
              Upload CSV Ledger
            </label>
          }
        >
          <p className="mb-4 max-w-[820px] text-[13px] leading-relaxed text-[var(--mute)]">
            Run FraudGraph&apos;s exact label-free detector (<span className="mono text-[var(--bone)]">GDI + Louvain + Cascade</span>) on external payment ledgers. Auto-maps <span className="text-[var(--bone)]">IBM AML</span>, <span className="text-[var(--bone)]">PaySim</span>, <span className="text-[var(--bone)]">Ethereum Phishing (XBlock)</span>, and custom UPI/bank CSVs.
          </p>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const f = e.dataTransfer.files?.[0];
              if (f) void handleFile(f);
            }}
            className={`grid grid-cols-1 gap-2.5 rounded-2xl border p-3 transition sm:grid-cols-2 lg:grid-cols-4 ${dragOver ? "border-[var(--flow)] bg-[var(--flow-soft)]" : "border-white/[0.08] bg-white/[0.02]"}`}
          >
            {samples.map((s) => {
              const on = activeSample === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setActiveSample(s.id);
                    setCustomCsv(null);
                    setFileName(null);
                    void runAnalysis({ sampleId: s.id });
                  }}
                  className={`focusable rounded-xl border p-3.5 text-left transition ${on ? "border-[var(--flow)]/60 bg-[var(--flow-soft)]" : "border-white/[0.07] bg-white/[0.025] hover:border-white/20"}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-[var(--bone)]">{s.title}</span>
                    {on && <span className="pill pill-flow">active</span>}
                  </div>
                  <div className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--mute)]">{s.subtitle}</div>
                </button>
              );
            })}
          </div>

          {fileName && (
            <div className="mono mt-3 flex flex-wrap items-center gap-3 text-[11.5px] text-[var(--flow)]">
              <span>Loaded custom CSV: {fileName}</span>
              <span className="text-[var(--dim)]">({res?.rowCount ?? 0} rows · detected schema: {res?.format})</span>
            </div>
          )}

          {/* Column Mapper & Threshold Controls */}
          {res && (
            <div className="mt-4 flex flex-wrap items-end gap-3 rounded-xl border border-white/[0.07] bg-black/25 p-3">
              <div>
                <div className="eyebrow !text-[9px] mb-1">Schema</div>
                <span className="pill pill-flow">{res.format}</span>
              </div>
              {(["sender", "receiver", "amount", "timestamp", "label"] as const).map((field) => (
                <label key={field} className="block">
                  <span className="eyebrow !text-[9px] mb-1 block">{field}</span>
                  <select
                    value={(mapping[field] as string) ?? ""}
                    onChange={(e) => setMapping({ ...mapping, [field]: e.target.value || undefined })}
                    className="!h-8 !rounded-lg !text-[11px]"
                  >
                    {field === "label" && <option value="">(none / label-free)</option>}
                    {res.headers.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </label>
              ))}
              <label className="w-[120px]">
                <span className="eyebrow !text-[9px] mb-1 block">Top share {topShare}%</span>
                <input type="range" min={1} max={15} step={0.5} value={topShare} onChange={(e) => setTopShare(Number(e.target.value))} />
              </label>
              <label className="w-[120px]">
                <span className="eyebrow !text-[9px] mb-1 block">Min GDI {minGdi.toFixed(1)}</span>
                <input type="range" min={1.5} max={4.2} step={0.1} value={minGdi} onChange={(e) => setMinGdi(Number(e.target.value))} />
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() => void runAnalysis({ sampleId: activeSample, csv: customCsv ?? undefined, map: mapping, share: topShare, gdi: minGdi })}
                className="btn btn-flow ml-auto !h-8"
              >
                {busy ? "Analyzing…" : "Re-run detector"}
              </button>
            </div>
          )}
          {err && <div className="mono mt-3 rounded-lg border border-[var(--hot)]/40 bg-[var(--hot-soft)] px-3 py-2 text-[12px] text-[var(--hot-2)]">{err}</div>}
        </Section>

        {/* KPIs & Consortium Lift */}
        {res && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
            <div className="panel p-5">
              <div className="eyebrow mb-3">Ledger Scan Telemetry · {res.timeUnitNote}</div>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Kpi label="Rings detected" tone="hot"><Num value={res.rings.length} /></Kpi>
                <Kpi label="Accounts" hint={`${res.merchantCount} merchants excluded`}><Num value={res.accountCount} /></Kpi>
                <Kpi label={res.evaluation ? "Account F1" : "Transactions"} tone="flow" hint={res.evaluation ? `P ${(res.evaluation.precision * 100).toFixed(0)}% · R ${(res.evaluation.recall * 100).toFixed(0)}%` : `${res.spanMinutes}m span`}>
                  {res.evaluation ? <Num value={res.evaluation.f1} digits={2} /> : <Num value={res.txCount} />}
                </Kpi>
                <Kpi label={res.evaluation ? "Hub recall" : "Runtime"} hint={`${res.runtimeMs} ms total`}>
                  {res.evaluation ? <Num value={res.evaluation.hubRecall * 100} suffix="%" /> : <Num value={res.runtimeMs} digits={1} suffix="ms" />}
                </Kpi>
              </div>
            </div>

            <div className="panel p-5">
              <div className="eyebrow mb-2 !text-[var(--flow)]">Two-Bank Zero-PII Check on This Ledger</div>
              {res.consortium && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-3 text-[12.5px]">
                    <span className="mono text-[var(--mute)]">{res.consortium.bankNames[0]} ↔ {res.consortium.bankNames[1]}</span>
                    <span className="pill pill-flow">{res.consortium.hashesPublished} HMAC hashes shared</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-2.5">
                      <div className="eyebrow !text-[9px]">Isolated banks</div>
                      <div className="mono mt-1 text-[16px]">
                        {res.consortium.isolatedFlagged} accts
                        {res.consortium.isolatedF1 !== null && <span className="ml-2 text-[12px] text-[var(--mute)]">F1 {res.consortium.isolatedF1.toFixed(2)}</span>}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[var(--flow)]/30 bg-[var(--flow-soft)] p-2.5">
                      <div className="eyebrow !text-[9px] !text-[var(--flow)]">After HMAC relay</div>
                      <div className="mono mt-1 text-[16px] text-[var(--flow)]">
                        {res.consortium.sharedFlagged} accts
                        {res.consortium.sharedF1 !== null && <span className="ml-2 text-[12px]">F1 {res.consortium.sharedF1.toFixed(2)}</span>}
                      </div>
                    </div>
                  </div>
                  {res.consortium.crossBankRecovered.length > 0 && (
                    <div className="mono truncate text-[11px] text-[var(--mute)]">
                      Cross-bank recovered: {res.consortium.crossBankRecovered.slice(0, 4).join(", ")}
                      {res.consortium.crossBankRecovered.length > 4 ? ` +${res.consortium.crossBankRecovered.length - 4} more` : ""}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Interactive Flow Lens + Ring Inspector */}
        {res && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[290px_1fr_380px]">
            {/* Ring Selector */}
            <div className="panel flex max-h-[540px] flex-col overflow-hidden p-4">
              <div className="eyebrow mb-2">Detected Rings · {res.rings.length}</div>
              <div className="flex-1 space-y-2 overflow-y-auto pr-1">
                {res.rings.length === 0 && (
                  <div className="rounded-xl border border-dashed border-[var(--line-2)] p-4 text-[12px] text-[var(--mute)]">
                    No rings crossed the GDI threshold ({minGdi.toFixed(1)}). Try lowering Min GDI or raising Top Share.
                  </div>
                )}
                {res.rings.map((r) => {
                  const on = activeRing?.ringId === r.ringId;
                  return (
                    <button
                      key={r.ringId}
                      type="button"
                      onClick={() => {
                        setSelRing(r.ringId);
                        setSelAcct(r.hub);
                        setFocusSig((x) => x + 1);
                      }}
                      className={`w-full rounded-xl border p-3 text-left transition ${on ? "border-[var(--hot)]/60 bg-[var(--hot-soft)]" : "border-white/[0.08] bg-white/[0.025] hover:border-white/20"}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="mono text-[12px] text-[var(--hot)]">{r.ringId}</span>
                        <Conf c={r.confidence} />
                      </div>
                      <div className="mono mt-1 truncate text-[12px] text-[var(--bone)]">{short(r.hub, 26)}</div>
                      <div className="mono mt-1.5 flex justify-between text-[10.5px] text-[var(--mute)]">
                        <span>{r.size} accts · {r.flowThroughPct}% flow</span>
                        <span>{r.topScore.toFixed(2)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Flow Lens Canvas */}
            <div className="panel relative min-h-[440px] overflow-hidden !bg-[rgba(6,7,10,.65)] lg:min-h-[540px]">
              <div className="grid-bg pointer-events-none absolute inset-0" />
              <GraphCanvas
                nodes={res.graph.nodes}
                edges={res.graph.edges}
                selectedRing={activeRing?.ringId ?? null}
                selectedAccount={selAcct}
                onPick={(n) => {
                  if (!n) return;
                  if (n.r) setSelRing(n.r);
                  setSelAcct(n.id);
                  setFocusSig((x) => x + 1);
                }}
                focusSignal={focusSig}
                fitSignal={fitSig}
              />
              <div className="pointer-events-none absolute left-4 top-4 rounded-xl border border-white/[0.08] bg-[rgba(8,9,12,.7)] px-3.5 py-2 backdrop-blur">
                <div className="eyebrow !text-[9px]">External Ledger Flow Lens</div>
                <div className="mono text-[11px] text-[var(--bone)]">{res.txCount} edges · {res.rings.length} ring(s)</div>
              </div>
              <button
                type="button"
                onClick={() => setFitSig((x) => x + 1)}
                className="btn absolute right-4 top-4 !h-8"
              >
                Fit all rings
              </button>
            </div>

            {/* Ring Explanation & Counterfactual */}
            <div className="panel max-h-[540px] space-y-4 overflow-y-auto p-5">
              {activeRing ? (
                <>
                  <div>
                    <div className="eyebrow">Plain-English Forensic Brief</div>
                    <div className="display mt-1 text-[34px] leading-none text-ember">{activeRing.ringId}</div>
                    <p className="mt-2.5 rounded-xl border border-[var(--hot)]/30 bg-[var(--hot-soft)] p-3 text-[12.5px] leading-relaxed text-[var(--bone)]">
                      {activeRing.plainBrief}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {activeRing.accounts.slice(0, 18).map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setSelAcct(a.id)}
                        className={`mono rounded-md border px-2 py-1 text-[10.5px] transition ${activeAcct?.id === a.id ? "border-[var(--flow)] bg-[var(--flow-soft)] text-[var(--flow)]" : "border-white/10 text-[var(--mute)] hover:border-white/25"} ${a.kind === "peripheral" ? "border-dashed" : ""}`}
                      >
                        {a.id === activeRing.hub ? "◉ " : ""}{short(a.id, 15)}
                        {a.isTruth ? " ✓" : ""}
                      </button>
                    ))}
                  </div>

                  {activeAcct && "features" in activeAcct.explanation ? (
                    <>
                      <p className="text-[12.5px] leading-relaxed text-[var(--mute)]">{activeAcct.explanation.narrative}</p>
                      <div>
                        <div className="eyebrow mb-2">Feature contributions to Mahalanobis d²</div>
                        <Waterfall rows={activeAcct.explanation.features.slice(0, 6).map((f) => ({ label: f.label, value: f.contribution, raw: f.raw }))} />
                      </div>
                      <div className="rounded-xl border border-[var(--line-2)] bg-white/[0.03] p-3">
                        <div className="eyebrow !text-[var(--flow)] mb-1">Counterfactual</div>
                        <div className="text-[12px] leading-relaxed text-[var(--bone)]/90">{activeAcct.explanation.counterfactual.sentence}</div>
                      </div>
                    </>
                  ) : activeAcct ? (
                    <div className="rounded-xl border border-dashed border-[var(--line-2)] p-3 text-[12px] text-[var(--mute)]">
                      <div className="eyebrow !text-[var(--warn)] mb-1">Peripheral · Association Only</div>
                      {activeAcct.explanation.narrative}
                    </div>
                  ) : null}

                  {activeRing.txs.length > 0 && (
                    <div>
                      <div className="eyebrow mb-2">Sample ring transfers</div>
                      <div className="mono max-h-36 space-y-1 overflow-y-auto text-[10.5px]">
                        {activeRing.txs.slice(0, 20).map((tx, idx) => (
                          <div key={idx} className="flex justify-between gap-2 text-[var(--mute)]">
                            <span className="text-[var(--dim)]">{fmtClock(tx.t)}</span>
                            <span className="truncate">{short(tx.s, 11)} → {short(tx.r, 11)}</span>
                            <span className="text-[var(--bone)]">{tx.amt >= 100 ? inr(tx.amt) : tx.amt.toFixed(2)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="text-[12.5px] text-[var(--mute)]">Select a dataset or upload a CSV to inspect detected rings.</div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
