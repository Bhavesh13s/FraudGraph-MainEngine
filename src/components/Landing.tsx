"use client";
import { motion, useScroll, useTransform } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { api, useStore, type User } from "@/lib/client";
import type { LandingStats } from "@/lib/landing";
import { Logo, Wordmark } from "./ui";

/* ───────────────────────── hero canvas: a living flow lens ───────────────────────── */
function HeroCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext("2d")!;
    let raf = 0, W = 0, H = 0;
    const mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const fit = () => {
      W = cv.clientWidth; H = cv.clientHeight;
      cv.width = W * dpr; cv.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    const onMove = (e: PointerEvent) => { mouse.tx = e.clientX / window.innerWidth; mouse.ty = e.clientY / window.innerHeight; };
    window.addEventListener("resize", fit);
    window.addEventListener("pointermove", onMove);

    const rnd = (s: number) => { const x = Math.sin(s * 127.1) * 43758.5453; return x - Math.floor(x); };
    const dust = Array.from({ length: 70 }, (_, i) => ({ x: rnd(i + 1), y: rnd(i + 91), r: 0.8 + rnd(i + 5) * 1.6, p: rnd(i + 33) * 6.28 }));
    const links = Array.from({ length: 52 }, (_, i) => [Math.floor(rnd(i + 200) * 70), Math.floor(rnd(i + 300) * 70)] as const);

    const lens = (cx: number, cy: number, sc: number, n: number, m: number, t: number, seed: number, alpha: number, label?: string) => {
      const sw = 210 * sc, sh = 20 * sc;
      const L = Array.from({ length: n }, (_, i) => [cx - sw - rnd(seed + i) * 40 * sc, cy + (i - (n - 1) / 2) * sh * 1.55] as const);
      const Rr = Array.from({ length: m }, (_, i) => [cx + sw + rnd(seed + i + 40) * 40 * sc, cy + (i - (m - 1) / 2) * sh * 1.9] as const);
      ctx.globalAlpha = alpha;
      // hull
      const grd = ctx.createRadialGradient(cx, cy, 0, cx, cy, sw * 1.5);
      grd.addColorStop(0, "rgba(255,77,46,.16)"); grd.addColorStop(1, "rgba(255,77,46,0)");
      ctx.fillStyle = grd; ctx.beginPath(); ctx.ellipse(cx, cy, sw * 1.35, sh * Math.max(n, m) * 0.95, 0, 0, 7); ctx.fill();
      const flow = (a: readonly [number, number], b: readonly [number, number], col: string, k: number, bend: number) => {
        const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 + bend;
        ctx.strokeStyle = col + "26"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(mx, my, b[0], b[1]); ctx.stroke();
        for (let j = 0; j < 2; j++) {
          const p = (t * 0.22 + k * 0.173 + j * 0.5) % 1;
          const x = (1 - p) ** 2 * a[0] + 2 * (1 - p) * p * mx + p * p * b[0];
          const y = (1 - p) ** 2 * a[1] + 2 * (1 - p) * p * my + p * p * b[1];
          const tail = ctx.createRadialGradient(x, y, 0, x, y, 9 * sc + 3);
          tail.addColorStop(0, col + "ee"); tail.addColorStop(1, col + "00");
          ctx.fillStyle = tail; ctx.beginPath(); ctx.arc(x, y, 9 * sc + 3, 0, 7); ctx.fill();
        }
      };
      L.forEach((p, i) => flow(p, [cx, cy], "#4ff0c2", i + seed, (p[1] < cy ? -1 : 1) * 14 * sc));
      Rr.forEach((p, i) => flow([cx, cy], p, "#ff8a5e", i + seed + 5, (p[1] < cy ? -1 : 1) * 14 * sc));
      L.forEach((p) => { ctx.fillStyle = "#4ff0c2"; ctx.beginPath(); ctx.arc(p[0], p[1], 3.2 * sc + 0.6, 0, 7); ctx.fill(); });
      Rr.forEach((p) => { ctx.fillStyle = "#ff8a5e"; ctx.beginPath(); ctx.arc(p[0], p[1], 3.2 * sc + 0.6, 0, 7); ctx.fill(); });
      for (let i = 0; i < 3; i++) {
        const ph = (t * 0.35 + i / 3 + seed * 0.1) % 1;
        ctx.strokeStyle = `rgba(255,77,46,${(1 - ph) * 0.55})`; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(cx, cy, 14 * sc + ph * 110 * sc, 0, 7); ctx.stroke();
      }
      const g2 = ctx.createRadialGradient(cx - 3, cy - 3, 1, cx, cy, 14 * sc);
      g2.addColorStop(0, "#ffd0b8"); g2.addColorStop(0.4, "#ff6a48"); g2.addColorStop(1, "#ff4d2e");
      ctx.fillStyle = g2; ctx.shadowColor = "#ff4d2e"; ctx.shadowBlur = 28 * sc; ctx.beginPath(); ctx.arc(cx, cy, 10.5 * sc, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = "#050608"; ctx.beginPath(); ctx.arc(cx, cy, 3.6 * sc, 0, 7); ctx.fill();
      if (label) {
        const pulse = 0.65 + Math.sin(t * 2.2 + seed) * 0.35;
        ctx.font = `500 ${11 * Math.max(0.9, sc)}px "Geist Mono Variable", monospace`;
        ctx.fillStyle = `rgba(239,233,217,${0.55 + pulse * 0.4})`;
        ctx.fillText(label, cx + 20 * sc, cy - 22 * sc);
        ctx.strokeStyle = "rgba(255,77,46,.5)"; ctx.beginPath(); ctx.moveTo(cx + 8 * sc, cy - 8 * sc); ctx.lineTo(cx + 18 * sc, cy - 20 * sc); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };

    const draw = (ts: number) => {
      const t = ts / 1000;
      mouse.x += (mouse.tx - mouse.x) * 0.04; mouse.y += (mouse.ty - mouse.y) * 0.04;
      ctx.clearRect(0, 0, W, H);
      const px = (mouse.x - 0.5) * 26, py = (mouse.y - 0.5) * 16;
      // dust constellation
      ctx.save(); ctx.translate(px * 0.4, py * 0.4);
      ctx.strokeStyle = "rgba(239,233,217,.06)"; ctx.lineWidth = 1;
      links.forEach(([a, b]) => { ctx.beginPath(); ctx.moveTo(dust[a].x * W, dust[a].y * H); ctx.lineTo(dust[b].x * W, dust[b].y * H); ctx.stroke(); });
      dust.forEach((d) => { ctx.fillStyle = `rgba(239,233,217,${0.14 + Math.sin(t + d.p) * 0.08})`; ctx.beginPath(); ctx.arc(d.x * W, d.y * H, d.r, 0, 7); ctx.fill(); });
      ctx.restore();
      const big = Math.min(1.25, Math.max(0.55, W / 1500));
      ctx.save(); ctx.translate(px, py);
      lens(W * 0.69, H * 0.47, big, 9, 7, t, 3, 1, "R-0412 · GDI 4.31");
      ctx.restore();
      ctx.save(); ctx.translate(-px * 0.6, -py * 0.6);
      lens(W * 0.9, H * 0.86, big * 0.5, 6, 4, t + 3, 11, 0.5, "R-0419");
      lens(W * 0.52, H * 0.12, big * 0.4, 5, 4, t + 7, 21, 0.35);
      ctx.restore();
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", fit); window.removeEventListener("pointermove", onMove); };
  }, []);
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" />;
}

/* ───────────────────────── small pieces ───────────────────────── */
const ease = [0.22, 1, 0.36, 1] as const;
function Reveal({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 28 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }} transition={{ duration: 0.8, delay, ease }} className={className}>
      {children}
    </motion.div>
  );
}
const Eyebrow = ({ children, tone = "var(--hot)" }: { children: ReactNode; tone?: string }) => (
  <div className="eyebrow mb-5 flex items-center gap-3"><i className="inline-block h-px w-8" style={{ background: tone }} />{children}</div>
);

const TICKS = ["₹4,820 · 98211•••@ybl → rahul.k@paytm", "₹9,300 · swati.n@okhdfcbank → 77304•••@axl", "₹5,100 · 91827•••@ibl → 91827•••@ybl", "₹2,450 · imran.k@icici → bigbasket@ybl", "₹7,990 · 88102•••@paytm → neha.s@oksbi", "₹6,200 · 73019•••@axl → 73011•••@ybl", "₹3,780 · pooja.i@ybl → zomato@icici", "₹9,900 · 99120•••@ybl → 99120•••@paytm"];

function Ticker() {
  const row = [...TICKS, ...TICKS];
  return (
    <div className="relative overflow-hidden border-y border-[var(--line)] bg-black/30 py-3.5 backdrop-blur-sm" aria-hidden>
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-40 bg-gradient-to-r from-[var(--ink-0)] to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-40 bg-gradient-to-l from-[var(--ink-0)] to-transparent" />
      <div className="marquee">
        {row.map((t, i) => (
          <span key={i} className="mono flex shrink-0 items-center gap-3 px-6 text-[11.5px] text-[var(--mute)]">
            <i className={`inline-block h-1.5 w-1.5 rounded-full ${i % 3 === 0 ? "bg-[var(--hot)]" : "bg-[var(--flow)]"}`} />
            {t}
          </span>
        ))}
      </div>
    </div>
  );
}

function Stat({ big, unit, label, sub, tone }: { big: string; unit?: string; label: string; sub: string; tone?: string }) {
  return (
    <div className="relative px-6 py-7 first:pl-0 md:border-l md:border-[var(--line)] md:first:border-l-0">
      <div className="display text-[64px] leading-none" style={{ color: tone ?? "var(--bone)" }}>
        {big}<span className="ml-1 text-[26px] text-[var(--mute)]">{unit}</span>
      </div>
      <div className="mt-3 text-[13.5px] font-medium">{label}</div>
      <div className="mono mt-1 text-[11px] leading-relaxed text-[var(--dim)]">{sub}</div>
    </div>
  );
}

/* interactive counterfactual teaser */
function ExplainDemo() {
  const thr = 3.12;
  const [v, setV] = useState(4.31);
  const fires = v > thr;
  const rows: [string, number, string][] = [["Distinct senders", 9.4, "11"], ["Flow-through", 7.6, "92%"], ["Amount entropy", 4.9, "1.3 bits"], ["Peak 3-min activity", 3.6, "8 tx"], ["Account age", 2.4, "6 days"], ["Burst ratio", 1.7, "0.71"]];
  return (
    <div className="panel spot beam p-6 md:p-8">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <div className="eyebrow">Alert · hub account</div>
          <div className="mono mt-1.5 text-[15px]">98211•••482@ybl</div>
        </div>
        <span className="pill pill-high">high · 4.62</span>
      </div>
      <div className="eyebrow mb-3">Why flagged · contribution to squared distance</div>
      <div className="space-y-2.5">
        {rows.map(([l, c, raw], i) => (
          <div key={l} className="grid grid-cols-[130px_1fr_64px] items-center gap-3 text-[12px]">
            <span className="truncate text-[var(--mute)]">{l}</span>
            <div className="h-[9px] overflow-hidden rounded-full bg-white/[0.05]">
              <motion.div initial={{ width: 0 }} whileInView={{ width: `${(c / 9.4) * 100}%` }} viewport={{ once: true }} transition={{ duration: 1.1, delay: 0.1 + i * 0.07, ease }} className="h-full rounded-full" style={{ background: "linear-gradient(90deg, var(--warn), var(--hot))" }} />
            </div>
            <span className="mono text-right text-[11px] text-[var(--bone)]">{raw}</span>
          </div>
        ))}
      </div>
      <div className="hairline my-6" />
      <div className="mb-2 flex items-center justify-between">
        <div className="eyebrow !text-[var(--flow)]">Counterfactual · what would stop this alert?</div>
        <span className={`mono rounded-md border px-2 py-1 text-[10px] tracking-widest transition ${fires ? "border-[var(--hot)] text-[var(--hot)] bg-[var(--hot-soft)]" : "border-[var(--flow)] text-[var(--flow)] bg-[var(--flow-soft)]"}`}>{fires ? "FIRES" : "WOULD NOT FIRE"}</span>
      </div>
      <p className="text-[13px] leading-relaxed text-[var(--bone)]/85">Would not have entered the top 5.0% if its GDI were ≤ {thr.toFixed(2)} (now 4.31), e.g. distinct senders 6 instead of 11.</p>
      <input className="mt-4" type="range" min={0.5} max={5} step={0.01} value={v} onChange={(e) => setV(Number(e.target.value))} aria-label="Hypothetical GDI" />
      <div className="mono mt-2 flex justify-between text-[10px] text-[var(--dim)]"><span>0.5</span><span className="text-[var(--flow)]">threshold {thr.toFixed(2)}</span><span>hypothetical GDI {v.toFixed(2)}</span><span>5.0</span></div>
    </div>
  );
}

function Bar({ label, tag, v, hot, delay }: { label: string; tag: string; v: number; hot?: boolean; delay: number }) {
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5">
      <div className="flex items-baseline gap-2 truncate"><span className={`text-[13px] ${hot ? "font-semibold text-[var(--bone)]" : "text-[var(--mute)]"}`}>{label}</span><span className="mono hidden truncate text-[10px] text-[var(--dim)] sm:inline">{tag}</span></div>
      <span className={`mono text-[13px] ${hot ? "text-[var(--flow)]" : "text-[var(--mute)]"}`}>{v.toFixed(3)}</span>
      <div className="col-span-2 h-[7px] overflow-hidden rounded-full bg-white/[0.05]">
        <motion.div initial={{ width: 0 }} whileInView={{ width: `${Math.max(1.5, v * 100)}%` }} viewport={{ once: true }} transition={{ duration: 1.2, delay, ease }} className="h-full rounded-full" style={{ background: hot ? "linear-gradient(90deg, #1fb894, var(--flow))" : "rgba(239,233,217,.25)", boxShadow: hot ? "0 0 18px rgba(79,240,194,.55)" : undefined }} />
      </div>
    </div>
  );
}

const STEPS = [
  { n: "01", t: "Observe", d: "A rolling payment graph over 15- and 60-minute windows. Merchants are allow-listed; everything else is scored against its own peers.", icon: <path d="M3 12h4l3-8 4 16 3-8h4" /> },
  { n: "02", t: "Score", d: "A shrinkage-Mahalanobis Graph Drift Index per account, Louvain ring scoring per community, fused by percentile. No labels required.", icon: <path d="M12 3v18M3 12h18M6 6l12 12M18 6L6 18" /> },
  { n: "03", t: "Explain & decide", d: "Every alert ships its per-feature waterfall, a counterfactual, and a hash-chained audit entry. Analysts decide; the system only recommends.", icon: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3zM9 12l2 2 4-4" /> },
];

const BENTO: { t: string; d: string; span: string; vis: ReactNode }[] = [
  { t: "Constellation of Flow Lenses", d: "Each ring is drawn as a money-flow lens — senders, hub, recipients — with comets travelling in the direction of the money and sonar at the hub.", span: "md:col-span-3", vis: <MiniLens /> },
  { t: "Time machine", d: "Scrub back through the last 240 detection cycles and watch a ring form, edge by edge.", span: "md:col-span-3", vis: <MiniTime /> },
  { t: "Keyboard-first", d: "⌘K to jump anywhere. J / K cycle rings. R, C, F to review, confirm, or clear.", span: "md:col-span-2", vis: <MiniKeys /> },
  { t: "Paper Trail", d: "One click exports a print-ready case file on cream paper — summary, timeline, reasons, audit chain, and a statement of limitations.", span: "md:col-span-2", vis: <MiniPaper /> },
  { t: "Operating-point planner", d: "Drag your team's review capacity; see expected precision and recall with 95% CIs from the evaluation curve.", span: "md:col-span-2", vis: <MiniCurve /> },
];

function MiniLens() {
  return (
    <svg viewBox="0 0 300 110" className="mt-5 w-full">
      {[18, 38, 58, 78, 98].map((y, i) => (<g key={i}><path d={`M26 ${y} Q 90 ${y < 58 ? y + 8 : y - 8} 150 55`} stroke="rgba(79,240,194,.3)" fill="none" /><circle cx="26" cy={y} r="3.4" fill="#4ff0c2" /><circle r="2.4" fill="#4ff0c2"><animateMotion dur={`${2.4 + i * 0.3}s`} repeatCount="indefinite" path={`M26 ${y} Q 90 ${y < 58 ? y + 8 : y - 8} 150 55`} /></circle></g>))}
      {[28, 55, 82].map((y, i) => (<g key={i}><path d={`M150 55 Q 210 ${y < 55 ? y + 10 : y - 10} 274 ${y}`} stroke="rgba(255,138,94,.3)" fill="none" /><circle cx="274" cy={y} r="3.4" fill="#ff8a5e" /><circle r="2.4" fill="#ff8a5e"><animateMotion dur={`${2.1 + i * 0.4}s`} repeatCount="indefinite" path={`M150 55 Q 210 ${y < 55 ? y + 10 : y - 10} 274 ${y}`} /></circle></g>))}
      <circle cx="150" cy="55" r="16" fill="none" stroke="#ff4d2e" strokeOpacity=".5"><animate attributeName="r" values="8;30" dur="2.4s" repeatCount="indefinite" /><animate attributeName="stroke-opacity" values=".7;0" dur="2.4s" repeatCount="indefinite" /></circle>
      <circle cx="150" cy="55" r="8" fill="#ff4d2e" /><circle cx="150" cy="55" r="3" fill="#050608" />
    </svg>
  );
}
function MiniTime() {
  return (
    <div className="mt-6">
      <div className="mono mb-3 flex justify-between text-[10px] text-[var(--warn)]"><span>REPLAY 09:12:45</span><span>7 open</span></div>
      <div className="relative h-1 rounded bg-white/10"><div className="absolute inset-y-0 left-0 w-[62%] rounded bg-gradient-to-r from-[var(--flow)] to-[var(--warn)]" /><div className="absolute left-[62%] top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-[var(--ink-0)] bg-[var(--bone)] shadow-[0_0_18px_var(--flow)]" /></div>
      <div className="mt-5 flex items-end gap-[3px]">{Array.from({ length: 48 }, (_, i) => <i key={i} className="flex-1 rounded-sm" style={{ height: 6 + Math.abs(Math.sin(i * 0.5) * 22) + (i > 28 ? i * 0.4 : 0), background: i < 30 ? "rgba(79,240,194,.5)" : "rgba(255,255,255,.12)" }} />)}</div>
    </div>
  );
}
function MiniKeys() {
  return (
    <div className="mt-5 flex flex-wrap gap-2">
      {["⌘K", "J", "K", "R", "C", "F", "/", "Esc", "1–5"].map((k) => <span key={k} className="kbd !px-2.5 !py-1.5 !text-[11px] !text-[var(--bone)]">{k}</span>)}
    </div>
  );
}
function MiniPaper() {
  return (
    <div className="mt-5 -rotate-2 rounded-md bg-[var(--paper)] p-3.5 text-[#1b1a17] shadow-[0_18px_40px_-14px_rgba(0,0,0,.9)]">
      <div className="mono flex justify-between border-b-2 border-[#1b1a17] pb-1.5 text-[8px]"><span>FRAUDGRAPH · PAPER TRAIL</span><span>R-0412</span></div>
      <div className="mt-2 font-[Georgia] text-[17px] leading-none">Case file R-0412</div>
      <div className="mt-2 grid grid-cols-3 gap-1.5">{["14", "4.31", "₹71k"].map((x) => <div key={x} className="border border-[#1b1a17] bg-[#fffdf7] px-1.5 py-1 text-[11px] font-bold">{x}</div>)}</div>
      <div className="mt-2 space-y-1">{[100, 86, 64].map((w) => <div key={w} className="h-[3px] rounded bg-[#1b1a17]/25" style={{ width: `${w}%` }} />)}</div>
    </div>
  );
}
function MiniCurve() {
  return (
    <svg viewBox="0 0 220 90" className="mt-5 w-full">
      <path d="M6 80 C 40 70, 60 20, 110 16 S 190 12, 214 10" fill="none" stroke="var(--flow)" strokeWidth="1.8" />
      <path d="M6 80 C 40 70, 60 20, 110 16 S 190 12, 214 10 L214 84 L6 84Z" fill="url(#cg)" opacity=".5" />
      <defs><linearGradient id="cg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#4ff0c2" stopOpacity=".5" /><stop offset="1" stopColor="#4ff0c2" stopOpacity="0" /></linearGradient></defs>
      <line x1="110" x2="110" y1="8" y2="84" stroke="var(--hot)" strokeDasharray="2 3" /><circle cx="110" cy="16" r="4.5" fill="var(--bone)" stroke="var(--ink-0)" strokeWidth="2.5" />
    </svg>
  );
}

/* ───────────────────────── page ───────────────────────── */
export default function Landing({ onEnter, stats }: { onEnter: () => void; stats: LandingStats | null }) {
  const setUser = useStore((s) => s.setUser);
  const [demoBusy, setDemoBusy] = useState(false);
  const [demoErr, setDemoErr] = useState<string | null>(null);
  const launchDemo = async () => {
    setDemoBusy(true);
    setDemoErr(null);
    try {
      const r = await api<{ user: User }>("/api/auth/demo", { method: "POST", body: JSON.stringify({ role: "admin" }) });
      setUser(r.user);
    } catch {
      setDemoErr("Demo auto-login unavailable ? use sign-in.");
      onEnter();
    }
    setDemoBusy(false);
  };
  const scroller = useRef<HTMLDivElement>(null);
  const { scrollY } = useScroll({ container: scroller });
  const heroY = useTransform(scrollY, [0, 600], [0, -60]);
  const heroOp = useTransform(scrollY, [0, 520], [1, 0.25]);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => scrollY.on("change", (v) => setScrolled(v > 24)), [scrollY]);
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  const bars = stats?.bars ?? [];
  const dash = "—";
  return (
    <div ref={scroller} className="landing grain bg-[var(--ink-0)]">
      <div className="aurora"><i /><i /><i /></div>

      {/* nav */}
      <header className="fixed inset-x-0 top-0 z-50 flex justify-center px-4 pt-4">
        <nav className={`flex w-full max-w-[1080px] items-center justify-between rounded-full border px-3 py-2 pl-5 transition-all duration-500 ${scrolled ? "border-white/10 bg-[rgba(10,12,16,.72)] shadow-[0_20px_50px_-20px_#000] backdrop-blur-xl" : "border-transparent bg-transparent"}`} aria-label="Primary">
          <Wordmark sub={false} />
          <div className="hidden items-center gap-1 md:flex">
            {[["How it works", "how"], ["Explainability", "explain"], ["Evidence", "evidence"], ["Product", "product"]].map(([l, id]) => (
              <button key={id} onClick={() => go(id)} className="focusable rounded-full px-4 py-2 text-[13px] text-[var(--mute)] transition hover:bg-white/5 hover:text-[var(--bone)]">{l}</button>
            ))}
          </div>
          <button onClick={onEnter} className="btn btn-primary !h-10 !px-5">Open Signal Room <span aria-hidden>→</span></button>
        </nav>
      </header>

      {/* hero */}
      <section className="relative flex min-h-[100svh] flex-col justify-center overflow-hidden">
        <div className="dots pointer-events-none absolute inset-0 opacity-70" />
        <motion.div style={{ y: heroY, opacity: heroOp }} className="absolute inset-0"><HeroCanvas /></motion.div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-[var(--ink-0)] to-transparent" />
        <div className="relative mx-auto w-full max-w-[1240px] px-6 pb-20 pt-32">
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease }} className="mb-8 inline-flex items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.04] py-1.5 pl-2 pr-4 backdrop-blur">
            <span className="rounded-full bg-[var(--hot)] px-2 py-0.5 font-[var(--font-mono)] text-[9.5px] font-semibold uppercase tracking-widest text-black">New</span>
            <span className="text-[12.5px] text-[var(--mute)]">Self-red-teaming mule-ring detection for UPI-scale streams</span>
          </motion.div>
          <h1 className="display max-w-[900px] text-[clamp(60px,10.4vw,156px)] leading-[0.88]">
            <motion.span initial={{ opacity: 0, y: 50 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, delay: 0.1, ease }} className="text-bone-fade block">Follow the</motion.span>
            <motion.span initial={{ opacity: 0, y: 50 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, delay: 0.22, ease }} className="block"><em className="text-ember pr-3">money.</em></motion.span>
          </h1>
          <motion.p initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, delay: 0.5, ease }} className="mt-8 max-w-[560px] text-[18px] leading-[1.6] text-[var(--mute)]">
            FraudGraph finds collect-and-disperse mule rings in payment streams <span className="text-[var(--bone)]">without a single label</span> — and shows its work on every alert: the reasons, a counterfactual, and a tamper-evident audit trail.
          </motion.p>
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, delay: 0.65, ease }} className="mt-10 flex flex-wrap items-center gap-3">
            <button onClick={onEnter} className="btn btn-primary !h-[52px] !px-8 !text-[15px]">Enter the Signal Room <span aria-hidden>→</span></button>
            <button onClick={() => go("how")} className="btn !h-[52px] !px-7 !text-[14px]">See how it works</button>
            <span className="mono ml-2 hidden items-center gap-2 text-[11px] text-[var(--dim)] sm:flex"><span className="live-dot" /> live simulated stream</span>
          </motion.div>
        </div>
      </section>

      <Ticker />

      {/* stats */}
      <section className="relative mx-auto max-w-[1240px] px-6 pt-10">
        <Reveal>
          <div className="grid grid-cols-2 md:grid-cols-4">
            <Stat big={stats ? (stats.attackRecall * 100).toFixed(0) : dash} unit="%" label="Attack recall" sub={stats ? `${Math.round(stats.attackRecall * stats.attacks)}/${stats.attacks} simulated rings caught across ${stats.seeds} seeds` : "run npm run eval to publish results"} tone="var(--flow)" />
            <Stat big={stats ? stats.leadMedian.toFixed(1) : dash} unit="min" label="Median lead time" sub="from first fan-in edge to first alert on a hub" />
            <Stat big={stats ? stats.f1.toFixed(2) : dash} label="Account-level F1" sub={stats ? `next best baseline ${stats.nextBestF1.toFixed(2)}` : "evaluation not available"} tone="var(--hot-2)" />
            <Stat big={stats ? stats.cycleMs.toFixed(0) : dash} unit="ms" label="Detection cycle" sub="median over a 45-second stream window" />
          </div>
        </Reveal>
      </section>

      {/* how */}
      <section id="how" className="relative mx-auto max-w-[1240px] px-6 py-32">
        <Reveal><Eyebrow>How it works</Eyebrow><h2 className="display max-w-[820px] text-[clamp(42px,6vw,84px)] leading-[0.95]">Three steps from raw payments to a <em className="text-ember">defensible</em> decision.</h2></Reveal>
        <div className="mt-16 grid gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <Reveal key={s.n} delay={i * 0.1}>
              <div className="panel spot group h-full p-7 transition duration-500 hover:-translate-y-1">
                <div className="flex items-start justify-between">
                  <div className="display text-[84px] italic leading-[0.8] text-white/[0.12] transition group-hover:text-[var(--hot)]/40">{s.n}</div>
                  <div className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.04]"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--flow)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{s.icon}</svg></div>
                </div>
                <h3 className="display mt-10 text-[34px] leading-none">{s.t}</h3>
                <p className="mt-4 text-[14px] leading-[1.65] text-[var(--mute)]">{s.d}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* explain */}
      <section id="explain" className="relative border-y border-[var(--line)] bg-black/25 py-32">
        <div className="mx-auto grid max-w-[1240px] items-center gap-16 px-6 lg:grid-cols-[1fr_1.05fr]">
          <Reveal>
            <Eyebrow tone="var(--flow)">Explainable by construction</Eyebrow>
            <h2 className="display text-[clamp(42px,5.6vw,78px)] leading-[0.95]">An alert you can <em className="text-mint">argue with.</em></h2>
            <p className="mt-7 max-w-[500px] text-[16px] leading-[1.7] text-[var(--mute)]">The Mahalanobis distance splits <i>exactly</i> into per-feature contributions, so the waterfall is the score, not an approximation of it. Slide the counterfactual to see precisely where an alert stops firing.</p>
            <ul className="mt-8 space-y-3.5 text-[14px]">
              {["Exact additive split of every score", "Counterfactual threshold on every alert", "Peripheral accounts flagged as association only", "Hash-chained, verifiable audit trail"].map((x) => (
                <li key={x} className="flex items-center gap-3 text-[var(--bone)]/90"><span className="grid h-5 w-5 place-items-center rounded-full bg-[var(--flow-soft)] text-[var(--flow)]"><svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.5l2.2 2.2L9.5 3.8" /></svg></span>{x}</li>
              ))}
            </ul>
          </Reveal>
          <Reveal delay={0.12}><ExplainDemo /></Reveal>
        </div>
      </section>

      {/* evidence */}
      <section id="evidence" className="relative mx-auto max-w-[1240px] px-6 py-32">
        <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr]">
          <Reveal>
            <Eyebrow>Evidence, not adjectives</Eyebrow>
            <h2 className="display text-[clamp(42px,5.4vw,76px)] leading-[0.95]">Measured against the <em className="text-ember">hard</em> baselines.</h2>
            <p className="mt-7 max-w-[480px] text-[16px] leading-[1.7] text-[var(--mute)]">Budget-matched, {stats?.seeds ?? dash} seeds, leave-one-seed-out for anything supervised. The simulator is the only synthetic part — and we publish the places it fails.</p>
            <div className="mt-8 rounded-2xl border border-dashed border-[var(--line-2)] bg-white/[0.02] p-5 text-[13px] leading-relaxed text-[var(--mute)]">
              <span className="eyebrow !text-[var(--warn)]">Not claimed</span>
              <p className="mt-2">Superiority over deployed supervised systems such as RBI&apos;s MuleHunter.AI. FraudGraph is the transparent, auditable, label-free option that improves with analyst feedback.</p>
            </div>
          </Reveal>
          <Reveal delay={0.1}>
            <div className="panel spot p-7 md:p-9">
              <div className="mb-7 flex items-end justify-between"><div><div className="eyebrow">Account-level F1</div><div className="display mt-1 text-[28px]">Same alert budget, very different outcomes</div></div></div>
              <div className="space-y-5">{bars.map((b, i) => <Bar key={b.label} {...b} delay={0.1 + i * 0.08} />)}</div>
              <div className="hairline my-7" />
              <div className="mb-3 flex items-center justify-between"><div className="eyebrow">Adversarial matrix · full set</div><span className="mono text-[11px] text-[var(--flow)]">{stats ? `${stats.adversarial.filter((a) => a.detected === a.trials).length}/${stats.adversarial.length} attack types caught` : dash}</span></div>
              <div className="flex flex-wrap gap-1.5">
                {(stats?.adversarial ?? []).map((a) => <span key={a.type} className="mono rounded-md border border-[var(--flow)]/25 bg-[var(--flow-soft)] px-2 py-1 text-[10.5px] text-[var(--flow)]">{a.type} · {a.detected}/{a.trials}</span>)}
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* product bento */}
      <section id="product" className="relative mx-auto max-w-[1240px] px-6 pb-32">
        <Reveal><Eyebrow tone="var(--warn)">The instrument</Eyebrow><h2 className="display max-w-[760px] text-[clamp(42px,5.6vw,80px)] leading-[0.95]">Built like a <em className="text-ember">forensic</em> instrument, not a dashboard.</h2></Reveal>
        <div className="mt-14 grid gap-4 md:grid-cols-6">
          {BENTO.map((b, i) => (
            <Reveal key={b.t} delay={i * 0.06} className={b.span}>
              <div className="panel spot h-full overflow-hidden p-7 transition duration-500 hover:-translate-y-1">
                <h3 className="display text-[28px] leading-none">{b.t}</h3>
                <p className="mt-3 max-w-[420px] text-[13.5px] leading-[1.65] text-[var(--mute)]">{b.d}</p>
                {b.vis}
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* cta */}
      <section className="relative overflow-hidden border-t border-[var(--line)] py-36">
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-[520px] w-[820px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,77,46,.28),transparent_65%)] blur-2xl" />
        <Reveal className="relative mx-auto max-w-[900px] px-6 text-center">
          <div className="mb-8 flex justify-center"><Logo size={52} /></div>
          <h2 className="display text-[clamp(52px,8vw,118px)] leading-[0.92]">Show your <em className="text-ember">work.</em></h2>
          <p className="mx-auto mt-7 max-w-[520px] text-[17px] leading-relaxed text-[var(--mute)]">Step into the live Signal Room: a simulated UPI stream, real detection, and every decision on the record.</p>
          <button onClick={onEnter} className="btn btn-primary mt-10 !h-14 !px-10 !text-[16px]">Enter the Signal Room <span aria-hidden>→</span></button>
        </Reveal>
      </section>
      <footer className="relative border-t border-[var(--line)] px-6 py-8">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-4 text-[12px] text-[var(--dim)]">
          <Wordmark sub={false} size={16} />
          <span className="mono">Transaction data comes from a labelled simulator · decision support, not a determination of fraud</span>
        </div>
      </footer>
    </div>
  );
}
