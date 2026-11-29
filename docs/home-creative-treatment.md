# Home — creative treatment: «مقعد الشباك» / "The Window Seat"

## The idea

You are in the window seat at blue hour. The cabin around you is a real 3D space, built in code: curved sidewall
panels, the deep plastic bezel of an aircraft window, a double pane that catches a faint reflection of the cabin, a
pull-down shade in its slot, the overhead bins with their mood light. No airline, no logo, no livery:
it is *your* flight. Through the windows you see REAL footage: short seamless loops that play by themselves. Scroll
never touches video time (nothing is scrubbed, so nothing stutters); scroll moves the camera and the scene.

- Arrival: the shade is half down; as you settle in, it slides up and the clouds at dusk appear, the wing below.
  With a mouse, your hand is your head: the frame and the view outside move with different depth (true parallax).
- §1.1: the camera eases back from the glass into the cabin while you read.
- §1.2–1.5: the camera glides along the wall, window to window. Each service looks out on its own real scene.
- After the services the page leaves the cabin for calm, real travel photography with glass and soft light.
- §1.6b: back at the window. Each region slides past outside: Paris, New York, Sydney harbour, Kuala Lumpur, a
  Caribbean shore, while its countries light up beside the glass.
- §1.8: the shade comes down halfway, a warm reading light comes on, and the call rises.

Tone: calm, real, premium. Natural colours in the footage (exposure and white balance only); the Visa blue lives in
the UI (buttons, lines, the mood-light strip), never as a tint over the footage. Different from Visa Services on purpose:
there the film is scrubbed by scroll; here it plays, and you are the camera.

## Rules this page keeps

- Content, section order, links and interactions of Home are unchanged (brief v3 §4, §19.1, §19.3).
- 3D never carries text. Every word is DOM over a scrim (AA). The canvas is `aria-hidden`.
- Same scene for every visitor (quality policy). Phones get a portrait framing, never less.
- css tier (no WebGL2 / context lost) and no JS: our own renders of the cabin, real posters in CSS windows, the photos;
  every GSAP scene still runs and the page is complete without the canvas.
- RTL: the framing mirrors (the window sits on the free side), the footage never does. Arabic split by words only.

## Storyboard

Hosts (one renderer, the canvas goes to the most visible host):
- `.cabin__stage` — CSS sticky behind hero → §1.1 → §1.2–1.5 (act `cabin`, mode `journey`; scene `cabin-thread`).
- `.hwin__stage` — CSS sticky behind §1.6b → §1.6c (mode `window`; scene `cabin-window`).
- `.ccta__stage` — §1.8 (mode `finale`; scene `cabin-cta`).
Between them (§1.5b → §1.6, FAQ) there is no canvas: DOM, photos, glass, GSAP.

| § | Section | DOM | 3D (act `cabin`) | Media | Motion | css tier / no JS |
| --- | --- | --- | --- | --- | --- | --- |
| — | Intro | logo | — | — | `preloader` (unchanged) | — |
| Hero | title + lead + 2 buttons; the alternative title takes the screen as you scroll | h1 words rise (`data-intro` on the h1 only); lead + buttons are the LCP, never hidden | window W0 close up on the free side; shade half down → slides up when the canvas first draws; pointer = head (camera moves, the view is a plane far behind the glass → parallax); scroll pushes in a little | loop `sky` (blue-hour clouds, white wing) | `cabin-hero` (sticky 210lvh, scrubbed) | render `cabin-hero(-m).webp`, full screen |
| 1.1 | «كيف نساعدك…» + paragraph; the three problems underline in turn | text on a scrim | the camera eases back from the glass into the cabin: the wall of windows receding, the bins and their mood light | `sky` in every window | `cabin-help` (sticky 260lvh) | render `cabin-wide(-m).webp` |
| 1.2–1.5 | name (AR + EN) + text + link, one service per rest | panels stacked, opacity only; focus scrolls to its rest; ticks | the camera glides to W1 and then window to window (W1…W4); each window shows its service | `consult` (folder handed over) · `docs` (papers into a binder) · `form` (a form filled on a clipboard) · `lounge` photo (an empty lounge at sunset) | `cabin-services` (sticky, 4 rests + tail) | the poster of each window in a CSS window, cross-faded with the panels |
| 1.5b | title + text + five cards → detail pages | five photo cards with a glass panel | — | photos: refusal review · calendar · terminal at night · proofreading · boardroom | `home-extras`: cards rise in turn (scrubbed) | the same cards |
| 1.5c | title + text + 9 categories in 4 groups + «لست متأكدًا…» → /assessment/ | glass tab bar (ARIA tabs), photo cards (existing visa-* photos) | — | existing photos | `home-types`: a group's cards rise and fade in, one after another | every group with its heading |
| 1.5d | title + text + «ابدأ التقييم» (magnetic) | a passport photo with glass question cards over it (sample of brief v3 §11, aria-hidden) | — | photo: passport + toy plane | `home-finder`: an answer is picked, the card lifts away, the next rises, it settles on the suggestion | the settled card |
| 1.5e | title + text + five points | glass rows over a glass-terminal photo; heading sticky on wide screens | — | photo: glass terminal | `home-why`: a line of light runs across each row from the reading side, its icon draws (scrubbed) | rows drawn |
| 1.6 | four steps | a flight path through the steps over a blue-hour control tower | — | photo: control tower at dusk | `home-steps`: the path draws with the scroll, a plane rides its head, each step lights | path drawn |
| 1.6b | title + text + countries by region (links → `/consultation/?destination=`) | region name + country pills; region index (wide) / ticks | back at W0: one rest per region; the view outside crossfades to the region's loop | `europe` (Paris at dusk) — both European rows · `namerica` (Manhattan at twilight) · `oceania` (Sydney harbour at dusk) · `asia` (KL Tower at dusk) · `caribbean` (a Caribbean shore at sunset) | `home-destinations` (sticky, a rest per region) + `cabin-window` | the region's poster in a CSS window |
| 1.6c | 3 testimonials (`showTestimonials`) | glass cards | the camera steps back and dims into navy before the host leaves | — | `home-testimonials` | same cards |
| FAQ | 8 questions (brief v3 §19.1) | accordion | — | — | `accordion` + `home-faq` | all answers open |
| 1.8 | title + text + «ابدأ استشارتك» (magnetic) | text on a scrim | W0: the shade comes down halfway, a warm reading light comes on | `sky` | `cabin-cta` | CSS window with the `sky` poster; its CSS shade still comes down (GSAP) |
| 1.9 | «جزء من WaysZ» | boarding pass | — | `visa-gate.jpg` | `boarding-pass` (unchanged) | same |

Pins: none. Every held screen is CSS sticky + a scrubbed ScrollTrigger (hero, §1.1, §1.2–1.5, §1.6b).

## The act `cabin` (one act, three hosts, one world)

- `createCabinAct(host, 'journey' | 'window' | 'finale')` in `src/motion/stage/acts/cabin.ts`, shaders in
  `shaders/cabin.glsl.ts`. Scenes talk to it only through `bridge.cabin`; they never import three.
- The world is built once per page and shared by the three hosts (whichever host has the canvas sets the window views,
  the shades, the lights and the camera). Geometry is all code: one sidewall tile with its window hole (a ring mesh bent
  onto the fuselage cylinder), the bezel tunnel lofted from a superellipse, the shade,
  the bins, the mood strip, ceiling and floor. Repeated parts are `InstancedMesh`es.
- Depth: the shared canvas has none, so the world is drawn into the act's own render target (depth, 4× MSAA, half
  float) in `prerender`; the act's `scene` is one full-screen finish pass (highlight shoulder that leaves footage
  untouched, sRGB, vignette, grain, the fade into page navy at host exits). Still one renderer.
- The view outside: each pane shader traces the eye ray through the glass to a plane far behind the window and samples
  the footage there, so the frame and the view part with real parallax. The inner pane adds a faint two-layer cabin
  reflection (double glazing) and the breather hole; the frame darkens the view at its seal.
- Light: the dusk HDRI already shipped (`dusk-env.hdr`, Poly Haven, CC0) as environment, a cool fill, the accent mood
  strip, and the windows themselves: every wall, bezel and shade fragment receives the colour of the nearest windows'
  views (their average colour, × how open the shade is). The finale adds a warm reading light. No shadow maps.
- Plastic stipple is a procedural normal map (canvas, at runtime). Colours come from the tokens (`token()`).
- Video in WebGL (`src/motion/loops.ts`, no three): muted, inline, looping `<video>`s, created when a scene asks for
  them; at most two play at a time, the others are paused; a frame is uploaded only when requestVideoFrameCallback
  says a new one is presented (fallback: per tick once the first frame is decoded). Video time is never set by scroll.
- No stutter: every view texture is filled with its poster (same size as its video), the shaders compiled and every
  buffer uploaded (one draw into a 1×1 target) in `prepare`, in idle time after the first interaction, long before the
  hosts come on screen. A presented video frame then goes through texImage2D of the `<video>` — the call the browser
  copies GPU to GPU (texSubImage2D into immutable storage falls back to a CPU copy, measured at ~17 ms a frame on an
  integrated GPU).

## Media

Loops: 6–8 s, crossfaded at the loop point (seamless), H.264. Desktop 1080×1080 (the window is portrait and the view
moves with the head, so a square crop covers it), phones 720×1080 portrait crops. Poster = frame 1 (WebP, same size).
Natural colours: no grade beyond exposure. Sources and checks: `docs/media-credits.md`.

| View | Source | Shows |
| --- | --- | --- |
| `sky` | Mixkit 4204 (Free License), 1080p | blue-hour clouds from a window seat, a plain white wing (no livery) |
| `consult` | Pexels 8814711, 1440p | a folder handed across a desk, a pen, hands only |
| `docs` | Pexels 7710493, 1440p | papers sorted into a binder, hands only |
| `form` | Pexels 8060739, 1440p | a form filled in on a clipboard, from above |
| `lounge` (photo) | Pexels 18741376 | an empty lounge at sunset |
| `europe` | Pexels 7206450, 1080p | Paris roofs and the Eiffel Tower at dusk |
| `namerica` | Pexels 36244245, 1440p | Manhattan at twilight |
| `oceania` | Pexels 36924506, 1440p | Sydney harbour, the bridge and the Opera House at dusk |
| `asia` | Pexels 38272677, 1440p | KL Tower behind palms at dusk (slowed to 0.7×) |
| `caribbean` | Pexels 37841337, 1440p | a Caribbean shore at sunset |

Photos (Pexels): refusal review 7735699 · calendar 11773871 · terminal at night 30782813 (cropped above the passport) ·
proofreading 8036339 (cropped clear of readable lines) · boardroom 29625510 · passport 346793 · glass terminal 38706328 ·
control tower 15054421.

## Budgets (measured in the PR report)

| Item | Budget |
| --- | --- |
| draw calls per frame | ≤ 40 |
| models | none (geometry in code) |
| textures | ≤ 2048²: posters / views 1080² (720×1080 on phones), stipple 512², HDRI 256×128 |
| one loop | ≤ 1.5 MB desktop · ≤ 0.8 MB phone |
| videos decoding at once | ≤ 2 |
| initial page weight (no interaction) | ≤ 1.2 MB desktop and phone (stills as WebP; loops start after the first interaction) |
| full scroll | ≤ 12 MB desktop · ≤ 6 MB phone |
| Lighthouse mobile | Performance ≥ 90 · Accessibility ≥ 95 · SEO ≥ 95 · LCP ≤ 2.5 s |
| scroll | no long frames under CPU 4× (`qa-fps`) |
