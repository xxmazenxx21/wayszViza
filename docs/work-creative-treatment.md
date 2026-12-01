# Work visas — creative treatment: «المصعد الزجاجي» / "The Glass Lift"

Page: `/visa-services/work/` + `/en/visa-services/work/` (header panel «خدمات التأشيرات» → «تأشيرات العمل»).
Content: the two pages of the `work` group (brief v3 §2: `work-visa`, `job-seeker-visa`), their §7 short line + «تناسب:»
(JSON `summary`), the work visa's common types (JSON `types`), the destinations of §7b (JSON `destinations`), the
chooser built on the job seeker FAQ («إن كان لديك عرض عمل فتأشيرة العمل غالبًا أنسب؛ وإن لم يكن…», §9.2), «لست متأكدًا
من نوع تأشيرتك؟» and the call.

## The idea

A career abroad is a step up. The page is a ride in a glass lift that rises through an endless atrium at night: steel,
glass and polished stone; around the shaft, floor after floor of warm offices; the Visa blue as the cool rim light of
the night above. The lift doors slide shut, the floor counter starts, and every scroll takes you up a floor. On the way
the lift stops where the two visas live — the floor where a job offer becomes a work permit, and the floor of open
doors for those still looking — pauses between them to ask which one is yours, then rises above the offices where the
cities of the world glow behind a wall of glass. At the top it climbs through the clouds; the doors open on a rooftop
at sunrise, and the call is waiting there.

Calm, premium, cinematic; nothing cartoonish. Every word is DOM: the 3D carries no text (the letter and the card carry
only abstract lines — no flag, no seal, no real document design). The destinations show real city photos behind the
glass (one per country, Pexels, credited in docs/media-credits.md: landmarks yes, readable brand / bank signs blurred).

## Rules this page keeps

- Nothing is typed twice: the two cards, the types, the destinations and the chooser's answers come from
  `src/content/visas/` (group `work`, in their `order`; a build check fails if the group no longer has exactly these two
  pages), country names from `src/lib/countries.ts`, labels from i18n. Only the page copy (intro, chooser lines, call)
  lives in the view as `{ ar, en }` (content stage: written to be edited by the client).
- Links: each card → its visa page · each answer of the chooser → its visa page · each country →
  `/consultation/?type=<slug>&destination=<ISO>` · «لست متأكدًا…» → `/assessment/` · the call → `/consultation/` (the hub
  spans two types: the form opens unfilled). SEO: title and description as before.
- Same experience for every visitor (quality policy). Phones get a portrait framing — the lift is vertical, so the
  view holds the upper part of the screen and the cards sit at the bottom — never less.
- css tier (no WebGL2 / context lost) and no JS: our own stills of the lift (`scripts/render-lift-still.mjs`), one
  behind each section; every card and link is in the HTML; every GSAP scene and the floor counter still run on the css
  tier. The stills after the hero are never downloaded once the canvas draws.
- RTL: the layout mirrors and so does the world's framing (the doors open on the reading side, the camera turns with
  the reading direction: × side); the stills of the skylines are symmetric; nothing with writing exists to mirror.
- Colours only from tokens: the group's emblem colour `--color-emblem-work` (dusk amber) leads the warm light of the
  offices, the sunrise and the permit card's accent; `--color-accent` is the rim light, the glass edges and the screens;
  `--color-bg` the night; `--color-brand` the steel's shadow side and the stone. City glows per door / skyline: the six
  emblem colours.

## Storyboard

Hosts: ONE sticky stage host (`.lift__stage`) for the whole page (the `desk` pattern): `lift-thread` measures the
`[data-shot]` sections (hero · work · choose · seeker · dest · unsure · cta) → `bridge.lift.shot` (index + progress) →
the car's height, the camera, the lights and every object. The floor counter (DOM, aria-hidden) sits in the host and
shows the car's floor from the same path (`liftFloor()` in bridge.ts). Pins: none — every held screen is CSS sticky + a
scrubbed ScrollTrigger.

| § | Section | DOM | 3D (act `lift`) | Motion (scene) | css tier / no JS |
| --- | --- | --- | --- | --- | --- |
| 1 | Hero: breadcrumb, «تأشيرات العمل», intro (the LCP, never hidden), «ابدأ استشارتك» + «اختر مسارك» ↓, the floor counter | h1 words rise (data-intro on the h1 only), scrim on the text side; the counter lights `00` | inside the glass car at the lobby, looking past the open doors into the atrium; the doors slide shut (time-based, once the title is up); scroll: the ascent starts slowly, the lobby drops away and the camera turns from the doors to the atrium; desktop pointer: the head shifts behind the glass (parallax of the mullions against the floors) | `lift-hero` (sticky 200lvh: text leaves → `lift.push`, the doors → `lift.closed`) | `lift-hero(-m).webp` (eager, full screen, LCP-safe) |
| 2 | Work visa floor: EN name (AR page), «تأشيرة العمل», the short line, «تناسب:», «أنواع شائعة» chips, «التفاصيل» | card CSS-sticky on the text side, fades in / holds / out (opacity) | the car rises two floors; around the shaft the offices light up bay by bay (a wave from the car's floor); a job offer letter floats in inside the car, a stroke of light signs it, it folds in three and becomes a generic work-permit card that turns to the light; five small glass skill tokens (gear · chart · globe · check · briefcase — drawn, no words) orbit it | `lift-floors` (block 230lvh) | `lift-work(-m).webp` |
| 3 | The chooser: «أي المسارين يناسبك؟», the FAQ line, two glass answers «عندك عرض عمل؟ → تأشيرة العمل» · «لسه؟ → تأشيرة البحث عن عمل» | answers rise onto the glass, `.is-active` for pointer events | the car slows and pauses between floors: a slab edge with its light line across the middle of the view; the car light dims; two soft glows bloom on the front glass behind the answers | `lift-floors` (block 170lvh, same hold) | `lift-choose(-m).webp` |
| 4 | Job seeker floor: name, short line, «تناسب:», «التفاصيل» | same card | the car stops at a floor and turns to its doors; they open onto a long gallery corridor; its doors open one after another, near to far, each onto a different city glow (the emblem colours) that spills across the floor; a brass compass floats up inside the car, its needle swings and settles on the last door, which opens widest | `lift-floors` (block 230lvh) | `lift-seeker(-m).webp` |
| 5 | Destinations: «وجهات نعمل عليها» + hint; two legs labelled with the visa names (11 + 6 countries), each a link; the big current name (aria-hidden) | sticky panel on the text side; `.is-on` = the current country (colour + weight only) | the doors close, the car rises fast above the offices; the far side of the atrium becomes a wall of glass and a real city lies behind it: one photo per country (a well-known skyline at dusk / blue hour / night — Toronto, Sydney, New York, London, Auckland, Frankfurt, Vienna, Stockholm, Paris, Ghent, Kuala Lumpur, Lisbon, Rotterdam) on a backdrop behind the curtain wall; when a country lights up (scroll, or hover / focus on its name → `lift.view`) the view crossfades to its city (~0.8 s); the backdrop sinks a little as you rise and shifts with the desktop pointer; frame, mullions and glass reflections stay in 3D in front | `lift-destinations` (sticky, a rest per country → `lift.stop`) | the same photos as plain images crossfading behind the list (`lift-city-<cc>(-m).webp`, loaded one or two countries ahead); no JS: the first city |
| 6 | «لست متأكدًا من نوع تأشيرتك؟» → /assessment/ | glass card with the compass | the car rises past the last floor; the camera lifts its eyes; mist gathers on the glass (the car enters the clouds) | `lift-thread` (shot `unsure`) | plain card on the night navy |
| 7 | The call: title, text, «اطلب استشارة» (magnetic) | centred, radial scrim | the mist clears: the rooftop above the clouds at sunrise; the car arrives, the doors slide open onto the deck and the sea of clouds, the sun lifts over the horizon and its warm light floods the car | `lift-cta` (sticky 220lvh → `lift.final`) | `lift-cta(-m).webp` |
| — | Footer | | | `footer-landing` | |

Card timing (work / seeker: 230lvh blocks, card CSS-sticky): progress 0–0.12 arrive · 0.12–0.88 hold · then out. The
letter: float in 0.08–0.26 · sign 0.26–0.44 · fold 0.44–0.66 · card turns 0.66–0.84 · leaves 0.9–1. The corridor: car
doors 0.24–0.38 · twelve doors 0.34–0.84 (one every ~0.04) · compass 0.3–0.86. Everything is a pure function of the
scroll position (except small idle drifts and the needle's spring), so it all reverses.

## The act `lift` (one act, one host)

- `createLiftAct(host)` in `src/motion/stage/acts/lift.ts`, shaders in `shaders/lift.glsl.ts`. Scenes talk to it only
  through `bridge.lift` (`shots`, `shot`, `push`, `closed`, `stop`, `cities`, `final`, `pointer`, `side`, `compact`,
  `poster`); they never import three. The car's path (shot → height, floor) is one pure function in bridge.ts, shared
  by the act and the floor counter.
- Solid 3D: the world is drawn into the act's own render target (depth, 4× MSAA, half float, mipmaps) in `prerender`;
  the act's `scene` is ONE finish pass: ACES, bloom from the target's own mips (the ceiling ring, lit offices, the
  signature, the sun), the mist (a drifting fbm veil that hides the climb through the clouds), vignette, grain.
- Built in code, no downloads: the atrium (slabs + columns + balustrades merged per material; office bays as ONE
  instanced quad mesh with an interior-mapping shader — a whole lit office behind every bay: ceiling panels, desks,
  screens, the far window — lit bay by bay by a uniform); the curtain wall (mullions merged, glass); the car (stone
  floor, steel frame, handrail, ceiling ring light, three glass sides, two sliding doors); the gallery corridor (frames
  merged, twelve door leaves instanced, glows and floor spills instanced); the letter / card (one subdivided sheet,
  folds and morph in the vertex shader, lines, signature and card face in the fragment shader); skill tokens
  (instanced, SDF icons); the compass (brass ring, dial, needle); the sky (one dome: night with the city's glow under a
  cloud deck, or the sea of clouds and the sun from above); the city photos (ONE screen quad drawn right after the sky,
  two textures crossfading, cover-fit + parallax, the inverse of the finish pass's ACES so the photos keep their colours;
  fetched when the visitor nears the destinations, current stop −1…+2 kept, decoded with createImageBitmap, uploaded in
  idle time; the procedural skylines — three cylinder layers in one mesh — stand in until the first photo is ready);
  dust (points that stream down as you rise).
- Glass is faked cheaply: fresnel × a procedural reflection of the atrium (warm floor bands, the ceiling ring, the
  blue night) + polished edges; additive over the world, no transmission pass. Steel and stone: MeshStandardMaterial
  with an environment made from a tiny code-built atrium (PMREM) — no HDRI download.
- Lights never change in number (nothing recompiles): the car's ceiling light (point, moves with the car), the night
  rim (directional, the Visa blue — at the rooftop it becomes the sun), a hemisphere fill (navy over warm). No shadow
  maps; contact shading in the shaders.
- No stutter: `prepare` builds the environment, uploads the noise texture (`initTexture`), compiles the world with the
  render target bound, then draws the whole world once (culling off) into a 1×1 target — every program, texture and
  buffer is on the GPU before the host is shown. The act is created while the visitor reads the hero (after the first
  interaction, like every act). Nothing compiles or uploads mid-scroll.

## Budgets (measured 2026-12-01, production preview, Intel iGPU, Playwright Chromium)

| Item | Budget | Measured |
| --- | --- | --- |
| draw calls per frame | ≤ 60 | 14–26 (counted on the WebGL context per frame across the page, finish pass included; the corridor floor is the peak) |
| act chunk (lift.ts + shaders, gzip, three excluded) | ≤ 60 KB | 17.8 KB (lift-thread 1.5 KB, the other scenes ≤ 0.8 KB each) |
| textures · models · HDRI | ≤ 2048², model ≤ 300 KB CC0, HDRI ≤ 1k | none downloaded: one 256² noise texture made in code; geometry and two PMREM environments in code |
| city photos (destinations) | desktop ≤ 250 KB · phone ≤ 120 KB each; never all at once; full scroll ≤ +4 MB desktop / +2 MB mobile | 13 × 2400×1350 (146–246 KB) + 13 × 864×1536 (63–120 KB); qa-weight full scroll +2.90 MB desktop / +1.35 MB mobile (fetch), initial load unchanged |
| stills | only the hero still in the initial load | hero 54 KB wide / 26 KB phone; the other ten (10–76 KB) load only on the css tier / no JS — never on the full tier (qa-weight: no image after the hero) |
| initial page weight | ≤ 1.2 MB desktop and mobile | 324 KB desktop · 296 KB mobile; 493 / 466 KB after a full scroll (three.js + the act) |
| Lighthouse mobile | Perf ≥ 90 · A11y ≥ 95 · SEO ≥ 95 · LCP ≤ 2.5 s | AR 92 · 100 · 100, LCP 1.1 s, TBT 330 ms · EN 97 · 100 · 100, LCP 1.0 s, TBT 210 ms · CLS 0 |
| smoothness (qa-fps, CPU 4×) | no long frames | phone: median 16.7 ms, p95 33.4 ms, 4–7 frames > 50 ms per run · desktop 1440×900: median 33.3 ms, p95 50 ms, 17 frames > 50 ms — the same as the «خدماتنا» desk page on this machine (33.3 / 50 / 27) and also without CPU throttling: the iGPU shares scroll compositing with WebGL. At rest 16.7 ms; the css tier scrolls at 16.7 ms. MSAA off only trimmed the p95, so it stays (thin mullions alias without it) |
| quality policy (qa-policy) | full scene everywhere | 4/4 runs: tier full, canvas drew, render scale 0.875–1 desktop / 1.375–1.5 phone |
