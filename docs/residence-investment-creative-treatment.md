# Residence & investment — creative treatment: «جزر الحياة الجديدة» / "Islands of a New Life"

Page: `/visa-services/residence-investment/` + `/en/visa-services/residence-investment/` (header panel «خدمات التأشيرات» →
«الإقامة والاستثمار»).
Content: the three pages of the `residence` group (brief v3 §2: `immigration-residence-visa`, `investor-visa`,
`investment-residency-citizenship`, in their `order`), each with its name, the §7 short line + «تناسب:» (JSON `summary`), three of
its common types (JSON `types`) or, for the investment programs, three of its benefits (JSON `benefits`), and its link; the
investment programs' destinations (brief v3 §7b, JSON `destinations`: citizenship → Antigua and Barbuda, Dominica, Grenada,
Saint Kitts and Nevis, Saint Lucia, Türkiye, Nauru · residency → Malta, Portugal, Cyprus, Hungary, Greece); «لست متأكدًا من نوع
تأشيرتك؟» and the call.

## The idea

A new life abroad is a place you can almost hold in your hands before you go. The page is a dusk sky with three floating
islands, like architects' scale models brought to life: real-looking lawn, stone and plaster, warm low sun, the Visa blue as the
cool rim light from the night behind, and a soft tilt-shift depth of field that gives everything the miniature feel. Each
island is one path. A key made of light turns in the air; when the turn completes the clouds part and the islands appear, and
the camera flies from island to island as you scroll:

- **a calm neighbourhood** (immigration & permanent residence): trees grow, the houses' windows light up one by one, and at
  the end a family stands in silhouette in a lit doorway — home;
- **a small city block** (investor & entrepreneur): buildings rise out of the ground floor by floor, then lines of light join
  their offices like a business network, with pulses running along them;
- **a Mediterranean coast** (residency & citizenship by investment): a white villa above a glittering sea, a pool, cypresses;
  then bridges of light reach out from its pier, one to each destination name beside them.

At the end the three islands drift together into one archipelago, and the key returns and settles beside the consultation
button. Calm, premium, cinematic; nothing cartoonish. No flags, no landmarks, no words in 3D: every word is DOM.

## Rules this page keeps

- Nothing is typed twice: cards, types, benefits and destinations come from `src/content/visas/` (group `residence`, in their
  `order`; a build check fails if the group is no longer exactly these three pages), country names from `src/lib/countries.ts`,
  labels from i18n. Only the page copy (intro, the call) lives in the view as `{ ar, en }` (content stage: for the client to edit).
- Links: each card → its visa page · each country → `/consultation/?type=investment-residency-citizenship&destination=<ISO>` ·
  «لست متأكدًا…» → `/assessment/` · the call → `/consultation/` (the hub spans three types: the form opens unfilled). SEO: title
  and description as before.
- Same experience for every visitor (quality policy). Phones get a portrait framing: the islands stand in a vertical
  archipelago (the camera flies DOWN from island to island), the subject holds the upper part of the screen and the cards sit
  at the bottom. Never less.
- css tier (no WebGL2 / context lost) and no JS: our own stills of the islands (`scripts/render-isles-still.mjs`), one behind
  each section; every card and link is in the HTML; every GSAP scene still runs on the css tier. The stills after the hero
  are never downloaded once the canvas draws.
- RTL: the layout mirrors; the archipelago's order follows the reading direction (island positions and orbit × side — the
  geometry itself never mirrors); the bridges aim at the DOM names wherever the layout puts them.
- Colours only from tokens: the group's emblem colour `--color-emblem-residence` (jade) leads — lawns, trees, the sea, the
  key's inner light; `--color-emblem-work` (dusk amber) is the low sun and the lit windows; `--color-emblem-services` (rose) the
  dusk glow on the horizon; `--color-accent` (the Visa blue) the rim light, the network lines and the bridges' core; `--color-bg`
  the night above; `--color-brand` the rock's shadow side.

## Storyboard

Hosts: ONE sticky stage host (`.isles__stage`) for the whole page (the `lift` pattern): `isles-thread` measures the
`[data-shot]` sections (hero · home · invest · coast · bridges · unsure · cta) → `bridge.isles.shot` (index + progress) → the
camera, the islands and every object. Pins: none — every held screen is CSS sticky + a scrubbed ScrollTrigger.

| § | Section | DOM | 3D (act `islands`) | Motion (scene) | css tier / no JS |
| --- | --- | --- | --- | --- | --- |
| 1 | Hero: breadcrumb, «الإقامة والاستثمار», intro (the LCP, never hidden), «ابدأ استشارتك» + «اختر المسار الأقرب لأهدافك» ↓ | h1 words rise (`data-intro` on the h1 only), scrim on the text side | a sea of dusk clouds with a narrow gap; a key of light (bow, shaft, bit — jade core, warm rim) hangs in front of it; once the title is up it turns a quarter turn with a click and a flash, the clouds part and the three islands appear far below, in the low sun; scroll: the key flies ahead toward the first island and the camera dives after it; desktop pointer: the view tilts gently | `isles-hero` (sticky 200lvh: text leaves → `isles.push`, the turn → `isles.turn`) | `isles-hero(-m).webp` (eager, full screen, LCP-safe) |
| 2 | Immigration & permanent residence: EN name (AR page), name, short line, «تناسب:», «أنواع شائعة» (3), «التفاصيل» | card CSS-sticky on the text side, fades in / holds / out (opacity) | the neighbourhood island: trees grow out of the lawn one after another, house windows light up one by one, the camera leans in to one door: its light comes on and a family stands in it, in silhouette (no faces) | `isles-blocks` (block 240lvh) | `isles-home(-m).webp` |
| 3 | Investor & entrepreneur: same card | same | the city-block island: buildings rise out of the ground floor by floor (offices lit as each floor arrives); lines of light arc from office to office and pulses run along them | `isles-blocks` (block 240lvh) | `isles-invest(-m).webp` |
| 4 | Residency & citizenship by investment: same card, «مزايا شائعة» (3) | same | the coast island: a white villa with a pool on a cliff above a sea that glitters in the low sun, cypresses; the villa's windows warm up | `isles-blocks` (block 220lvh) | `isles-coast(-m).webp` |
| 5 | «وجهات نعمل عليها» + hint, two legs (labels from the JSON: citizenship 7 · residency 5), each country a link | sticky panel on the text side; `.is-on` = the name a bridge just reached (colour + weight only), `.is-reached` = earlier ones | the camera steps back from the coast; from its pier a bridge of light grows toward each DOM name, one after another, and ends right beside it (the scene measures the names → `isles.labels`; the act unprojects them) | `isles-bridges` (sticky, one rest per country → `isles.reach`) | `isles-bridges(-m).webp` |
| 6 | «لست متأكدًا من نوع تأشيرتك؟» → /assessment/ | glass card with the compass | the camera rises; the three islands begin to drift toward each other | `isles-thread` (shot `unsure`) | plain card on the night navy |
| 7 | The call: title, text, «اطلب استشارة» (magnetic) | centred, radial scrim | the islands close into one archipelago; the key comes back from the distance and settles beside the button (the scene measures the button → `isles.dock`), turning slowly, its light on the clouds | `isles-cta` (sticky 220lvh → `isles.final`) | `isles-cta(-m).webp` |
| — | Footer | | | `footer-landing` | |

Timings (each a pure function of the scroll position, so all of it reverses): home — trees 0.04–0.5 · windows 0.1–0.6 · door
and family 0.55–0.72 · lean-in 0.5–0.95. invest — buildings 0.05–0.6 (staggered, quantised by floor) · network 0.45–0.85.
coast — villa lights 0.1–0.4. bridges — bridge k grows over [k, k + 0.6] of its rest. unsure — drift 0–1 (60 %). cta — drift
completes 0–0.35 · key 0.15–0.6. The hero's turn and parting are time-based once the canvas shows (and forced by the scroll).

## The act `islands` (one act, one host)

- `createIslandsAct(host)` in `src/motion/stage/acts/islands.ts`, shaders in `shaders/islands.glsl.ts`. Scenes talk to it only
  through `bridge.isles` (`shots`, `shot`, `push`, `turn`, `reach`, `labels`, `dock`, `final`, `pointer`, `side`, `compact`,
  `poster`); they never import three.
- Solid 3D: the world goes into the act's own render target (depth, 4× MSAA, half float, mipmaps) in `prerender`; the act's
  `scene` is ONE finish pass: tilt-shift (a focus band that follows the subject; out of the band the picture is read from the
  target's own mips with a few rotated taps — no blur pass), bloom from the same mips, ACES, vignette, grain.
- Built in code, no downloads:
  - islands: a domed lawn cap with an irregular rim (vertex colours: grass variation, contact darkening under houses) and a
    faceted rock underside that tapers into a point (strata bands, flat-shaded) — two meshes per island;
  - the neighbourhood: houses (body + gabled roof, ONE instanced mesh; windows and doors drawn in its shader, lit one by one by
    a per-instance threshold), trees (trunk + low-poly crown, ONE instanced mesh, growth in the vertex shader), a path, the lit
    doorway and the family's silhouettes (one merged flat mesh);
  - the city block: buildings (ONE instanced box; the vertex shader raises it floor by floor; office bands in the fragment
    shader), a plaza, the network (ONE instanced ribbon mesh: each arc a quadratic curve built in the vertex shader, drawn
    from end to end, pulses along it);
  - the coast: a villa (white volumes, terraces, a pool — merged), cypresses (the tree mesh), a pier, the sea (one disc with a
    wave-normal shader: sky fresnel and a glitter path toward the low sun), the bridges (the ribbon program, world-space ends
    updated from the DOM);
  - the key (bow torus + shaft + bit, merged, emissive with a jade core) and its halo (additive billboard);
  - the sky (one dome: navy zenith, rose and amber at the horizon, the low sun), clouds below and between the islands (ONE
    instanced mesh of soft fbm billboards), the hero's cloud veil (one camera-attached quad that parts — the key stays in
    front of it by depth), fireflies (points).
- Our own lighting in the shaders (one shared chunk): wrapped warm sun, the cool rim from behind, a sky/ground hemisphere,
  a soft specular, distance haze into the dusk — consistent across every object, no environment map. Light directions never
  change in number (nothing recompiles). No shadow maps: contact shading is baked into the lawn's vertex colours.
- No stutter: `prepare` uploads the noise texture (`initTexture`), compiles the world with the render target bound
  (`compileAsync`), `initRenderTarget`, then draws the whole world once (culling off, every object visible) into a 1×1 target
  — every program, texture and buffer is on the GPU before the host is shown. The act is created after the first
  interaction (like every act), while the visitor reads the hero.

## Budgets (measured 2026-12-01, production preview, Intel iGPU, Playwright Chromium)

| Item | Budget | Measured |
| --- | --- | --- |
| draw calls per frame | ≤ 60 | 11–20 (median 18 desktop · 16 phone; counted on the WebGL2 context per frame across the whole page, finish pass included) |
| act chunk (islands.ts + shaders, gzip, three excluded) | ≤ 60 KB | 17.0 KB (isles-thread 1.2 KB, the other scenes ≤ 1 KB each) |
| textures · models · HDRI | ≤ 2048², model ≤ 300 KB CC0, HDRI ≤ 1k | none downloaded: one 256² noise texture made in code; all geometry in code; no environment map |
| stills | only the hero still in the initial load | hero 18 KB wide / 13 KB phone; the other ten (19–66 KB) load only on the css tier / no JS — never on the full tier (qa-weight: no image after the hero) |
| initial page weight | ≤ 1.2 MB desktop and mobile | 283 KB desktop · 278 KB mobile; 451 / 447 KB after the first interaction (three.js + the act) — nothing more after a full scroll |
| Lighthouse mobile | Perf ≥ 90 · A11y ≥ 95 · SEO ≥ 95 · LCP ≤ 2.5 s | AR 81 · 100 · 100, LCP 1.4 s, TBT 770 ms · EN 85 · 100 · 100, LCP 1.2 s, TBT 590 ms · CLS 0 · best practices 100. Performance is under 90 on this machine: the «تأشيرات العمل» page measured 78 (TBT 950 ms) in the same run conditions; the far scenes already start only when near (whenNear) |
| smoothness (qa-fps, CPU 4×) | no long frames | desktop 1440×900: median 33.3 ms, p95 50 ms, 23 frames > 50 ms, worst 183 ms · phone: median 16.7 ms, p95 33.4 ms, 3 frames > 50 ms, worst 67 ms. Same machine, the «تأشيرات العمل» page: desktop p95 66.6 ms, 78 frames > 50 ms; phone median 33.3 ms, 21 frames > 50 ms |
| quality policy (qa-policy) | full scene everywhere | 4/4 runs: tier full, canvas drew, render scale 0.875–1 desktop / 1.375–1.5 phone |
