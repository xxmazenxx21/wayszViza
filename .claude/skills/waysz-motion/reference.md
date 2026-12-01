# WaysZ Motion — Scene Contracts & Page Storyboard (WaysZ Visa)

Scenes: `src/motion/scenes/<name>.ts`, opted in with `data-scene="<name>"`.
Home is built directly in `HomePage.astro`; other pages copy patterns from the Motion Lab.
The contracts below were written for the WaysZ pages: the scenes, acts and shaders are all here (our toolkit), the
`views/...` files they mention are in the WaysZ repo — open them there as working examples.
Media files and search terms: skill **waysz-media** (shot list).

---

## Scene contracts

### preloader — logo "Take-off" (home only, first visit per session) — KEEP AS IS

Rendered by `BaseLayout` when the page passes `preloader`. Dispatches `waysz:intro-done`.

### hero-takeoff — Home §1.2 "In the sky"

```html
<div class="flight theme-dark" data-flight>
  <div class="flight__stage" aria-hidden="true"></div>   <!-- WebGL canvas host: sticky for the whole flight -->
  <section class="hero" data-scene="hero-takeoff" data-depth-scene data-waypoint>
    <div class="hero__sticky">
      <div class="hero__media" aria-hidden="true">
        <div class="hero__plate"><BgVideo name="hero-clouds" mobile="hero-clouds-m" eager /></div>
        <img class="hero__cloud hero__cloud--far"  data-depth="0.3" data-src="/media/img/cloud-2.webp" alt="" />
        <img class="hero__cloud hero__cloud--near" data-depth="0.8" data-src="/media/img/cloud-1.webp" alt="" />
        <div class="hero__veil"></div>
      </div>
      <div class="hero__scrim" aria-hidden="true"></div>
      <div class="hero__content container"><div class="hero__text">
        <h1 class="hero__title" data-intro><span class="hero__line">…</span><span class="hero__line">…</span></h1>
        <p class="hero__lead">…</p>
        <div class="hero__actions">…</div>
      </div></div>
    </div>
  </section>
  <ImageSequence … veil />   <!-- overlaps the hero's last screen (margin-block-start: -100lvh) -->
</div>
```

- Entrance (after the intro): headline WORDS rise from a mask; lead + buttons are never hidden (LCP) and
  only settle 28px on a first visit. Then `startFlightStage(env)`.
- Scroll: the hero is 190lvh tall with a sticky 100lvh inner (no pin). Progress 0→1 = the camera pushes
  into the clouds and ends in a white-out exactly when the journey pins.
- `full` (WebGL): video + clouds + rays are drawn by the stage (`.is-live` hides `.hero__media`).
  `css`: the video, the two cloud photos (`data-src`, fetched after the entrance) and `.hero__veil` do it.
- The logo mark is NOT in the hero — the intro already showed it. (Motion Lab keeps the old logo hero
  as `hero-logo`.)

### image-sequence — Home §1.2b "The Journey"

```html
<ImageSequence id="journey" name="takeoff" frames={140} mobile="takeoff-m" mobileFrames={70} label="…" veil>
  <p class="seq__caption" data-at="0.14">…</p>
  <p class="seq__caption" data-at="0.4">…</p>
  <p class="seq__caption" data-at="0.64">… <a class="seq__more" href="/about/">…</a></p>
</ImageSequence>
```

Pinned (pin 1 of 3); scrolling plays the take-off frame by frame; the three captions are the brief's §1.2
intro paragraph cut at its own punctuation. With `veil` the first 10% clears the cloud white-out and the
last 12% climbs back into it, ending in the page background colour.

### areas — Home §1.3 (`views/home/Areas.astro`)

```html
<section class="areas" data-scene="areas" data-waypoint>
  <div class="areas__view" data-depth-scene>
    <div class="areas__stage stage-host"></div>            <!-- WebGL act "wipe" -->
    <header class="areas__intro"><h2 class="areas__title">…</h2></header>
    <article class="area theme-dark" data-side="left|right" style="--hue; --justify; --focus">
      <div class="area__media"><div class="area__photo" data-depth="0.35"><Image data-focus /></div></div>
      <div class="area__scrim"></div>
      <div class="area__body"><div class="area__text"><svg class="area__icon"/><h3 class="area__name"/><p class="area__copy"/><a class="area__link"/></div></div>
    </article> ×4
    <div class="areas__ticks"><span/>×4</div>
  </div>
</section>
```

One sticky screen, 4.4 "units" of scroll: title on the page colour (we are still in the cloud) → each area in
turn, resting between transitions. With WebGL: cloud wipe · liquid displacement · light sweep · iris
(`wipe.glsl.ts`); css tier: clip-path wipes of the same `<img>`s. Photos never mirror — `data-side` says where
the text goes. No JS: stacked full-screen cards.

### media-reveal — Home §1.4 (`views/home/Why.astro`) · About §4.1

`.why__track > .why__view (.reveal__media > .reveal__inner, .why__shade, .reveal__text) + .why__list > .reason[data-icon]`.
The media opens from a cabin-window shape to full screen; the heading travels from the middle of the window
to its place; then the `.reason` items arrive, each icon with its own movement (`iconTimeline`). Wide + tall
screens: all inside one sticky screen, scrubbed. Small screens: reveal scrubbed, items enter while scrolling
over the held photo.

### globe-route — Home §1.5 (`views/home/How.astro`)

`.how__track > .how__view (.how__poster, .how__stage.stage-host, .how__scrim) + .how__content (.how__title, .how__route > .how__line + ol.how__steps > .step)`.
The plane flies three hops across the night globe (act "globe") and each `.step` gets `.is-active` when the
plane reaches its stop; the HTML line + plane under the steps mirrors it (and is the whole route on the css
tier, over the still `earth-poster.webp`). Wide: sticky screen with rests at each stop. Small: the globe holds
the top of the screen, the steps scroll over it. Waiting steps are dimmed to 0.62 (still AA).

### approach — Home §1.6 (`views/home/Cta.astro`) · reuse for Contact §5

Photo settles as the section arrives (scale + y, scrubbed), headline rises by words once, CSS-animated
approach lights (`.cta__lights span`, perspective from `--i`) run only while `.is-live`. Buttons: `data-magnetic`.

### boarding-pass — Home §1.7 (`views/home/Visa.astro`)

`.pass__scroll` (scroll tilt: rotationX 46° → 0) > `.pass__shadow` + `.pass.theme-light[data-site=visa]`
(pointer tilt + `.pass__shine`) with `.stamp` (lands once, small impact). The notches are a CSS mask, so the
shadow is its own layer.

### footer-landing — every page

Runway centre line decelerates with the last stretch of scroll (scrubbed), threshold lights come on, the logo
wings rise and the plane comes down onto its spot.

### page-hero — Immigration hero (`views/immigration/Hero.astro`) · reuse for any group / inner page

`.phero > .phero__sticky (.phero__window > .phero__plate[data-depth] > BgVideo + .phero__scrim) + .phero__content (crumb, h1[data-intro], lead, actions)`.
165lvh section with a sticky screen (no pin): headline by words on load; scrolling closes the footage into a
cabin-window shape that sinks into the night. The next section overlaps the last 34lvh.

### journey-route — Immigration "the journey" (`views/immigration/Journey.astro`)

`.journey__route > svg.journey__sky (path.journey__ghost + path.journey__trail) + .journey__plane + ol.journey__stops > li.stop[style="--x; --y"]`.
No pin, no sticky. The SVG is stretched over the route box (`preserveAspectRatio="none"`), so the plane is an
HTML element placed from the path's own points; stops sit ON the path (keep `STOPS` and `PATH` in sync) and
light up (`.is-active`) when the plane passes; icons draw once. RTL mirrors the SVG. Small screens: vertical line.

### dossier — Immigration services (`views/immigration/Services.astro`)

`.dossier > .dossier__view (.dossier__head + ul.dossier__track > li.sheet.theme-light)`. Wide: CSS sticky screen +
one scrubbed trigger slides the track (× `env.dir`); the section's height is set from the track's width on
every refresh. Sheets tilt and sit low at the edges, settle upright in the middle; a focused link scrolls its
sheet to the middle. Small screens / no JS: a plain grid of sheets.

### explore-globe — Immigration "Explore the world" (`views/immigration/Explore.astro`)

`.explore > .explore__head (h2, lead, .combo: input[role=combobox] + ul[role=listbox]) + .explore__globe (.explore__poster, .explore__stage.stage-host, .explore__pad, .explore__tip, .explore__zoom) + .explore__foot > .explore__msg[aria-live] > .explore__card`.
The scene owns the combobox, the pointer on `.explore__pad` (`touch-action: pan-y`: horizontal drag rotates,
vertical drag scrolls the page; tap / click selects; ctrl + wheel or the buttons zoom) and the welcome message
(DOM, words only). The act `explore` draws the globe and is driven through `ExploreControls`
(`pick · hover · drag · release · zoom · flyTo · setAuto · setLayout`). Borders + act load at `top 250%`.
css tier (no WebGL): `earth-borders-poster.webp` + the same list and message, no flight. `.is-live` on the
section = the globe is interactive. Selecting a country also fills `[data-destination-chip]` and adds
`?destination=<ISO>` to `a[data-consult]` anywhere on the page.
Borders (`scripts/build-borders.mjs`, Natural Earth, Egypt's point of view) — **client decision: Israel does not
exist on the globe.** Its territory is merged into Palestine: ONE country «فلسطين» / "Palestine" (ISO `PS`) covering
the whole area (clicking anywhere there → «أهلاً بك في فلسطين» / "Welcome to Palestine"); the Golan Heights stay with
Syria. No `IL` in the data, the list, the name overrides or the copy; the build fails if `IL` reappears or a
contested test point (Tel Aviv, Haifa, Beersheba, Eilat, Gaza, Ramallah, East Jerusalem → `PS`) moves.

### code-hero — Software hero, "Code in flight" (`views/software/Hero.astro`)

`.chero > .chero__sticky (.chero__media > .chero__plate > BgVideo + .chero__scrim, .chero__codebox > pre.code, .chero__stage.stage-host, .chero__content (crumb, h1[data-intro], lead, actions))`.
180lvh section with a sticky screen (no pin). Entrance with or without WebGL: the characters of the code (DOM spans; whole
tokens on small screens) fly in from depth and land, the headline rises by words; lead + buttons are never hidden.
When it has settled (`bridge.code.settled`) the act `glyphs` takes over when WebGL is on: the scene measures every
character (`measureCode`) and the act lands one instanced glyph on each, adds the swarm and the pointer field, and
flies the code away with `bridge.code.leave` (scroll, reversible). css tier: the lines lift off as DOM elements.
The backdrop shader repeats the plate box (`--plate-top`, `--plate-h`) and the three layers of `.chero__scrim` —
change them together. `<Code lines>` renders any decorative code block (LTR, aria-hidden, tokens with `data-col`).

### code-forge — Software services (`views/software/Services.astro`)

`.forge > .forge__view (.forge__head (h2, .forge__ticks) + ul.forge__list > li.svc[data-fx] (.svc__text + .svc__fx > .win (.win__bar, .win__code > .win__run + pre.code, .win__out > .mock)))`.
One paused timeline per service, driven only by scroll: the code assembles from flying characters, a highlight walks
down its lines, and the result builds itself from the parts marked `data-pop · data-grow · data-from="x,y,rot" ·
data-dim · data-hide · data-stroke` (in DOM order, or at `data-t`); `{{bad|good}}` in a code line makes characters
that fly out and get replaced. Wide: CSS sticky screen (`.is-scrub`, height from `--n`), the services take turns
(opacity, never visibility); the first code assembles while the section arrives. Small: each window is scrubbed as
it crosses the screen. The timelines are built only when the section is near (one per frame): nothing at page load.
No JS: a list, every window finished.

### build-steps — Software "how we work" (`views/software/Process.astro`)

`.steps > .steps__media[data-depth] + .steps__scrim + .steps__content (.steps__head, .steps__route > .steps__line > .steps__fill + ol.steps__list > li.bstep (.bstep__node, num, name, text, code.bstep__call))`.
No pin. The line fills with scroll (horizontal on wide screens, growing from the reading side; vertical on small
ones); a step gets `.is-active` when the line reaches it and its decorative call types in once (ScrambleText, Latin).

### ask-box — Software closing box (`views/software/Missing.astro`)

Once in view: the box settles, its line of code types in (ScrambleText, Latin), the heading rises by words.

### legal-thread — Legal page, the 3D scales behind every section (`views/LegalPage.astro`)

`.legal.theme-dark > .legal__stage.stage-host[data-scene=legal-thread] + .legal__body > section[data-shot] × 7`.
The host is `position: sticky` for the whole page (the body starts with `margin-block-start: -100lvh`), so ONE act
(`justice`) draws behind every section. The scene only measures: which `[data-shot]` section the middle of the
screen is in and how far (`bridge.justice.shot` → camera), the dip of light at the cut into the colonnade (`veil`)
and whether the consult section has arrived (`final` → the last weight → perfect balance). All of it is a function
of the scroll position, so it reverses. Section order is fixed: hero · services · colonnade · why · how · faq · consult.
css tier (no WebGL) / no JS: `.scales-still` images (our render: `node scripts/render-scales-still.mjs`);
they fade out while `.legal__stage.is-drawing`. Text always sits on a DOM scrim, never on the bare canvas.

### legal-hero · legal-weights · legal-colonnade · legal-why · legal-how · legal-faq · legal-consult

- **legal-hero** (`views/legal/Hero.astro`): 170lvh, sticky screen. Nothing is hidden on load (the headline is the
  LCP on phones): its two lines settle with a transform; scroll lets the text leave while the camera orbits.
- **legal-weights** (`views/legal/Services.astro`): `.lsvc-sec > .lsvc__view (.lsvc__head (h2 + .lsvc__tray > button.lsvc__tick) + ul.lsvc__list > li.lsvc[data-fx] (.lsvc__fx > svg + .lsvc__text))`.
  Sticky screen on every screen size; the services take turns and `bridge.justice.count` says how many weights are
  on the pan; hover / focus on a tray button sets `justice.focus` (that weight drops early), click scrolls to it.
  Each `data-fx` (beam · gather · warm · sign · status · merge) has one paused timeline built in `moment()`.
  `path[data-engrave]` is also what the act engraves on that service's weight.
- **legal-colonnade** (`views/legal/Help.astro`): sticky screen; `bridge.justice.walk` walks the camera between the
  columns and each `.lhelp__item[data-side]` gets a beat from the side of its column (× `env.dir`).
- **legal-why**: heading by words, four reasons, the sealed file `.file[data-spotlight]` (covers open only inside the
  pointer's light through a CSS mask on `--mx / --my`; a slow CSS sweep on touch). **legal-how**: the `build-steps`
  line without the code calls. **legal-faq**: runs beside `accordion`; makes closed answers `inert` (they hold links).
  **legal-consult**: heading by words; the balance is the thread's work.

### events-thread — Events page, the theatre behind every section (`views/EventsPage.astro`)

`.gala.theme-dark > .gala__stage.stage-host[data-scene=events-thread] (.gala__still--curtain, .gala__still--hall) + .gala__body > section[data-shot] × 11`.
Same pattern as `legal-thread`: the host is sticky for the whole page and ONE act (`gala`) draws behind every section.
The thread writes `gala.shot` (section + progress → camera node), `open` (the hero's sticky progress draws the curtain),
`carpet` (unrolls ahead of the walk: services → expo → arrivals → down the aisle), `flashes`, `led` and `veil` (the dip
that hides the two camera cuts: hero → foyer, foyer → stage). Section order is fixed: hero · services · expo · arrivals ·
register · interpret · types · roof · how · faq · consult. css tier / no JS: two stills of our own render (closed curtain,
the hall: `node scripts/render-gala-still.mjs`), swapped by `.is-hall`, faded while `.is-drawing`.

### events-hero · events-program · events-expo · events-arrivals · events-badge · events-interpret · events-types · events-roof · events-how · events-faq · events-consult

- **events-hero** (`views/events/Hero.astro`): 270lvh sticky; title + lead centred in the follow spot ON the closed
  curtain, painted at once (LCP); the text leaves while the curtain opens; camera: seats → over the hall → to the stage.
- **events-program** (`Services.astro`): the ten cards in two walking columns; per card once: a light sweep, the gold rule,
  the icon draws. The cards themselves never move (the even column has a CSS offset).
- **events-expo** (`Expo.astro`): sticky (the view and the text are two sticky layers on wide screens; the text scrolls over
  the view on small ones). Progress → `gala.plan` then `gala.booths` (0…`GALA_BOOTHS`). Legend link hover / focus →
  `gala.booth`; the act raycasts the four labelled stands and calls `gala.onHover`. css tier: an SVG plan fills in.
- **events-arrivals** (`Arrivals.astro`): split-flap board (decorative). Latin: one tile per character (padded widths);
  Arabic: one tile per WHOLE word. Each flip = four clipped layers (static top / bottom, falling old top, rising new
  bottom). Boots once, then the status column flips by scroll stage (`data-states`); a running cell finishes before a new flip.
- **events-badge** (`Register.astro`): progress → `gala.badge`, `gala.scan`, `gala.seats` (seats stay lit afterwards).
  `.greg__pad` (touch-action: none, only over the badge) → `gala.grab` (host NDC). css tier: HTML badge, elastic swing.
- **events-interpret** (`Interpret.astro`): two beats in one sticky screen (opacity, `.is-active`): sound waves
  (`gala.waves`) + an SVG headset + a sentence that turns AR ↔ EN by whole words (loop only while on screen); then the LED sweep.
- **events-types** (`Types.astro`): staircase progress (a rest on each type) → `gala.turn` (0…7) turns the turntable; the
  DOM type at the front by opacity; `path[data-engrave]` is engraved on its medallion.
- **events-roof** (`Roof.astro`): wide: sticky, four corner labels (links) + `gala.beams` (the four beams meet on the stage);
  css tier: SVG lines draw instead. Small: a grid of labels, beams while the section passes.
- **events-how**: tickets (audiences) once + the `build-steps` line. **events-faq**: like `legal-faq`.
- **events-consult** (`Consult.astro`): sticky progress → `gala.final`: the spots converge, the curtain closes (0.1 → 0.9),
  applause flashes. The act multiplies the curtain's `open` by the finale, so scrolling back opens it again.

### services-sky — Services page, the night sky behind every section (`views/ServicesPage.astro`)

`.sky.theme-dark > .sky__stage.stage-host[data-scene=services-sky] (.sky__still--scatter, .sky__still--all, .sky__tip) + .sky__body (hero · directory · unite · ask) ` then the Home call.
Same pattern as `legal-thread`: the host is sticky for the whole page and ONE act (`sky`) draws behind every section.
The thread writes `sky.focus` (the visible area under the middle of the screen, or -1) and `sky.box` (the screen rect of
that area's `.area__sky` window, of `.unite__sky` in the finale, else the whole screen): the act flies the camera so that
constellation — or the whole sky — fits that box. So the layout decides where the stars go (RTL needs nothing; the
constellations never mirror). It also writes `night`, the pointer over `[data-sky-pad]` (the act reports the star under it:
a label, a click → `sky:pick` → its card), and on desktop adds a short star trail behind the plane cursor.
Stars are numbered like `src/data/services.ts` (`data-star` on the cards). css tier / no JS: `sky-scatter` (hero, the canvas
starts from exactly it), `sky-all` (css tier: behind the hero once the title settles and the finale; plain stars elsewhere) and one `sky-<area>` still per area window (alpha):
`node scripts/render-sky-still.mjs`.

### services-hero · services-directory · services-unite

- **services-hero** (`views/services/Hero.astro`): 165lvh sticky; the huge title and the §2 intro are painted at once (LCP),
  the title settles while the stars gather (the act's `uAssemble`, 3.6 s); scroll → text leaves, `sky.push`.
- **services-directory** (`Directory.astro`): the tab links become an ARIA tab list (roving tabindex, arrows follow the
  reading direction, automatic activation, `?area=` in and out via replaceState). A change is two steps: the leaving areas
  fade, then the layout changes, the page returns to the directory top and the staying cards fly with Flip while the
  arriving ones rise. The beam (`.tabs__beam`) is moved between tabs with Flip: the selected tab, or under «الكل» the area
  being read (scroll spy), whose colour the bar takes (`data-here`). Cards: pointer / focus → `sky.hot`. Legal chips: `--lit`
  in sequence on every entry. Event types: CSS double marquee (a hidden list carries the text for screen readers).
- **services-unite** (`Unite.astro`): 300lvh sticky; progress = `sky.unite`; each part of the sentence gets `.is-on` when
  its arc draws (`UNITE` in bridge.ts), the closing line when the ring closes. Heading by words once.

### cabin — WaysZ Visa Home «مقعد الشباك» (act `cabin`, scenes cabin-thread · cabin-hero · cabin-help · cabin-services · cabin-window · home-destinations · cabin-cta)

```html
<div class="cabin theme-dark">
  <div class="cabin__stage stage-host" data-scene="cabin-thread" aria-hidden="true"></div>   <!-- ONE sticky host -->
  <div class="cabin__body">                                                                  <!-- margin-top: -100lvh -->
    <section data-scene="cabin-hero" data-shot>…</section>      <!-- 0 -->
    <section data-scene="cabin-help" data-shot>…</section>      <!-- 1 -->
    <section data-scene="cabin-services" data-shot>…</section>  <!-- 2 -->
  </div>
</div>
<section data-scene="home-extras">…</section> <section data-scene="home-types">…</section>                 <!-- §1.5b · §1.5c, DOM -->
<section data-scene="home-finder">…</section> <section data-scene="home-why">…</section>                  <!-- §1.5d · §1.5e, DOM -->
<section data-scene="home-steps">…</section>                                                               <!-- §1.6, DOM -->
<div class="hwin theme-dark">                                                                              <!-- §1.6b → §1.6c -->
  <div class="hwin__stage stage-host" data-scene="cabin-window" data-views="5,5,6,7,8,9"></div>
  <div class="hwin__body"><section data-scene="home-destinations" data-shot="destinations">…</section>
    <section data-scene="home-testimonials" data-shot="audience">…</section></div>
</div>
<section data-scene="accordion home-faq">…</section>
<section data-scene="cabin-cta"><div class="ccta__stage stage-host"></div>…</section>   <!-- finale host -->
```

- `createCabinAct(host, 'journey' | 'window' | 'finale', desktop)` — one act, three hosts, ONE shared world (geometry,
  materials, view textures, render target); the host that has the canvas sets the views, shades, light and camera.
  The window and finale acts are created in idle time right after the stage boots — nothing builds mid-scroll.
- The world is code: a sidewall tile with its window hole (ring mesh bent onto the fuselage cylinder), the bezel tunnel
  lofted from a superellipse, the shade, bins + ceiling (one swept profile), the mood strip, the floor; repeated parts
  are `InstancedMesh`es. Depth: drawn into the world's own render target (depth, 4× MSAA, half float) in `prerender`;
  each act's `scene` is one finish pass. The plastic receives the light of the nearest windows (their view's average
  colour × how open the shade is) in a patched standard material; the stipple normal map is rendered once on the GPU.
- The view: the pane shader traces the eye ray through the glass to a plane behind the window (`FOCUS`: uv offset +
  plane height per view) → true parallax with the head (mouse). Two views per pane for crossfades.
- Footage: `motion/loops.ts` (no three) — `getLoops().want(owner, play, preload)`; at most two videos play, the rest
  pause; frame ids bump on requestVideoFrameCallback and the act uploads only then, into storage the poster allocated
  (same size). Video time is never set by scroll. Loops start after the first interaction (with the stage).
- Bridge `cabin`: `shot` 0…3 (journey sections) · `enter` 0…1 · `rest` 0…3 (service windows) · `exit` · `stop` (region
  position) · `regions` · `wshot` 0…2 (destinations · audience) · `finale` · `pointer` · `side` · `compact` · `poster`
  · `frames` (written by loops.ts). Views: 0 sky · 1–4 services (4 = a photo) · 5–9 regions.
- RTL: the framing mirrors (camera offsets × side, view offset), the footage never does.
- css tier / no JS: renders `cabin-hero(-m)` · `cabin-wide(-m)` from `scripts/render-cabin-still.mjs` (`?cabin=hero|wide`),
  real posters in CSS windows (`views/home/Window.astro`) for the services, the regions and §1.8.

### airport — WaysZ Visa Services «رحلة في المطار» (act `airport`, scenes airport-thread · airport-hero · airport-rests · airport-faq · airport-cta)

```html
<div class="tt theme-dark">
  <div class="tt__film" aria-hidden="true">                                   <!-- ONE sticky film layer -->
    <picture class="tt__still">…approach frame 1…</picture>                   <!-- LCP-safe background, no JS -->
    <canvas class="tt__canvas"></canvas>                                      <!-- 2D: css tier / until WebGL draws -->
    <div class="tt__stage stage-host" data-scene="airport-thread"></div>
  </div>
  <div class="tt__body">                                                      <!-- margin-top: -100lvh -->
    <section data-scene="airport-hero" data-shot>…</section>                  <!-- 0 approach → door cut -->
    <section data-scene="airport-rests" data-shot>…9 services…</section>      <!-- 1 hall → light cut -->
    <section data-scene="airport-rests" data-shot>…signs + 9 categories + «لست متأكدًا…»…</section>   <!-- 2 gates → dims -->
  </div>
</div>
<section data-scene="accordion airport-faq">…</section>                       <!-- calm, no footage -->
<section class="tcta" data-scene="airport-cta"><div class="tcta__stage stage-host"></div>…</section>   <!-- finale host -->
```

- Real footage at full quality: four chapter VIDEOS (`public/media/video/airport-{approach,corridor,gates,takeoff}[-m].mp4`,
  H.264, 20 fps, a keyframe every 4 frames, no B-frames), driven by ONE shared `Reel` (`motion/reel.ts`): each fetched whole
  as a Blob; `seek(c, progress)` stores the target, the ticker eases to it and PLAYS forward (0.25–4×), seeks backwards /
  on jumps (one in flight, newest wins); requestVideoFrameCallback bumps a frame id. Dev counter: `?debug=reel`.
  Loading: nothing but the hero poster before the first interaction → the hero + corridor → one chapter ahead.
- `createAirportAct(host, 'journey' | 'finale', desktop)` — one act, two hosts; ONE full-screen quad, 1 draw call, two
  plate textures whose image is the chapter's `<video>` (uploaded only on a new frame, linear, no mipmaps). The act sets
  `ratio: { max: 2, min: 1 }` (stage: an act may bound its own render scale). Shader: cover-fit at 1:1, a light
  per-chapter match, very light vignette, faint grain; cuts: door (frosted panels slide apart, lit sky edges) · light
  (a band of Visa sky light, × reading direction); exit (fades to navy); FINALE: window mullions with their own parallax.
- Bridge `airport`: `journey` / `finale` plates (`a`/`b` bitmaps + ids + chapters, `mix`, `wipe`, `push`, `exit`) ·
  `pointer` · `side`. The scenes own scroll; the act only draws.
- airport-rests: per-card scrubbed arrive (× env.dir) → rest → leave; the outgoing card is gone before the next arrives;
  opacity only; gate signs (zone letter + group) switch per zone; a focused link scrolls its card into place.
- css tier: the same videos on the 2D canvases at the device pixel ratio (cross-fades, CSS mullions in §2.4). No JS:
  each chapter's poster behind its section, cards in plain flow.

### atlas — WaysZ Visa Service Details «خريطة الرحلة» (act `atlas`, scenes atlas-thread · atlas-hero · atlas-destinations · atlas-rise · atlas-steps · atlas-docs · atlas-cta)

```html
<div class="atlas theme-dark">
  <div class="atlas__stage stage-host" data-scene="atlas-thread" aria-hidden="true"
       data-dest="DE,FR,…" data-legs="0" data-mood="visit|study|work|residence|network"></div>   <!-- ONE sticky host -->
  <div class="atlas__body">                                                        <!-- margin-top: -100lvh -->
    <section data-scene="atlas-hero" data-shot="hero">…</section>
    <section data-scene="atlas-rise" data-rise="stage" data-shot="types">…</section>   <!-- optional -->
    <section data-scene="atlas-destinations" data-shot="destinations">…</section>      <!-- optional -->
    <section data-scene="atlas-rise" data-shot="benefits">…</section>                  <!-- optional -->
    <section data-scene="atlas-rise" data-shot="audience">…</section>
  </div>
</div>
<section data-scene="atlas-steps">…</section> <section data-scene="atlas-docs">…</section>
<section data-scene="accordion atlas-rise">…</section>                                 <!-- no canvas -->
<section class="acta" data-scene="atlas-cta"><div class="acta__stage stage-host" data-dest… ></div>…</section>   <!-- finale host -->
<section data-scene="atlas-rise">…</section>                                            <!-- «تابع رحلتك» -->
```

- `createAtlasAct(host, borders, config, 'journey' | 'finale')` — one act, two hosts. The WORLD (map, land mask, borders,
  the page's fills / outlines / routes / sprites) is built once per page and shared (reference-counted); the finale act is
  added in idle time after the stage boots. Config from the hosts' data attributes (`readAtlasConfig` in bridge.ts);
  services: every destination of brief §1.6b in the `network` mood.
- Bridge `atlas`: `shots` (names of the journey sections this page has — optional blocks skip their poses) · `shot`
  (index + progress, from atlas-thread) · `push` 0…1 (hero) · `stop` (destinations: 0…n−1, fractions = flying) ·
  `takeoff` 0…1 (finale) · `pointer` · `side` · `compact` · `poster` (`?atlas=hero|finale`).
- Camera poses: hero (globe on the free side, slow drift) · types (the planet rises behind the cards, veiled) ·
  destinations (slerp of the facing between countries, a step back on long hops / between legs, closer for small
  countries) · benefits (the whole map behind the grid, veiled) · audience (steps back, then fades to plain night as the
  host leaves). Finale: a frame built so Egypt sits on the near cap and the route to the first destination leaves the
  horizon on a curve away from the text; the horizon line is placed from the globe's projected radius.
- Moods: scene parameters only (sun side / strength, city lights, atmosphere, route height / speed, pulses, drift, stars).
- Measured: 10 draw calls (journey), 9 (network), 13 (finale). The routes are analytic: the sprite shader rides the same
  curve and the head of each route's own pulse. No depth buffer: everything over the sphere fades behind the horizon.
- Destinations DOM: chips are links (consultation prefilled with the category and the country), `.is-on` = the visited
  one (colour only, every name readable); the big name above the list is aria-hidden. A focused chip scrolls to its rest.
- css tier / no JS: stills from `scripts/render-atlas-still.mjs` (`atlas-<slug>(-m)` per category, `atlas-network(-m)`,
  `atlas-finale`). The wide stills are panoramas with the globe in the middle: `object-position` puts it on the free side
  in both directions (a map never mirrors).

### desk — WaysZ Visa «خدماتنا» «مكتب المستشار» (act `desk`, scenes desk-thread · desk-hero · desk-services · desk-cta)

```html
<div class="desk theme-dark">
  <div class="desk__stage stage-host" data-scene="desk-thread" aria-hidden="true"></div>   <!-- ONE sticky host, whole page -->
  <div class="desk__body">                                                                 <!-- margin-top: -100lvh -->
    <section data-scene="desk-hero" data-shot="hero">…</section>                           <!-- sticky 190lvh -->
    <section data-shot="intro">…</section>
    <section data-scene="desk-services"><li class="dsvc" data-shot="svc">…</li> ×9</section>   <!-- 170lvh each, card sticky -->
    <section data-shot="unsure">…</section>
    <section data-scene="desk-cta" data-shot="cta">…</section>                             <!-- sticky 200lvh -->
  </div>
</div>
```

- `createDeskAct(host)` — a night desk built in code (Poly Haven wood + leather, brass, paper), nine stations on an arc in
  front of a brass lamp (DESK_SERVICES order = brief v3 §3; `DESK_TINT` = each service's emblem colour). Solid 3D: own render
  target (depth, 4× MSAA, half float, mipmaps) + ONE finish pass (ACES, bloom from the mips, macro focus band, vignette, grain).
  Lights never change in number: lamp spot (aims at the station; the head turns, the shade points) · moon (side-back rim) ·
  hemisphere · one bounce point light (warm, tinted by the active service). Environment: a tiny token room → PMREM. Blob
  shadows. One paper program (patched MeshStandardMaterial: procedural abstract lines per kind, lit fields, highlights, the
  Arabic → English morph, bends, the refusal letter's flakes). `prepare`: textures, environment, compile with the target bound,
  one full draw with culling off — nothing uploads mid-scroll.
- Bridge `desk`: `shots` · `shot` (thread) · `push` (hero) · `lit` (the click, desk-hero) · `final` (call) · `pointer` · `side` ·
  `compact` · `poster` (`?desk=hero|hero-on|cta|svc-<n>`). Each station: lift 0.18–0.34 · transform 0.3–0.8 · settle 0.8–0.95
  of its block; objects stay transformed after their block (a pure function of the scroll position).
- css tier / no JS: `scripts/render-desk-still.mjs` → `desk-hero(-m)` (lamp off, LCP) → CSS flicker to `desk-hero-on(-m)`,
  `desk-svc-<slug>` squares beside the cards (native lazy; `display:none` once the canvas painted), `desk-cta(-m)`.

### lift — WaysZ Visa «تأشيرات العمل» «المصعد الزجاجي» (act `lift`, scenes lift-thread · lift-hero · lift-floors · lift-destinations · lift-cta)

```html
<div class="lift theme-dark">
  <div class="lift__stage stage-host" data-scene="lift-thread" aria-hidden="true"><div class="lift-counter">…</div></div>   <!-- ONE sticky host + the floor counter -->
  <div class="lift__body">                                                                <!-- margin-top: -100lvh -->
    <section data-scene="lift-hero" data-shot="hero">…</section>                          <!-- sticky 200lvh -->
    <section class="lblock lfloor" data-scene="lift-floors" data-shot="work">…</section>  <!-- 230lvh, screen sticky -->
    <section class="lblock lchoose" data-scene="lift-floors" data-shot="choose">…</section>   <!-- 170lvh -->
    <section class="lblock lfloor" data-scene="lift-floors" data-shot="seeker">…</section>
    <section data-scene="lift-destinations" data-shot="dest"><li data-city="CA">…</li>…</section>   <!-- a rest per country -->
    <section data-shot="unsure">…</section>
    <section data-scene="lift-cta" data-shot="cta">…</section>                            <!-- sticky 220lvh -->
  </div>
</div>
```

- `createLiftAct(host)` — the atrium in code (unmirrored: −z the atrium, +x the car's doors; RTL mirrors the whole world with
  `root.scale.x = side`). Office bays: ONE `InstancedMesh` of quads, the room drawn by an interior-mapping shader (panels, carpet,
  desks, screens, night window, blinds), lit by `uLit` with staggered thresholds and a wave from the car's floor. Glass: fresnel ×
  procedural reflection, additive. Steel / stone: standard materials with two code-built PMREM rooms (night · dawn, swapped under
  the mist). Own render target (depth, 4× MSAA, half float, mipmaps) + one finish pass (ACES, bloom from mips, mist, vignette,
  grain). `prepare`: noise `initTexture`, environments, compile with the target bound, `initRenderTarget`, one draw into a 1×1 target.
- Bridge `lift`: `shots` · `shot` (thread) · `push` · `closed` (hero) · `stop` · `cities` (destinations) · `final` (call) ·
  `pointer` · `side` · `compact` · `poster` (`?lift=hero|work|choose|seeker|dest|cta`). `liftFloor(shots, shot, stop, n)` = the car's
  floor — the act's height AND the DOM counter (the counter lights when the doors shut and runs on the css tier too).
- Phases: work (letter in 0.08–0.26 · signature 0.26–0.44 · folds 0.44–0.64 · card 0.62–0.7 · turn 0.66–0.84 · leaves 0.9–1) ·
  seeker (car doors 0.24–0.38 · twelve doors from 0.34, one every 0.04 · compass 0.3–0.86) · unsure (mist 0.42–1) · cta (mist clears
  0–0.38 · doors 0.32–0.62 · sunrise). Measured: 14–26 draw calls per frame.
- css tier / no JS: `scripts/render-lift-still.mjs` → `lift-<shot>(-m)`; only the hero still is eager; the others are data-src,
  loaded by lift-thread when their section comes near and the canvas is not painting (never on the full tier); `<noscript>` copies.

### islands — WaysZ Visa «الإقامة والاستثمار» «جزر الحياة الجديدة» (act `islands`, scenes isles-thread · isles-hero · isles-blocks · isles-bridges · isles-cta)

```html
<div class="isles theme-dark">
  <div class="isles__stage stage-host" data-scene="isles-thread" aria-hidden="true"></div>   <!-- ONE sticky host -->
  <div class="isles__body">                                                               <!-- margin-top: -100lvh -->
    <section data-scene="isles-hero" data-shot="hero">…</section>                         <!-- sticky 200lvh -->
    <section class="iblock" data-scene="isles-blocks" data-shot="home">…</section>        <!-- 240lvh, screen sticky -->
    <section class="iblock" data-scene="isles-blocks" data-shot="invest">…</section>      <!-- 240lvh -->
    <section class="iblock" data-scene="isles-blocks" data-shot="coast">…</section>       <!-- 220lvh -->
    <section data-scene="isles-bridges" data-shot="bridges"><li data-dest="MT">…</li>…</section>   <!-- a rest per country -->
    <section data-shot="unsure">…</section>
    <section data-scene="isles-cta" data-shot="cta">…</section>                           <!-- sticky 220lvh -->
  </div>
</div>
```

- `createIslandsAct(host)` — three floating islands in code (lawn cap + faceted rock in one mesh each, vertex colours), our own
  light model in every shader (wrapped low sun, Visa-blue rim on vertical faces only, hemisphere, haze). Neighbourhood: houses
  (ONE instanced mesh, windows / door in the shader, `uLit` thresholds), trees (instanced, growth in the vertex shader), the
  family's silhouettes (merged). City block: ONE instanced box raised floor by floor in the vertex shader; the network = ONE
  instanced ribbon (quadratic arcs built in the vertex shader). Coast: villa / pier merged, sea shader, trees. Bridges: the ribbon
  program in world space, ends unprojected from `isles.labels`. Key (merged, emissive) + halo; the hero veil is a camera-held quad
  behind the key (depth keeps the key in front). Own render target (depth, 4× MSAA, half float, mipmaps) + one finish pass
  (tilt-shift band from the mips, bloom, ACES, vignette, grain). RTL: island positions × side, island groups `scale.x = side`.
- Bridge `isles`: `shots` · `shot` (thread) · `push` · `turn` (hero) · `reach` · `labels` · `labelsId` (destinations) · `dock` ·
  `final` (call) · `pointer` · `side` · `compact` · `poster` (`?isles=hero|home|invest|coast|bridges|cta`).
- Phases: hero (turn 1.25 s after the canvas shows + the title is up, clouds part over 2.6 s; scroll forces both) · home (trees
  0.04–0.5 · windows 0.1–0.6 · door 0.55–0.7 · lean-in 0.42–0.95) · invest (rise 0.05–0.62 · network 0.45–0.86) · coast (villa
  lights 0.08–0.4) · bridges (bridge k over [k, k + 0.6] of its rest) · unsure (drift 0–60 %) · cta (drift → 100 % by 0.4 · key 0.15–0.6).
- css tier / no JS: `scripts/render-isles-still.mjs` → `isles-<shot>(-m)`; only the hero still is eager; the others are data-src,
  loaded by isles-thread when their section comes near and the canvas is not painting (never on the full tier); `<noscript>` copies.

### globes — WaysZ Visa «تأشيرات الزيارة» «كرات الذكريات» (act `globes`, scenes globes-thread · globes-hero · globes-world · globes-cta)

```html
<div class="globes theme-dark">
  <div class="globes__stage stage-host" data-scene="globes-thread" aria-hidden="true"></div>   <!-- ONE sticky host -->
  <div class="globes__body">                                                                <!-- margin-top: -100lvh -->
    <section data-scene="globes-hero" data-shot="hero">…</section>                          <!-- sticky 200lvh -->
    <section class="gblock" data-scene="globes-world" data-shot="tourist" data-world="0">…<li class="gcard__stop" data-dest="DE">…</section>
    <section class="gblock" data-scene="globes-world" data-shot="family" data-world="1">…</section>      <!-- 166lvh + 22lvh per name -->
    <section class="gblock" data-scene="globes-world" data-shot="business" data-world="2">…</section>
    <section data-shot="unsure">…</section>
    <section data-scene="globes-cta" data-shot="cta">…</section>                            <!-- sticky 220lvh -->
  </div>
</div>
```

- `createGlobesAct(host)` — a velvet shelf (sheen shader with the spotlight pools), three bases, spotlight cones, and three glass
  globes (ONE instanced shell: fresnel, procedural studio reflection, key highlight, glint sweep, additive — no transmission; ONE
  instanced back-face atmosphere dome per globe: a coloured haze from outside, the world's sky from inside, depth-writing so the room
  disappears once inside). Worlds in globe space (radius 1, ground at −0.32), groups `scale.x = side`: the old town (instanced
  townhouses with windows in the shader, river shader, merged tower / bridge / quays, instanced trees), the winter house (merged,
  emissive windows and door, instanced pines, the visitor and the host as moving / toggled silhouettes), the hall (merged stage and
  screen, instanced chairs and audience, stage spots in the shared cone mesh). ONE particle mesh (1500: leaves · snow · confetti ·
  dust), ONE glow mesh (lanterns per destination name, the door's spill, stage pools). Camera: room poses + Catmull-Rom keyframes
  per world that pass THROUGH the glass; the near plane shrinks inside. Own render target + one finish pass (ball-lens bend inside
  each globe's screen disc, crossing flash, tilt-shift inside, bloom, ACES, vignette, grain).
- Bridge `globes`: `shots` · `shot` (thread) · `push` · `wake` (hero) · `lit` / `count` (per world, the names lit) · `final` (call) ·
  `pointer` · `side` · `compact` · `poster` (`?globes=hero|tourist|family|business|cta`). `GLOBE_WORLDS` = page order.
- Phases per world block: travel 0–0.08 · approach 0.08–0.2 · glass ≈ 0.22 · inside 0.3–0.82 (card 0.28–0.87, names 0.38–0.8) · out
  0.84–1. Family: visitor walks 0.3–0.76, door 0.48–0.62. Business: spots 0.34–0.7. Hero tremble + glint: time-based after the title.
- css tier / no JS: `scripts/render-globes-still.mjs` → `globes-<shot>(-m)`; only the hero still is eager; the others are data-src,
  loaded by globes-thread when their section comes near and the canvas is not painting; `<noscript>` copies.

### destinations (Motion Lab) — sticky cards that stack

Kept for the Motion Lab; Home uses `areas`.

### route-steps — Service template steps · About §4.4 (Home uses `globe-route`)

Existing contract (route path + `.route__plane` + `.step.is-active`). v2: optional map/photo background
behind the route; the plane may be a `<Lottie mode="loop">` inside `.route__plane`.

### boarding-gate (Motion Lab)

`.pass` + `path.pass__perf` + `.stamp`. Home uses `boarding-pass`.

### text-scrub · services-filter · accordion · form-flight

Unchanged (see Motion Lab).

---

## Page storyboard (waysz-visa.com)

Brief part 01 «ثانيًا: موقع WaysZ Visa» (structure) + part 04 (copy). Every row is TODO: fill Media + Motion when the
section is designed, then mark it BUILT. Reuse the scene contracts above (they were built for WaysZ; the view
paths they name live in the WaysZ repo) or add new scenes.

| Brief § | Section                                   | Media | Motion                                                        |
| ------- | ----------------------------------------- | ----- | ------------------------------------------------------------- |
| —       | Intro                                     | logo  | `preloader` (unchanged) — BUILT (kept from WaysZ)              |
| —       | Header                                    | —     | transparent over the hero, glass after 80px, mobile menu, «خدمات التأشيرات» submenu (two groups) — BUILT |
| 1       | Home · Hero (title, subtitle, 2 buttons + the alternative title) | act `cabin`: window W0 at blue hour, the shade slides up on arrival, the mouse is the head · loop `sky` · still `cabin-hero(-m).webp` | `cabin-thread` (one sticky host, hero → §1.5) · `cabin-hero` (sticky 210lvh: words rise, text leaves, the camera leans in, alternative title on the text side) — BUILT |
| 1.1     | Home · how we help                        | act `cabin`: the camera eases back into the cabin (the wall of windows, the bins) · still `cabin-wide(-m).webp` | `cabin-help` (sticky 260lvh, the three phrases underlined in turn) — BUILT |
| 1.2–1.5 | Home · the four services                  | act `cabin`: the camera glides window to window, each service looks out on its own real loop (consult · docs · form) or photo (lounge) · CSS windows with the posters (css tier) | `cabin-services` (sticky 560lvh: enter + 4 rests → `cabin.enter` / `cabin.rest`, panels by opacity) — BUILT |
| 1.5b    | Home · extra services (5 cards)           | Pexels photos (5) + glass panels                               | `home-extras`: cards rise in turn (scrubbed) — BUILT |
| 1.5c    | Home · «ما غرض رحلتك؟» (9 categories in 4 groups + «لست متأكدًا…» → /assessment/) | Pexels photos (`visa-*.jpg`, 9) | `home-types`: a glass tab bar (ARIA tabs), choosing one brings its cards up — BUILT |
| 1.5d    | Home · «محتار تبدأ منين؟» (→ /assessment/) | Pexels photo (passport) + glass cards                          | `home-finder`: sample question cards lift away and settle on a suggested visa (plays when in view) — BUILT |
| 1.5e    | Home · «أكثر من تجهيز أوراق» (5 points)    | Pexels photo (glass terminal, CSS sticky) + glass rows         | `home-why`: a line of light runs across each row + icons draw (scrubbed), heading CSS-sticky — BUILT |
| 1.6     | Home · help steps (4)                     | Pexels photo (control tower at dusk) | `home-steps`: a flight path draws with the scroll, the plane rides its head, steps light — BUILT |
| 1.6b    | Home · «وجهات نرافقك إليها» (countries by region → /consultation/?destination=) | act `cabin` (window host `.hwin__stage`): the view outside W0 crossfades to each region's loop (europe · namerica · oceania · asia · caribbean) · CSS windows with the posters (css tier) | `cabin-window` (thread: destinations → audience) · `home-destinations` (sticky, a rest per region → `cabin.stop`) — BUILT |
| 1.6c    | Home · «من تجارب عملائنا» (placeholders, `showTestimonials`) | act `cabin`: the camera steps back, the cabin dims into navy | `home-testimonials`: glass cards rise into place (scrubbed) — BUILT |
| +       | Home · FAQ (8, brief v3 §19.1)            | —     | `accordion` + `home-faq` — BUILT |
| 1.8     | Home · start-consultation CTA             | act `cabin` (finale host): the shade comes down halfway, a warm reading light · loop `sky` · CSS window (css tier) | `cabin-cta`: words rise, magnetic button — BUILT |
| 1.9     | Home · «جزء من WaysZ» (link to waysz.org) | WaysZ gate photo | `boarding-pass` reused, reversed (WaysZ Visa → WaysZ), amber via `[data-brand="main"]` — BUILT |
| —       | Footer                                    | logo  | `footer-landing` (runway + touchdown) — BUILT (kept from WaysZ) |
| 2       | Visa Services · intro (title + intro)     | act `airport`: a drone approach to the terminal at dusk, then the glass doors (door cut) · video `airport-approach` | `airport-thread` (one sticky film layer, hero → §2.2) · `airport-hero` (sticky 240lvh: words rise, text leaves) — BUILT |
| 2.1     | Visa Services · the nine services         | act `airport`: the blue-lit travelator corridor, then a light cut · video `airport-corridor` | `airport-rests` (sticky, a scrubbed rest per card) — BUILT |
| 2.2     | Visa Services · nine categories (4 gate zones) + «لست متأكدًا…» | act `airport`: the moving walkway through the glass concourse, fades to navy · video `airport-gates` | `airport-rests` (DOM gate signs A–D, gate codes on the cards) — BUILT |
| +       | Visa Services · FAQ (5, §19.2)            | —     | `accordion` + `airport-faq` (no footage) — BUILT |
| 2.4     | Visa Services · request-consultation CTA  | act `airport` (finale host): a plane takes off at sunset beyond a big terminal window · video `airport-takeoff` | `airport-cta` (sticky 240lvh; the call rises as the plane leaves the ground; magnetic button) — BUILT |
| 3       | Visa detail template (brief v3 §6: hero · 2b types · 2c destinations · 2d benefits · audience · help · documents · FAQ · call) — 9 categories + 9 services, «خريطة الرحلة» | act `atlas`: the night Earth with the page's countries lit and routes from Egypt (categories: their group's mood · services: the «network» world of §1.6b); the finale horizon with a plane of light · stills `atlas-<slug>(-m)` · `atlas-network(-m)` · `atlas-finale` | `atlas-thread` (one sticky host, hero → audience) · `atlas-hero` (sticky 200lvh) · `atlas-rise` (types staged from depth · benefits icons draw · audience · FAQ · «تابع رحلتك») · `atlas-destinations` (sticky, a rest per country → `atlas.stop`) · `atlas-steps` (numbered route) · `atlas-docs` (checklist ticks + «ملف جاهز» seal) · `atlas-cta` (sticky 230lvh → `takeoff`) — BUILT |
| 3b      | Our services «خدماتنا» (`/visa-services/our-services/`: hero · «اختر ما يحتاجه ملفك» · the 9 services of §3 · «لست متأكدًا…» · call) — «مكتب المستشار» | act `desk`: a consultant's desk at night (wood, navy leather, brass lamp, paper); the lamp clicks on, the crane glides station to station, each object lifts, transforms, settles; the call: the light narrows on the pad · stills `desk-hero(-on)(-m)` · `desk-svc-<slug>` · `desk-cta(-m)` | `desk-thread` (one sticky host, whole page) · `desk-hero` (sticky 190lvh, the click → `desk.lit`) · `desk-services` (170lvh blocks, sticky cards by opacity) · `desk-cta` (sticky 200lvh → `desk.final`) — BUILT |
| 3a      | Visit visas «تأشيرات الزيارة» (`/visa-services/visit/`: hero · the three pages of the group with their §7b destinations · «لست متأكدًا…» · call) — «كرات الذكريات» | act `globes`: three glass globes on a velvet shelf; the camera flies INTO each (an old town at golden hour · a winter house where two people meet · a conference hall whose spots switch on), a lantern per lit name; back on the shelf the globes glow together · stills `globes-<shot>(-m)` | `globes-thread` (one sticky host) · `globes-hero` (sticky 200lvh, tremble → `globes.wake`) · `globes-world` (a block per world, names → `globes.lit`) · `globes-cta` (sticky 220lvh → `globes.final`) — BUILT |
| 3c      | Work visas «تأشيرات العمل» (`/visa-services/work/`: hero · the two visas of the group · the chooser · §7b destinations · «لست متأكدًا…» · call) — «المصعد الزجاجي» | act `lift`: a glass lift rising through an endless atrium at night (offices light up, a letter becomes a permit card, a pause between floors, a corridor of opening doors, skylines behind a curtain wall, the clouds, a rooftop at sunrise) · stills `lift-<shot>(-m)` | `lift-thread` (one sticky host + floor counter) · `lift-hero` (sticky 200lvh, doors → `lift.closed`) · `lift-floors` (230 / 170lvh blocks, held by opacity) · `lift-destinations` (a rest per country → `lift.stop`) · `lift-cta` (sticky 220lvh → `lift.final`) — BUILT |
| 3d      | Residence & investment «الإقامة والاستثمار» (`/visa-services/residence-investment/`: hero · the three pages of the group · §7b destinations of the investment programs · «لست متأكدًا…» · call) — «جزر الحياة الجديدة» | act `islands`: three floating islands at dusk like architects' models (a key of light turns, the clouds part; a neighbourhood lights up, a city block rises, a coast with a glittering sea; bridges of light to the DOM names; the islands drift together, the key settles beside the button) · stills `isles-<shot>(-m)` | `isles-thread` (one sticky host) · `isles-hero` (sticky 200lvh, the turn → `isles.turn`) · `isles-blocks` (240 / 220lvh blocks, held by opacity) · `isles-bridges` (a rest per country → `isles.reach` + `isles.labels`) · `isles-cta` (sticky 220lvh → `isles.final` + `isles.dock`) — BUILT |
| 13      | About · intro · vision / mission · values · how we work · WaysZ & WaysZ Visa · numbers & certificates · CTA | — (DOM) | globals (`data-split`, one `data-reveal` per section, `data-draw` on the WaysZ → WaysZ Visa route) · `about-sheets` (the five values settle like paper sheets, once) · `about-stats` (counters count up once) — BUILT |
| 19.4    | Contact · intro · items · branches · follow us · quick buttons · consultation + tool cards | — (DOM) | globals only (`data-split`, `data-reveal`, `data-magnetic`) — BUILT |
| 19.5–7  | Privacy · Terms (views/legal/LegalDoc) · 404 | — (DOM) | legal: `data-split` title + one fade · 404: CSS only (the wrong turn draws, the plane bobs) — BUILT |
| 11      | Find your visa · the assessment tool (`/assessment/`, brief v3 §11) | — (DOM) | `paper-assess`: a deck of paper question cards, live — a deck of question cards; the answered card turns over its top edge, the next rises; back plays it reversed; the result settles with a lift, its route draws (DrawSVG). Builds the cards itself (real buttons, focus to each heading); rules in `src/lib/assessment.ts` — BUILT |
| 12      | Consultation · intro + the application sheet (every §12 field) + §4.8 warning | — (DOM) | `paper-sheet` (heading words rise, the sheet is laid on the desk — transforms only; part rules draw once) + `form-flight` (plane on success, shake on error); success state + prefill: the view's script + `src/lib/forms.ts` — BUILT |

Pins: Home may use 3 and uses 0 — the hero, §1.1 and §1.2–1.5 are CSS sticky + scrub. Other pages: max 2 (Visa Services, the
visa detail template, «خدماتنا» and «تأشيرات العمل» use 0).
Home concept and budgets: `docs/home-creative-treatment.md` · Visa Services: `docs/visa-services-creative-treatment.md` · Visa detail
template: `docs/visa-detail-creative-treatment.md` · «خدماتنا»: `docs/our-services-creative-treatment.md` · «تأشيرات العمل»: `docs/work-creative-treatment.md`.

## What to reuse on the next pages

| Need                                   | Take                                                                                   |
| -------------------------------------- | -------------------------------------------------------------------------------------- |
| Services: header photo per area tab    | the `wipe` act (pass the tab photos; set `bridge.areas.progress` from the tab index)   |
| Service template: steps                | `globe-route`'s HTML line + `.step.is-active` (without the globe) or `route-steps`     |
| About: opening                         | `media-reveal` as is (`.reveal__media`, `.reveal__text`, optional `.reason` items)     |
| About: values / "why" lists            | `iconTimeline` icons from `media-reveal.ts`                                            |
| Contact: header                        | `approach` (photo + words + magnetic buttons)                                          |
| A block of decorative code             | `views/software/Code.astro` + `splitChars` / `measureCode` in `motion/code-glyphs.ts`  |
| A result that builds itself on scroll  | the `data-pop / grow / from / dim / hide / stroke` parts of `code-forge` (`buildTimeline`) |
| A solid 3D model in the stage          | the render-target pattern of `acts/justice.ts` (`prepare` + `prerender`), its spring physics and camera nodes |
| A cloth / curtain in 3D                | `curtainVertex` in `shaders/gala.glsl.ts` (pleats + analytic normal + hem lag) — no CPU physics |
| Bloom without an extra pass            | the `gala` render target: `generateMipmaps` + `LinearMipmapLinearFilter`, `textureLod` taps in the finish shader |
| A grabbable 3D object on a rope        | the badge in `acts/gala.ts`: verlet rope in camera space + a hinged card, a DOM pad that sends the pointer through the bridge |
| A drawn moment that plays with scroll  | `moment()` in `legal-weights.ts` (one paused timeline per `data-fx`)                   |
| Any dark photo section                 | `data-depth-scene` + `data-depth` on the photo wrapper, scrim gradient, `.link-arrow`  |
