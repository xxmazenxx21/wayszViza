# Our Services — creative treatment: «مكتب المستشار» / "The Consultant's Desk"

Page: `/visa-services/our-services/` + `/en/visa-services/our-services/` (header panel «خدمات التأشيرات» → «خدماتنا»).
Content: brief v3 §3 (the nine services, in its order) + the hub copy of this page (title, intro, «لست متأكدًا…», the call).

## The idea

Every visa file starts on a desk. The page is the desk of our consultant, late at night: dark wood, a navy leather desk
pad, paper, a brass desk lamp, and the cool Visa blue of the city coming in through the blinds as a rim light. Nine
objects rest in the lamp's pool, one per service. The lamp clicks on; then, as you scroll, the camera glides across the
desk like a crane and the brass lamp turns its head to each object in turn — the consultant's attention. The object it
lights LIFTS off the desk, transforms in the air (the service doing its work), and settles back, changed. At the end all
nine rest together again, and the lamp narrows its light onto one spot of the pad, where the call is.

Real materials (CC0 wood and leather from Poly Haven, brass and paper built in code, an environment light built in code
from the tokens), a touch of magic, calm and premium. Nothing cartoonish. Every word is DOM: the papers carry only
abstract lines, never text.

## Rules this page keeps

- The nine services come from `src/content/visas/` (`kind: 'service'`, in their `order` = brief v3 §3): name, `short`
  line and a link to the page (`translation-attestation` → the Certified Translation page, its static route). Nothing is
  typed twice: the 3D objects are keyed by the slugs, the DOM by the collection.
- Breadcrumb (خدمات التأشيرات → خدماتنا), the title «خدماتنا» (`t.nav.visaServices`), a stronger intro, «لست متأكدًا من نوع
  تأشيرتك؟» → `/assessment/`, the call → `/consultation/?service=visa-consultation` (a file assessment is where every
  file starts). SEO: the same title / description as before.
- Same experience for every visitor (quality policy). Phones get a portrait framing (the object in the upper part of
  the screen, the card below it), never less.
- css tier (no WebGL2 / context lost) and no JS: our own stills of the desk (`scripts/render-desk-still.mjs`): the hero
  (lamp off, then a CSS «click» to the lamp-on still), one square still per service (its object transformed, in the
  light), the call. Every card and link is in the HTML; every GSAP scene still runs on the css tier.
- RTL: the layout mirrors (the object sits on the free side: view offset × side; the crane moves in the reading
  direction: the stations' order × side). The desk, the papers and their lines never mirror.
- Colours only from tokens: the lamp is `--color-area-legal` (bronze, our brass), the rim and the accents are
  `--color-accent`, the night is `--color-bg`, the pad is `--color-brand`; each service's small tint light takes an
  emblem colour of the header panel (`--color-emblem-*`).

## Storyboard

Hosts: ONE sticky stage host (`.desk__stage`) for the whole page (the `sky` / `justice` pattern): `desk-thread` measures
the `[data-shot]` sections (hero · intro · 9 services · unsure · call) → `bridge.desk.shot` (index + progress) → the
camera, the lamp and the objects. Pins: none — every held screen is CSS sticky + a scrubbed ScrollTrigger.

| § | Section | DOM | 3D (act `desk`) | Motion (scene) | css tier / no JS |
| --- | --- | --- | --- | --- | --- |
| 1 | Hero: breadcrumb, «خدماتنا», intro (the LCP, never hidden), «ابدأ استشارتك» + «اختر ما يحتاجه ملفك» ↓ | h1 words rise (data-intro on the h1 only), scrim on the text side | the desk in moonlight; the lamp CLICKS on (a short flicker), warm light spreads across the pad from the bulb outwards; the nine objects rest in the pool; desktop pointer: the camera breathes and the light leans toward it | `desk-hero` (sticky 190lvh: text leaves, the camera cranes down toward the desk → `desk.push`; the click → `desk.lit`) | `desk-hero.webp` (lamp off, LCP-safe, full screen) → CSS flicker to `desk-hero-on.webp` |
| 1b | «اختر ما يحتاجه ملفك» + one line | heading words rise | the crane travels from the wide shot to the first station | globals (`data-split`) | — |
| 3.1 | Visa consultation & file assessment | card: EN name (AR page), name, short line, «التفاصيل» | two shallow brass dishes; soft light bubbles rise from each like two voices, drift, and meet into one luminous cluster that settles between them | `desk-services`: card fades in / holds / fades out (opacity, `.is-active`), a focused link scrolls its card into place; the thread hands the act the progress | square still of the station |
| 3.2 | Document readiness | same | seven scattered sheets fly up in a swirl, align, and stack themselves into an open folder; the cover closes, three tabs slide out | same | same |
| 3.3 | Application & cover letter guidance | same | a form rises toward the camera; a fountain pen writes by itself along it; each field lights up as the pen passes | same | same |
| 3.4 | Appointment & interview preparation | same | a desk microphone lifts and turns to face you, soft rings of sound leave it; the question card beside it flips and shows its answered side | same | same |
| 3.5 | Refusal review & reapplication | same | a letter whose lines are marked one after another (the reasons); it breaks into flakes and re-forms into a clean new letter with a quiet accent mark | same | same |
| 3.6 | Appointment booking | same | a desk calendar flips its pages (fast, then slower) and stops on a lit day | same | same |
| 3.7 | Travel bookings & insurance | same | a ticket and a brass world clock lift and turn in the air; the clock's hands sweep to a new time zone | same | same |
| 3.8 | Certified translation & attestation | same | two sheets side by side: a beam of light crosses from the first to the second and its lines morph from Arabic-like strokes (right-aligned, joined, dotted) to English-like words (left-aligned) | same | same |
| 3.9 | Corporate & delegation visas | same | a pile of badge cards rises, fans out and lines up side by side like a team, each with its own tinted stripe | same | same |
| — | «لست متأكدًا من نوع تأشيرتك؟» → /assessment/ | a glass card with the compass (existing hub card, restyled) | the crane pulls back over the desk; a brass compass on the pad swings its needle and settles | `desk-thread` (shot `unsure`) | plain card |
| 3.10 | The call: title, text, «اطلب استشارة» → /consultation/?service=visa-consultation | centred, magnetic button, a soft scrim | all nine objects at rest; the camera rises over the pad; the lamp turns straight down and narrows its light to a small warm pool where the call sits | `desk-cta` (sticky 200lvh: words rise, the light narrows → `desk.final`) | `desk-cta.webp` / `-m.webp` |
| — | Footer | | | `footer-landing` | |

Card timing (each service is a block of 170lvh on wide screens, 150lvh on phones, card CSS-sticky): progress 0–0.2
the crane arrives and the lamp turns · 0.18–0.34 lift · 0.3–0.78 transform · 0.78–0.94 settle (changed). Everything is
a pure function of the scroll position, so it all reverses.

## The act `desk` (one act, one host)

- `createDeskAct(host)` in `src/motion/stage/acts/desk.ts`, shaders in `shaders/desk.glsl.ts`. Scenes talk to it only
  through `bridge.desk` (`shots`, `shot`, `push`, `lit`, `final`, `pointer`, `side`, `compact`, `poster`); they never
  import three.
- Solid 3D: the world is drawn into the act's own render target (depth, 4× MSAA, half float, mipmaps) in `prerender`;
  the act's `scene` is ONE finish pass: ACES tone mapping, a soft bloom from the target's own mip levels (the bulb, the
  bubbles, the lit fields), a macro-lens focus band around the active object (sharp there, softer toward the top and
  bottom, from the mips), vignette, grain. No second renderer, no extra pass.
- Lights (constant count, so nothing recompiles): the lamp (SpotLight: warm bronze, its cone, penumbra and target
  animated), the moon through the blinds (DirectionalLight, the Visa blue, from behind: the rim), a navy hemisphere
  fill, and one small PointLight that takes the active service's emblem tint. Environment: a tiny room built in code
  (a warm panel where the lamp is, a blue window panel) → PMREM — brass reflects the right colours, no HDRI download.
- Fake soft shadows: one instanced mesh of soft blobs under every object (they grow softer and fainter as an object
  lifts) + the lamp's pool itself. No shadow maps.
- Built in code: the desk (rounded box, Dark Wood), the pad (rounded box, Brown Leather re-tinted to the navy brand),
  the lamp (lathe base, stem, arm, shade, bulb; its head turns to aim at each station), books, a compass, the window
  with blinds (a soft shader plane), dust in the light, and the nine objects. Sheets, cards, badges and calendar pages
  share ONE paper program (MeshStandardMaterial patched with onBeforeCompile): procedural abstract lines per kind
  (lines · form · letter · Arabic → English · calendar · question card · ticket · badge · clock face), lit fields,
  highlights and morphs by uniforms; bends in the vertex shader (sheets curl in flight, calendar pages flip). Repeated
  parts are InstancedMeshes (sheets, bubbles, badges, rings, tabs, blobs).
- No stutter: `prepare` builds the environment, uploads the four textures (`initTexture`), compiles the world with the
  render target bound (so the programs match the real draw) and then draws the whole world once into the target with
  culling off — every program, texture and buffer is on the GPU before the host is shown. The act is created while the
  visitor reads the hero (after the first interaction, like every act). Nothing compiles or uploads mid-scroll.

## Budgets (measured 2026-11-30, production preview)

| Item | Budget | Measured |
| --- | --- | --- |
| draw calls per frame | ≤ 60 | design 43 with everything in view (props 14 · services 28 · finish 1); frustum culling lowers it per shot |
| act chunk (desk.ts + shaders, gzip, three excluded) | ≤ 60 KB | 17 KB |
| textures | ≤ 400 KB, after the first interaction | 158 KB: wood colour 1024² (90 KB) + normal (9 KB), leather grey 512² (32 KB) + normal (27 KB) |
| models / HDRI downloads · shadow maps | none | none (geometry + environment in code, blob shadows) |
| stills | only the hero-off still in the initial load | hero 23 KB wide / 8 KB phone; the rest load only on the css tier / no JS (squares 17–27 KB) |
| initial page weight | ≤ 1.2 MB | 229–295 KB mobile initial; ≤ 650 KB after a full scroll with three.js, the act and the textures |
| Lighthouse mobile | Perf ≥ 90 · A11y ≥ 95 · SEO ≥ 95 · LCP ≤ 2.5 s | AR and EN: 100 · 100 · 100, LCP 0.8 s, CLS ≤ 0.023 |
| smoothness (qa-fps, CPU 4×) | no long frames | phone: 0 frames > 33 ms; desktop: median 16.7 ms, p95 33.4 ms, 2 frames > 50 ms per run (hero start, one render-scale step) |

Paper lines are evaluated only for the line under each pixel; stations whose state did not change are not re-posed; the
render target only grows (a smaller render scale draws into its corner), so a scale step never reallocates the MSAA target.
