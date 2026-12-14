import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { analyzeExternalLedger, type ColumnMapping } from "@/engine/adapters";
import { guard, HttpError, json, requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

const SAMPLES = [
  {
    id: "ibm-aml",
    file: "ibm-aml-sample.csv",
    title: "IBM AML (HI-Small schema)",
    subtitle: "Multi-bank Wire/ACH transfers with scatter-gather & cross-bank laundering rings",
    sourceNote: "Schema-matched extract for IBM Transactions for Anti-Money Laundering (From Bank, Account, To Bank, Account.1, Is Laundering).",
  },
  {
    id: "paysim",
    file: "paysim-sample.csv",
    title: "PaySim Mobile Money",
    subtitle: "TRANSFER → CASH_OUT mule dispersal with automatic M* merchant allow-listing",
    sourceNote: "Schema-matched extract for PaySim (step, type, amount, nameOrig, nameDest, isFraud).",
  },
  {
    id: "eth-phishing",
    file: "eth-phishing-sample.csv",
    title: "Ethereum Phishing Graph (XBlock schema)",
    subtitle: "Collector-drain phishing hub routing victim inflows to mixer endpoints",
    sourceNote: "Schema-matched extract for XBlock Ethereum Phishing Transaction Network (from_address, to_address, timestamp, value, is_phishing).",
  },
  {
    id: "upi-structuring",
    file: "upi-structuring-sample.csv",
    title: "UPI Structuring & Cross-Bank Ring",
    subtitle: "Sub-₹10,000 split transfers crossing YesBank-UPI and SBI-UPI rails",
    sourceNote: "UPI-style payment ledger with sender/receiver bank rails and verified kirana merchants.",
  },
] as const;

export async function GET(req: Request) {
  return guard(async () => {
    await requireAuth(req);
    return json({
      v: 1,
      samples: SAMPLES.map((s) => ({
        id: s.id,
        title: s.title,
        subtitle: s.subtitle,
        sourceNote: s.sourceNote,
      })),
    });
  });
}

export async function POST(req: Request) {
  return guard(async () => {
    await requireAuth(req);
    const body = (await req.json().catch(() => null)) as {
      sampleId?: string;
      csv?: string;
      mapping?: Partial<ColumnMapping>;
      topSharePct?: number;
      minGdi?: number;
    } | null;
    if (!body) throw new HttpError(400, "bad_request", "JSON body required");

    let csvText = body.csv;
    let sampleMeta: (typeof SAMPLES)[number] | undefined;
    if (body.sampleId) {
      sampleMeta = SAMPLES.find((s) => s.id === body.sampleId);
      if (!sampleMeta) throw new HttpError(404, "not_found", "Unknown sample dataset");
      const p = path.join(/*turbopackIgnore: true*/ process.cwd(), "evaluation", "datasets", sampleMeta.file);
      if (!existsSync(p)) throw new HttpError(404, "not_found", "Sample dataset file missing on server");
      csvText = readFileSync(p, "utf8");
    }
    if (!csvText || typeof csvText !== "string") {
      throw new HttpError(400, "bad_request", "Provide either sampleId or csv text");
    }
    if (csvText.length > 6 * 1024 * 1024) {
      throw new HttpError(413, "too_large", "CSV exceeds 6 MB browser limit; use scripts/eval-external.ts for multi-million-row files");
    }
    try {
      const analysis = analyzeExternalLedger(csvText, {
        mapping: body.mapping,
        topSharePct: body.topSharePct,
        minGdi: body.minGdi,
      });
      return json({ v: 1, sample: sampleMeta ?? null, analysis });
    } catch (e) {
      throw new HttpError(400, "parse_error", e instanceof Error ? e.message : "Could not parse ledger CSV");
    }
  });
}
