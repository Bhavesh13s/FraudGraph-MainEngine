# UI design: "Signal Room"

**Concept.** A forensic instrument panel, not a dashboard. Warm-black surfaces, bone-white type, one hot signal colour.

* **Colour semantics (never decorative):** vermilion = risk/hub, mint = money flowing *in*, orange = money flowing *out*, amber = needs a human (watch, reviewing, medium). The Paper-Trail case file reuses the same in/out colours on cream paper.
* **Type:** Instrument Serif (display, editorial numbers), Geist (UI), Geist Mono (data & canvas labels). Self-hosted via Fontsource in `src/app/layout.tsx`.
* **Signature graph, the Constellation of Flow Lenses:** each ring is laid out left→right as a money-flow lens (senders · hub · recipients) inside a soft risk hull. Comets travel along edges in the direction of the money; hubs emit sonar; hover isolates a ring; selecting a ring flies the camera to it; peripheral accounts are hollow "ghost" nodes to say *association only*. Supports mouse wheel, drag, touch pan, pinch-to-zoom, on-canvas zoom controls, and a time machine that replays ring formation.
* **Explainability is first-class:** plain-English executive brief, per-feature waterfall, gauges with the counterfactual threshold marked, and a draggable counterfactual slider that stamps FIRES / WOULD NOT FIRE.
* **Keyboard-first & responsive:** `⌘K` palette with natural-language/attribute filtering, `1–6` views (Radar, Queue, Ledger Lab, Eval Lab, Planner, Governance), `J/K` ring cycling, `R/C/F` review, `Esc` close, `/` search in the queue; collapsible drawers for laptops, tablets, and mobile viewports.
* **Motion & accessibility:** spring nav indicator, layout animations in the queue, count-up numbers, staggered reveals; disabled under `prefers-reduced-motion`; `e2e/shots.ts` runs axe.
