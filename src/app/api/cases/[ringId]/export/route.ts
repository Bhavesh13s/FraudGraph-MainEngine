import { guard, HttpError, requireAuth } from "@/lib/auth";
import { renderCase, renderCaseJson } from "@/lib/caseFile";

export const dynamic = "force-dynamic";

// format=html (default), format=pdf (print-first), or format=json (structured STR attachment).
export async function GET(req: Request, ctx: { params: Promise<{ ringId: string }> }) {
  return guard(async () => {
    const s = await requireAuth(req);
    const u = new URL(req.url);
    const ringId = (await ctx.params).ringId;
    const fmt = u.searchParams.get("format");
    if (fmt === "json") {
      const data = await renderCaseJson(ringId, s.username);
      if (!data) throw new HttpError(404, "not_found", "Ring not found");
      return new Response(JSON.stringify(data, null, 2), {
        headers: {
          "content-type": "application/json; charset=utf-8",
          "content-disposition": `attachment; filename="case-${ringId}-str.json"`,
          "cache-control": "no-store",
        },
      });
    }
    const html = await renderCase(ringId, s.username, fmt === "pdf");
    if (!html) throw new HttpError(404, "not_found", "Ring not found");
    return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
  });
}
