// Universal ledger & real/benchmark dataset adapter for FraudGraph.
// Maps IBM AML (HI-Small/LI-Small), PaySim, Ethereum Phishing (XBlock), RBIH NFPC, and generic CSV ledgers
// into FraudGraph's Tx records, then runs the exact production detector (computeWindows + selectFrom + explain).
import { createHmac } from "node:crypto";
import type { Kind, Tx } from "./core";
import { DEFAULT_KNOBS, explain, mergeKnobs, type DetectCtx, type Explanation, type Knobs } from "./detect";
import { computeWindows, expandId, selectFrom, TxLog } from "./pipeline";
import type { GEdge, GNode } from "./live";

export type DatasetFormat = "ibm_aml" | "paysim" | "eth_phishing" | "generic";

export interface ColumnMapping {
  sender: string;
  receiver: string;
  amount: string;
  timestamp: string;
  senderBank?: string;
  receiverBank?: string;
  txType?: string;
  label?: string;
}

export interface ParsedLedger {
  format: DatasetFormat;
  headers: string[];
  mapping: ColumnMapping;
  rowCount: number;
  txs: Tx[];
  kinds: Map<string, Kind>;
  banks: Map<string, string>;
  truthAccounts: Set<string>;
  truthTxs: number;
  hasLabels: boolean;
  hasBanks: boolean;
  timeUnitNote: string;
}

export interface DetectedRingSummary {
  ringId: string;
  hub: string;
  size: number;
  risk: number;
  hubConc: number;
  topScore: number;
  confidence: "high" | "medium" | "low";
  inflowTotal: number;
  outflowTotal: number;
  flowThroughPct: number;
  plainBrief: string;
  accounts: {
    id: string;
    kind: "primary" | "peripheral";
    role: "hub" | "fan_in" | "fan_out" | "other";
    score: number;
    gdi: number | null;
    confidence: "high" | "medium" | "low";
    isTruth: boolean;
    explanation: Explanation | { peripheral: true; leg: string; hubId: string; narrative: string; counterfactual: { sentence: string } };
  }[];
  txs: { t: number; s: string; r: string; amt: number }[];
}

export interface LedgerAnalysisResult {
  format: DatasetFormat;
  headers: string[];
  mapping: ColumnMapping;
  rowCount: number;
  txCount: number;
  accountCount: number;
  merchantCount: number;
  spanMinutes: number;
  cyclesRun: number;
  runtimeMs: number;
  hasLabels: boolean;
  hasBanks: boolean;
  timeUnitNote: string;
  rings: DetectedRingSummary[];
  graph: { nodes: GNode[]; edges: GEdge[] };
  evaluation: {
    truthAccounts: number;
    flaggedAccounts: number;
    flaggedPrimary: number;
    tp: number;
    fp: number;
    fn: number;
    precision: number;
    recall: number;
    f1: number;
    hubRecall: number;
  } | null;
  consortium: {
    bankNames: [string, string];
    hashesPublished: number;
    isolatedFlagged: number;
    sharedFlagged: number;
    isolatedF1: number | null;
    sharedF1: number | null;
    crossBankRecovered: string[];
  } | null;
}

// ---------------- RFC-4180 CSV parser ----------------
export function parseCsv(text: string, maxRows = 50_000): { headers: string[]; rows: string[][] } {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const s = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = "";
      if (rows.length > maxRows) break;
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  if (!rows.length) return { headers: [], rows: [] };
  const headers = rows[0];
  return { headers, rows: rows.slice(1) };
}

// ---------------- Schema auto-detection ----------------
const norm = (h: string) => h.trim().toLowerCase().replace(/[\s-]+/g, "_");

export function detectSchema(headers: string[]): { format: DatasetFormat; mapping: ColumnMapping } {
  const byNorm = new Map<string, string>();
  headers.forEach((h) => {
    const n = norm(h);
    if (!byNorm.has(n)) byNorm.set(n, h);
  });
  const has = (...keys: string[]) => keys.every((k) => byNorm.has(k));
  const pick = (...keys: string[]) => keys.map((k) => byNorm.get(k)).find(Boolean);

  // 1. IBM AML (HI-Small / LI-Small): Timestamp, From Bank, Account, To Bank, Account.1, Amount Paid, Is Laundering
  if (has("timestamp", "from_bank", "account", "to_bank", "account.1")) {
    return {
      format: "ibm_aml",
      mapping: {
        sender: byNorm.get("account")!,
        receiver: byNorm.get("account.1")!,
        amount: pick("amount_paid", "amount_received", "amount") ?? headers[5] ?? headers[0],
        timestamp: byNorm.get("timestamp")!,
        senderBank: byNorm.get("from_bank"),
        receiverBank: byNorm.get("to_bank"),
        txType: byNorm.get("payment_format"),
        label: pick("is_laundering", "label"),
      },
    };
  }

  // 2. PaySim: step, type, amount, nameOrig, nameDest, isFraud
  if (has("step", "nameorig", "namedest", "amount")) {
    return {
      format: "paysim",
      mapping: {
        sender: byNorm.get("nameorig")!,
        receiver: byNorm.get("namedest")!,
        amount: byNorm.get("amount")!,
        timestamp: byNorm.get("step")!,
        txType: byNorm.get("type"),
        label: pick("isfraud", "isflaggedfraud", "label"),
      },
    };
  }

  // 3. Ethereum Phishing (XBlock / Etherscan): from_address, to_address, timestamp, value
  if (has("from_address", "to_address") || (has("from", "to", "value") && (byNorm.has("timestamp") || byNorm.has("time_stamp")))) {
    return {
      format: "eth_phishing",
      mapping: {
        sender: pick("from_address", "from")!,
        receiver: pick("to_address", "to")!,
        amount: pick("value", "amount", "eth_value") ?? headers[3] ?? headers[0],
        timestamp: pick("timestamp", "time_stamp", "block_timestamp", "time") ?? headers[2] ?? headers[0],
        label: pick("is_phishing", "is_scam", "is_fraud", "label", "illicit"),
      },
    };
  }

  // 4. Generic / UPI / RBIH NFPC CSV
  const sender = pick("sender", "from_account", "src", "source", "from", "payer", "orig", "account_from", "sender_vpa") ?? headers[0] ?? "sender";
  const receiver = pick("receiver", "to_account", "dst", "dest", "target", "to", "payee", "beneficiary", "account_to", "receiver_vpa") ?? headers[1] ?? "receiver";
  const amount = pick("amount", "amt", "value", "tx_amount", "amount_inr", "amount_paid") ?? headers[2] ?? "amount";
  const timestamp = pick("timestamp", "ts", "time", "datetime", "date", "created_at", "step") ?? headers[3] ?? "timestamp";

  return {
    format: "generic",
    mapping: {
      sender,
      receiver,
      amount,
      timestamp,
      senderBank: pick("sender_bank", "from_bank", "src_bank", "bank_from"),
      receiverBank: pick("receiver_bank", "to_bank", "dst_bank", "bank_to"),
      txType: pick("type", "tx_type", "channel", "payment_format"),
      label: pick("is_fraud", "isfraud", "is_laundering", "is_mule", "label", "fraud", "target"),
    },
  };
}

function parseTimestamp(raw: string, format: DatasetFormat): { t: number; unit: "step_hour" | "epoch" | "iso" } {
  const num = Number(raw);
  if (Number.isFinite(num) && raw.trim() !== "") {
    if (format === "paysim" || num < 100_000) {
      // PaySim `step` is hours; scale to synthetic epoch seconds starting 2026-01-01
      return { t: 1_767_225_600 + num * 3600, unit: "step_hour" };
    }
    // Distinguish milliseconds vs seconds
    return { t: num > 1e12 ? num / 1000 : num, unit: "epoch" };
  }
  const ms = Date.parse(raw);
  if (Number.isFinite(ms)) return { t: ms / 1000, unit: "iso" };
  return { t: NaN, unit: "iso" };
}

const isPositiveLabel = (v: string | undefined): boolean => {
  if (!v) return false;
  const s = v.trim().toLowerCase();
  return s === "1" || s === "true" || s === "yes" || s === "fraud" || s === "mule" || s === "illicit" || s === "laundering";
};

export function parseLedgerCsv(csvText: string, override?: Partial<ColumnMapping>): ParsedLedger {
  const { headers, rows } = parseCsv(csvText);
  if (!headers.length || !rows.length) {
    throw new Error("CSV appears empty or missing header/data rows.");
  }
  const detected = detectSchema(headers);
  const mapping: ColumnMapping = { ...detected.mapping, ...override };
  const idx = (col?: string) => (col ? headers.indexOf(col) : -1);

  const iS = idx(mapping.sender);
  const iR = idx(mapping.receiver);
  const iAmt = idx(mapping.amount);
  const iTs = idx(mapping.timestamp);
  if (iS < 0 || iR < 0 || iAmt < 0 || iTs < 0) {
    throw new Error(`Required columns not found. Mapped sender=${mapping.sender}, receiver=${mapping.receiver}, amount=${mapping.amount}, timestamp=${mapping.timestamp}`);
  }
  const iSb = idx(mapping.senderBank);
  const iRb = idx(mapping.receiverBank);
  const iType = idx(mapping.txType);
  const iLbl = idx(mapping.label);
  const iSkind = headers.findIndex((h) => norm(h) === "sender_kind");
  const iRkind = headers.findIndex((h) => norm(h) === "receiver_kind");

  const kinds = new Map<string, Kind>();
  const banks = new Map<string, string>();
  const truthAccounts = new Set<string>();
  const rawTxs: { s: string; r: string; amt: number; t: number; lbl: boolean }[] = [];
  let truthTxs = 0;
  let sawStep = false;

  for (const r of rows) {
    const rawS = r[iS]?.trim();
    const rawR = r[iR]?.trim();
    const amt = Number(String(r[iAmt] ?? "").replace(/[₹$,\s]/g, ""));
    const parsedTs = parseTimestamp(r[iTs] ?? "", detected.format);
    if (!rawS || !rawR || rawS === rawR || !Number.isFinite(amt) || amt <= 0 || !Number.isFinite(parsedTs.t)) continue;
    if (parsedTs.unit === "step_hour") sawStep = true;

    // Prefix bank ID on IBM AML if account IDs can collide across banks
    const sb = iSb >= 0 ? r[iSb]?.trim() : undefined;
    const rb = iRb >= 0 ? r[iRb]?.trim() : undefined;
    const s = detected.format === "ibm_aml" && sb ? `${sb}:${rawS}` : rawS;
    const rec = detected.format === "ibm_aml" && rb ? `${rb}:${rawR}` : rawR;

    if (sb && !banks.has(s)) banks.set(s, sb);
    if (rb && !banks.has(rec)) banks.set(rec, rb);

    if (iSkind >= 0 && r[iSkind]) {
      const k = r[iSkind].toLowerCase();
      if (k === "merchant" || k === "other" || k === "user") kinds.set(s, k);
    }
    if (iRkind >= 0 && r[iRkind]) {
      const k = r[iRkind].toLowerCase();
      if (k === "merchant" || k === "other" || k === "user") kinds.set(rec, k);
    }
    if (detected.format === "paysim") {
      if (rec.startsWith("M")) kinds.set(rec, "merchant");
      if (s.startsWith("M")) kinds.set(s, "merchant");
    }
    if (iType >= 0 && r[iType]) {
      const tp = r[iType].trim().toUpperCase();
      if (tp === "PAYMENT" && !kinds.has(rec) && detected.format === "paysim") kinds.set(rec, "merchant");
    }

    const lbl = iLbl >= 0 ? isPositiveLabel(r[iLbl]) : false;
    if (lbl) {
      truthTxs++;
      truthAccounts.add(s);
      truthAccounts.add(rec);
    }
    rawTxs.push({ s, r: rec, amt, t: parsedTs.t, lbl });
  }

  if (!rawTxs.length) {
    throw new Error("No valid transactions could be parsed from the CSV.");
  }

  rawTxs.sort((a, b) => a.t - b.t);
  const lastSeen = new Map<string, number>();
  const txs: Tx[] = rawTxs.map((x, idxTx) => {
    const sPrev = lastSeen.get(x.s) ?? x.t;
    const rPrev = lastSeen.get(x.r) ?? x.t;
    lastSeen.set(x.s, x.t);
    lastSeen.set(x.r, x.t);
    return {
      id: idxTx + 1,
      s: x.s,
      r: x.r,
      amt: x.amt,
      t: x.t,
      sPrev,
      rPrev,
      ...(x.lbl ? { attackId: 1, attackType: detected.format } : {}),
    };
  });

  // For PaySim / slow-cadence step data where 1 step = 1 hour, compress timeline or note it cleanly
  const timeUnitNote =
    detected.format === "paysim" || sawStep
      ? "Hourly step timestamps mapped to rolling windows; window scale adapted automatically when spans exceed 2 hours."
      : "Chronological event timestamps analyzed across FraudGraph's 15m / 60m rolling windows.";

  return {
    format: detected.format,
    headers,
    mapping,
    rowCount: rows.length,
    txs,
    kinds,
    banks,
    truthAccounts,
    truthTxs,
    hasLabels: iLbl >= 0 && truthAccounts.size > 0,
    hasBanks: banks.size > 0,
    timeUnitNote,
  };
}

const inr = (x: number) => (x >= 1000 ? `₹${Math.round(x).toLocaleString("en-IN")}` : x.toFixed(2));

// ---------------- Run FraudGraph detector on parsed ledger ----------------
export function analyzeExternalLedger(
  csvText: string,
  opts?: { mapping?: Partial<ColumnMapping>; topSharePct?: number; minGdi?: number },
): LedgerAnalysisResult {
  const t0 = performance.now();
  const parsed = parseLedgerCsv(csvText, opts?.mapping);
  const firstSeen = new Map<string, number>();
  for (const tx of parsed.txs) {
    if (!firstSeen.has(tx.s)) firstSeen.set(tx.s, tx.t);
    if (!firstSeen.has(tx.r)) firstSeen.set(tx.r, tx.t);
  }
  const ctx: DetectCtx = {
    firstSeen: (id) => firstSeen.get(id) ?? parsed.txs[0].t,
    kind: (id) => parsed.kinds.get(id) ?? "user",
  };

  const tStart = parsed.txs[0].t;
  const tEnd = parsed.txs[parsed.txs.length - 1].t;
  const spanSec = Math.max(60, tEnd - tStart);
  const spanMinutes = spanSec / 60;

  // Adapt window scales cleanly if external ledger spans days/hours (e.g., PaySim hourly steps or multi-day IBM AML)
  const windowsMin =
    spanMinutes > 360
      ? [Math.round(spanMinutes * 0.25), Math.round(spanMinutes)]
      : spanMinutes > 90
        ? [30, Math.min(180, Math.round(spanMinutes))]
        : DEFAULT_KNOBS.windows_min;

  const knobs: Knobs = mergeKnobs(DEFAULT_KNOBS, {
    windows_min: windowsMin,
    fusion: {
      top_share: opts?.topSharePct !== undefined ? opts.topSharePct / 100 : DEFAULT_KNOBS.fusion.top_share,
      min_gdi: opts?.minGdi !== undefined ? opts.minGdi : 2.8,
    },
  });

  const log = new TxLog();
  log.push(parsed.txs);

  const nCycles = spanSec <= 300 ? 1 : 6;
  const ringMap = new Map<
    string,
    {
      ringId: string;
      hub: string;
      members: Set<string>;
      risk: number;
      hubConc: number;
      primary: Map<string, { score: number; gdi: number; confidence: "high" | "medium" | "low"; explanation: Explanation }>;
      peripheral: Map<string, { score: number; leg: string; hubId: string; narrative: string; counterfactual: { sentence: string } }>;
    }
  >();
  const acctToRing = new Map<string, string>();
  let ringSeq = 0;

  for (let c = 1; c <= nCycles; c++) {
    const frac = nCycles === 1 ? 1 : 0.55 + (0.45 * (c - 1)) / (nCycles - 1);
    const evalT = tStart + spanSec * frac;
    const wins = computeWindows(log, evalT, ctx, knobs, false);
    const det = selectFrom(wins, knobs);

    for (const h of det.primary) {
      const wd = det.windows.scales[h.scaleIdx].wd;
      const sr = det.scores[h.scaleIdx]!;
      const ex = explain(wd, sr, h.pos, knobs);
      const node = sr.rows[h.pos];
      const ci = wd.communities.get(wd.comm[node]);
      const memberIds = ci ? ci.members.map((m) => wd.ids[m]) : [h.id];
      const hubId = ci ? wd.ids[ci.hub] : h.id;

      let rid = acctToRing.get(hubId);
      if (!rid) {
        for (const m of memberIds) {
          if (acctToRing.has(m)) {
            rid = acctToRing.get(m);
            break;
          }
        }
      }
      if (!rid) {
        rid = `EXT-${String(++ringSeq).padStart(4, "0")}`;
        ringMap.set(rid, {
          ringId: rid,
          hub: hubId,
          members: new Set(),
          risk: ci?.risk ?? 0,
          hubConc: ci?.hubConc ?? 0,
          primary: new Map(),
          peripheral: new Map(),
        });
      }
      const ring = ringMap.get(rid)!;
      for (const m of memberIds.flatMap((x) => expandId(x, det.windows.groups))) {
        ring.members.add(m);
        acctToRing.set(m, rid);
      }
      ring.risk = Math.max(ring.risk, ci?.risk ?? 0);
      ring.hubConc = Math.max(ring.hubConc, ci?.hubConc ?? 0);
      for (const acct of expandId(h.id, det.windows.groups)) {
        const prev = ring.primary.get(acct);
        if (!prev || ex.fused > prev.score) {
          ring.primary.set(acct, { score: ex.fused, gdi: ex.gdi, confidence: ex.confidence, explanation: ex });
        }
      }
    }

    for (const p of det.peripheral) {
      const rid = acctToRing.get(p.hubId);
      if (!rid) continue;
      const ring = ringMap.get(rid)!;
      ring.members.add(p.id);
      acctToRing.set(p.id, rid);
      if (!ring.primary.has(p.id) && !ring.peripheral.has(p.id)) {
        const base = ring.primary.get(p.hubId)?.score ?? 3;
        ring.peripheral.set(p.id, {
          score: base * knobs.cascade.score_factor,
          leg: p.leg,
          hubId: p.hubId,
          narrative: `${p.id} ${p.leg === "fan_in_sender" ? "only sent funds into" : "only received funds from"} flagged hub ${p.hubId}. Flagged by structural association.`,
          counterfactual: { sentence: `Would not be flagged if hub ${p.hubId} were not flagged.` },
        });
      }
    }
  }

  // Refine hub truth if labels are transaction-level (a hub in labeled attacks has >=2 labeled tx)
  const truthTxDegree = new Map<string, number>();
  for (const tx of parsed.txs) {
    if (tx.attackId) {
      truthTxDegree.set(tx.s, (truthTxDegree.get(tx.s) ?? 0) + 1);
      truthTxDegree.set(tx.r, (truthTxDegree.get(tx.r) ?? 0) + 1);
    }
  }
  const truthHubs = new Set([...truthTxDegree.entries()].filter(([, d]) => d >= 2).map(([k]) => k));
  const flaggedAll = new Set<string>();
  const flaggedPrimary = new Set<string>();

  const ringsOut: DetectedRingSummary[] = [];
  for (const ring of ringMap.values()) {
    const ringTxs = parsed.txs.filter((tx) => ring.members.has(tx.s) && ring.members.has(tx.r)).map((tx) => ({ t: tx.t, s: tx.s, r: tx.r, amt: tx.amt }));
    const inTxs = ringTxs.filter((tx) => tx.r === ring.hub);
    const outTxs = ringTxs.filter((tx) => tx.s === ring.hub);
    const inflowTotal = inTxs.reduce((a, b) => a + b.amt, 0);
    const outflowTotal = outTxs.reduce((a, b) => a + b.amt, 0);
    const flowThroughPct = inflowTotal > 0 ? Math.min(100, Math.round((outflowTotal / inflowTotal) * 100)) : 0;
    const sendersCount = new Set(inTxs.map((x) => x.s)).size;
    const recipCount = new Set(outTxs.map((x) => x.r)).size;

    const accounts: DetectedRingSummary["accounts"] = [];
    for (const [id, info] of ring.primary) {
      flaggedAll.add(id);
      flaggedPrimary.add(id);
      accounts.push({
        id,
        kind: "primary",
        role: id === ring.hub ? "hub" : inTxs.some((x) => x.s === id) ? "fan_in" : outTxs.some((x) => x.r === id) ? "fan_out" : "other",
        score: info.score,
        gdi: info.gdi,
        confidence: info.confidence,
        isTruth: parsed.truthAccounts.has(id),
        explanation: info.explanation,
      });
    }
    for (const [id, info] of ring.peripheral) {
      flaggedAll.add(id);
      accounts.push({
        id,
        kind: "peripheral",
        role: info.leg === "fan_in_sender" ? "fan_in" : "fan_out",
        score: info.score,
        gdi: null,
        confidence: "low",
        isTruth: parsed.truthAccounts.has(id),
        explanation: { peripheral: true, leg: info.leg, hubId: info.hubId, narrative: info.narrative, counterfactual: info.counterfactual },
      });
    }
    accounts.sort((a, b) => b.score - a.score);
    const topScore = accounts[0]?.score ?? 0;
    const topConf = accounts[0]?.confidence ?? "low";
    const spanR = ringTxs.length ? Math.max(0.1, (ringTxs[ringTxs.length - 1].t - ringTxs[0].t) / 60) : 0;
    const plainBrief =
      sendersCount > 0 || recipCount > 0
        ? `${sendersCount} sender(s) sent ${inr(inflowTotal)} into hub ${ring.hub}, and ${flowThroughPct}% (${inr(outflowTotal)}) flowed out to ${recipCount} recipient(s) over ${spanR.toFixed(1)} min.`
        : `Account ${ring.hub} flagged with anomalous peer-group velocity and structural concentration (${ring.members.size} linked accounts).`;

    ringsOut.push({
      ringId: ring.ringId,
      hub: ring.hub,
      size: ring.members.size,
      risk: ring.risk,
      hubConc: ring.hubConc,
      topScore,
      confidence: topConf,
      inflowTotal,
      outflowTotal,
      flowThroughPct,
      plainBrief,
      accounts,
      txs: ringTxs.slice(0, 350),
    });
  }
  ringsOut.sort((a, b) => b.topScore - a.topScore);

  // Build Flow Lens graph payload for GraphCanvas
  const nodeMap = new Map<string, GNode>();
  const ringNodesSet = new Set<string>();
  for (const r of ringsOut) {
    for (const m of r.accounts) {
      ringNodesSet.add(m.id);
      nodeMap.set(m.id, {
        id: m.id,
        k: parsed.kinds.get(m.id) ?? "user",
        g: m.gdi !== null ? Math.round(m.gdi * 100) / 100 : null,
        f: Math.round(m.score * 100) / 100,
        c: m.confidence,
        r: r.ringId,
        s: m.kind === "primary" ? "primary" : "peripheral",
        a: null,
        st: null,
        in: parsed.txs.filter((x) => x.r === m.id).length,
        out: parsed.txs.filter((x) => x.s === m.id).length,
        role: m.role,
        age: Math.round((tEnd - (firstSeen.get(m.id) ?? tEnd)) / 86400),
      });
    }
  }
  let dust = 0;
  for (const id of firstSeen.keys()) {
    if (!nodeMap.has(id) && dust < 60) {
      dust++;
      nodeMap.set(id, {
        id,
        k: parsed.kinds.get(id) ?? "user",
        g: null,
        f: null,
        c: null,
        r: null,
        s: "dust",
        a: null,
        st: null,
        in: 0,
        out: 0,
        role: "other",
        age: 0,
      });
    }
  }
  const edgeMap = new Map<string, GEdge>();
  for (const tx of parsed.txs) {
    if (!nodeMap.has(tx.s) || !nodeMap.has(tx.r)) continue;
    const k = `${tx.s}>${tx.r}`;
    const e = edgeMap.get(k);
    if (e) {
      e.n++;
      e.amt += tx.amt;
      e.t1 = tx.t;
    } else edgeMap.set(k, { s: tx.s, r: tx.r, n: 1, amt: tx.amt, t0: tx.t, t1: tx.t });
  }

  // Evaluation against labels when present
  let evaluation: LedgerAnalysisResult["evaluation"] = null;
  if (parsed.hasLabels) {
    let tp = 0;
    for (const id of flaggedAll) if (parsed.truthAccounts.has(id)) tp++;
    const fp = flaggedAll.size - tp;
    const fn = parsed.truthAccounts.size - tp;
    const precision = flaggedAll.size > 0 ? tp / flaggedAll.size : 0;
    const recall = parsed.truthAccounts.size > 0 ? tp / parsed.truthAccounts.size : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    const hitHubs = [...truthHubs].filter((h) => flaggedAll.has(h)).length;
    const hubRecall = truthHubs.size > 0 ? hitHubs / truthHubs.size : recall;
    evaluation = {
      truthAccounts: parsed.truthAccounts.size,
      flaggedAccounts: flaggedAll.size,
      flaggedPrimary: flaggedPrimary.size,
      tp,
      fp,
      fn,
      precision,
      recall,
      f1,
      hubRecall,
    };
  }

  // Two-bank consortium simulation on external data
  const bankNamesList = [...new Set(parsed.banks.values())];
  const b0 = bankNamesList[0] ?? "Bank-A";
  const b1 = bankNamesList[1] ?? "Bank-B";
  const bankOf = (id: string): 0 | 1 => {
    const b = parsed.banks.get(id);
    if (b) return b === b0 ? 0 : 1;
    let h = 2166136261;
    for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
    return (h >>> 0) % 2 === 0 ? 0 : 1;
  };
  const hmac = (id: string) => createHmac("sha256", "external-consortium-demo").update(id).digest("hex").slice(0, 16);
  const bLogs = [new TxLog(), new TxLog()];
  for (const tx of parsed.txs) {
    const ba = bankOf(tx.s);
    const bb = bankOf(tx.r);
    bLogs[ba].push([tx]);
    if (bb !== ba) bLogs[bb].push([tx]);
  }
  const isoSet = new Set<string>();
  const sharedSet = new Set<string>();
  const published: [Set<string>, Set<string>] = [new Set(), new Set()];
  for (let b = 0; b < 2; b++) {
    const ctxB: DetectCtx = {
      firstSeen: ctx.firstSeen,
      kind: (id) => (bankOf(id) === b ? ctx.kind(id) : "merchant"),
    };
    const detB = selectFrom(computeWindows(bLogs[b], tEnd, ctxB, knobs, false), knobs);
    for (const h of detB.primary) {
      for (const id of expandId(h.id, detB.windows.groups)) {
        isoSet.add(id);
        sharedSet.add(id);
        const wd = detB.windows.scales[h.scaleIdx].wd;
        const x = wd.X[wd.index.get(h.id)!];
        if (x && x[0] >= 2 && x[1] >= 2) published[b].add(hmac(id));
      }
    }
    for (const p of detB.peripheral) {
      isoSet.add(p.id);
      sharedSet.add(p.id);
    }
  }
  const crossBankRecovered: string[] = [];
  for (let b = 0; b < 2; b++) {
    const other = published[1 - b];
    if (!other.size) continue;
    const perAcct = new Map<string, { n: number; cps: Set<string> }>();
    for (const tx of parsed.txs) {
      for (const [me, cp] of [
        [tx.s, tx.r],
        [tx.r, tx.s],
      ] as const) {
        if (bankOf(me) !== b || bankOf(cp) === b || ctx.kind(me) === "merchant") continue;
        const cur = perAcct.get(me) ?? { n: 0, cps: new Set<string>() };
        cur.n++;
        if (other.has(hmac(cp))) cur.cps.add(cp);
        perAcct.set(me, cur);
      }
    }
    for (const [me, e] of perAcct) {
      if (e.cps.size >= 1 && (e.n <= 3 || e.cps.size >= 2)) {
        if (!sharedSet.has(me)) crossBankRecovered.push(me);
        sharedSet.add(me);
      }
    }
  }
  const f1For = (pred: Set<string>): number | null => {
    if (!parsed.hasLabels) return null;
    let tp = 0;
    for (const id of pred) if (parsed.truthAccounts.has(id)) tp++;
    const p = pred.size ? tp / pred.size : 0;
    const r = parsed.truthAccounts.size ? tp / parsed.truthAccounts.size : 0;
    return p + r > 0 ? (2 * p * r) / (p + r) : 0;
  };

  return {
    format: parsed.format,
    headers: parsed.headers,
    mapping: parsed.mapping,
    rowCount: parsed.rowCount,
    txCount: parsed.txs.length,
    accountCount: firstSeen.size,
    merchantCount: [...parsed.kinds.values()].filter((k) => k === "merchant").length,
    spanMinutes: Math.round(spanMinutes * 10) / 10,
    cyclesRun: nCycles,
    runtimeMs: Math.round((performance.now() - t0) * 10) / 10,
    hasLabels: parsed.hasLabels,
    hasBanks: parsed.hasBanks,
    timeUnitNote: parsed.timeUnitNote,
    rings: ringsOut,
    graph: { nodes: [...nodeMap.values()], edges: [...edgeMap.values()] },
    evaluation,
    consortium: {
      bankNames: [b0, b1],
      hashesPublished: published[0].size + published[1].size,
      isolatedFlagged: isoSet.size,
      sharedFlagged: sharedSet.size,
      isolatedF1: f1For(isoSet),
      sharedF1: f1For(sharedSet),
      crossBankRecovered: crossBankRecovered.slice(0, 20),
    },
  };
}
