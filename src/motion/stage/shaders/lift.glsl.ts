/**
 * Shaders of the act `lift` — «المصعد الزجاجي» / "The Glass Lift" (docs/work-creative-treatment.md).
 * Everything works in LINEAR light into the act's half-float render target; the finish pass tone-maps (ACES) and
 * converts to sRGB. Colours come in as uniforms read from the semantic tokens (acts/util.ts token()) — no hex here.
 * Noise: one 256² value-noise texture made in code (tNoise, linear + repeat): texture lookups instead of hash noise.
 */

const common = /* glsl */ `
float h11(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float sdRound(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float sdSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
`;

// ---------------------------------------------------------------------------------------------------------------
// Office bays: ONE quad per bay of the atrium facade; the fragment traces the eye ray into a virtual room behind it
// (interior mapping): ceiling light panels, carpet with pools of light, two rows of desks with screens, partition
// walls, the night window at the back. A bay switches on when the global light level passes its own threshold
// (staggered, a short flicker); floors near the car first. Far floors fade into the night: an endless atrium.
// ---------------------------------------------------------------------------------------------------------------
export const bayVertex = /* glsl */ `
attribute vec4 aBay;            // x seed · y floor · z light threshold · w warmth
uniform vec2 uSize;             // bay width, height (m)
varying vec3 vLocal;
varying vec3 vCam;
varying vec4 vBay;
varying vec3 vWorld;
void main() {
  vec3 p = vec3(position.x * uSize.x, (position.y + 0.5) * uSize.y, 0.0);
  mat4 m = modelMatrix * instanceMatrix;
  vec4 w = m * vec4(p, 1.0);
  vWorld = w.xyz;
  vLocal = p;
  vCam = (inverse(m) * vec4(cameraPosition, 1.0)).xyz;
  vBay = aBay;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const bayFragment = /* glsl */ `
precision highp float;
uniform vec2 uSize;
uniform float uDepth, uLit, uWave, uTime, uFog;
uniform vec3 uWarm, uWhite, uCool, uNavy, uWall, uCarpet;
varying vec3 vLocal;
varying vec3 vCam;
varying vec4 vBay;
varying vec3 vWorld;
${common}
void main() {
  float W = uSize.x, H = uSize.y, D = uDepth;
  vec3 ro = vLocal;
  vec3 rd = normalize(vLocal - vCam);
  float seed = vBay.x;
  // the light: staggered thresholds, floors near the car first, a short flicker while it switches
  float th = vBay.z * 0.72 + 0.28 * clamp(abs(vBay.y - uWave) / 14.0, 0.0, 1.0);
  float on = smoothstep(th, th + 0.012, uLit);
  float flick = step(abs(uLit - th - 0.02), 0.025) * step(0.5, h11(floor(uTime * 18.0) + seed * 71.0));
  on = clamp(on - flick * 0.7, 0.0, 1.0);
  vec3 light = mix(uWhite, uWarm, 0.3 + 0.45 * vBay.w);

  // exit point of the room box
  vec3 inv = 1.0 / rd;
  float tx = ((rd.x > 0.0 ? W * 0.5 : -W * 0.5) - ro.x) * inv.x;
  float ty = ((rd.y > 0.0 ? H : 0.0) - ro.y) * inv.y;
  float tz = (-D - ro.z) * inv.z;
  float t = min(min(tx, ty), tz);
  vec3 p = ro + rd * t;
  vec3 col;
  if (t == tz) {
    // the back: night window of the office (mullions, a few far lights), the room's light reflected faintly
    vec2 g = vec2(p.x + W, p.y);
    float mull = step(0.94, fract(g.x / 1.2)) + step(0.96, fract((g.y - 0.2) / 3.0));
    float far = step(0.985, h21(floor(g * vec2(9.0, 7.0)) + seed)) * step(0.9, p.y);
    col = uNavy * 0.3 + uCool * 0.025 + light * on * 0.035 + uWarm * far * 0.5;
    col *= 1.0 - clamp(mull, 0.0, 1.0) * 0.7;
  } else if (t == tx) {
    // partition walls: lit from the ceiling, darker toward the floor
    col = uWall * (0.03 + on * 0.6 * (0.3 + 0.7 * smoothstep(0.0, H, p.y)));
  } else if (rd.y > 0.0) {
    // ceiling: a grid of light panels
    vec2 g = vec2(fract((p.x + W) / 1.75), fract(-p.z / 2.3));
    float panel = step(abs(g.x - 0.5), 0.18) * step(abs(g.y - 0.5), 0.3);
    col = uWall * (0.02 + on * 0.22) + light * panel * (on * 2.4 + 0.015);
  } else {
    // carpet with soft pools under the panels
    vec2 g = vec2(fract((p.x + W) / 1.75) - 0.5, fract(-p.z / 2.3) - 0.5);
    float pool = exp(-dot(g, g) * 7.0);
    col = uCarpet * (0.05 + on * (0.2 + 0.9 * pool)) + light * on * pool * 0.035;
  }

  // desks: a plane at 0.74 m in two rows
  if (rd.y < 0.0) {
    float td = (0.74 - ro.y) / rd.y;
    vec3 pd = ro + rd * td;
    float zz = -pd.z - 0.9;
    float row = floor(zz / 2.6);
    if (td < t && row >= 0.0 && row < 2.0 && fract(zz / 2.6) < 0.31 && abs(pd.x) < W * 0.5 - 0.3) {
      t = td;
      col = mix(uWall, light, 0.35) * (0.04 + on * 0.75);
    }
  }
  // screens at the back edge of each row, facing the atrium
  for (int k = 0; k < 2; k++) {
    float zm = -(0.9 + float(k) * 2.6 + 0.76);
    float tm = (zm - ro.z) * inv.z;
    vec3 pm = ro + rd * tm;
    float cx = fract((pm.x + W) / 1.15);
    if (tm > 0.0 && tm < t && pm.y > 0.86 && pm.y < 1.13 && cx > 0.2 && cx < 0.56 && abs(pm.x) < W * 0.5 - 0.3) {
      t = tm;
      float left = step(0.82, h21(vec2(floor((pm.x + W) / 1.15), float(k)) + seed));
      col = mix(uCool, uWhite, 0.45) * (0.03 + (on * 0.28 + left * 0.3) * (0.6 + 0.4 * (pm.y - 0.86) / 0.27));
    }
  }

  // on the glazing: blinds in some bays, the mullions, a faint reflection of the atrium
  float blind = step(0.72, seed) * step(H - (0.9 + 1.4 * fract(seed * 7.3)), ro.y) * step(0.45, fract(ro.y * 11.0));
  col = mix(col, light * (0.03 + on * 0.3), blind * 0.85);
  float mull = step(W * 0.5 - 0.05, abs(ro.x)) + step(abs(ro.y - (H - 0.42)), 0.025);
  col = mix(col, uNavy * 0.25, clamp(mull, 0.0, 1.0));
  float F = 0.04 + 0.96 * pow(1.0 - abs(rd.z), 5.0);
  float band = pow(0.5 + 0.5 * sin((vWorld.y + rd.y * 14.0) * 1.496), 10.0);
  col += (uWarm * band * 0.5 + uCool * 0.04) * F;

  // the endless atrium: far floors sink into the night
  float dy = abs(vWorld.y - cameraPosition.y);
  float fog = max(smoothstep(10.0, 50.0, dy), smoothstep(16.0, 70.0, length(vWorld - cameraPosition)) * 0.45) * uFog;
  col = mix(col, uNavy * 0.3 + uWarm * 0.012, fog);
  gl_FragColor = vec4(col, 1.0);
}
`;

// ---------------------------------------------------------------------------------------------------------------
// Glass (the car, the balustrades, the curtain wall): no transmission pass — fresnel × a procedural reflection of
// the atrium (warm floor bands that move as the car rises, the car's ring light above, the blue night) + polished
// edges of constant pixel width. Additive over the world.
// ---------------------------------------------------------------------------------------------------------------
export const glassVertex = /* glsl */ `
varying vec3 vN;
varying vec3 vW;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const glassFragment = /* glsl */ `
precision highp float;
uniform vec3 uWarm, uCool, uNavy, uRing;
uniform float uRefl, uEdge, uTint, uFloorH, uRingAmt;
varying vec3 vN;
varying vec3 vW;
varying vec2 vUv;
void main() {
  vec3 v = normalize(cameraPosition - vW);
  vec3 n = normalize(vN);
  if (dot(n, v) < 0.0) n = -n;
  float cosT = clamp(dot(n, v), 0.0, 1.0);
  float F = 0.03 + 0.97 * pow(1.0 - cosT, 5.0);
  vec3 r = reflect(-v, n);
  float level = (vW.y + r.y * 12.0) / uFloorH;
  float band = pow(0.5 + 0.5 * cos(level * 6.2832), 14.0) * smoothstep(0.85, 0.05, abs(r.y));
  vec3 env = uNavy * 0.2 + uWarm * band * 0.9 + uCool * smoothstep(0.15, 1.0, r.y) * 0.3;
  env += uRing * smoothstep(0.94, 0.995, r.y) * uRingAmt;
  vec3 col = env * F * uRefl;
  vec2 fw = max(fwidth(vUv), vec2(1e-5));
  vec2 e = min(vUv, 1.0 - vUv) / fw;
  float edge = 1.0 - smoothstep(0.0, 1.6, min(e.x, e.y));
  col += uCool * edge * uEdge * (0.5 + 0.5 * F);
  col += uCool * uTint * (0.4 + F);
  gl_FragColor = vec4(col, 1.0);
}
`;

// ---------------------------------------------------------------------------------------------------------------
// The sky: one dome centred on the camera. Below the cloud deck: the night, the deck's underside lit by the city,
// streets of light far below, the warm haze of the city at the horizon. Above it: the sea of clouds at sunrise.
// ---------------------------------------------------------------------------------------------------------------
export const skyVertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const skyFragment = /* glsl */ `
precision highp float;
uniform sampler2D tNoise;
uniform float uCamY, uCloudY, uDawn, uTime;
uniform vec3 uSun, uNavy, uDeep, uWarm, uRose, uCool, uGlow, uWhite;
varying vec3 vDir;
${common}
float vn(vec2 p) { return texture2D(tNoise, (p + 0.5) / 256.0).r; }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + vec2(17.1, 9.4); a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vDir);
  vec3 col;
  if (uCamY < uCloudY) {
    float hz = exp(-abs(d.y) * 7.0);
    if (d.y > 0.0) {
      // the underside of the cloud deck, lit by the city
      float t = (uCloudY - uCamY) / max(d.y, 0.015);
      vec2 q = d.xz * t * 0.02 + vec2(uTime * 0.05, 0.0);
      float c = fbm(q);
      float lit = smoothstep(0.25, 0.85, c);
      col = uDeep * (0.5 + 0.5 * lit) + uGlow * lit * 0.22 * (0.35 + 0.65 * hz);
      col = mix(col, uGlow * 0.42, hz * 0.75);
    } else {
      // the city: streets of light, fading into the warm haze with distance
      float t = uCamY / max(-d.y, 0.003);
      vec2 g = d.xz * t;
      vec2 cell = abs(fract(g / 85.0) - 0.5);
      float wline = clamp(fwidth(g.x) / 85.0 * 3.0, 0.0, 1.0);
      float street = exp(-min(cell.x, cell.y) * 120.0) * (0.5 + 0.5 * vn(floor(g / 85.0) * 7.0));
      float spark = step(0.993, h21(floor(g / 9.0)));
      float city = mix(street * 0.9 + spark * 0.7, 0.12, wline);
      col = uDeep * 0.25 + uGlow * city * 0.6;
      col = mix(col, uGlow * 0.42, 1.0 - exp(-t * 0.0012));
    }
  } else {
    // above the clouds: dawn
    vec3 sh = normalize(vec3(uSun.x, 0.0, uSun.z));
    float az = max(dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), sh), 0.0);
    float s = max(dot(d, uSun), 0.0);
    float up = clamp(d.y, 0.0, 1.0);
    vec3 zen = mix(uDeep, uCool * 0.55 + uDeep * 0.4, uDawn);
    float toSun = az * az * az;
    vec3 dusk = uRose * 0.26 + uCool * 0.06;
    vec3 hor = mix(dusk * (0.5 + 0.5 * uDawn), mix(uRose, uWarm, 0.7) * (0.35 + 0.75 * uDawn), toSun);
    vec3 sky = mix(hor, zen, smoothstep(0.0, 0.2 + 0.12 * toSun, up));
    sky += mix(uRose, uWarm, 0.6) * pow(s, 4.0) * 0.22 * uDawn;
    sky += uWarm * pow(s, 16.0) * (0.4 + 1.2 * uDawn) + uWhite * pow(s, 160.0) * 3.0 * uDawn;
    sky += uWhite * smoothstep(0.99935, 0.9997, s) * 40.0 * smoothstep(-0.02, 0.01, uSun.y);
    float star = step(0.9965, h21(floor(d.xz / max(d.y, 0.1) * 160.0))) * (1.0 - uDawn) * smoothstep(0.1, 0.5, d.y);
    sky += uWhite * star * 0.8;
    if (d.y > 0.0) col = sky;
    else {
      float t = (uCamY - uCloudY) / max(-d.y, 0.004);
      vec2 p = d.xz * t * 0.006 + vec2(uTime * 0.012, 0.0);
      float dens = fbm(p);
      float lit = clamp(0.55 + (fbm(p + sh.xz * 0.35) - dens) * -5.0, 0.0, 1.0);
      vec3 shade = mix(uDeep * 0.6 + uRose * 0.18, uRose * 0.5 + uCool * 0.15, uDawn);
      vec3 sunlit = mix(uRose * 0.5, uWarm * 1.1 + uWhite * 0.2, uDawn) * (0.35 + 0.85 * toSun);
      vec3 cloud = mix(shade, sunlit, lit * smoothstep(0.25, 0.75, dens));
      col = mix(cloud, hor, 1.0 - exp(-t * 0.00055));
    }
  }
  gl_FragColor = vec4(col, 1.0);
}
`;

// ---------------------------------------------------------------------------------------------------------------
// Skylines: three cylinder layers around the tower (seen only through the curtain wall). Our own silhouettes: cells
// of buildings, districts of towers, windows lit by a city's density, a glow at the foot. Each destination is a
// city "character" (A); the next (B) wipes in across the arc with a line of light.
// ---------------------------------------------------------------------------------------------------------------
export const cityVertex = /* glsl */ `
attribute float aLayer;
attribute float aR;
varying float vArc;
varying float vY;
varying float vU;
varying float vLayer;
void main() {
  vU = uv.x;
  vArc = uv.x * aR * 2.8;
  vY = position.y;
  vLayer = aLayer;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;
export const cityFragment = /* glsl */ `
precision highp float;
uniform vec4 uA, uB;            // x seed · y height · z lit density · w width of the blocks
uniform vec3 uTintA, uTintB, uNavy, uGlow, uWhite;
uniform float uMix, uTime;
varying float vArc;
varying float vY;
varying float vU;
varying float vLayer;
${common}
float cellH(float c, vec4 k, float L) {
  float r = h11(c * 13.7 + k.x * 91.0 + L * 7.0);
  float dist = smoothstep(0.15, 0.95, 0.5 + 0.5 * sin(c * 0.11 + k.x * 6.0) * sin(c * 0.037 + k.x * 2.3 + L));
  float tall = pow(h11(c * 7.1 + k.x * 13.0 + L), 2.6) * 165.0 * k.y * (0.25 + 0.75 * dist);
  return (10.0 + 20.0 * r + tall) * (1.0 - L * 0.1);
}
void main() {
  float L = vLayer;
  float wA = uA.w, wB = uB.w;
  float wipe = smoothstep(vU - 0.12, vU + 0.12, uMix * 1.24 - 0.12);
  float wc = mix(wA, wB, wipe);
  float c = floor(vArc / wc), fx = fract(vArc / wc);
  float h = mix(cellH(c, uA, L), cellH(c, uB, L), wipe);
  float gapW = 0.06 + 0.1 * h11(c * 3.3 + L);
  // tall towers taper into a crown
  float crown = smoothstep(70.0, 140.0, h);
  float taper = 1.0 - smoothstep(h * 0.86, h, vY) * crown * 0.7;
  if (vY > h || abs(fx - 0.5) > 0.5 * taper - gapW) discard;
  float density = mix(uA.z, uB.z, wipe);
  vec3 tint = mix(uTintA, uTintB, wipe);
  vec2 g = vec2(vArc / 2.4, vY / 3.6);
  vec2 f = fract(g);
  float win = step(0.25, f.x) * step(f.x, 0.75) * step(0.3, f.y) * step(f.y, 0.8);
  float lit = step(h21(floor(g) + c * 1.7 + L * 5.0), density);
  float tw = 0.75 + 0.25 * sin(uTime * 0.7 + h21(floor(g)) * 40.0);
  float aa = clamp(max(fwidth(g.x), fwidth(g.y)) * 1.4, 0.0, 1.0);
  float lights = mix(win * lit * tw, density * 0.3, aa);
  vec3 col = uNavy * (0.07 + 0.05 * L) + tint * lights * (1.5 - L * 0.35);
  // beacon on the tallest
  float beacon = step(115.0, h) * step(h - 2.2, vY) * step(abs(fx - 0.5), 0.06) * step(0.5, fract(uTime * 0.6 + c * 0.13));
  col += tint * beacon * 3.0;
  // haze: farther layers lighter, the warm glow of the city at the foot, the wipe's line of light
  col = mix(col, uGlow * 0.32, L * 0.22 + (1.0 - smoothstep(0.0, 70.0, vY)) * 0.35);
  float line = exp(-abs(uMix * 1.24 - 0.12 - vU) * 40.0) * (uMix * (1.0 - uMix) * 4.0);
  col += tint * line * (lights * 0.8 + smoothstep(h - 2.5, h, vY) * 0.9);
  gl_FragColor = vec4(col, 1.0);
}
`;

// ---------------------------------------------------------------------------------------------------------------
// The letter → the work permit card: one sheet (8 × 36 segments). It folds in three in the vertex shader (bottom third
// up, top third down, toward the viewer), then the folded packet becomes a card (rounded, card proportions). The
// fragment draws the letter (abstract lines only), the signature (a stroke of light), and the card face on the back of
// the top third: generic — a band, a portrait placeholder, lines, a chip, a guilloche and a sheen. No words, no seal.
// ---------------------------------------------------------------------------------------------------------------
export const sheetVertex = /* glsl */ `
uniform vec2 uSheet;
uniform vec2 uCard;
uniform float uFold1, uFold2, uMorph, uTime, uFlutter;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vW;
varying float vRegion;
varying vec2 vPack;
vec3 rotX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
void main() {
  vUv = uv;
  float W = uSheet.x, H = uSheet.y, L = H / 6.0;
  vec3 p = vec3(position.x * W, position.y * H, 0.0);
  p.z += sin(p.x * 9.0 + uTime * 1.7) * sin(p.y * 6.0 + uTime) * 0.006 * uFlutter;
  vec3 n = vec3(0.0, 0.0, 1.0);
  float region = 0.0;
  if (position.y < -1.0 / 6.0 + 1e-4) {
    region = -1.0;
    float a = -3.14159265 * uFold1;
    p = rotX(p - vec3(0.0, -L, 0.0), a) + vec3(0.0, -L, 0.0018 * uFold1);
    n = rotX(n, a);
  } else if (position.y > 1.0 / 6.0 - 1e-4) {
    region = 1.0;
    float a = 3.14159265 * uFold2;
    p = rotX(p - vec3(0.0, L, 0.0), a) + vec3(0.0, L, 0.0036 * uFold2);
    n = rotX(n, a);
  }
  vRegion = region;
  vPack = p.xy;
  p.x *= mix(1.0, uCard.x / W, uMorph);
  p.y *= mix(1.0, uCard.y / (H / 3.0), uMorph);
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const sheetFragment = /* glsl */ `
precision highp float;
uniform vec2 uSheet;
uniform vec2 uCard;
uniform float uSign, uMorph, uSheen, uGlowSign, uTime;
uniform vec3 uPaper, uInk, uBrand, uAccent, uWarm, uWhite, uLightPos, uLightCol, uAmb;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vW;
varying float vRegion;
varying vec2 vPack;
${common}
vec2 sig(float t) {
  // a loop-and-flourish signature, in metres on the letter (origin: bottom-left corner)
  float x = 0.135 + 0.095 * t + 0.009 * cos(t * 21.0);
  float y = 0.052 + 0.012 * sin(t * 21.0) * (1.0 - 0.55 * t) + 0.007 * sin(t * 6.0 + 1.3) - 0.01 * t * t;
  return vec2(x, y);
}
float bar(vec2 q, vec2 c, float hw) { return sdRound(q - c - vec2(hw, 0.0), vec2(hw, 0.0019), 0.0019); }
vec3 letter(vec2 q, out float glow) {
  float W = uSheet.x, H = uSheet.y;
  glow = 0.0;
  vec3 col = uPaper;
  vec3 ink = mix(uPaper, uInk, 0.42);
  float d = 1.0;
  // letterhead: a mark and two short lines, the date on the far side, a title line
  float mark = sdRound(q - vec2(0.036, H - 0.034), vec2(0.011), 0.003);
  col = mix(col, uBrand, 1.0 - smoothstep(0.0, 0.0008, mark));
  d = min(d, bar(q, vec2(0.054, H - 0.03), 0.026));
  d = min(d, bar(q, vec2(0.054, H - 0.039), 0.017));
  d = min(d, bar(q, vec2(W - 0.074, H - 0.03), 0.024));
  float title = sdRound(q - vec2(0.025 + 0.06, H - 0.078), vec2(0.06, 0.0034), 0.0034);
  col = mix(col, mix(uPaper, uBrand, 0.8), 1.0 - smoothstep(0.0, 0.0008, title));
  // body: three paragraphs of abstract lines
  for (int i = 0; i < 15; i++) {
    float fi = float(i);
    float y = H - 0.104 - fi * 0.0118 - step(4.5, fi) * 0.008 - step(10.5, fi) * 0.008;
    float len = (fi == 4.0 || fi == 10.0 || fi == 14.0) ? 0.06 + 0.04 * h11(fi) : 0.088 + 0.012 * h11(fi * 3.1);
    d = min(d, bar(q, vec2(0.025, y), len));
  }
  col = mix(col, ink, 1.0 - smoothstep(0.0, 0.0007, d));
  // the offer terms: a soft warm wash and a rule
  float box = sdRound(q - vec2(W * 0.5, H - 0.239), vec2(W * 0.5 - 0.02, 0.019), 0.004);
  col = mix(col, mix(col, uWarm, 0.16), 1.0 - smoothstep(0.0, 0.001, box));
  col = mix(col, uWarm, (1.0 - smoothstep(0.0, 0.0008, abs(q.x - 0.021) - 0.0012)) * step(abs(q.y - (H - 0.239)), 0.019));
  // the signature line and the signature itself: drawn up to uSign, a stroke of light that cools to ink
  float rule = sdRound(q - vec2(0.18, 0.04), vec2(0.06, 0.0006), 0.0006);
  col = mix(col, ink, 1.0 - smoothstep(0.0, 0.0006, rule));
  if (q.x > 0.11 && q.x < 0.25 && q.y > 0.025 && q.y < 0.085 && uSign > 0.0) {
    float sd = 1.0, head = 1.0;
    vec2 a = sig(0.0);
    for (int i = 1; i <= 40; i++) {
      float t = float(i) / 40.0;
      if (t > uSign + 0.025) break;
      vec2 b = sig(min(t, uSign));
      sd = min(sd, sdSeg(q, a, b));
      a = b;
    }
    head = length(q - sig(uSign));
    float stroke = 1.0 - smoothstep(0.0007, 0.0016, sd);
    col = mix(col, uBrand * 0.6, stroke);
    glow = stroke * uGlowSign + exp(-sd / 0.0028) * 0.5 * uGlowSign + exp(-head / 0.004) * 1.5 * uGlowSign * step(uSign, 0.995);
  }
  return col;
}
vec3 card(vec2 c, out float sheen) {
  // c: metres on the card (origin bottom-left), uCard = size
  float W = uCard.x, H = uCard.y;
  vec3 col = mix(uPaper, mix(uPaper, uAccent, 0.22), clamp(c.x / W * 0.6 + c.y / H * 0.4, 0.0, 1.0));
  float g = sin(c.x * 420.0 + sin(c.y * 130.0) * 2.4) * sin(c.y * 380.0 + sin(c.x * 90.0) * 2.0);
  col = mix(col, uAccent, smoothstep(0.92, 1.0, g) * 0.12);
  float band = step(H - 0.026, c.y);
  col = mix(col, uBrand, band);
  col = mix(col, uWarm, step(abs(c.y - (H - 0.0275)), 0.0012));
  // portrait placeholder: a rounded tile with an abstract silhouette
  vec2 pc = c - vec2(0.036, 0.05);
  float tile = sdRound(pc, vec2(0.022, 0.028), 0.004);
  vec3 tileC = mix(uPaper, uBrand, 0.18);
  float head = length(pc - vec2(0.0, 0.008)) - 0.009;
  float body = sdRound(pc - vec2(0.0, -0.02), vec2(0.016, 0.01), 0.008);
  tileC = mix(tileC, mix(uPaper, uBrand, 0.42), 1.0 - smoothstep(0.0, 0.0006, min(head, body)));
  col = mix(col, tileC, 1.0 - smoothstep(0.0, 0.0006, tile));
  // lines and the chip
  float d = 1.0;
  d = min(d, bar(c, vec2(0.07, 0.07), 0.045));
  d = min(d, bar(c, vec2(0.07, 0.058), 0.032));
  d = min(d, bar(c, vec2(0.07, 0.046), 0.04));
  d = min(d, bar(c, vec2(0.07, 0.03), 0.022));
  col = mix(col, mix(uPaper, uInk, 0.55), 1.0 - smoothstep(0.0, 0.0006, d));
  float chip = sdRound(c - vec2(W - 0.03, 0.032), vec2(0.011, 0.009), 0.002);
  vec3 gold = mix(uWarm, uWhite, 0.25 + 0.25 * sin(c.x * 900.0));
  col = mix(col, gold, 1.0 - smoothstep(0.0, 0.0006, chip));
  float s = c.x + c.y * 0.7 - (uSheen * 0.42 - 0.08);
  sheen = exp(-s * s / 0.0006);
  return col;
}
void main() {
  float W = uSheet.x, H = uSheet.y;
  if (uMorph > 0.0) {
    float r = 0.012 * uMorph;
    if (sdRound(vPack, vec2(W * 0.5, H / 6.0), r * (W / uCard.x)) > 0.0) discard;
  }
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 col;
  float glow = 0.0, sheen = 0.0;
  if (gl_FrontFacing) col = letter(vec2(vUv.x * W, vUv.y * H), glow);
  else {
    col = uPaper * 0.94;
    if (vRegion > 0.5 && uMorph > 0.0) {
      vec2 c = vec2(vUv.x * uCard.x, (1.0 - vUv.y) * 3.0 * uCard.y);
      col = mix(col, card(c, sheen), smoothstep(0.0, 0.6, uMorph));
    }
  }
  vec3 L = normalize(uLightPos - vW);
  vec3 V = normalize(cameraPosition - vW);
  float diff = max(dot(n, L), 0.0);
  float spec = pow(max(dot(n, normalize(L + V)), 0.0), 40.0) * 0.12;
  float rim = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  vec3 lit = col * (uAmb + uLightCol * diff) + uLightCol * spec + uAccent * rim * 0.25;
  lit += uWhite * glow * 2.2;
  lit += mix(uAccent, uWarm, 0.5 + 0.5 * sin(vUv.x * 20.0)) * sheen * 0.8 * step(0.5, vRegion) * float(!gl_FrontFacing);
  gl_FragColor = vec4(lit, 1.0);
}
`;

// ---------------------------------------------------------------------------------------------------------------
// Skill tokens: small glass discs that face the camera, each with a drawn icon (gear · chart · globe · check ·
// briefcase). Additive; they pass behind the card (depth test).
// ---------------------------------------------------------------------------------------------------------------
export const tokenVertex = /* glsl */ `
attribute vec2 aTok;            // x icon · y tint (0 warm, 1 blue)
varying vec2 vUv;
varying vec2 vTok;
void main() {
  vUv = position.xy * 2.0;
  vTok = aTok;
  vec4 c = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float s = length(instanceMatrix[0].xyz);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 w = c.xyz + (right * position.x + up * position.y) * s;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}
`;
export const tokenFragment = /* glsl */ `
precision highp float;
uniform vec3 uWarm, uCool, uNavy;
uniform float uShow;
varying vec2 vUv;
varying vec2 vTok;
${common}
float ring(vec2 p, float r, float w) { return abs(length(p) - r) - w; }
float icon(vec2 p, float id) {
  float w = 0.055;
  if (id < 0.5) {                     // gear
    float a = atan(p.y, p.x);
    float teeth = step(0.5, fract(a / 6.2832 * 8.0));
    float r = length(p);
    float g = max(r - (0.36 + 0.09 * teeth), 0.2 - r);
    return abs(g) - w * 0.6;
  } else if (id < 1.5) {              // chart
    float d = sdRound(p - vec2(-0.26, -0.18), vec2(0.07, 0.17), 0.03);
    d = min(d, sdRound(p - vec2(0.0, -0.08), vec2(0.07, 0.27), 0.03));
    d = min(d, sdRound(p - vec2(0.26, 0.02), vec2(0.07, 0.37), 0.03));
    return abs(d) - w * 0.5;
  } else if (id < 2.5) {              // globe
    float d = ring(p, 0.42, w * 0.5);
    d = min(d, abs(length(p * vec2(2.3, 1.0)) - 0.42) - w * 0.5);
    d = min(d, abs(p.y) - w * 0.5 + step(0.42, abs(p.x)));
    return d;
  } else if (id < 3.5) {              // check in a circle
    float d = ring(p, 0.42, w * 0.5);
    d = min(d, sdSeg(p, vec2(-0.2, 0.0), vec2(-0.05, -0.16)) - w * 0.6);
    d = min(d, sdSeg(p, vec2(-0.05, -0.16), vec2(0.22, 0.15)) - w * 0.6);
    return d;
  }
  float d = abs(sdRound(p - vec2(0.0, -0.06), vec2(0.4, 0.26), 0.06)) - w * 0.5;   // briefcase
  d = min(d, abs(sdRound(p - vec2(0.0, 0.26), vec2(0.13, 0.08), 0.04)) - w * 0.5 + step(p.y, 0.22));
  d = min(d, abs(p.y + 0.04) - w * 0.4 + step(0.4, abs(p.x)));
  return d;
}
void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  vec3 tint = mix(uWarm, uCool, vTok.y);
  float rimL = smoothstep(0.8, 0.96, r) * (1.0 - smoothstep(0.96, 1.0, r));
  float d = icon(vUv / 0.62, vTok.x) * 0.62;
  float aa = fwidth(d) * 1.2;
  float ic = 1.0 - smoothstep(-aa, aa, d);
  vec3 col = uNavy * 0.12 + tint * (rimL * 1.1 + ic * 2.4) + tint * exp(-r * 3.0) * 0.12;
  gl_FragColor = vec4(col * uShow, 1.0);
}
`;

// ---------------------------------------------------------------------------------------------------------------
// The compass dial: dark glass, ticks every 10°, long ticks and diamonds at the four points (no letters), a ring.
// ---------------------------------------------------------------------------------------------------------------
export const dialVertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
export const dialFragment = /* glsl */ `
precision highp float;
uniform vec3 uNavy, uCool, uWarm, uWhite;
uniform float uR;
varying vec2 vUv;
void main() {
  vec2 p = vUv / uR;
  float r = length(p);
  float a = atan(p.y, p.x) / 6.2832 + 0.5;
  float tick10 = step(abs(fract(a * 36.0 + 0.5) - 0.5), 0.06) * step(0.82, r) * step(r, 0.92);
  float tick90 = step(abs(fract(a * 4.0 + 0.5) - 0.5), 0.012) * step(0.7, r) * step(r, 0.93);
  float ring = step(abs(r - 0.66), 0.01);
  vec2 q = abs(p);
  float diamond = step(q.x * 3.0 + q.y, 0.18) + step(q.y * 3.0 + q.x, 0.18);
  vec3 col = uNavy * 0.25 + uCool * 0.06 * (1.0 - r);
  col += uWhite * (tick10 * 0.5 + tick90 * 0.9) + uCool * ring * 0.8 + uWarm * clamp(diamond, 0.0, 1.0) * 0.0;
  gl_FragColor = vec4(col, 1.0);
}
`;

// ---------------------------------------------------------------------------------------------------------------
// Corridor: the room behind each door (a city at night through its window, in the door's colour) and the light it
// spills across the gallery floor as the door opens.
// ---------------------------------------------------------------------------------------------------------------
export const roomVertex = /* glsl */ `
attribute vec3 aCol;
varying vec2 vUv;
varying vec3 vCol;
void main() {
  vUv = uv;
  vCol = aCol;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
}
`;
export const roomFragment = /* glsl */ `
precision highp float;
uniform vec3 uNavy;
varying vec2 vUv;
varying vec3 vCol;
${common}
void main() {
  vec2 u = vUv;
  float win = step(0.1, u.x) * step(u.x, 0.9) * step(0.24, u.y) * step(u.y, 0.9);
  float k = floor(u.x * 8.0 + h11(vCol.g * 9.0) * 3.0);
  float sky = 0.36 + 0.24 * h11(k * 3.7 + vCol.r * 10.0);
  float skyline = step(u.y, sky) * win;
  vec3 room = vCol * (0.16 + 0.22 * smoothstep(0.0, 1.0, u.y)) + uNavy * 0.1;
  vec3 view = vCol * (0.7 + 1.4 * smoothstep(0.3, 0.86, u.y));
  vec3 col = mix(room, view, win);
  float lit = step(0.8, h21(floor(u * vec2(48.0, 34.0)))) * step(0.1, fract(u.x * 8.0)) * step(fract(u.x * 8.0), 0.9);
  col = mix(col, uNavy * 0.12 + vCol * (0.06 + 0.5 * lit), skyline);
  gl_FragColor = vec4(col, 1.0);
}
`;
export const spillVertex = /* glsl */ `
attribute vec3 aCol;
attribute float aOpen;
varying vec2 vUv;
varying vec3 vCol;
varying float vOpen;
void main() {
  vUv = uv;
  vCol = aCol;
  vOpen = aOpen;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
}
`;
export const spillFragment = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec3 vCol;
varying float vOpen;
void main() {
  float v = vUv.y;
  float hw = 0.2 + 0.28 * v;
  float mask = 1.0 - smoothstep(hw - 0.12, hw, abs(vUv.x - 0.5));
  float k = mask * pow(1.0 - v, 2.2) * vOpen;
  gl_FragColor = vec4(vCol * k * 0.38, 1.0);
}
`;

// the light pouring out of each opened doorway into the corridor: a soft vertical shaft, seen face-on down the corridor
export const beamFragment = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec3 vCol;
varying float vOpen;
void main() {
  float u = vUv.x, v = vUv.y;            // u: from the doorway (0) into the corridor (1) · v: floor (0) to the head of the door (1)
  float k = pow(1.0 - u, 2.4) * smoothstep(0.0, 0.08, v) * (1.0 - smoothstep(0.7, 1.0, v)) * (0.65 + 0.35 * (1.0 - v));
  gl_FragColor = vec4(vCol * k * vOpen * 0.3, 1.0);
}
`;

// a soft additive glow (the chooser's two auras on the glass)
export const auraVertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }
`;
export const auraFragment = /* glsl */ `
precision highp float;
uniform vec3 uCol;
uniform float uAmt;
varying vec2 vUv;
void main() {
  vec2 p = (vUv - 0.5) * vec2(2.0, 2.0);
  float k = exp(-dot(p * vec2(1.5, 1.05), p * vec2(1.5, 1.05)) * 2.6);
  gl_FragColor = vec4(uCol * k * 0.42 * uAmt, 1.0);
}
`;

// dust: motes in the atrium that stream down as the car rises
export const dustVertex = /* glsl */ `
attribute float aSeed;
uniform float uCamY, uTime, uSize, uSpan;
varying float vA;
varying float vSeed;
void main() {
  vec3 p = position;
  p.y = mod(p.y - uCamY + uTime * 0.12 * (0.4 + aSeed), uSpan) - uSpan * 0.5 + uCamY;
  p.x += sin(uTime * 0.21 + aSeed * 30.0) * 0.25;
  vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float dist = -mv.z;
  gl_PointSize = uSize * (0.5 + aSeed) / max(dist, 0.5);
  vA = smoothstep(0.6, 2.0, dist) * (1.0 - smoothstep(10.0, 22.0, dist)) * (1.0 - abs(p.y - uCamY) / (uSpan * 0.5));
  vSeed = aSeed;
}
`;
export const dustFragment = /* glsl */ `
precision highp float;
uniform vec3 uWarm, uCool;
uniform float uAmt;
varying float vA;
varying float vSeed;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float k = exp(-dot(c, c) * 18.0);
  gl_FragColor = vec4(mix(uWarm, uCool, step(0.62, vSeed)) * k * vA * uAmt * 0.55, 1.0);
}
`;

// ---------------------------------------------------------------------------------------------------------------
// The finish: ACES, bloom from the target's own mips, the mist of the clouds (a drifting veil that hides the climb),
// vignette into the page navy, grain.
// ---------------------------------------------------------------------------------------------------------------
export const finishVertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
export const finishFragment = /* glsl */ `
precision highp float;
uniform sampler2D tScene;
uniform sampler2D tNoise;
uniform vec2 uRes, uScale;
uniform float uTime, uExposure, uVig, uGrain, uBloom, uFade, uMist, uRise;
uniform vec3 uNavy, uMistCol;
varying vec2 vUv;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
vec3 bright(float lod) { return max(textureLod(tScene, vUv * uScale, lod).rgb - 0.85, 0.0); }
float vn(vec2 p) { return texture2D(tNoise, (p + 0.5) / 256.0).g; }
void main() {
  vec2 suv = vUv * uScale;
  vec3 col = texture2D(tScene, suv).rgb;
  vec3 bloom = bright(2.5) * 0.45 + bright(4.0) * 0.4 + bright(5.5) * 0.35;
  col += bloom * uBloom;
  if (uMist > 0.001) {
    vec2 p = vUv * vec2(uRes.x / uRes.y, 1.0) * 5.0 + vec2(0.0, -uRise * 2.0 - uTime * 0.06);
    float n = vn(p * 3.0) * 0.55 + vn(p * 7.0 + 31.0) * 0.3 + vn(p * 15.0 + 7.0) * 0.15;
    float m = clamp(uMist * 1.35 - 0.35 + (n - 0.5) * 0.9 * (1.0 - abs(uMist * 2.0 - 1.0)), 0.0, 1.0);
    col = mix(col, uMistCol * (0.75 + 0.5 * n), smoothstep(0.0, 1.0, m));
  }
  col = aces(col * uExposure);
  col = toSRGB(col);
  vec2 v = vUv - 0.5;
  float vig = smoothstep(0.38, 0.95, length(v * vec2(1.0, 1.2)));
  col = mix(col, uNavy, vig * uVig);
  col += (hash(vUv * uRes + fract(uTime * 0.37) * 91.0) - 0.5) * uGrain;
  col = mix(uNavy, col, uFade);
  gl_FragColor = vec4(col, 1.0);
}
`;

// The real city behind the curtain wall (the destinations): ONE screen-filling backdrop, drawn first (after the sky), so the
// lift frame, the mullions and the glass reflections stay in 3D in front of it. Two photos (A → B) crossfade; each is cover-
// fitted to the screen with a small margin for its parallax (scroll + desktop pointer). A light grade toward the lift's dusk
// (cool shadows, a little behind the glass), then the inverse of the finish pass's ACES, so the photo keeps its own colours.
export const photoVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const photoFragment = /* glsl */ `
precision highp float;
uniform sampler2D tA, tB;
uniform vec2 uPanA, uPanB;
uniform float uAspA, uAspB, uView, uZoom, uMix, uAmt, uLift;
uniform vec3 uNavy;
varying vec2 vUv;
vec2 cover(float asp, vec2 pan) {
  vec2 s = uView > asp ? vec2(1.0, asp / uView) : vec2(uView / asp, 1.0);
  vec2 m = 0.5 - 0.5 * s / uZoom;                                   // the margin left on each side
  vec2 uv = (vUv - 0.5) * s / uZoom + 0.5 + clamp(pan + vec2(0.0, -uLift), -m, m);
  return vec2(uv.x, 1.0 - uv.y);                                    // ImageBitmap rows are top-down
}
vec3 invAces(vec3 y) {
  y = clamp(y, 0.0, 0.965);
  return (0.03 - 0.59 * y - sqrt(max(-1.0127 * y * y + 1.3702 * y + 0.0009, 0.0))) / (2.0 * (2.43 * y - 2.51));
}
void main() {
  vec3 a = texture2D(tA, cover(uAspA, uPanA)).rgb;
  vec3 col = uMix > 0.0 ? mix(a, texture2D(tB, cover(uAspB, uPanB)).rgb, uMix) : a;
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col *= mix(vec3(0.93, 0.97, 1.05), vec3(1.0), smoothstep(0.0, 0.35, l));   // cool, deep shadows (dusk)
  col = invAces(col * 0.94);
  gl_FragColor = vec4(mix(uNavy * 0.25, col, uAmt), 1.0);
}
`;
