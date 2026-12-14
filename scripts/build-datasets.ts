// Generates compact, schema-faithful benchmark CSV extracts in evaluation/datasets/
// matching IBM AML (HI-Small), PaySim, Ethereum Phishing (XBlock), and UPI Structuring schemas.
// Run: npx tsx scripts/build-datasets.ts
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Rng } from "../src/engine/core";

const outDir = path.join(process.cwd(), "evaluation", "datasets");
mkdirSync(outDir, { recursive: true });

function makeContacts(rng: Rng, ids: string[], kMin = 2, kMax = 4) {
  const m = new Map<string, string[]>();
  for (const id of ids) {
    const k = rng.int(kMin, kMax);
    const list: string[] = [];
    for (let i = 0; i < k; i++) {
      const c = rng.pick(ids);
      if (c !== id && !list.includes(c)) list.push(c);
    }
    m.set(id, list.length ? list : [ids[(ids.indexOf(id) + 1) % ids.length]]);
  }
  return m;
}

// 1. IBM AML (HI-Small_Trans.csv schema)
{
  const rng = new Rng(701);
  const lines = ["Timestamp,From Bank,Account,To Bank,Account.1,Amount Received,Receiving Currency,Amount Paid,Payment Currency,Payment Format,Is Laundering"];
  const t0 = Date.UTC(2026, 8, 1, 10, 0, 0) / 1000;
  const fmtTs = (s: number) => {
    const d = new Date(s * 1000);
    return `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${String(d.getUTCDate()).padStart(2, "0")} ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
  };
  const accts = Array.from({ length: 140 }, (_, i) => ({ bank: i % 2 === 0 ? "001" : "002", id: `800${1000 + i}` }));
  const contacts = makeContacts(rng, accts.map((a) => a.id), 2, 3);
  const byId = new Map(accts.map((a) => [a.id, a]));
  const txs: { t: number; sb: string; s: string; rb: string; r: string; amt: number; fmt: string; lbl: number }[] = [];

  for (let i = 0; i < 620; i++) {
    const a = rng.pick(accts);
    const bId = rng.pick(contacts.get(a.id)!);
    const b = byId.get(bId)!;
    txs.push({
      t: t0 + rng.range(0, 2700),
      sb: a.bank,
      s: a.id,
      rb: b.bank,
      r: b.id,
      amt: Math.round(rng.lognormal(Math.log(650), 0.9) * 100) / 100,
      fmt: rng.pick(["ACH", "Wire", "Cheque"]),
      lbl: 0,
    });
  }
  // Ring 1: Same-bank scatter-gather inside Bank 001
  const hub1 = { bank: "001", id: "8009901" };
  for (let i = 0; i < 10; i++) {
    txs.push({ t: t0 + 1850 + i * 12, sb: "001", s: `800810${i}`, rb: hub1.bank, r: hub1.id, amt: Math.round(rng.range(4300, 4850) * 100) / 100, fmt: "Wire", lbl: 1 });
  }
  for (let i = 0; i < 9; i++) {
    txs.push({ t: t0 + 2010 + i * 14, sb: hub1.bank, s: hub1.id, rb: "001", r: `800820${i}`, amt: Math.round(rng.range(4100, 4650) * 100) / 100, fmt: "ACH", lbl: 1 });
  }
  // Ring 2: Cross-bank bridge (senders in Bank 001 -> hub in Bank 002 -> cashout in Bank 002 & 001)
  const hub2 = { bank: "002", id: "8009902" };
  for (let i = 0; i < 9; i++) {
    txs.push({ t: t0 + 2150 + i * 14, sb: i < 6 ? "001" : "002", s: `800830${i}`, rb: hub2.bank, r: hub2.id, amt: Math.round(rng.range(3600, 4100) * 100) / 100, fmt: "Wire", lbl: 1 });
  }
  for (let i = 0; i < 8; i++) {
    txs.push({ t: t0 + 2310 + i * 15, sb: hub2.bank, s: hub2.id, rb: i < 5 ? "002" : "001", r: `800840${i}`, amt: Math.round(rng.range(3400, 3950) * 100) / 100, fmt: "Wire", lbl: 1 });
  }
  txs.sort((a, b) => a.t - b.t);
  for (const x of txs) lines.push(`${fmtTs(x.t)},${x.sb},${x.s},${x.rb},${x.r},${x.amt},US Dollar,${x.amt},US Dollar,${x.fmt},${x.lbl}`);
  writeFileSync(path.join(outDir, "ibm-aml-sample.csv"), lines.join("\n") + "\n");
}

// 2. PaySim schema
{
  const rng = new Rng(702);
  const lines = ["step,type,amount,nameOrig,oldbalanceOrg,newbalanceOrig,nameDest,oldbalanceDest,newbalanceDest,isFraud,isFlaggedFraud"];
  const custs = Array.from({ length: 140 }, (_, i) => `C1000${100 + i}`);
  const merchs = Array.from({ length: 20 }, (_, i) => `M9000${10 + i}`);
  const contacts = makeContacts(rng, custs, 2, 3);
  const favMerch = makeContacts(rng, custs, 1, 2);
  const rows: { step: number; type: string; amt: number; s: string; r: string; fraud: number }[] = [];

  for (let i = 0; i < 620; i++) {
    const step = rng.int(1, 3);
    const isPay = rng.chance(0.55);
    const s = rng.pick(custs);
    const r = isPay ? merchs[(custs.indexOf(s) + (favMerch.get(s)![0].charCodeAt(1) % 3)) % merchs.length] : rng.pick(contacts.get(s)!);
    rows.push({ step, type: isPay ? "PAYMENT" : rng.pick(["TRANSFER", "CASH_IN", "DEBIT"]), amt: Math.round(rng.lognormal(Math.log(1200), 0.9) * 100) / 100, s, r, fraud: 0 });
  }
  const hub = "C888001";
  for (let i = 0; i < 10; i++) rows.push({ step: 3, type: "TRANSFER", amt: Math.round(rng.range(45000, 49500)), s: `C77710${i}`, r: hub, fraud: 1 });
  for (let i = 0; i < 9; i++) rows.push({ step: 3, type: "CASH_OUT", amt: Math.round(rng.range(43000, 47500)), s: hub, r: `C77720${i}`, fraud: 1 });
  rows.sort((a, b) => a.step - b.step);
  for (const x of rows) {
    const ob = Math.round(x.amt * 2.1);
    const nb = Math.max(0, ob - x.amt);
    const od = x.r.startsWith("M") ? 0 : Math.round(rng.range(500, 5000));
    const nd = x.r.startsWith("M") ? 0 : od + x.amt;
    lines.push(`${x.step},${x.type},${x.amt},${x.s},${ob},${nb},${x.r},${od},${nd},${x.fraud},0`);
  }
  writeFileSync(path.join(outDir, "paysim-sample.csv"), lines.join("\n") + "\n");
}

// 3. Ethereum Phishing Transaction Network (XBlock schema)
{
  const rng = new Rng(703);
  const lines = ["from_address,to_address,timestamp,value,is_phishing"];
  const t0 = 1_710_000_000;
  const addr = (tag: string, i: number) => `0x${tag}${i.toString(16).padStart(8, "0")}`;
  const wallets = Array.from({ length: 130 }, (_, i) => addr("a1", i));
  const contacts = makeContacts(rng, wallets, 2, 3);
  const rows: { s: string; r: string; t: number; v: number; lbl: number }[] = [];

  for (let i = 0; i < 580; i++) {
    const s = rng.pick(wallets);
    const r = rng.pick(contacts.get(s)!);
    rows.push({ s, r, t: Math.round(t0 + rng.range(0, 2400)), v: Math.round(rng.lognormal(Math.log(0.45), 1.0) * 1000) / 1000, lbl: 0 });
  }
  const phishHub = "0xphish99990001";
  for (let i = 0; i < 10; i++) rows.push({ s: addr("victim", i), r: phishHub, t: Math.round(t0 + 1650 + i * 12), v: Math.round(rng.range(1.8, 2.4) * 1000) / 1000, lbl: 1 });
  for (let i = 0; i < 8; i++) rows.push({ s: phishHub, r: addr("mixer", i), t: Math.round(t0 + 1810 + i * 15), v: Math.round(rng.range(2.1, 2.7) * 1000) / 1000, lbl: 1 });
  rows.sort((a, b) => a.t - b.t);
  for (const x of rows) lines.push(`${x.s},${x.r},${x.t},${x.v},${x.lbl}`);
  writeFileSync(path.join(outDir, "eth-phishing-sample.csv"), lines.join("\n") + "\n");
}

// 4. UPI Structuring & Cross-Bank Mule sample
{
  const rng = new Rng(704);
  const lines = ["timestamp,sender,receiver,amount,sender_bank,receiver_bank,sender_kind,receiver_kind,is_fraud"];
  const t0 = 1_760_000_000;
  const users = Array.from({ length: 140 }, (_, i) => `user.${i}@${i % 2 === 0 ? "ybl" : "oksbi"}`);
  const shops = Array.from({ length: 18 }, (_, i) => `kirana.${i}@paytm`);
  const contacts = makeContacts(rng, users, 2, 3);
  const rows: { t: number; s: string; r: string; amt: number; sb: string; rb: string; sk: string; rk: string; lbl: number }[] = [];

  for (let i = 0; i < 620; i++) {
    const s = rng.pick(users);
    const toShop = rng.chance(0.5);
    const r = toShop ? shops[users.indexOf(s) % shops.length] : rng.pick(contacts.get(s)!);
    rows.push({
      t: Math.round(t0 + rng.range(0, 2600)),
      s,
      r,
      amt: Math.round(toShop ? rng.range(120, 1800) : rng.range(300, 5000)),
      sb: s.endsWith("@ybl") ? "YesBank-UPI" : "SBI-UPI",
      rb: r.endsWith("@paytm") ? "Paytm-UPI" : r.endsWith("@ybl") ? "YesBank-UPI" : "SBI-UPI",
      sk: "user",
      rk: toShop ? "merchant" : "user",
      lbl: 0,
    });
  }
  const muleHub = "mule.hub901@ybl";
  for (let i = 0; i < 12; i++) {
    rows.push({ t: t0 + 1850 + i * 10, s: `struct.in${i}@oksbi`, r: muleHub, amt: Math.round(rng.range(9100, 9850)), sb: "SBI-UPI", rb: "YesBank-UPI", sk: "user", rk: "user", lbl: 1 });
  }
  for (let i = 0; i < 10; i++) {
    rows.push({ t: t0 + 2030 + i * 11, s: muleHub, r: `cashout.out${i}@ybl`, amt: Math.round(rng.range(9200, 9900)), sb: "YesBank-UPI", rb: "YesBank-UPI", sk: "user", rk: "user", lbl: 1 });
  }
  rows.sort((a, b) => a.t - b.t);
  for (const x of rows) lines.push(`${x.t},${x.s},${x.r},${x.amt},${x.sb},${x.rb},${x.sk},${x.rk},${x.lbl}`);
  writeFileSync(path.join(outDir, "upi-structuring-sample.csv"), lines.join("\n") + "\n");
}

console.log("Generated 4 realistic sparse-contact sample datasets in", outDir);
