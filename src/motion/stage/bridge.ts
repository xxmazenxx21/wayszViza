/**
 * Shared state between the DOM scenes (which own scroll) and the WebGL stage (which only draws).
 * Scenes write, the stage reads every frame. No three.js import here, so scenes stay light.
 */
export const flight = {
  live: false,                               // true while the WebGL stage is drawing the flight
  mix: 0,                                    // 0 = hero plate (video) · 1 = journey plate (image sequence)
  push: 0,                                   // hero scroll progress 0…1 (camera pushes into the clouds)
  veil: 0,                                   // 0…1 cloud white-out
  veilPage: 0,                               // 0 = warm cloud white · 1 = page background (end of the journey)
  speed: 0,                                  // 0…1 light streaks on the journey
  frame: null as ImageBitmap | null,         // current journey frame (decoded)
  frameFocus: 0.5,                           // horizontal focal point of that frame (0…1)
  frameId: -1,                               // changes whenever `frame` changes
};

/** Home §1.3 — written by scenes/areas.ts, read by acts/wipe.ts */
export const areas = {
  progress: 0,                               // 0 = intro (page colour) · 1…4 = the four photos; fractions = mid-transition
  hold: 0,                                   // 0…1 across the whole section (slow push-in)
};

/** Home §1.5 — written by scenes/globe-route.ts, read by acts/globe.ts */
export const route = {
  head: 0,                                   // 0…3: position of the plane along the three hops
  enter: 0,                                  // 0…1: the globe rising into view
  side: 1 as 1 | -1,                         // which side of the screen the globe sits on (1 = right)
  compact: false,                            // small screens: globe in the upper half
  poster: false,                             // dev only (?globe=poster): whole globe centred, to re-render the still
};

type Listener = (live: boolean) => void;
const listeners = new Set<Listener>();

/** Scenes use this to switch between their own 2D/CSS rendering and the stage. */
export function onStageLive(fn: Listener) {
  listeners.add(fn);
  fn(flight.live);
}
export function setStageLive(live: boolean) {
  if (flight.live === live) return;
  flight.live = live;
  listeners.forEach((fn) => fn(live));
}

/**
 * Immigration page — "Explore the world". Handed to scenes/explore-globe.ts by acts/explore.ts once the globe
 * is ready. The scene owns the DOM (pointer, combobox, message); the act owns the 3D (rotation, picking, flight).
 * Positions are CSS pixels inside the stage host.
 */
export interface ExploreControls {
  pick(x: number, y: number): string | null;   // country id (ISO alpha-2) under a point, or null
  hover(id: string | null): void;              // highlight a country
  drag(dx: number, dy: number): void;          // rotate by a pointer movement
  release(vx: number, vy: number): void;       // let go with a velocity (px/s) → inertia
  zoom(factor: number): void;                  // multiply the zoom (clamped)
  flyTo(id: string, onLand: () => void): void; // turn to the country, fly the plane from Egypt, then call back
  setAuto(on: boolean): void;                  // gentle rotation while idle
  setLayout(side: 1 | -1, compact: boolean): void;
}

/**
 * Software page hero — "Code in flight". Written by scenes/code-hero.ts, read by acts/glyphs.ts.
 * The scene measures where every character of the DOM code sits (CSS pixels inside the stage host); the act
 * lands one instanced glyph on each of them, so the canvas can take over from the DOM without a jump.
 */
export interface CodeGlyph { ch: string; x: number; y: number; tone: number }   // x, y: top-left of the character cell · tone: 0 ink · 1 accent · 2 string · 3 dim
export interface CodeLayout { glyphs: CodeGlyph[]; cellW: number; lineH: number; fontPx: number; family: string; weight: string }
export const code = {
  layout: null as CodeLayout | null,
  version: 0,                                // changes whenever `layout` is measured again (resize)
  settled: false,                            // the DOM entrance has finished: the canvas may take over
  leave: 0,                                  // hero scroll progress 0…1: the code lifts off and flies away
  plate: [0, 1] as [number, number],         // footage box behind the screen: top offset and height, in screen heights
};

/**
 * Legal page — "From uncertainty to balance". Written by scenes/legal-thread.ts (the page), legal-weights.ts
 * (the six services) and legal-colonnade.ts (the walk between the columns); read by acts/justice.ts.
 * Sections, in page order: 0 hero · 1 services · 2 colonnade · 3 why · 4 how · 5 faq · 6 consult.
 */
export const justice = {
  shot: 0,                                   // section index + progress inside it (0…7): moves the camera
  count: 0,                                  // how many service weights scrolling has put on the pan (0…6)
  focus: -1,                                 // service under the pointer / keyboard focus: its weight goes on too (-1 = none)
  final: false,                              // the last small weight: the consult section has arrived → perfect balance
  walk: 0,                                   // 0…1 along the colonnade
  veil: 0,                                   // 0…1 sweep of light that hides the cut into the colonnade
  side: 1 as 1 | -1,                         // 1 = the scales stand on the right of the text (LTR) · -1 = on the left (RTL)
  compact: false,                            // small / portrait screens: the scales hold the upper part of the screen
  poster: false,                             // dev only (?scales=poster): balanced, centred, still — to re-render the poster
  icons: [] as string[],                     // one SVG path (48 × 48 box) per service: engraved on its weight
  impact: 0,                                 // counts the weights that have landed (the DOM may react)
};

/**
 * Exhibitions & Conferences page — "The show is about to begin". Written by scenes/events-thread.ts (the page)
 * and the section scenes; read by acts/gala.ts. ONE world: a theatre with its foyer, the red carpet from the street
 * door to the stage. Sections, in page order: 0 hero · 1 services · 2 expo · 3 arrivals · 4 register ·
 * 5 interpret · 6 types · 7 roof · 8 how · 9 faq · 10 consult.
 */
export const GALA_BOOTHS = 20;               // stands on the expo floor (acts/gala.ts builds them, scenes/events-expo.ts raises them)
export const gala = {
  shot: 0,                                   // section index + progress inside it (0…11): moves the camera
  open: 0,                                   // 0 = curtain closed · 1 = drawn open (hero opens it, the consult closes it)
  carpet: 0,                                 // 0…1: the red carpet unrolled from the street door to the stage
  plan: 0,                                   // 0…1: floor-plan lines drawn on the foyer floor
  booths: 0,                                 // 0…BOOTHS: how many stands have risen (fractions = rising)
  booth: -1,                                 // stand lit by the DOM (hover / focus on its legend button), -1 = none
  hover: -1,                                 // stand under the pointer, found by the act (the DOM shows its label)
  onHover: null as ((i: number) => void) | null,   // act → scene: the stand under the pointer changed
  badge: 0,                                  // 0…1: the badge on its lanyard drops into view
  scan: 0,                                   // 0…1: the line of light across the QR code
  seats: 0,                                  // 0…1: share of the hall's seats lit (attendees registered)
  grab: { down: false, x: 0, y: 0 },         // pointer on the badge pad (host NDC, -1…1)
  waves: 0,                                  // 0…1: the sound waves from the interpreter booths
  led: 0,                                    // 0…1: the LED wall show (brightness)
  turn: 0,                                   // 0…7: the turntable brings event type n to the front
  beams: 0,                                  // 0…1: the four beams of "under one roof" converge
  final: 0,                                  // 0…1: the finale — spotlights converge on the call
  flashes: 0,                                // 0…1: press camera flashes
  veil: 0,                                   // 0…1: dip into the dark at a camera cut
  side: 1 as 1 | -1,                         // 1 = the text sits on the left (LTR) · -1 = on the right (RTL)
  compact: false,                            // small / portrait screens
  poster: '' as '' | 'curtain' | 'hall',     // dev only (?gala=curtain|hall): a still for the css tier
  lang: 'ar' as 'ar' | 'en',                 // the word on the badge
  icons: [] as string[],                     // one SVG path (48 × 48 box) per event type: engraved on its medallion
};

/**
 * Services page — "The sky of services". Written by scenes/services-sky.ts (the page), services-hero.ts,
 * services-directory.ts (tabs, cards) and services-unite.ts; read by acts/sky.ts.
 * Every service is a star, every area a constellation that draws its emblem: 0 legal (scales) · 1 travel (a plane
 * on its route) · 2 events (a stage in a spotlight) · 3 software (</>). Stars are numbered in the order of
 * src/data/services.ts (0…29), like the cards' `data-star`.
 */
export const SKY_AREAS = ['legal', 'travel', 'events', 'software'] as const;
/** «جهة واحدة تنسّق كل شيء»: where each arc starts drawing in `sky.unite` (one per item, in the order of the text) */
export const UNITE = { order: [1, 2, 3, 0], at: [0.16, 0.32, 0.48, 0.64], span: 0.14, final: 0.8 } as const;
export const sky = {
  focus: -1,                                 // constellation the camera frames: -1 = the whole sky · 0…3 = an area
  box: { x: 0, y: 0, w: 1, h: 1 },           // where on screen to frame it (CSS px inside the stage host)
  push: 0,                                   // 0…1 hero scroll: the camera drifts closer
  night: 0,                                  // 0 = twilight (top of the page) · 1 = deep night
  unite: 0,                                  // 0…1: arcs join the four constellations into one sign (see UNITE)
  hot: -1,                                   // star lit by the DOM (card under the pointer / keyboard focus), -1 = none
  pointer: { x: 0, y: 0, on: false },        // pointer over open sky (host px) — the act finds the star under it
  hover: -1,                                 // star under the pointer (found by the act)
  hoverAt: { x: 0, y: 0 },                   // its position on screen (host px)
  onHover: null as ((i: number) => void) | null,   // act → scene: the star under the pointer changed
  compact: false,                            // portrait screens: the four constellations stand in a column
  poster: '' as '' | 'scatter' | 'all' | (typeof SKY_AREAS)[number],   // dev only (?sky=…): stills for the css tier
};

/**
 * WaysZ Visa Home — «مقعد الشباك» / "The Window Seat" (docs/home-creative-treatment.md). Written by the scenes
 * cabin-thread · cabin-services (the journey host: hero → §1.5), cabin-window · home-destinations (§1.6b → §1.6c) and
 * cabin-cta (§1.8); read by acts/cabin.ts (three instances, one shared world). The footage lives in motion/loops.ts,
 * which writes `frames` here: the act uploads a view's video frame only when its id changes. Video time is never
 * driven by scroll — the scenes move the camera, the shades and the light.
 * Views (CABIN_VIEWS): 0 sky · 1–4 the four services (4 is a photo) · 5–9 the regions of §1.6b.
 */
export const CABIN_VIEWS = ['sky', 'consult', 'docs', 'form', 'lounge', 'europe', 'namerica', 'oceania', 'asia', 'caribbean'] as const;
export type CabinPoster = '' | 'hero' | 'wide';
export const cabin = {
  shot: 0,                                   // journey: section index + progress inside it (0…3) — 0 hero · 1 §1.1 · 2 services
  enter: 0,                                  // services: 0…1 the camera comes from the cabin to the first service window
  rest: 0,                                   // services: 0…3 which service window the camera is at (fractions = gliding)
  exit: 0,                                   // journey: 0…1 the cabin dims into the page navy as its host leaves
  stop: 0,                                   // window host: region position (0…n−1, fractions = the view crossfading)
  regions: [] as number[],                   // window host: the view index of each region, in page order
  wshot: 0,                                  // window host: 0…1 destinations · 1…2 audience (the camera steps back, dims)
  finale: 0,                                 // §1.8: 0…1 the shade comes down halfway, the warm light comes on
  pointer: { x: 0, y: 0 },                   // mouse over the page, −1…1 = the head (touch never writes it)
  side: 1 as 1 | -1,                         // 1 = LTR (text left, window on the right) · −1 = RTL (mirrored framing, never the footage)
  compact: false,                            // small / portrait screens: the window holds the upper part of the screen
  poster: '' as CabinPoster,                 // dev only (?cabin=hero|wide): a still for the css tier (no pointer, no video)
  frames: CABIN_VIEWS.map(() => ({ video: null as HTMLVideoElement | null, id: 0 })),   // written by motion/loops.ts
};

/**
 * WaysZ Visa — Visa Services «رحلة في المطار» / "Through the Terminal" (docs/visa-services-creative-treatment.md).
 * Real footage: four videos scrubbed by the scroll. Written by the scenes airport-thread (the journey: hero → §2.2) and airport-cta
 * (§2.4); read by acts/airport.ts (two instances: 'journey' and 'finale'). The scenes own scroll and the videos
 * (motion/reel.ts); the act only draws the plates it finds here.
 * Chapters (AIRPORT_CHAPTERS): 0 approach (hero) · 1 corridor (§2.1) · 2 gates (§2.2) · 3 takeoff (§2.4).
 */
export const AIRPORT_CHAPTERS = ['approach', 'corridor', 'gates', 'takeoff'] as const;
export const AIRPORT_WIPE = { door: 0, light: 1 } as const;
export interface AirportPlate {
  a: HTMLVideoElement | null;                // current chapter's video (paused on the scrubbed frame)
  aId: number;                               // changes whenever a new frame is on `a` (the act uploads only then)
  aChapter: number;                          // its chapter (per-chapter grade match)
  b: HTMLVideoElement | null;                // the next chapter's video during a cut
  bId: number;
  bChapter: number;
  mix: number;                               // 0…1 transition a → b (0 = only a)
  wipe: number;                              // AIRPORT_WIPE: the transition's style
  push: number;                              // 0…1 progress through the current chapter
  exit: number;                              // 0…1 the film dims into the page navy
}
const plate = (): AirportPlate => ({ a: null, aId: -1, aChapter: 0, b: null, bId: -1, bChapter: 1, mix: 0, wipe: 0, push: 0, exit: 0 });
export const airport = {
  journey: plate(),
  finale: plate(),
  pointer: { x: 0, y: 0 },                   // mouse over the page, −1…1 (parallax; touch never writes it)
  side: 1 as 1 | -1,                         // 1 = LTR · −1 = RTL: the light wipe follows the reading direction (footage never mirrors)
};

/**
 * WaysZ Visa — the Visa Service Details template «خريطة الرحلة» / "The Route Map" (docs/visa-detail-creative-treatment.md).
 * Written by the scenes atlas-thread · atlas-hero · atlas-destinations · atlas-cta; read by acts/atlas.ts (two instances:
 * the 'journey' host behind hero → «لمن تناسب؟» and the 'finale' host of the call). The journey sections are optional
 * (types · destinations · benefits exist only where the page has them), so the thread hands the act their NAMES.
 */
export type AtlasShot = 'hero' | 'types' | 'destinations' | 'benefits' | 'audience';
export type AtlasPoster = '' | 'hero' | 'finale';
/** the page's world: the four groups of categories (brief v3 §2) · 'network' = a service page (no destinations of its own) */
export type AtlasMood = 'visit' | 'study' | 'work' | 'residence' | 'network';
export interface AtlasConfig {
  dest: string[];                            // ISO codes in page order (the legs one after the other)
  legs: number[];                            // index where each leg starts ([0] = one list · [0, 7] = citizenship, then residency)
  mood: AtlasMood;
}
/** both stage hosts carry the page's world as data attributes: data-dest="DE,FR" data-legs="0" data-mood="visit" */
export const readAtlasConfig = (host: HTMLElement): AtlasConfig => ({
  dest: (host.dataset.dest ?? '').split(',').filter(Boolean),
  legs: (host.dataset.legs ?? '0').split(',').map(Number),
  mood: (host.dataset.mood ?? 'network') as AtlasMood,
});
export const atlas = {
  shots: [] as AtlasShot[],                  // the journey sections of this page, in page order
  shot: 0,                                   // section index + progress inside it (0…shots.length) → the camera
  push: 0,                                   // hero: 0…1 — the text leaves, the camera leans in
  stop: -1,                                  // destinations: position along the list (0…n−1, fractions = flying) · −1 = outside
  takeoff: 0,                                // finale: 0…1 — a plane of light climbs from Egypt over the horizon
  pointer: { x: 0, y: 0 },                   // mouse over the page, −1…1 (a breath of the globe; touch never writes it)
  side: 1 as 1 | -1,                         // 1 = LTR (text on the left, globe on the right) · −1 = RTL (mirrored layout, never the map)
  compact: false,                            // small / portrait screens: the globe holds the upper part of the screen
  poster: '' as AtlasPoster,                 // dev only (?atlas=hero|finale): a still for the css tier
};

/**
 * Certified Translation & Interpreting — "The Living Word". Written by scenes/translation-hero.ts and
 * translation-call.ts, read by acts/words.ts (two acts of the same kind: the hero's and the call's host).
 * Positions are CSS pixels inside the act's host. The words are the baked clouds of scripts/build-word-clouds.mjs.
 */
export interface WordsState {
  box: { x: number; y: number; w: number; h: number };   // where the word stands (its DOM box)
  flow: number;                              // hero: scroll progress through the words (0…1 = WORDS_SCROLL words)
  scatter: number;                           // 0 = formed · 1 = dispersed (hero leaving · the call before it settles)
  pointer: { x: number; y: number; on: boolean };         // mouse over the section (the "voice")
  tap: { x: number; y: number; n: number };  // a touch: `n` counts taps (the act starts a ripple when it changes)
}
const wordsState = (): WordsState => ({
  box: { x: 0, y: 0, w: 1, h: 1 }, flow: 0, scatter: 0, pointer: { x: 0, y: 0, on: false }, tap: { x: 0, y: 0, n: 0 },
});
export const WORDS_SCROLL = 4;               // words the hero's scroll moves through (the idle cycle adds its own)
export const words = {
  hero: wordsState(),
  call: wordsState(),
  poster: -1,                                // dev only (?words=<index>): one word, formed and still, on black — for the stills
};

/**
 * WaysZ Visa — «خدماتنا» / Our Services, «مكتب المستشار» / "The Consultant's Desk" (docs/our-services-creative-treatment.md).
 * Written by the scenes desk-thread · desk-hero · desk-cta; read by acts/desk.ts (ONE host for the whole page).
 * The nine stations are the services of brief v3 §3 in their order (DESK_SERVICES = the slugs of src/content/visas/).
 */
export const DESK_SERVICES = [
  'visa-consultation', 'document-readiness', 'application-guidance', 'appointment-preparation', 'refusal-review',
  'appointment-booking', 'travel-bookings', 'translation-attestation', 'corporate-visas',
] as const;
/** the emblem colour (header panel, `--color-emblem-<key>`) that tints each service's light and card */
export const DESK_TINT: Record<(typeof DESK_SERVICES)[number], 'visit' | 'study' | 'work' | 'residence' | 'services' | 'translation'> = {
  'visa-consultation': 'visit', 'document-readiness': 'study', 'application-guidance': 'translation',
  'appointment-preparation': 'residence', 'refusal-review': 'services', 'appointment-booking': 'visit',
  'travel-bookings': 'work', 'translation-attestation': 'translation', 'corporate-visas': 'study',
};
export type DeskShot = 'hero' | 'intro' | 'svc' | 'unsure' | 'cta';
/** dev only (?desk=…): a still for the css tier — the hero with the lamp off / on, one station (0…8), the call */
export type DeskPoster = '' | 'hero' | 'hero-on' | 'cta' | `svc-${number}`;
export const desk = {
  shots: [] as DeskShot[],                   // the [data-shot] sections, in page order (the services: 9 × 'svc')
  shot: 0,                                   // section index + progress inside it (0…shots.length) → camera, lamp, objects
  push: 0,                                   // hero: 0…1 — the text leaves, the camera cranes down toward the desk
  lit: false,                                // the lamp has clicked on (desk-hero, once the title is up)
  final: 0,                                  // the call: 0…1 — the camera rises over the pad, the light narrows on it
  pointer: { x: 0, y: 0 },                   // mouse over the page, −1…1 (touch never writes it)
  side: 1 as 1 | -1,                         // 1 = LTR (text on the left, object on the right) · −1 = RTL (mirrored layout)
  compact: false,                            // small / portrait screens: the object holds the upper part of the screen
  poster: '' as DeskPoster,
};

/**
 * WaysZ Visa — «تأشيرات العمل», «المصعد الزجاجي» / "The Glass Lift" (docs/work-creative-treatment.md).
 * Written by the scenes lift-thread · lift-hero · lift-destinations · lift-cta; read by acts/lift.ts (ONE host for the
 * whole page) and by lift-thread's floor counter (DOM). The car's path — which floor it is on at every point of the
 * page — is ONE pure function (liftFloor) shared by both, so the counter always shows the floor the camera is at.
 */
export type LiftShot = 'hero' | 'work' | 'choose' | 'seeker' | 'dest' | 'unsure' | 'cta';
/** dev only (?lift=…): a still for the css tier (scripts/render-lift-still.mjs) */
export type LiftPoster = '' | 'hero' | 'work' | 'choose' | 'seeker' | 'dest' | 'cta';
export const LIFT = {
  floorH: 4.2,                               // metres from slab to slab
  seekerFloor: 5,                            // the floor of open doors (the job seeker visa)
  glassFrom: 9,                              // above this floor the far side of the atrium is a wall of glass (the city)
  top: 30,                                   // the last floor of offices
  roof: 96,                                  // the rooftop above the clouds (the call)
} as const;
const ramp01 = (v: number, a: number, b: number) => { const t = Math.min(Math.max((v - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/**
 * The car's floor (fractional: 4.5 = half way between the 4th and the 5th) at a point of the page.
 * shot = section index + progress (bridge.lift.shot) · stop = destinations position (0…n−1) · n = number of stops.
 */
export function liftFloor(shots: readonly LiftShot[], shot: number, stop = 0, n = 1): number {
  const i = Math.min(Math.max(Math.floor(shot), 0), Math.max(shots.length - 1, 0));
  const f = Math.min(Math.max(shot - i, 0), 1);
  switch (shots[i] ?? 'hero') {
    case 'hero': return lerp(0, 1.3, Math.pow(ramp01(f, 0.3, 1), 1.6));             // the ascent starts slowly
    case 'work': return lerp(1.3, 3.5, ramp01(f, 0, 1));
    case 'choose': return lerp(3.5, 4.58, 1 - Math.pow(1 - Math.min(f / 0.5, 1), 3));   // slows, pauses between floors
    case 'seeker': return lerp(4.58, LIFT.seekerFloor, ramp01(f, 0, 0.22));
    case 'dest': {
      const climb = lerp(LIFT.seekerFloor, LIFT.glassFrom + 0.6, ramp01(f, 0, 0.12));
      return climb + (Math.max(stop, 0) / Math.max(n - 1, 1)) * 11.4;
    }
    case 'unsure': return lerp(LIFT.glassFrom + 12, LIFT.top - 5.2, ramp01(f, 0, 1));
    default: return lerp(LIFT.roof - 0.45, LIFT.roof, ramp01(f, 0, 0.32));             // the call: arrives at the roof
  }
}
/**
 * The real city behind the glass of the destinations (docs/media-credits.md): one photo per country, desktop 2400×1350
 * and a portrait phone crop 864×1536 (`-m`). The act draws them on its backdrop; the css tier / no JS shows the same files.
 */
export const LIFT_PHOTOS: Record<string, string> = {
  CA: 'Toronto', AU: 'Sydney', US: 'New York', GB: 'London', NZ: 'Auckland', DE: 'Frankfurt', AT: 'Vienna', SE: 'Stockholm',
  FR: 'Paris', BE: 'Ghent', MY: 'Kuala Lumpur', PT: 'Lisbon', NL: 'Rotterdam',
};
export const liftPhoto = (code: string, small: boolean) => LIFT_PHOTOS[code] ? `/media/img/lift-city-${code.toLowerCase()}${small ? '-m' : ''}.webp` : '';
export const lift = {
  shots: [] as LiftShot[],                   // the [data-shot] sections, in page order
  shot: 0,                                   // section index + progress inside it (0…shots.length) → car, camera, objects
  push: 0,                                   // hero: 0…1 — the text leaves, the ascent starts
  closed: false,                             // hero: the doors have slid shut (once the title is up)
  stop: 0,                                   // destinations: position along the list (0…n−1, fractions = moving)
  cities: [] as string[],                    // destinations: ISO code of each stop, in page order (picks the city photo)
  view: -1,                                  // destinations: the stop under the pointer / keyboard focus (−1 = none: the scroll's stop)
  final: 0,                                  // the call: 0…1 — the mist clears, the doors open on the sunrise
  pointer: { x: 0, y: 0 },                   // mouse over the page, −1…1 (touch never writes it)
  side: 1 as 1 | -1,                         // 1 = LTR (doors on the right, text on the left) · −1 = RTL (mirrored world)
  compact: false,                            // small / portrait screens: the view holds the upper part of the screen
  poster: '' as LiftPoster,
};

/**
 * WaysZ Visa — «الإقامة والاستثمار», «جزر الحياة الجديدة» / "Islands of a New Life"
 * (docs/residence-investment-creative-treatment.md). Written by the scenes isles-thread · isles-hero · isles-bridges · isles-cta;
 * read by acts/islands.ts (ONE host for the whole page). Positions are CSS pixels inside the stage host (the sticky screen).
 */
export type IslesShot = 'hero' | 'home' | 'invest' | 'coast' | 'bridges' | 'unsure' | 'cta';
/** dev only (?isles=…): a still for the css tier (scripts/render-isles-still.mjs) */
export type IslesPoster = '' | 'hero' | 'home' | 'invest' | 'coast' | 'bridges' | 'cta';
export const isles = {
  shots: [] as IslesShot[],                  // the [data-shot] sections, in page order
  shot: 0,                                   // section index + progress inside it (0…shots.length) → camera, islands, objects
  push: 0,                                   // hero: 0…1 — the text leaves, the camera dives after the key
  turn: false,                               // hero: the title is up — the key may turn and the clouds part (time-based in the act)
  reach: 0,                                  // destinations: 0…n — bridges grown so far (fractions = the next one growing)
  labels: [] as { x: number; y: number }[],  // destinations: where each name's bridge ends (host px, beside the name)
  labelsId: 0,                               // changes whenever `labels` is measured again
  dock: { x: 0, y: 0, on: false },           // the call: where the key settles (host px, beside the button)
  final: 0,                                  // the call: 0…1 — the islands close up, the key comes back
  pointer: { x: 0, y: 0 },                   // mouse over the page, −1…1 (touch never writes it)
  side: 1 as 1 | -1,                         // 1 = LTR (text on the left, islands on the right) · −1 = RTL
  compact: false,                            // small / portrait screens: a vertical archipelago, the subject in the upper part
  poster: '' as IslesPoster,
};

/**
 * WaysZ Visa — «تأشيرات الزيارة», «كرات الذكريات» / "Globes of Memories" (docs/visit-creative-treatment.md).
 * Written by the scenes globes-thread · globes-hero · globes-world · globes-cta; read by acts/globes.ts (ONE host for the whole
 * page). Worlds (GLOBE_WORLDS): 0 tourist · 1 family · 2 business — the globes on the shelf, in page order.
 */
export const GLOBE_WORLDS = ['tourist', 'family', 'business'] as const;
export type GlobesShot = 'hero' | (typeof GLOBE_WORLDS)[number] | 'unsure' | 'cta';
/** dev only (?globes=…): a still for the css tier (scripts/render-globes-still.mjs) */
export type GlobesPoster = '' | 'hero' | (typeof GLOBE_WORLDS)[number] | 'cta';
export const globes = {
  shots: [] as GlobesShot[],                 // the [data-shot] sections, in page order
  shot: 0,                                   // section index + progress inside it (0…shots.length) → camera, globes, worlds
  push: 0,                                   // hero: 0…1 — the text leaves, the camera leans toward the first globe
  wake: false,                               // hero: the title is up — the globes tremble, a glint runs over the glass (time-based)
  lit: [0, 0, 0],                            // per world: destination names lit so far (fractions = the next one lighting)
  count: [0, 0, 0],                          // per world: how many names it has (the act places that many lanterns)
  final: 0,                                  // the call: 0…1 — the camera settles on the shelf, the globes glow together
  pointer: { x: 0, y: 0 },                   // mouse over the page, −1…1 (moves the key spotlight; touch never writes it)
  side: 1 as 1 | -1,                         // 1 = LTR (text on the left, globes on the right) · −1 = RTL (mirrored world)
  compact: false,                            // small / portrait screens: steeper view, the subject in the upper part
  poster: '' as GlobesPoster,
};
