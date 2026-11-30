/**
 * Shaders of the act `desk` — «مكتب المستشار» (docs/our-services-creative-treatment.md).
 * Colours arrive as uniforms read from the tokens (acts/util.ts token()), converted to linear light by the act: the world
 * is drawn in linear light into the act's own render target; the finish pass tone-maps it and writes display colour.
 *  paper*      chunks patched into MeshStandardMaterial (onBeforeCompile): procedural abstract lines per kind, lit
 *              fields, highlights, morphs, bends (sheets curl, pages flip), the refusal letter's flakes
 *  bubble      the consultation's light bubbles (instanced, additive, fresnel glass)
 *  blob        soft contact shadows (instanced quads)
 *  cone        the lamp's light in the air (additive)
 *  glow        additive points: dust in the light, the translation beam, the bulb's halo
 *  window      the blinds and the city behind them (the rim light's source), soft as if out of focus
 *  finish      tone mapping, bloom from the target's mip levels, the macro focus band, vignette, grain
 */

/** paper kinds (uniform uKind) */
export const PAPER = {
  lines: 0, form: 1, letter: 2, translate: 3, calendar: 5, card: 6, ticket: 7, badge: 8, clock: 9, compass: 10,
} as const;

// ---------------------------------------------------------------------------------------------------------------
// paper — vertex
// ---------------------------------------------------------------------------------------------------------------
export const paperVertexHead = /* glsl */ `
uniform float uBend;
uniform vec2 uSize;
uniform float uShatter;
uniform float uSwap;
varying vec2 vPaperUv;
varying float vSeedI;
varying float vFace;
#ifdef PAPER_INSTANCED
attribute float aSeed;
attribute float aBend;
#endif
#ifdef PAPER_SHATTER
attribute vec3 aCenter;
attribute vec3 aRand;
#endif
mat3 rotAxis(vec3 a, float r) {
  float s = sin(r), c = cos(r), oc = 1.0 - c;
  return mat3(oc * a.x * a.x + c, oc * a.x * a.y + a.z * s, oc * a.z * a.x - a.y * s,
              oc * a.x * a.y - a.z * s, oc * a.y * a.y + c, oc * a.y * a.z + a.x * s,
              oc * a.z * a.x + a.y * s, oc * a.y * a.z - a.x * s, oc * a.z * a.z + c);
}
`;

/** curl along the sheet's height (y): z = b · y² / h — and its analytic normal */
export const paperNormal = /* glsl */ `
#include <beginnormal_vertex>
float pb = uBend;
#ifdef PAPER_INSTANCED
pb = aBend;
#endif
float py = position.y / max(uSize.y, 1e-4);
objectNormal = normalize(vec3(0.0, -2.0 * pb * py, 1.0));
#ifdef PAPER_SHATTER
// the letter breaks into flakes and re-forms: each triangle leaves its place, turns and comes back
float shS = smoothstep(0.0, 1.0, clamp((uShatter - aRand.z * 0.35) / 0.65, 0.0, 1.0));
mat3 shR = rotAxis(normalize(vec3(aRand.y, aRand.x, 0.4)), shS * 2.2 * (aRand.x + 0.4));
vec3 shOff = vec3(aRand.x * 0.026, aRand.y * 0.032, 0.018 + aRand.z * 0.03) * shS;
objectNormal = shR * objectNormal;
#endif
`;

export const paperBegin = /* glsl */ `
#include <begin_vertex>
transformed.z += pb * py * py * uSize.y;
vPaperUv = uv;
vSeedI = 0.0;
#ifdef PAPER_INSTANCED
vSeedI = aSeed;
#endif
#ifdef PAPER_SHATTER
transformed = aCenter + shR * (transformed - aCenter) + shOff;
#endif
`;

// ---------------------------------------------------------------------------------------------------------------
// paper — fragment
// ---------------------------------------------------------------------------------------------------------------
export const paperFragmentHead = /* glsl */ `
uniform float uKind, uT, uAux, uSeed, uSwap;
uniform vec3 uInk, uTint, uAccent, uPaperGlow;
uniform vec3 uTints[5];
uniform vec2 uSize;
varying vec2 vPaperUv;
varying float vSeedI;

float ph(float n) { return fract(sin(n * 91.345 + 17.13) * 43758.5453); }
float aa(float d) { float w = fwidth(d) * 0.75 + 1e-5; return 1.0 - smoothstep(-w, w, d); }
float sdBox(vec2 p, vec2 c, vec2 h) { vec2 q = abs(p - c) - h; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
float sdSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
/** a horizontal stroke from x0 to x1 at y, half thickness w (in the sheet's metres) */
float stroke(vec2 p, float y, float x0, float x1, float w) { return aa(sdSeg(p, vec2(x0, y), vec2(x1, y)) - w); }
/** Latin-like words: blocks with gaps, from x0 (left) for len */
float words(vec2 p, float y, float x0, float len, float w, float seed) {
  float m = 0.0, x = x0;
  for (int i = 0; i < 9; i++) {
    float wl = mix(0.012, 0.03, ph(seed + float(i) * 3.1)) * uSize.x * 6.0;
    float e = min(x + wl, x0 + len);
    if (x < x0 + len) m = max(m, stroke(p, y, x, e, w));
    x = e + w * 3.2;
  }
  return m;
}
/** Arabic-like writing: a joined baseline from the right with soft rises and dots (abstract — never real letters) */
float joined(vec2 p, float y, float x1, float len, float w, float seed) {
  float x0 = x1 - len;
  if (p.x < x0 - w * 2.0 || p.x > x1 + w * 2.0) return 0.0;
  float u = (x1 - p.x) / max(len, 1e-4);
  float gap = step(0.86, fract(u * 3.0 + ph(seed) * 2.0));                       // a few word gaps
  float bump = pow(max(sin((p.x * 900.0 / uSize.x) * 0.11 + seed * 7.0), 0.0), 6.0) * w * 3.2;
  float base = abs(p.y - y - bump * step(0.5, ph(floor(p.x * 140.0 / uSize.x) + seed))) - w;
  float m = aa(base) * (1.0 - gap);
  // dots above / below at a few places
  for (int i = 0; i < 4; i++) {
    float t = ph(seed + float(i) * 5.7);
    vec2 c = vec2(x1 - len * t, y + (ph(seed + float(i)) > 0.5 ? w * 4.2 : -w * 3.6));
    m = max(m, aa(length(p - c) - w * 1.25));
  }
  return m;
}

/** the face of one sheet: albedo (paper → ink) and its glow */
void paperFace(vec2 uv, bool front, inout vec3 col, inout vec3 glow) {
  vec2 S = uSize;
  vec2 p = uv * S;                              // metres on the sheet, origin bottom-left
  float k = uKind;
  float seed = uSeed + vSeedI * 13.0;
  float ink = 0.0;                              // 0 paper · 1 ink
  vec3 inkCol = uInk;
  float lw = S.y * 0.0042;                      // line half thickness
  float mx = S.x * 0.13;                        // margins

  if (k < 0.5) {                                // ---- lines: a document of the file
    ink = max(ink, stroke(p, S.y * 0.88, mx, mx + S.x * 0.32, lw * 1.9));
    {                                           // only the line under this pixel (lines never overlap)
      float fi = clamp(floor((S.y * 0.78 - p.y) / (S.y * 0.06) + 0.5), 0.0, 9.0);
      float y = S.y * (0.78 - fi * 0.06);
      float len = (S.x - 2.0 * mx) * mix(0.55, 1.0, ph(seed + fi));
      ink = max(ink, words(p, y, mx, len, lw, seed + fi * 7.0) * 0.8);
    }
    ink = max(ink, aa(abs(sdBox(p, vec2(S.x * 0.72, S.y * 0.1), vec2(S.x * 0.12, S.y * 0.035))) - lw * 0.6) * 0.7);
  } else if (k < 1.5) {                         // ---- form: fields light as the pen passes (uT = 0…5)
    ink = max(ink, stroke(p, S.y * 0.9, mx, S.x - mx, lw * 2.2));
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float y = S.y * (0.76 - fi * 0.14);
      vec2 c = vec2(S.x * 0.5, y), h = vec2(S.x * 0.5 - mx, S.y * 0.032);
      float box = sdBox(p, c, h);
      float lit = clamp(uT - fi, 0.0, 1.0);
      float on = smoothstep(0.0, 0.25, lit);
      ink = max(ink, aa(abs(box) - lw * 0.55) * 0.75);
      ink = max(ink, stroke(p, y + h.y + S.y * 0.018, mx, mx + S.x * mix(0.14, 0.26, ph(fi + seed)), lw * 0.7) * 0.6);
      // the ink the pen leaves: a wavy line up to the pen
      float xEnd = mix(mx + S.x * 0.04, S.x - mx - S.x * 0.12, lit);
      float wave = sin(p.x * 260.0 + fi * 2.0) * S.y * 0.006 + sin(p.x * 97.0 + fi) * S.y * 0.004;
      float scrib = aa(abs(p.y - y - wave) - lw * 0.8) * step(mx + S.x * 0.04, p.x) * step(p.x, xEnd) * step(0.001, lit);
      ink = max(ink, scrib);
      float inside = aa(box);
      glow += uTint * inside * on * (0.35 + 0.65 * (1.0 - smoothstep(0.6, 1.0, lit) * 0.5)) * 0.55;
      glow += uTint * aa(abs(box) - lw * 1.2) * on * 1.6;
    }
  } else if (k < 2.5) {                         // ---- letter: the reasons get marked, then a clean new letter
    bool clean = uSwap > 0.5;
    ink = max(ink, stroke(p, S.y * 0.9, mx, mx + S.x * 0.22, lw * 2.4));
    ink = max(ink, stroke(p, S.y * 0.9, S.x - mx - S.x * 0.16, S.x - mx, lw * 1.2) * 0.6);
    {
      float fi = clamp(floor((S.y * 0.78 - p.y) / (S.y * 0.055) + 0.5), 0.0, 10.0);
      int i = int(fi);
      float y = S.y * (0.78 - fi * 0.055);
      float len = (S.x - 2.0 * mx) * (clean ? (i == 10 ? 0.45 : 1.0) : mix(0.6, 1.0, ph(seed + fi)));
      float l = clean ? stroke(p, y, mx, mx + len, lw * 0.9) : words(p, y, mx, len, lw, seed + fi * 5.0);
      ink = max(ink, l * 0.85);
      if (!clean && (i == 2 || i == 4 || i == 5 || i == 8)) {
        // the highlighter passes over the reasons one after another (uT = 0…1)
        float order = i == 2 ? 0.0 : i == 4 ? 1.0 : i == 5 ? 2.0 : 3.0;
        float h = clamp(uT * 4.4 - order, 0.0, 1.0);
        float band = aa(sdBox(p, vec2(mx + len * 0.5, y), vec2(len * 0.5 + S.x * 0.01, S.y * 0.016))) * step(p.x, mx + len * h + S.x * 0.01);
        col = mix(col, mix(col, uTint, 0.6), band);
        glow += uTint * band * 0.32;
      }
    }
    if (clean) {
      // a quiet seal of the new file: a ring and a tick in the accent
      vec2 c = vec2(S.x - mx - S.x * 0.08, S.y * 0.13);
      float ring = aa(abs(length(p - c) - S.x * 0.065) - lw * 0.8);
      float tick = aa(min(sdSeg(p, c + vec2(-S.x * 0.03, 0.0), c + vec2(-S.x * 0.008, -S.x * 0.022)), sdSeg(p, c + vec2(-S.x * 0.008, -S.x * 0.022), c + vec2(S.x * 0.035, S.x * 0.025))) - lw * 1.1);
      float s = max(ring, tick) * smoothstep(0.0, 1.0, uAux);
      col = mix(col, uAccent, s * 0.75);
      glow += uAccent * s * 1.4;
    } else {
      // the old verdict stamp, faint
      vec2 c = vec2(S.x - mx - S.x * 0.1, S.y * 0.14);
      ink = max(ink, aa(abs(length(p - c) - S.x * 0.07) - lw * 0.7) * 0.35);
    }
  } else if (k < 3.5) {                         // ---- translation: Arabic-like lines → English-like words (uT = 0…1)
    int N = 10;
    {
      float fi = clamp(floor((S.y * 0.84 - p.y) / (S.y * 0.068) + 0.5), 0.0, 9.0);
      float y = S.y * (0.84 - fi * 0.068);
      float len = (S.x - 2.0 * mx) * mix(0.55, 0.98, ph(seed + fi * 2.3));
      float m = clamp(uT * (float(N) + 4.0) - fi, 0.0, 1.0);
      float ar = joined(p, y, S.x - mx, len, lw * 0.85, seed + fi * 3.0);
      float en = words(p, y, mx, len * 0.96, lw * 0.85, seed + fi * 4.0);
      float a = mix(ar, 0.0, smoothstep(0.0, 0.55, m)), e = mix(0.0, en, smoothstep(0.45, 1.0, m));
      ink = max(ink, max(a, e) * 0.85);
      float front = (1.0 - abs(m - 0.5) * 2.0) * step(0.001, m) * step(m, 0.999);
      glow += uTint * aa(abs(p.y - y) - S.y * 0.02) * front * 0.55;
    }
  } else if (k < 5.5) {                         // ---- calendar page: a month (uT = page, uAux = the lit day)
    if (!front) return;
    float band = step(S.y * 0.78, p.y);
    col = mix(col, uInk * 1.6, band * 0.92);
    float first = floor(ph(uT + seed) * 6.0);
    for (int r = 0; r < 5; r++) for (int c = 0; c < 7; c++) {
      float n = float(r * 7 + c) - first;
      if (n < 0.0 || n > 29.0) continue;
      vec2 cc = vec2(S.x * (0.12 + float(c) * 0.127), S.y * (0.66 - float(r) * 0.13));
      float cell = sdBox(p, cc, vec2(S.x * 0.045, S.y * 0.042));
      ink = max(ink, aa(cell + S.x * 0.022) * 0.55);
      if (abs(n - 17.0) < 0.5) {
        float lit = uAux;
        col = mix(col, uAccent, aa(cell) * lit * 0.85);
        glow += uAccent * aa(cell - S.x * 0.004) * lit * 2.2;
      }
    }
  } else if (k < 6.5) {                         // ---- question card: front a question, back its answer
    ink = max(ink, aa(abs(sdBox(p, S * 0.5, S * 0.5 - S.x * 0.08)) - lw * 0.5) * 0.4);
    if (front) {
      ink = max(ink, stroke(p, S.y * 0.7, mx * 1.4, S.x - mx * 1.4, lw * 1.6));
      ink = max(ink, stroke(p, S.y * 0.6, mx * 1.4, S.x * 0.62, lw * 1.6));
      float d = aa(length(p - vec2(S.x * 0.5, S.y * 0.3)) - S.x * 0.05);
      col = mix(col, uTint, d);
      glow += uTint * d * 0.8;
    } else {
      for (int i = 0; i < 4; i++) ink = max(ink, stroke(p, S.y * (0.72 - float(i) * 0.1), mx * 1.4, S.x - mx * (1.4 + ph(float(i)) * 2.0), lw * 1.0) * 0.8);
      vec2 c = vec2(S.x * 0.5, S.y * 0.22);
      float tick = aa(min(sdSeg(p, c + vec2(-S.x * 0.12, 0.0), c + vec2(-S.x * 0.03, -S.x * 0.08)), sdSeg(p, c + vec2(-S.x * 0.03, -S.x * 0.08), c + vec2(S.x * 0.14, S.x * 0.09))) - lw * 1.8);
      col = mix(col, uTint, tick);
      glow += uTint * tick * 1.2 * uAux;
    }
  } else if (k < 7.5) {                         // ---- ticket: stub, perforation, a route with a plane
    float stub = step(S.x * 0.74, p.x);
    col = mix(col, uInk * 1.5, (1.0 - stub) * step(S.y * 0.74, p.y) * 0.95);
    float perf = step(0.5, fract(p.y / (S.y * 0.08))) * aa(abs(p.x - S.x * 0.74) - lw * 0.6);
    ink = max(ink, perf * 0.7);
    vec2 a = vec2(S.x * 0.12, S.y * 0.42), b = vec2(S.x * 0.62, S.y * 0.42);
    float arcY = a.y + sin(clamp((p.x - a.x) / (b.x - a.x), 0.0, 1.0) * 3.14159) * S.y * 0.16;
    float dash = step(0.45, fract(p.x / (S.x * 0.022)));
    ink = max(ink, aa(abs(p.y - arcY) - lw * 0.5) * step(a.x, p.x) * step(p.x, b.x) * dash * 0.8);
    ink = max(ink, aa(length(p - a) - S.y * 0.035));
    float bd = aa(length(p - b) - S.y * 0.035);
    col = mix(col, uAccent, bd); glow += uAccent * bd * 1.2;
    // the plane: a small swept triangle on the route
    vec2 pc = vec2(S.x * 0.37, a.y + S.y * 0.16);
    vec2 q = p - pc;
    float tri = max(abs(q.y) * 2.2 + q.x - S.x * 0.022, -q.x - S.x * 0.018);
    float plane = aa(tri);
    col = mix(col, uAccent, plane); glow += uAccent * plane * 0.9;
    for (int i = 0; i < 3; i++) ink = max(ink, stroke(p, S.y * (0.22 - float(i) * 0.06), S.x * 0.1, S.x * (0.3 + ph(float(i) + 3.0) * 0.25), lw * 0.8) * 0.7);
    // the stub's bars
    float bars = step(0.5, ph(floor(p.y / (S.y * 0.035)) + 5.0)) * step(S.x * 0.8, p.x) * step(p.x, S.x * 0.94) * step(S.y * 0.12, p.y) * step(p.y, S.y * 0.88);
    ink = max(ink, bars * 0.8);
  } else if (k < 8.5) {                         // ---- badge: a stripe in its colour, a portrait, two lines
    int ti = int(floor(vSeedI + 0.5)) % 5;
    vec3 tint = uTints[0];
    for (int i = 1; i < 5; i++) if (i == ti) tint = uTints[i];
    float stripe = step(S.y * 0.8, p.y);
    col = mix(col, tint, stripe * 0.9);
    glow += tint * stripe * 0.12;
    vec2 c = vec2(S.x * 0.5, S.y * 0.52);
    float head = aa(length(p - c - vec2(0.0, S.y * 0.05)) - S.x * 0.12);
    float body = aa(length((p - c + vec2(0.0, S.y * 0.11)) * vec2(1.0, 1.7)) - S.x * 0.2) * step(p.y, c.y - S.y * 0.04);
    float frame = sdBox(p, c, vec2(S.x * 0.28, S.y * 0.17));
    ink = max(ink, max(head, body) * 0.55 * aa(frame));
    ink = max(ink, aa(abs(frame) - lw * 0.4) * 0.5);
    ink = max(ink, stroke(p, S.y * 0.24, S.x * 0.2, S.x * 0.8, lw * 1.2) * 0.9);
    ink = max(ink, stroke(p, S.y * 0.16, S.x * 0.3, S.x * 0.7, lw * 0.8) * 0.6);
    // the slot of the clip
    ink = max(ink, aa(sdBox(p, vec2(S.x * 0.5, S.y * 0.9), vec2(S.x * 0.12, S.y * 0.012))) * 0.9);
  } else if (k < 9.5) {                         // ---- clock face: a dark enamel world clock
    vec2 q = p - S * 0.5;
    float r = length(q), R = S.x * 0.5;
    col = uInk * 1.1;
    float ticks = step(0.94, fract(atan(q.y, q.x) / 6.28318 * 12.0 + 0.5 / 12.0 * 0.0 + 0.03)) * step(R * 0.8, r) * step(r, R * 0.92);
    float rings = aa(abs(r - R * 0.6) - lw * 0.35) + aa(abs(r - R * 0.35) - lw * 0.35);
    float merid = aa(abs(q.x * (1.0 - 0.0)) - lw * 0.3) * step(r, R * 0.6) + aa(abs(length(vec2(q.x * 1.9, q.y)) - R * 0.6) - lw * 0.3) * 0.7;
    vec3 gold = uPaperGlow;
    col = mix(col, gold, clamp(ticks + rings * 0.5 + merid * 0.35, 0.0, 1.0));
    glow += uAccent * aa(length(q) - R * 0.05) * 0.8;
  } else {                                      // ---- compass face: a light rose
    vec2 q = p - S * 0.5;
    float r = length(q), R = S.x * 0.5;
    float a = atan(q.y, q.x);
    float star = aa(abs(q.x) + abs(q.y) * 4.0 - R * 0.8) + aa(abs(q.y) + abs(q.x) * 4.0 - R * 0.8);
    float ticks = step(0.9, fract(a / 6.28318 * 36.0)) * step(R * 0.84, r) * step(r, R * 0.94);
    ink = max(ink, clamp(star * 0.25 + ticks * 0.8 + aa(abs(r - R * 0.8) - lw * 0.4) * 0.7, 0.0, 1.0));
  }
  col = mix(col, inkCol, ink);
}
`;

/** albedo + glow + rounded corners (cards, badges, tickets: uAux unused there) */
export const paperColor = /* glsl */ `
#include <color_fragment>
vec3 paperGlow = vec3(0.0);
{
  vec2 S = uSize;
  float rad = (uKind > 5.5 && uKind < 8.5) ? S.x * 0.08 : S.x * 0.012;
  if (uKind > 8.5) rad = S.x * 0.5;
  vec2 q = abs(vPaperUv * S - S * 0.5) - (S * 0.5 - rad);
  if (length(max(q, 0.0)) > rad) discard;
  vec3 c = diffuseColor.rgb;
  paperFace(vPaperUv, gl_FrontFacing, c, paperGlow);
  diffuseColor.rgb = c;
}
`;
export const paperEmissive = /* glsl */ `
#include <emissivemap_fragment>
totalEmissiveRadiance += paperGlow;
`;

// ---------------------------------------------------------------------------------------------------------------
// bubbles — instanced spheres of light (instanceColor = colour × brightness)
// ---------------------------------------------------------------------------------------------------------------
export const bubbleVertex = /* glsl */ `
varying vec3 vN, vV, vC;
void main() {
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vV = normalize(cameraPosition - wp.xyz);
  vC = instanceColor;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
export const bubbleFragment = /* glsl */ `
varying vec3 vN, vV, vC;
void main() {
  float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  float rim = pow(f, 3.0) * 0.6;
  float core = pow(1.0 - f, 1.6);
  gl_FragColor = vec4(vC * (rim + core) * (1.0 - smoothstep(0.85, 1.0, f) * 0.8), 1.0);
}
`;

// ---------------------------------------------------------------------------------------------------------------
// blob shadows — instanced quads (x: softness 0…1 · y: strength 0…1, from instanceColor.rg)
// ---------------------------------------------------------------------------------------------------------------
export const blobVertex = /* glsl */ `
varying vec2 vUv;
varying vec2 vS;
void main() {
  vUv = uv;
  vS = instanceColor.rg;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
}
`;
export const blobFragment = /* glsl */ `
varying vec2 vUv;
varying vec2 vS;
void main() {
  vec2 q = (vUv - 0.5) * 2.0;
  float d = dot(q, q);
  float a = exp(-d * mix(5.5, 2.4, vS.x)) * (1.0 - smoothstep(0.75, 1.0, d));
  gl_FragColor = vec4(0.0, 0.0, 0.0, a * vS.y);
}
`;

// ---------------------------------------------------------------------------------------------------------------
// the lamp's cone of light (open cone along −y from the bulb; uv.y: 1 at the bulb → 0 at the end)
// ---------------------------------------------------------------------------------------------------------------
export const coneVertex = /* glsl */ `
varying vec2 vUv;
varying vec3 vN, vV;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
export const coneFragment = /* glsl */ `
uniform vec3 uColor;
uniform float uLevel;
varying vec2 vUv;
varying vec3 vN, vV;
void main() {
  float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
  float along = pow(vUv.y, 1.7) * smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.92, 1.0, vUv.y) * 0.6);
  gl_FragColor = vec4(uColor * edge * along * uLevel * 0.12, 1.0);
}
`;

// ---------------------------------------------------------------------------------------------------------------
// glow points — dust in the light (aSeed.w = 0), beam particles and halos (size and colour per point)
// ---------------------------------------------------------------------------------------------------------------
export const dustVertex = /* glsl */ `
uniform float uTime, uSize, uLevel;
uniform vec3 uLampPos, uLampDir;
uniform float uCos;
attribute vec4 aSeed;
varying float vA;
void main() {
  vec3 p = position;
  float t = uTime * (0.012 + aSeed.x * 0.02);
  p += vec3(sin(t * 3.0 + aSeed.y * 6.28), sin(t * 2.0 + aSeed.z * 6.28) * 0.6 - t * 0.12, cos(t * 2.6 + aSeed.x * 6.28)) * 0.05;
  p.y = mod(p.y, 0.62);
  vec3 L = normalize(p - uLampPos);
  float inCone = smoothstep(uCos - 0.08, uCos + 0.04, dot(L, uLampDir));
  vA = inCone * uLevel * (0.35 + 0.65 * aSeed.w) * smoothstep(0.0, 0.08, p.y);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = uSize * (0.4 + aSeed.w * 0.8) / -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;
export const dustFragment = /* glsl */ `
uniform vec3 uColor;
varying float vA;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float a = exp(-dot(q, q) * 4.0) * vA;
  gl_FragColor = vec4(uColor * a, 1.0);
}
`;
/** free glow points: position, colour (rgb × brightness) and size come per point (the beam, the bulb's halo, the rings) */
export const sparkVertex = /* glsl */ `
uniform float uScale;
attribute vec3 aColor;
attribute float aSize;
varying vec3 vC;
void main() {
  vC = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;
export const sparkFragment = /* glsl */ `
varying vec3 vC;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float d = dot(q, q);
  float a = exp(-d * 5.0) + exp(-d * 40.0) * 0.8;
  gl_FragColor = vec4(vC * a, 1.0);
}
`;

// ---------------------------------------------------------------------------------------------------------------
// the window behind the desk: blinds lit by the city (the Visa blue), soft as if out of focus
// ---------------------------------------------------------------------------------------------------------------
export const windowVertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
export const windowFragment = /* glsl */ `
uniform vec3 uBlue, uNight, uWarm;
uniform float uTime;
varying vec2 vUv;
float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
void main() {
  vec2 uv = vUv;
  // the frame: a soft window opening
  float open = smoothstep(0.0, 0.22, uv.x) * smoothstep(1.0, 0.78, uv.x) * smoothstep(0.0, 0.3, uv.y) * smoothstep(1.0, 0.75, uv.y);
  // the city: a gradient and soft bokeh of far lights
  vec3 city = mix(uNight * 0.9, uBlue * 0.22, smoothstep(0.95, 0.45, uv.y) * smoothstep(0.1, 0.5, uv.y));
  vec2 g = uv * vec2(18.0, 10.0);
  vec2 id = floor(g), f = fract(g) - 0.5;
  float r = h(id);
  float bok = smoothstep(0.42, 0.1, length(f + (vec2(h(id + 3.0), h(id + 7.0)) - 0.5) * 0.4)) * step(0.72, r) * smoothstep(0.75, 0.25, uv.y);
  city += mix(uBlue, uWarm, step(0.93, r)) * bok * (0.5 + 0.5 * sin(uTime * 0.3 + r * 40.0)) * 0.5;
  // the blinds: soft horizontal slats
  float slat = smoothstep(0.15, 0.55, abs(fract(uv.y * 16.0) - 0.5) * 2.0);
  vec3 col = city * mix(0.18, 1.0, slat) * open;
  gl_FragColor = vec4(col, 1.0);
}
`;

// ---------------------------------------------------------------------------------------------------------------
// finish — the pass that puts the world on the shared canvas
// ---------------------------------------------------------------------------------------------------------------
export const finishVertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
export const finishFragment = /* glsl */ `
precision highp float;
uniform sampler2D tScene;
uniform vec2 uRes, uFocus, uScale;
uniform float uTime, uExposure, uBlur, uVig, uGrain, uBloom, uFade;
uniform vec3 uNavy;
varying vec2 vUv;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
vec3 bright(float lod) { return max(textureLod(tScene, vUv * uScale, lod).rgb - 0.9, 0.0); }

void main() {
  vec2 suv = vUv * uScale;                    // the world fills a corner of the target (it only grows)
  vec3 col = texture2D(tScene, suv).rgb;
  // the macro lens: sharp on the object, softer toward the top and bottom (and a little to the far side)
  vec2 d = (vUv - uFocus) * vec2(uRes.x / uRes.y * 0.45, 1.0);
  float soft = smoothstep(0.16, 0.62, length(d)) * uBlur;
  vec3 blur = textureLod(tScene, suv, 1.6).rgb * 0.5 + textureLod(tScene, suv, 2.6).rgb * 0.5;
  col = mix(col, blur, soft);
  // bloom from the target's own mips: the bulb, the bubbles, the lit fields
  vec3 bloom = bright(3.0) * 0.5 + bright(4.5) * 0.35 + bright(6.0) * 0.3;
  col += bloom * uBloom;
  col = aces(col * uExposure);
  col = toSRGB(col);
  // vignette into the page navy, grain
  vec2 v = vUv - 0.5;
  float vig = smoothstep(0.35, 0.95, length(v * vec2(1.0, 1.15)));
  col = mix(col, uNavy, vig * uVig);
  col += (hash(vUv * uRes + fract(uTime * 0.37) * 91.0) - 0.5) * uGrain;
  col = mix(uNavy, col, uFade);
  gl_FragColor = vec4(col, 1.0);
}
`;
