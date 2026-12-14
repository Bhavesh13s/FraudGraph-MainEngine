// Run: npx tsx --test tests/*.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { analyzeExternalLedger, detectSchema, parseCsv, parseLedgerCsv } from "../src/engine/adapters";

const ds = (name: string) => readFileSync(path.join(process.cwd(), "evaluation", "datasets", name), "utf8");

test("RFC-4180 CSV parser handles quoted fields and CRLF", () => {
  const { headers, rows } = parseCsv('a,"b,c",d\r\n"x""1",100,2026-01-01T00:00:00Z\r\n');
  assert.deepEqual(headers, ["a", "b,c", "d"]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0][0], 'x"1');
});

test("schema auto-detection identifies IBM AML, PaySim, Ethereum Phishing, and generic UPI", () => {
  assert.equal(detectSchema(["Timestamp", "From Bank", "Account", "To Bank", "Account.1", "Amount Paid", "Is Laundering"]).format, "ibm_aml");
  assert.equal(detectSchema(["step", "type", "amount", "nameOrig", "nameDest", "isFraud"]).format, "paysim");
  assert.equal(detectSchema(["from_address", "to_address", "timestamp", "value", "is_phishing"]).format, "eth_phishing");
  assert.equal(detectSchema(["timestamp", "sender", "receiver", "amount"]).format, "generic");
});

test("PaySim adapter excludes M* merchants and catches TRANSFER->CASH_OUT mule ring", () => {
  const res = analyzeExternalLedger(ds("paysim-sample.csv"));
  assert.equal(res.format, "paysim");
  assert.ok(res.merchantCount >= 15, "merchants should be excluded from scoring");
  assert.ok(res.evaluation && res.evaluation.hubRecall === 1, "should catch the PaySim fraud hub");
  assert.ok(res.evaluation.f1 >= 0.85, `expected high F1, got ${res.evaluation.f1}`);
});

test("Ethereum Phishing adapter detects phishing collector hub and victims", () => {
  const res = analyzeExternalLedger(ds("eth-phishing-sample.csv"));
  assert.equal(res.format, "eth_phishing");
  assert.ok(res.evaluation && res.evaluation.hubRecall === 1);
  assert.ok(res.evaluation.f1 >= 0.85, `expected high F1, got ${res.evaluation.f1}`);
});

test("UPI structuring adapter detects sub-10k structuring ring", () => {
  const res = analyzeExternalLedger(ds("upi-structuring-sample.csv"));
  assert.equal(res.format, "generic");
  assert.ok(res.evaluation && res.evaluation.hubRecall === 1);
  assert.ok(res.evaluation.f1 >= 0.8, `expected high F1, got ${res.evaluation.f1}`);
});

test("IBM AML adapter detects laundering ring and measures cross-bank consortium recovery", () => {
  const res = analyzeExternalLedger(ds("ibm-aml-sample.csv"));
  assert.equal(res.format, "ibm_aml");
  assert.ok(res.hasBanks);
  assert.ok(res.evaluation && res.evaluation.precision >= 0.8);
  assert.ok(res.consortium && res.consortium.sharedFlagged > res.consortium.isolatedFlagged, "HMAC relay should recover cross-bank mules");
});

test("parseLedgerCsv supports explicit custom column mapping overrides", () => {
  const csv = "payer_id,payee_id,inr,when\nA,B,500,1760000000\nB,C,450,1760000020\n";
  const parsed = parseLedgerCsv(csv, { sender: "payer_id", receiver: "payee_id", amount: "inr", timestamp: "when" });
  assert.equal(parsed.txs.length, 2);
  assert.equal(parsed.txs[0].s, "A");
  assert.equal(parsed.txs[0].amt, 500);
});
