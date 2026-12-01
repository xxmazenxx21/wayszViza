# Visit visas — creative treatment: «كرات الذكريات» / "Globes of Memories"

Page: `/visa-services/visit/` + `/en/visa-services/visit/` (header panel «خدمات التأشيرات» → «تأشيرات الزيارة»).
Content: the three pages of the `visit` group (brief v3 §2: `tourist-visa`, `family-visa`, `business-visa`, in their `order`), each
with its name, the §7 short line + «تناسب:» (JSON `summary`), its common types where the JSON has them (the business visa has
none), its destinations and its link; «لست متأكدًا من نوع تأشيرتك؟» and the call.

## The idea

Every visit becomes a memory. Three magical glass globes, like snow globes, stand on a dark velvet shelf under soft
spotlights; inside each one is a tiny, detailed world. As you scroll, the camera flies INTO a globe: the glass slides past, the
miniature grows around you and you move through that world; then you rise out through the glass and dive into the next one.

- **Tourist & short visit** — an old town at golden hour: rooftops, a river with a stone bridge, a clock tower, warm windows,
  leaves of light drifting around you.
- **Family** — a winter night: a house with a lit window, snow falling, a visitor with a small suitcase walking up the path to
  meet the host at the open door (two silhouettes, no faces).
- **Business & conference** — a small conference hall: a stage with a lectern and a glowing screen (abstract light, no words),
  rows of chairs, spotlights switching on one after another, confetti of light.

In each world its card (DOM) holds the page's text and destinations; the names light up one by one, and for every name a lantern
of light appears in the world. At the end the camera is back on the shelf and the three globes glow together under the call.
Calm, cinematic, magical; nothing cartoonish; no flags, no landmarks, no words in 3D (every word is DOM).

## Rules this page keeps

- Nothing is typed twice: cards, types and destinations come from `src/content/visas/` (group `visit`, in their `order`; a build
  check fails if the group is no longer exactly these three pages), country names from `src/lib/countries.ts`, labels from i18n.
  Page copy (intro, call) lives in the view as `{ ar, en }` (content stage).
- Destinations: brief v3 §7b names "Schengen countries (Germany, France, Spain, Italy, Portugal, Switzerland…)" for the tourist
  and business visas; the JSON expands that to 16 countries for the visa pages. This hub shows the countries the brief names: the
  JSON list FILTERED by ISO code (tourist: DE FR ES IT PT CH GB US CA · business: DE FR ES IT GB US CA · family: the JSON's full
  list), in the JSON's order. A build check fails if a picked code is missing from the JSON. Each name →
  `/consultation/?type=<slug>&destination=<ISO>`.
- Links: each card → its visa page · «لست متأكدًا…» → `/assessment/` · the call → `/consultation/` (the hub spans three types: the
  form opens unfilled). SEO: title and description as before.
- Same experience for every visitor (quality policy). Phones get a portrait framing (the globes stack in depth along a steeper
  view, the world holds the upper part of the screen, the card sits at the bottom), never less.
- css tier (no WebGL2 / context lost) and no JS: our own stills (`scripts/render-globes-still.mjs`), one behind each section; every
  card and link is in the HTML; every GSAP scene still runs on the css tier (the names still light up). The stills after the hero
  are never downloaded once the canvas draws.
- RTL: the layout mirrors and so does the world (globe positions, world groups `scale.x = side`, the camera path × side).
- Colours only from tokens: the group's emblem colour `--color-emblem-visit` (the Visa blue) leads the glass rims, the night of the
  family world and the stage accents; `--color-emblem-work` (dusk amber) the spotlights, the golden hour and every warm window;
  `--color-emblem-services` (rose) the dusk sky of the old town; `--color-bg` / `--color-brand` the velvet room.

## Storyboard

Hosts: ONE sticky stage host (`.globes__stage`) for the whole page: `globes-thread` measures the `[data-shot]` sections (hero ·
tourist · family · business · unsure · cta) → `bridge.globes.shot` (index + progress) → the camera, the globes and every object.
Pins: none — every held screen is CSS sticky + a scrubbed ScrollTrigger.

| § | Section | DOM | 3D (act `globes`) | Motion (scene) | css tier / no JS |
| --- | --- | --- | --- | --- | --- |
| 1 | Hero: breadcrumb, «تأشيرات الزيارة», intro (the LCP, never hidden), «ابدأ استشارتك» + «اختر التأشيرة الأقرب لغرض زيارتك» ↓ | h1 words rise (`data-intro` on the h1 only), scrim on the text side | the velvet shelf, three globes on brass-and-wood bases under three spotlights; particles swirl inside each (leaves of light · snow · confetti); once the title is up the globes tremble and a glint runs over each glass; desktop pointer moves the key spotlight (its pool on the velvet, the highlights on the glass); scroll: the camera leans toward the first globe | `globes-hero` (sticky 200lvh → `globes.push`, the tremble → `globes.wake`) | `globes-hero(-m).webp` (eager, full screen, LCP-safe) |
| 2 | Tourist & short visit: EN name (AR page), name, short line, «تناسب:», «أنواع شائعة», «التفاصيل», «وجهات نعمل عليها» (9 names) | card CSS-sticky on the text side, fades in / holds / out (opacity); `.is-on` / `.is-reached` on the names (colour, weight, glow only) | the dive into globe 1 (the glass slides past with a flash of reflection and a lens bend); inside, golden hour over the old town: the camera glides along the river past the bridge toward the clock tower, leaves of light drift around; a lantern lights on the quays for each name; then up and out through the glass | `globes-world` (block 100lvh + 22lvh per name + 66lvh) | `globes-tourist(-m).webp` |
| 3 | Family: same card (types, 8 names) | same | out of globe 1, along the shelf, into globe 2: a winter night, snow falling; the camera follows the visitor up the path; the door opens, warm light spills on the snow, the two silhouettes meet at the door; a lantern per name along the fence | `globes-world` | `globes-family(-m).webp` |
| 4 | Business & conference: same card (no types, 7 names) | same | into globe 3: a dark hall; the spotlights switch on one after another over the stage, the screen glows, confetti of light rises; a lantern per name over the seats | `globes-world` | `globes-business(-m).webp` |
| 5 | «لست متأكدًا من نوع تأشيرتك؟» → /assessment/ | glass card with the compass | out of the last globe, back on the shelf, the camera drifts along the three globes | `globes-thread` (shot `unsure`) | plain card on the night navy |
| 6 | The call: title, text, «اطلب استشارة» (magnetic) | centred, radial scrim | the shelf framed low and wide; the three globes glow together, their particles rise | `globes-cta` (sticky 220lvh → `globes.final`) | `globes-cta(-m).webp` |
| — | Footer | | | `footer-landing` | |

Timings inside a world block (all a pure function of the scroll position, so all of it reverses): travel from the previous globe
0–0.08 · approach 0.08–0.2 · through the glass ≈ 0.22 · inside 0.3–0.82 (card 0.3–0.86, names light 0.38–0.8) · rise out through
the glass 0.84–1. Hero tremble and glint: time-based once the canvas shows and the title is up.

## The act `globes` (one act, one host)

- `createGlobesAct(host)` in `src/motion/stage/acts/globes.ts`, shaders in `shaders/globes.glsl.ts`. Scenes talk to it only through
  `bridge.globes` (`shots`, `shot`, `push`, `wake`, `lit`, `final`, `pointer`, `side`, `compact`, `poster`); they never import three.
- Solid 3D: the world goes into the act's own render target (depth, 4× MSAA, half float, mipmaps) in `prerender`; the act's
  `scene` is ONE finish pass: the glass's refraction (a ball-lens bend of the picture inside each globe's screen disc), the lens
  bend and flash while the camera crosses a glass, a gentle tilt-shift while inside a miniature, bloom from the mips, ACES,
  vignette, grain. The camera's near plane follows the scale (inside a globe it shrinks), so the miniature holds up close.
- The glass, cheaply: ONE instanced sphere mesh (the three shells): fresnel rim in the Visa blue, a procedural studio reflection
  (two soft boxes and the spotlight), a sharp highlight, additive — no transmission pass; each shell fades as the camera reaches
  it. Inside each globe an atmosphere dome (ONE instanced back-face sphere): almost clear from outside, the world's sky from
  inside (golden hour · snowy night · the hall).
- Built in code, no downloads: velvet shelf and wall (a sheen shader with the spotlight pools), bases, spotlight cones (additive);
  per world: a ground cap filling the lower globe; the old town (townhouses as ONE instanced mesh, windows in the shader; river
  with a glint shader; bridge, quays and clock tower merged; trees instanced); the winter house (merged, lit window and door as
  emission), pines instanced, the two silhouettes (merged; the visitor moves); the hall (stage, lectern, screen merged; chairs and
  seated silhouettes instanced; stage spot cones instanced). Particles: ONE instanced billboard mesh, 1350 inside the globes + 150
  dust in the spotlights = 1500. Lanterns: ONE instanced glow mesh (one per destination name).
- Our own light model in every shader (one shared chunk); each world has its own light (golden sun · moon and warm windows ·
  stage), the room its studio light. No shadow maps; contact shading in vertex colours.
- No stutter: `prepare` uploads the noise texture (`initTexture`), compiles the world with the render target bound, then draws the
  whole world once (culling off, every object visible) into a 1×1 target — every program and buffer is on the GPU before the host
  is shown. The act is created after the first interaction, while the visitor reads the hero.

## Budgets (measured 2026-12-01, production preview, Intel iGPU, Playwright Chromium)

| Item | Budget | Measured |
| --- | --- | --- |
| draw calls per frame | ≤ 60 | 15–22 (median 19 desktop · 17 phone; counted on the WebGL2 context per frame across the whole page, finish pass included) |
| act chunk (globes.ts + shaders, gzip, three excluded) | ≤ 60 KB | 16.6 KB (globes-thread 1.2 KB, the other scenes ≤ 0.7 KB each) |
| particles | ≤ 1500 | 1500 (3 × 450 in the globes + 150 dust) |
| textures · models · HDRI | ≤ 2048², model ≤ 300 KB CC0, HDRI ≤ 1k | none downloaded: one 256² noise texture made in code; all geometry in code; no environment map |
| stills | only the hero still in the initial load | hero 29 KB wide / 15 KB phone; the other eight (8–31 KB) load only on the css tier / no JS |
| initial page weight | ≤ 1.2 MB desktop and mobile | 303 KB desktop · 286 KB mobile; 471 / 455 KB after the first interaction (three.js + the act) — nothing more after a full scroll |
| Lighthouse mobile | Perf ≥ 90 · A11y ≥ 95 · SEO ≥ 95 · LCP ≤ 2.5 s | AR 99 · 100 · 100, LCP 0.8 s, TBT 70 ms, CLS 0.049 · EN 100 · 100 · 100, LCP 0.9 s, TBT 10 ms, CLS 0 · best practices 100 |
| smoothness (qa-fps, CPU 4×) | no long frames | desktop 1440×900: median 16.7 ms, p95 16.7 ms, 0 frames > 50 ms (worst 50 ms) · phone: median 16.7 ms, p95 16.7 ms, 0 frames > 33 ms |
| quality policy (qa-policy) | full scene everywhere | 4/4 runs: tier full, canvas drew, render scale 0.875–1 desktop / 1.375–1.5 phone |
