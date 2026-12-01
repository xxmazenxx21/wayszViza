/**
 * Shaders of the act "globes" — «كرات الذكريات» (acts/globes.ts). Our own light model (LIGHT: a wrapped key light, a cool rim,
 * a hemisphere, a short haze) so every object sits in the same light; each world and the room have their own light uniforms.
 * Output is linear light into the act's half-float target; the finish pass bends the picture behind each glass (a ball lens),
 * flashes while the camera crosses a glass, blooms, tone maps and grades. Colours come in as uniforms (tokens).
 */

const LIGHT = /* glsl */ `
uniform vec3 uSunDir, uSunCol, uRimDir, uRimCol, uSkyCol, uGroundCol, uHazeCol;
uniform float uHaze, uHazeMax;
vec3 lit(vec3 alb, vec3 N, vec3 W, float gloss, float ao) {
  vec3 V = normalize(cameraPosition - W);
  float nl = dot(N, uSunDir);
  float wrap = max((nl + 0.3) / 1.3, 0.0);
  vec3 H = normalize(uSunDir + V);
  float spec = pow(max(dot(N, H), 0.0), mix(12.0, 120.0, gloss)) * gloss * smoothstep(-0.05, 0.2, nl);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  float rim = fres * max(dot(N, uRimDir) * 0.7 + 0.3, 0.0) * (1.0 - 0.8 * abs(N.y));
  vec3 hemi = mix(uGroundCol, uSkyCol, N.y * 0.5 + 0.5);
  return alb * (uSunCol * wrap + hemi) * ao + uSunCol * spec + uRimCol * rim * (0.3 + 0.7 * ao);
}
vec3 hazed(vec3 c, vec3 W) {
  float d = min(length(W - cameraPosition), uHazeMax);
  return mix(c, uHazeCol, 1.0 - exp(-d * uHaze));
}
vec3 flatN(vec3 W) {
  vec3 n = normalize(cross(dFdx(W), dFdy(W)));
  return dot(n, cameraPosition - W) < 0.0 ? -n : n;
}
float hash1(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
`;

/** ground caps of the worlds (top: smooth, vertex colours with a fine grain · the cut below the ground: faceted) */
export const groundVertex = /* glsl */ `
attribute vec3 aCol;
attribute float aFlat;
varying vec3 vW, vN, vC;
varying float vF;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vC = aCol; vF = aFlat;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const groundFragment = /* glsl */ `
precision highp float;
uniform sampler2D tNoise;
uniform float uGrain, uGloss;
${LIGHT}
varying vec3 vW, vN, vC;
varying float vF;
void main() {
  vec3 N = normalize(mix(normalize(vN), flatN(vW), vF));
  float n = texture2D(tNoise, vW.xz * 0.11).r * 0.6 + texture2D(tNoise, vW.xz * 0.47 + 0.3).g * 0.4;
  vec3 alb = vC * (1.0 - uGrain + 2.0 * uGrain * n);
  gl_FragColor = vec4(hazed(lit(alb, N, vW, uGloss * (1.0 - vF), 1.0), vW), 1.0);
}
`;

/** plain solids: colour per vertex + an emission group; works on meshes and instanced meshes alike */
export const solidVertex = /* glsl */ `
attribute vec3 aCol;
attribute vec2 aMat;                       // x gloss · y emission group (0 none · 1 warm window · 2 door · 3 screen / pool · 4 lamp)
varying vec3 vW, vC;
varying vec2 vM;
void main() {
  vec4 p = vec4(position, 1.0);
  #ifdef USE_INSTANCING
  p = instanceMatrix * p;
  #endif
  vec4 w = modelMatrix * p;
  vW = w.xyz; vC = aCol; vM = aMat;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const solidFragment = /* glsl */ `
precision highp float;
uniform vec4 uEmit;
uniform vec3 uE1, uE2, uE3, uE4;
uniform float uTime;
${LIGHT}
varying vec3 vW, vC;
varying vec2 vM;
void main() {
  vec3 N = flatN(vW);
  vec3 c = lit(vC, N, vW, vM.x, 1.0);
  float g = floor(vM.y + 0.5);
  vec3 e = g == 1.0 ? uE1 * uEmit.x
         : g == 2.0 ? uE2 * uEmit.y
         : g == 3.0 ? uE3 * uEmit.z * (0.75 + 0.25 * sin(uTime * 0.9 + vW.x * 30.0) * sin(uTime * 0.6 + vW.y * 40.0))
         : g == 4.0 ? uE4 * uEmit.w : vec3(0.0);
  gl_FragColor = vec4(hazed(c + e, vW), 1.0);
}
`;

/** townhouses of the old town: ONE instanced mesh (body + steep gable); two rows of windows, a door, lit at golden hour */
export const houseVertex = /* glsl */ `
attribute vec4 aHouse;                     // x light threshold · y wall tone (0…1 along the palette) · z roof kind · w seed
attribute float aPart;                     // 0 wall · 1 roof
varying vec3 vW, vN, vO, vON;
varying vec4 vH;
varying float vP;
void main() {
  vO = position; vON = normal; vH = aHouse; vP = aPart;
  mat4 m = modelMatrix * instanceMatrix;
  vec4 w = m * vec4(position, 1.0);
  vW = w.xyz; vN = normalize(mat3(m) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const houseFragment = /* glsl */ `
precision highp float;
uniform float uLit;
uniform vec3 uWallA, uWallB, uWallC, uWallD, uRoofA, uRoofB, uWin, uGlass, uWood;
${LIGHT}
varying vec3 vW, vN, vO, vON;
varying vec4 vH;
varying float vP;
float box(vec2 p, vec2 c, vec2 h) { vec2 d = abs(p - c) - h; return max(d.x, d.y); }
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float t = vH.y * 3.0;
  vec3 wall = t < 1.0 ? mix(uWallA, uWallB, t) : t < 2.0 ? mix(uWallB, uWallC, t - 1.0) : mix(uWallC, uWallD, t - 2.0);
  vec3 alb; float gloss = 0.1; vec3 emit = vec3(0.0);
  if (vP > 0.5) {
    alb = mix(uRoofA, uRoofB, step(0.5, vH.z)) * (0.86 + 0.14 * step(0.5, fract((vO.y - 0.8) * 18.0)));
    gloss = 0.25;
  } else if (abs(vON.y) < 0.5) {
    alb = wall;
    bool front = vON.z > 0.5;
    float u = abs(vON.x) > 0.5 ? vO.z * sign(vON.x) : vO.x * sign(vON.z);
    float face = vON.x > 0.5 ? 1.0 : vON.x < -0.5 ? 2.0 : vON.z > 0.5 ? 3.0 : 4.0;
    for (int r = 0; r < 2; r++) {
      float cy = r == 0 ? 0.3 : 0.6;
      if (front && r == 0) continue;
      float d = box(vec2(abs(u), vO.y), vec2(0.24, cy), vec2(0.085, 0.09));
      if (d < 0.0) {
        float id = face * 4.0 + float(r) * 2.0 + step(0.0, u) + vH.w * 17.0;
        float on = step(hash1(id), uLit + vH.x * 0.3);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 2.0);
        alb = vec3(0.0); gloss = 0.6;
        emit = mix(uGlass + uSkyCol * fres * 1.5, uWin * (1.0 + 0.8 * hash1(id + 3.0)), on);
      } else if (d < 0.02) { alb = wall * 1.18; }
    }
    if (front) {
      float dd = box(vec2(u, vO.y), vec2(0.0, 0.16), vec2(0.09, 0.16));
      if (dd < 0.0) { alb = uWood; gloss = 0.3; }
      else if (dd < 0.02) alb = wall * 1.18;
    }
    if (vO.y < 0.05) alb = wall * 0.72;                     // plinth
  } else {
    alb = wall * 0.7;
  }
  gl_FragColor = vec4(hazed(lit(alb, N, vW, gloss, 1.0) + emit, vW), 1.0);
}
`;

/** the river of the old town: wave normals from the noise, the golden sky in its fresnel, glints toward the low sun */
export const waterVertex = /* glsl */ `
varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }
`;
export const waterFragment = /* glsl */ `
precision highp float;
uniform sampler2D tNoise;
uniform float uTime;
uniform vec3 uDeep, uSkyLo, uSkyHi;
${LIGHT}
varying vec3 vW;
float h(vec2 q) { return texture2D(tNoise, q * 0.35 + vec2(uTime * 0.006, uTime * 0.004)).r * 0.6 + texture2D(tNoise, q * 0.9 - vec2(uTime * 0.01, 0.0)).g * 0.4; }
void main() {
  vec2 p = vW.xz;
  float e = 0.004;
  vec3 N = normalize(vec3(-(h(p + vec2(e, 0.0)) - h(p - vec2(e, 0.0))) * 0.6, 1.0, -(h(p + vec2(0.0, e)) - h(p - vec2(0.0, e))) * 0.6));
  vec3 V = normalize(cameraPosition - vW);
  float fres = 0.08 + 0.92 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec3 R = reflect(-V, N);
  float sr = max(dot(R, uSunDir), 0.0);
  vec3 sky = mix(uSkyLo, uSkyHi, clamp(R.y * 2.0, 0.0, 1.0)) + uSunCol * pow(sr, 12.0) * 0.6;
  float g = texture2D(tNoise, vW.xz * 0.9 + vec2(uTime * 0.008, -uTime * 0.006)).r;
  float glint = smoothstep(0.82, 0.95, g) * (0.15 + 4.0 * pow(sr, 4.0));
  vec3 c = mix(uDeep, sky, fres) + uSunCol * glint;
  gl_FragColor = vec4(hazed(c, vW), 1.0);
}
`;

/** the velvet of the shelf and the wall: sheen at grazing angles, the spotlights' pools, the bases' shadows */
export const velvetVertex = /* glsl */ `
varying vec3 vW, vN;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }
`;
export const velvetFragment = /* glsl */ `
precision highp float;
uniform sampler2D tNoise;
uniform vec3 uBase, uSheen, uSpot, uP0, uP1, uP2, uB0, uB1, uB2;
uniform float uSpotAmt, uGlow;
varying vec3 vW, vN;
float pool(vec3 p, vec3 c) { float d = length((p - c).xz); return smoothstep(1.9, 0.15, d); }
float shade(vec3 p, vec3 b) { float d = length((p - b).xz); return mix(0.35, 1.0, smoothstep(0.7, 1.15, d)); }
void main() {
  vec3 N = normalize(vN);
  bool wall = N.z > 0.5;
  if (wall) N = normalize(N + vec3(sin(vW.x * 5.0) * 0.35, 0.0, 0.0));     // the curtain's folds
  vec3 V = normalize(cameraPosition - vW);
  float fl = texture2D(tNoise, vW.xz * 0.15).r * 0.5 + texture2D(tNoise, vW.xy * 0.15).g * 0.5;
  float light;
  if (wall) light = 0.18 * smoothstep(5.5, 0.5, vW.y) * (0.55 + 0.45 * smoothstep(-0.6, 0.6, N.x)) + uGlow * 0.12;
  else light = (pool(vW, uP0) + pool(vW, uP1) + pool(vW, uP2)) * shade(vW, uB0) * shade(vW, uB1) * shade(vW, uB2) * uSpotAmt + 0.04 + uGlow * 0.08;
  float sheen = pow(1.0 - max(dot(N, V), 0.0), 2.4);
  vec3 c = uBase * (0.9 + 0.2 * fl) * (0.12 + uSpot * light) + uSheen * sheen * (0.25 + light * 1.8);
  float far = smoothstep(9.0, 18.0, length(vW.xz));
  gl_FragColor = vec4(c * (1.0 - far), 1.0);
}
`;

/** the glass shells (ONE instanced sphere): fresnel rim, a procedural studio reflection, the key highlight, a glint sweep */
export const glassVertex = /* glsl */ `
attribute vec2 aG;                         // x opacity (fades as the camera reaches the glass) · y glint phase (−1 none … 1)
varying vec3 vW, vN, vL;
varying vec2 vG;
void main() {
  vG = aG; vL = position;
  mat4 m = modelMatrix * instanceMatrix;
  vec4 w = m * vec4(position, 1.0);
  vW = w.xyz; vN = normalize(mat3(m) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const glassFragment = /* glsl */ `
precision highp float;
uniform vec3 uRim, uEnv, uKey, uKeyDir;
varying vec3 vW, vN, vL;
varying vec2 vG;
float strip(vec3 r, vec3 d, float w) { return smoothstep(1.0 - w, 1.0 - w * 0.3, dot(r, d)); }
void main() {
  if (vG.x < 0.003) discard;
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vW);
  float ndv = abs(dot(N, V));
  float fres = pow(1.0 - ndv, 3.0);
  vec3 R = reflect(-V, N);
  // the studio around the shelf, reflected: two tall soft boxes, the spotlight above, a dark room
  float box = strip(R, normalize(vec3(-0.85, 0.25, 0.5)), 0.05) * smoothstep(0.75, 0.2, abs(R.y - 0.15))
            + strip(R, normalize(vec3(0.9, 0.2, 0.35)), 0.04) * smoothstep(0.7, 0.2, abs(R.y - 0.1)) * 0.6;
  float spot = pow(max(dot(R, uKeyDir), 0.0), 380.0) * 7.0 + pow(max(dot(R, uKeyDir), 0.0), 24.0) * 0.25;
  float glint = vG.y > -0.99 ? exp(-pow((dot(normalize(vL), normalize(vec3(0.6, 0.8, 0.0))) - vG.y) * 9.0, 2.0)) * fres * 2.5 + exp(-pow((dot(normalize(vL), normalize(vec3(0.6, 0.8, 0.0))) - vG.y) * 14.0, 2.0)) * 0.25 : 0.0;
  vec3 c = uRim * fres * 0.75 + uEnv * box * (0.15 + 0.85 * fres) + uKey * spot + uKey * glint;
  c *= gl_FrontFacing ? 1.0 : 0.35;
  gl_FragColor = vec4(c * vG.x, 1.0);
}
`;

/** the atmosphere inside each globe (ONE instanced back-face sphere): a coloured haze from outside, the world's sky inside */
export const domeVertex = /* glsl */ `
attribute vec3 aD;                         // x world (0 · 1 · 2) · y inside (0…1) · z glow
varying vec3 vW, vC;
varying vec3 vD;
void main() {
  vD = aD;
  mat4 m = modelMatrix * instanceMatrix;
  vC = (m * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec4 w = m * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const domeFragment = /* glsl */ `
precision highp float;
uniform vec3 uGoldLo, uGoldMid, uGoldHi, uGoldSun, uNightLo, uNightHi, uMoon, uHallLo, uHallHi, uHallGlow;
uniform vec3 uSun0, uMoon1;
uniform float uTime, uSide;
varying vec3 vW, vC;
varying vec3 vD;
float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main() {
  vec3 d = normalize(vW - vC);
  vec3 c;
  float k = floor(vD.x + 0.5);
  if (k < 0.5) {
    float sd = max(dot(d, uSun0), 0.0);
    c = mix(uGoldLo, uGoldMid, smoothstep(-0.32, 0.05, d.y));
    c = mix(c, uGoldHi, smoothstep(0.05, 0.8, d.y));
    c += uGoldSun * (pow(sd, 6.0) * 0.8 + smoothstep(0.996, 0.999, sd) * 4.0);
  } else if (k < 1.5) {
    float md = max(dot(d, uMoon1), 0.0);
    c = mix(uNightLo, uNightHi, smoothstep(-0.32, 0.7, d.y));
    c += uMoon * (pow(md, 30.0) * 0.6 + smoothstep(0.9975, 0.999, md) * 2.5);
    vec3 g = floor(d * 140.0);
    c += vec3(step(0.993, h3(g)) * smoothstep(0.0, 0.5, d.y)) * (0.5 + 0.5 * sin(uTime * 1.3 + h3(g + 2.0) * 20.0)) * 0.4;
  } else {
    c = mix(uHallLo, uHallHi, smoothstep(-0.32, 0.8, d.y));
    c += uHallGlow * smoothstep(0.2, -0.9, d.z) * smoothstep(0.55, -0.1, d.y) * 0.9;     // the warm wall behind the stage
    vec3 g = floor(vec3(d.x * 9.0, d.y * 9.0, d.z * 9.0));
    float lamp = step(0.4, d.y) * smoothstep(0.42, 0.0, length(fract(vec2(atan(d.z, d.x) * 2.0, d.y * 9.0)) - 0.5)) * 0.6;
    c += uHallGlow * lamp * 0.5;
  }
  float inside = vD.y;
  float outside = (0.14 + 0.2 * smoothstep(0.4, -0.3, d.y)) * (1.0 + vD.z * 2.2);
  vec3 col = c * mix(0.75 + vD.z * 1.5, 1.0, inside);
  gl_FragColor = vec4(col, mix(clamp(outside, 0.0, 0.85), 1.0, inside));
}
`;

/** volumetric cones (the shelf's spotlights, the stage's spots): soft edges, brighter toward the light, additive */
export const coneVertex = /* glsl */ `
attribute float aAmt;
varying vec3 vW, vN, vL;
varying float vA;
void main() {
  vA = aAmt; vL = position;
  mat4 m = modelMatrix * instanceMatrix;
  vec4 w = m * vec4(position, 1.0);
  vW = w.xyz; vN = normalize(mat3(m) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const coneFragment = /* glsl */ `
precision highp float;
uniform vec3 uCol;
varying vec3 vW, vN, vL;
varying float vA;
void main() {
  if (vA < 0.002) discard;
  vec3 V = normalize(cameraPosition - vW);
  float edge = pow(abs(dot(normalize(vN), V)), 2.0);
  float along = clamp(-vL.y, 0.0, 1.0);                      // 0 at the lamp, 1 at the far end
  float a = edge * (1.0 - along) * (0.3 + 0.7 * smoothstep(0.0, 0.12, along));
  gl_FragColor = vec4(uCol * a * vA, 1.0);
}
`;

/** glows (lanterns, the stage's light pools, the doorway's spill): instanced, billboard or flat, additive */
export const glowVertex = /* glsl */ `
attribute vec3 aPos;
attribute vec4 aGl;                        // x size · y amount · z mode (0 billboard · 1 flat on the floor) · w seed
attribute vec3 aCol;
uniform float uTime;
varying vec2 vUv;
varying vec3 vCol;
varying float vA;
void main() {
  vUv = uv; vCol = aCol; vA = aGl.y * (0.85 + 0.15 * sin(uTime * 2.3 + aGl.w * 40.0));
  vec3 p = aPos;
  if (aGl.z > 0.5) {
    p += vec3(position.x, 0.0, -position.y) * aGl.x;
  } else {
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    p += (right * position.x + up * position.y) * aGl.x;
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;
export const glowFragment = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec3 vCol;
varying float vA;
void main() {
  if (vA < 0.002) discard;
  float r = length(vUv * 2.0 - 1.0);
  float g = exp(-r * r * 6.0) * 0.6 + exp(-r * 16.0) * 1.2;
  gl_FragColor = vec4(vCol * g * vA * (1.0 - smoothstep(0.8, 1.0, r)), 1.0);
}
`;

/** particles: leaves of light (globe 1) · snow (globe 2) · confetti of light (globe 3) · dust in the shelf's spotlights */
export const particleVertex = /* glsl */ `
attribute vec4 aP;                         // x globe (0 · 1 · 2) · y kind (0 leaf · 1 snow · 2 confetti · 3 dust) · z seed · w size
attribute vec3 aO;                         // start position (globe space; dust: around the spotlight)
uniform vec3 uC0, uC1, uC2;
uniform vec3 uE;                           // per globe: the swirl's energy (tremble, the stage's burst, the call)
uniform float uTime, uSide, uGY;
uniform vec3 uLeaf, uSnow, uConA, uConB, uConC, uDust;
varying vec2 vUv;
varying vec3 vCol;
varying float vA;
void main() {
  vUv = uv;
  float g = aP.x, kind = aP.y, s = aP.z;
  vec3 C = g < 0.5 ? uC0 : g < 1.5 ? uC1 : uC2;
  float e = g < 0.5 ? uE.x : g < 1.5 ? uE.y : uE.z;
  float t = uTime;
  vec3 o = aO;
  float span = 0.88 - uGY;
  vec3 p;
  if (kind < 0.5) {                        // leaves of light: drift and flutter around the town
    float a = atan(o.z, o.x) + t * (0.05 + 0.12 * s) * (1.0 + e * 4.0);
    float r = length(o.xz);
    float y = uGY + mod(o.y - uGY + t * (0.012 + 0.02 * s) + e * 0.3, span);
    p = vec3(cos(a) * r, y, sin(a) * r) + vec3(sin(t * 1.3 + s * 30.0), 0.0, cos(t * 1.1 + s * 20.0)) * 0.02;
  } else if (kind < 1.5) {                 // snow: falls, swirls when shaken
    float a = atan(o.z, o.x) + t * 0.03 * (1.0 + e * 8.0) + sin(t * 0.5 + s * 9.0) * 0.1;
    float r = length(o.xz) * (1.0 - 0.15 * e);
    float y = uGY + mod(o.y - uGY - t * (0.018 + 0.012 * s) + e * 0.6, span);
    p = vec3(cos(a) * r, y, sin(a) * r);
  } else if (kind < 2.5) {                 // confetti of light: rises in the burst, settles slowly
    float a = atan(o.z, o.x) + t * 0.06 * (1.0 + e * 3.0);
    float r = length(o.xz);
    float y = uGY + mod(o.y - uGY + t * (0.01 + 0.03 * e) * (0.5 + s), span);
    p = vec3(cos(a) * r, y, sin(a) * r);
  } else {                                 // dust in the spotlights above the shelf
    p = o + vec3(sin(t * 0.21 + s * 17.0), sin(t * 0.17 + s * 11.0) * 0.6, cos(t * 0.19 + s * 13.0)) * 0.15;
  }
  if (kind < 2.5 && length(p) > 0.9) p *= 0.9 / length(p);
  p.x *= uSide;
  vec3 W = C + p;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float spin = t * (1.0 + s * 3.0) + s * 6.28;
  vec2 q = position.xy;
  if (kind < 0.5 || (kind > 1.5 && kind < 2.5)) { q = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * q * vec2(1.0, 0.5 + 0.5 * abs(sin(spin * 0.7))); }
  W += (right * q.x + up * q.y) * aP.w;
  vCol = kind < 0.5 ? uLeaf * (0.7 + 0.6 * s) : kind < 1.5 ? uSnow : kind < 2.5 ? (s < 0.33 ? uConA : s < 0.66 ? uConB : uConC) : uDust;
  vA = (kind < 2.5 ? 1.0 : 0.6) * (0.6 + 0.4 * sin(t * 2.0 + s * 50.0)) * (kind > 1.5 && kind < 2.5 ? 0.25 + 0.75 * e : 1.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(W, 1.0);
}
`;
export const particleFragment = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec3 vCol;
varying float vA;
void main() {
  float r = length(vUv * 2.0 - 1.0);
  float a = smoothstep(1.0, 0.0, r);
  if (a * vA < 0.01) discard;
  gl_FragColor = vec4(vCol * a * a * vA, 1.0);
}
`;

/** the finish pass: the ball-lens bend behind each glass, the crossing, a gentle tilt-shift inside, bloom, ACES, grade */
export const finishVertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
export const finishFragment = /* glsl */ `
precision highp float;
uniform sampler2D tScene;
uniform vec2 uRes, uScale;
uniform vec4 uD0, uD1, uD2;                // per globe on screen: centre (uv), radius (in screen heights), strength
uniform float uTime, uExposure, uVig, uGrain, uBloom, uFocus, uBand, uBlur, uCross, uAspect;
uniform vec3 uNavy;
varying vec2 vUv;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
vec3 bright(vec2 uv, float lod) { return max(textureLod(tScene, uv, lod).rgb - 0.9, 0.0); }
vec2 lens(vec2 uv, vec4 d) {
  if (d.w <= 0.0) return uv;
  vec2 q = (uv - d.xy) * vec2(uAspect, 1.0);
  float r = length(q) / d.z;
  if (r >= 1.0) return uv;
  float k = mix(1.0 - d.w, 1.0, r * r);                  // magnified in the middle, continuous at the rim
  return d.xy + (uv - d.xy) * k;
}
void main() {
  vec2 uv = lens(lens(lens(vUv, uD0), uD1), uD2);
  if (uCross > 0.001) {                                  // crossing a glass: a quick bend from the middle
    vec2 q = uv - 0.5;
    uv = 0.5 + q * (1.0 - uCross * 0.12 * (1.0 - dot(q, q) * 2.0));
  }
  vec2 suv = uv * uScale;
  vec3 col = texture2D(tScene, suv).rgb;
  float off = max(abs(vUv.y - uFocus) - uBand, 0.0);
  float b = clamp(off / 0.32, 0.0, 1.0);
  float lod = b * b * uBlur;
  if (lod > 0.04) {
    vec2 px = uScale / uRes * exp2(lod) * 0.75;
    vec3 acc = textureLod(tScene, suv + vec2(px.x, px.y * 0.35), lod).rgb + textureLod(tScene, suv - vec2(px.x, px.y * 0.35), lod).rgb
             + textureLod(tScene, suv + vec2(-px.x * 0.35, px.y), lod).rgb + textureLod(tScene, suv - vec2(-px.x * 0.35, px.y), lod).rgb;
    col = mix(col, acc * 0.25, smoothstep(0.0, 1.2, lod));
  }
  col += (bright(suv, 2.5) * 0.4 + bright(suv, 4.0) * 0.4 + bright(suv, 5.5) * 0.35) * uBloom;
  col += vec3(uCross * 0.18);                             // the glass's sheen as it slides past
  col = aces(col * uExposure);
  col = toSRGB(col);
  vec2 v = vUv - 0.5;
  col = mix(col, uNavy, smoothstep(0.4, 0.98, length(v * vec2(1.0, 1.2))) * uVig);
  col += (hash(vUv * uRes + fract(uTime * 0.37) * 91.0) - 0.5) * uGrain;
  gl_FragColor = vec4(col, 1.0);
}
`;
