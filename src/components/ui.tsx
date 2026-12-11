"use client";
import { animate, motion } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";

/** Count-up number. Inherits the surrounding font so it works inside serif KPIs and mono tables alike. */
export function Num({ value, digits = 0, prefix = "", suffix = "" }: { value: number; digits?: number; prefix?: string; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(0);
  useEffect(() => {
    const from = prev.current;
    prev.current = value;
    const c = animate(from, value, {
      duration: 0.8,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => {
        if (ref.current) ref.current.textContent = `${prefix}${v.toFixed(digits)}${suffix}`;
      },
    });
    return () => c.stop();
  }, [value, digits, prefix, suffix]);
  return <span ref={ref} className="tabular-nums">{`${prefix}${value.toFixed(digits)}${suffix}`}</span>;
}

const TONE = { hot: "var(--hot)", flow: "var(--flow)", warn: "var(--warn)" } as const;

export function Kpi({ label, children, hint, tone }: { label: string; children: ReactNode; hint?: ReactNode; tone?: "hot" | "flow" | "warn" }) {
  const c = tone ? TONE[tone] : "var(--bone)";
  return (
    <div className="min-w-0">
      <div className="eyebrow flex items-center gap-1.5">
        {tone && <i className="inline-block h-[5px] w-[5px] rounded-full" style={{ background: c, boxShadow: `0 0 8px ${c}` }} />}
        {label}
      </div>
      <div className="display mt-1.5 text-[38px] leading-[0.95]" style={{ color: c, textShadow: tone ? `0 0 28px color-mix(in srgb, ${c} 35%, transparent)` : undefined }}>
        {children}
      </div>
      {hint && <div className="mono mt-1.5 text-[10.5px] text-[var(--dim)]">{hint}</div>}
    </div>
  );
}

export function Conf({ c }: { c: string | null | undefined }) {
  const k = c === "high" ? "pill pill-high" : c === "medium" ? "pill pill-medium" : "pill";
  return <span className={k}>{c ?? "—"}</span>;
}
export function StatusPill({ s }: { s: string }) {
  const tone = s === "confirmed" ? "pill pill-high" : s === "reviewing" ? "pill pill-medium" : s === "new" ? "pill pill-flow" : "pill";
  return <span className={tone}>{s.replace("_", " ")}</span>;
}

export function Section({ title, kicker, right, children, className = "" }: { title: string; kicker?: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <motion.section initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-40px" }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} className={`panel spot p-6 ${className}`}>
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          {kicker && (
            <div className="eyebrow mb-2 flex items-center gap-2">
              <i className="inline-block h-px w-5 bg-[var(--hot)]" />
              {kicker}
            </div>
          )}
          <h2 className="display text-[28px] leading-[1.05]">{title}</h2>
        </div>
        {right}
      </div>
      {children}
    </motion.section>
  );
}

export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <defs>
        <radialGradient id="lg-hub" cx="35%" cy="30%" r="80%">
          <stop offset="0" stopColor="#ffb08e" />
          <stop offset="1" stopColor="#ff4d2e" />
        </radialGradient>
      </defs>
      <path d="M7 9.5l6.2 4.6M7 22.5l6.2-4.6M18.8 14l6.2-4.5M18.8 18l6.2 4.5" stroke="rgba(239,233,217,.45)" strokeWidth="1.3" strokeLinecap="round" fill="none" />
      <circle cx="16" cy="16" r="8.2" fill="none" stroke="rgba(255,77,46,.35)" strokeWidth="1" strokeDasharray="1.5 2.5" />
      <circle cx="6" cy="9" r="2.5" fill="var(--flow)" />
      <circle cx="6" cy="23" r="2.5" fill="var(--flow)" />
      <circle cx="16" cy="16" r="4.2" fill="url(#lg-hub)" />
      <circle cx="26" cy="9" r="2.5" fill="var(--hot-2)" />
      <circle cx="26" cy="23" r="2.5" fill="var(--hot-2)" />
    </svg>
  );
}

export function Wordmark({ size = 22, sub = true }: { size?: number; sub?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <Logo size={size + 6} />
      <div className="leading-none">
        <div className="display text-[22px] tracking-tight">Fraud<em className="text-[var(--hot-2)]">Graph</em></div>
        {sub && <div className="eyebrow mt-1 !text-[8.5px] !tracking-[0.22em] !text-[var(--dim)]">Signal Room</div>}
      </div>
    </div>
  );
}

/** Pointer-tracked spotlight for every `.spot` surface. Mount once. */
export function useSpotlight() {
  useEffect(() => {
    const on = (e: PointerEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.(".spot") as HTMLElement | null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    window.addEventListener("pointermove", on, { passive: true });
    return () => window.removeEventListener("pointermove", on);
  }, []);
}
