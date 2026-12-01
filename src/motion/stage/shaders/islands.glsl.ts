/**
 * Shaders of the act "islands" — «جزر الحياة الجديدة» (acts/islands.ts). The world is lit by our own model (LIGHT below:
 * a wrapped low dusk sun, the cool Visa-blue rim from behind, a sky / ground hemisphere, a soft specular, distance haze into
 * the dusk) so every object — lawn, rock, plaster, glass, leaves — sits in the same light. Output is linear light into the
 * act's half-float target; the finish pass does tilt-shift, bloom, ACES and the grade. Colours come in as uniforms (tokens).
 */

/** shared lighting (fragment) — the uniforms are the same objects on every material */
const LIGHT = /* glsl */ `
uniform vec3 uSunDir, uSunCol, uRimDir, uRimCol, uSkyCol, uGroundCol, uHazeCol;
uniform float uHaze;
vec3 lit(vec3 alb, vec3 N, vec3 W, float gloss, float ao) {
  vec3 V = normalize(cameraPosition - W);
  float nl = dot(N, uSunDir);
  float wrap = max((nl + 0.3) / 1.3, 0.0);
  vec3 H = normalize(uSunDir + V);
  float spec = pow(max(dot(N, H), 0.0), mix(12.0, 110.0, gloss)) * gloss * 0.9 * smoothstep(-0.05, 0.2, nl);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  float rim = fres * max(dot(N, uRimDir) * 0.7 + 0.3, 0.0) * (1.0 - 0.85 * abs(N.y));
  vec3 hemi = mix(uGroundCol, uSkyCol, N.y * 0.5 + 0.5);
  return alb * (uSunCol * wrap + hemi) * ao + uSunCol * spec + uRimCol * rim * (0.3 + 0.7 * ao);
}
vec3 hazed(vec3 c, vec3 W) {
  float d = length(W - cameraPosition);
  return mix(c, uHazeCol, 1.0 - exp(-d * uHaze));
}
vec3 flatN(vec3 W) {
  vec3 n = normalize(cross(dFdx(W), dFdy(W)));
  return dot(n, cameraPosition - W) < 0.0 ? -n : n;
}
float hash1(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
`;

/** the island: lawn cap (smooth) and rock underside (faceted) in one mesh */
export const islandVertex = /* glsl */ `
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
export const islandFragment = /* glsl */ `
precision highp float;
uniform sampler2D tNoise;
${LIGHT}
varying vec3 vW, vN, vC;
varying float vF;
void main() {
  vec3 N = normalize(mix(normalize(vN), flatN(vW), vF));
  vec3 alb = vC;
  float gloss = 0.08;
  if (vF < 0.5) {
    // lawn: two scales of variation, mown stripes catching the low sun
    float n = texture2D(tNoise, vW.xz * 0.006).r * 0.6 + texture2D(tNoise, vW.xz * 0.03 + 0.37).g * 0.4;
    alb *= 0.82 + 0.36 * n;
    alb *= 0.96 + 0.06 * sin((vW.x + vW.z) * 3.2);
    gloss = 0.12;
  } else {
    // rock: strata and grain
    float g = texture2D(tNoise, vec2(vW.x * 0.004 + vW.z * 0.003, vW.y * 0.012)).r;
    alb *= 0.78 + 0.4 * g;
    gloss = 0.05;
  }
  vec3 c = lit(alb, N, vW, gloss, 1.0);
  gl_FragColor = vec4(hazed(c, vW), 1.0);
}
`;

/** static solids (paths, plaza, villa, pier, the family's doorway and silhouettes): colour per vertex, emission groups */
export const solidVertex = /* glsl */ `
attribute vec3 aCol;
attribute vec2 aMat;                       // x gloss · y emission group (0 none · 1 the family's door · 2 villa windows · 3 pool · 4 lamps)
varying vec3 vW, vC;
varying vec2 vM;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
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
  vec3 e = g == 1.0 ? uE1 * uEmit.x : g == 2.0 ? uE2 * uEmit.y : g == 3.0 ? uE3 * uEmit.z * (0.85 + 0.15 * sin(uTime * 1.3 + vW.x * 4.0)) : g == 4.0 ? uE4 * uEmit.w : vec3(0.0);
  gl_FragColor = vec4(hazed(c + e, vW), 1.0);
}
`;

/** houses: body + gabled roof (ONE instanced mesh); windows and the door drawn here, lit one by one */
export const houseVertex = /* glsl */ `
attribute vec4 aHouse;                     // x light threshold · y wall tone · z roof kind · w seed (< 0 = the family's house)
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
uniform float uLit, uDoor;
uniform vec3 uWall, uRoofA, uRoofB, uWin, uGlass, uWood;
${LIGHT}
varying vec3 vW, vN, vO, vON;
varying vec4 vH;
varying float vP;
float box(vec2 p, vec2 c, vec2 h) { vec2 d = abs(p - c) - h; return max(d.x, d.y); }
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec3 alb; float gloss = 0.1; vec3 emit = vec3(0.0);
  if (vP > 0.5) {
    alb = mix(uRoofA, uRoofB, step(0.5, vH.z));
    alb *= 0.88 + 0.12 * step(0.5, fract((vO.y - 0.8) * 16.0));       // tile courses
    gloss = 0.2;
  } else {
    alb = uWall * (0.9 + 0.14 * vH.y);
    bool wall = abs(vON.y) < 0.5;
    if (wall) {
      bool front = vON.z > 0.5;
      float u = abs(vON.x) > 0.5 ? vO.z * sign(vON.x) : vO.x * sign(vON.z);
      float face = vON.x > 0.5 ? 1.0 : vON.x < -0.5 ? 2.0 : vON.z > 0.5 ? 3.0 : 4.0;
      vec2 p = vec2(u, vO.y);
      // windows: two per face (the front's sit wider, around the door)
      float cx = front ? 0.29 : 0.22;
      float side = u > 0.0 ? 1.0 : 0.0;
      float d = box(vec2(abs(u), vO.y), vec2(cx, 0.45), vec2(0.075, 0.11));
      float frame = box(vec2(abs(u), vO.y), vec2(cx, 0.45), vec2(0.095, 0.13));
      if (frame < 0.0) { alb = uWall * 1.08; gloss = 0.2; }
      if (d < 0.0) {
        float th = vH.x + hash1(face * 2.0 + side + abs(vH.w) * 17.0) * 0.16;
        float on = smoothstep(th, th + 0.035, uLit);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 2.0);
        vec3 glass = uGlass + uSkyCol * fres * 1.4;
        float inner = 0.75 + 0.5 * (1.0 - (vO.y - 0.34) / 0.22);
        vec3 warm = uWin * (1.0 + 0.7 * hash1(face + abs(vH.w) * 5.0)) * inner;
        alb = vec3(0.0); gloss = 0.6;
        emit = mix(glass, warm, on);
        if (abs(u - (cx * (side * 2.0 - 1.0))) < 0.006 || abs(vO.y - 0.45) < 0.006) emit *= 0.25;   // muntins
      }
      if (front) {
        float dd = box(p, vec2(0.0, 0.18), vec2(0.07, 0.18));
        if (box(p, vec2(0.0, 0.18), vec2(0.09, 0.2)) < 0.0) { alb = uWall * 1.1; }
        if (dd < 0.0) {
          alb = uWood; gloss = 0.3;
          if (vH.w < 0.0) { alb = mix(uWood, vec3(0.0), uDoor); emit = uWin * (2.6 + 0.6 * (1.0 - vO.y / 0.36)) * uDoor; }
        }
      }
    } else {
      alb = uWall * 0.7;
    }
  }
  vec3 c = lit(alb, N, vW, gloss, 1.0) + emit;
  gl_FragColor = vec4(hazed(c, vW), 1.0);
}
`;

/** trees: trunk + low-poly crown (ONE instanced mesh per island); they grow out of the lawn and sway a little */
export const treeVertex = /* glsl */ `
attribute vec4 aTree;                      // x growth threshold · y kind (0 round · 1 cypress · 2 olive) · z tone · w seed
attribute float aPart;                     // 0 trunk · 1 crown
uniform float uGrow, uTime;
varying vec3 vW;
varying vec4 vT;
varying float vP;
void main() {
  float g = smoothstep(aTree.x, aTree.x + 0.22, uGrow);
  float s = max(g + sin(g * 3.14159) * 0.16, 0.0001);
  vec3 p = position * s;
  if (aPart > 0.5) p.x += sin(uTime * 0.7 + aTree.w * 6.28) * 0.02 * p.y;
  vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
  vW = w.xyz; vT = aTree; vP = aPart;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const treeFragment = /* glsl */ `
precision highp float;
uniform vec3 uLeaf, uLeafB, uOlive, uBark;
${LIGHT}
varying vec3 vW;
varying vec4 vT;
varying float vP;
void main() {
  vec3 N = flatN(vW);
  vec3 alb = vP > 0.5 ? (vT.y > 1.5 ? uOlive : mix(uLeaf, uLeafB, vT.z)) : uBark;
  if (vP > 0.5) alb *= 0.85 + 0.3 * hash1(floor(vW.x * 9.0) + floor(vW.y * 9.0) * 7.0 + floor(vW.z * 9.0) * 13.0);
  vec3 c = lit(alb, N, vW, 0.06, vP > 0.5 ? 0.9 : 0.7);
  gl_FragColor = vec4(hazed(c, vW), 1.0);
}
`;

/** buildings of the city block: ONE instanced unit box; the vertex shader raises it floor by floor */
export const buildVertex = /* glsl */ `
attribute vec4 aBld;                       // x floors · y rise threshold · z kind (0 glass · 1 stone) · w seed
uniform float uRise, uFloorH;
varying vec3 vW, vN, vL, vON;
varying vec4 vB;
varying float vBuilt, vH;
void main() {
  float n = aBld.x * clamp((uRise - aBld.y) / 0.34, 0.0, 1.0);
  float built = floor(n) + smoothstep(0.55, 1.0, fract(n));
  float H = max(built, 0.03) * uFloorH;
  vec3 p = position; p.y *= H;
  float sx = length(instanceMatrix[0].xyz), sz = length(instanceMatrix[2].xyz);
  vL = vec3(position.x * sx, p.y, position.z * sz);
  vON = normal; vB = aBld; vBuilt = built; vH = H;
  mat4 m = modelMatrix * instanceMatrix;
  vec4 w = m * vec4(p, 1.0);
  vW = w.xyz; vN = normalize(mat3(m) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const buildFragment = /* glsl */ `
precision highp float;
uniform float uFloorH, uTime;
uniform vec3 uStone, uGlassB, uOffice, uOfficeB, uEdge;
${LIGHT}
varying vec3 vW, vN, vL, vON;
varying vec4 vB;
varying float vBuilt, vH;
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float glassy = 1.0 - vB.z;
  vec3 alb = mix(uStone, uGlassB, glassy);
  float gloss = mix(0.15, 0.75, glassy);
  vec3 emit = vec3(0.0);
  if (abs(vON.y) < 0.5) {
    float f = vL.y / uFloorH, fi = floor(f), fy = fract(f);
    float u = abs(vON.x) > 0.5 ? vL.z : vL.x;
    float col = floor(u / 0.2), cu = fract(u / 0.2);
    bool pane = fy > 0.22 && fy < 0.86 && (glassy > 0.5 || (cu > 0.18 && cu < 0.82));
    if (pane) {
      float on = step(0.42, hash1(fi * 7.3 + col * 1.7 + vB.w * 31.0)) * step(fi + 0.6, vBuilt);
      float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
      vec3 refl = uGlassB * 0.4 + uSkyCol * fres * 1.6;
      vec3 office = mix(uOffice, uOfficeB, step(0.7, hash1(fi + vB.w * 9.0))) * (0.9 + 0.7 * hash1(col + fi * 3.0));
      emit = mix(refl, office, on);
      alb *= 0.1;
    }
    // the floor being built: a line of light at the top edge
    float building = smoothstep(0.02, 0.2, fract(vBuilt)) * (1.0 - step(vB.x - 0.01, vBuilt));
    emit += uEdge * 2.4 * building * (1.0 - smoothstep(0.0, 0.05, vH - vL.y));
  } else if (vON.y > 0.5) {
    // roof: plant boxes and a trim; before the rise, the plot's outline glows faintly
    alb = uStone * 0.55;
    float plot = 1.0 - step(0.5, vBuilt);
    emit += uEdge * 0.5 * plot;
  }
  vec3 c = lit(alb, N, vW, gloss, 1.0) + emit;
  gl_FragColor = vec4(hazed(c, vW), 1.0);
}
`;

/** ribbons of light: the business network (island space) and the bridges (world space) — each a quadratic arc built here */
export const ribbonVertex = /* glsl */ `
attribute float aS, aSide;
attribute vec3 aA, aB;
attribute vec4 aP;                         // x arc lift · y start (in uDraw units) · z width · w seed
uniform float uDraw, uSpan, uWorld;
varying float vS, vSide, vHead, vSeed;
void main() {
  vec3 A = aA, B = aB;
  if (uWorld < 0.5) { A = (modelMatrix * vec4(aA, 1.0)).xyz; B = (modelMatrix * vec4(aB, 1.0)).xyz; }
  vec3 C = (A + B) * 0.5 + vec3(0.0, aP.x, 0.0);
  float head = clamp((uDraw - aP.y) / uSpan, 0.0, 1.0);
  float t = min(aS, head);
  vec3 P = mix(mix(A, C, t), mix(C, B, t), t);
  vec3 T = normalize(2.0 * (1.0 - t) * (C - A) + 2.0 * t * (B - C) + vec3(1e-5));
  vec3 Vd = normalize(cameraPosition - P);
  vec3 S = normalize(cross(T, Vd) + vec3(1e-6));
  P += S * aSide * aP.z;
  vS = t; vSide = aSide; vHead = head; vSeed = aP.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0);
}
`;
export const ribbonFragment = /* glsl */ `
precision highp float;
uniform vec3 uCore, uGlow;
uniform float uTime, uAmt, uPulse;
varying float vS, vSide, vHead, vSeed;
void main() {
  float x = abs(vSide);
  float core = exp(-x * x * 14.0);
  float glow = exp(-x * x * 2.5) * 0.3;
  float pulse = smoothstep(0.9, 1.0, fract(vS * 2.0 - uTime * 0.3 + vSeed)) * uPulse;
  float tip = exp(-pow((vHead - vS) * 26.0, 2.0)) * (1.0 - step(0.999, vHead));
  float ends = smoothstep(0.0, 0.05, vS);
  vec3 c = uCore * core * (1.0 + pulse * 2.5 + tip * 3.0) + uGlow * glow * (1.0 + tip);
  gl_FragColor = vec4(c * ends * uAmt, 1.0);
}
`;

/** the sea of the coast island: wave normals from the noise, the dusk sky in its fresnel, a glitter path toward the sun */
export const seaVertex = /* glsl */ `
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const seaFragment = /* glsl */ `
precision highp float;
uniform sampler2D tNoise;
uniform float uTime;
uniform vec3 uDeep, uShallow, uHorizon, uSkyHi;
${LIGHT}
varying vec3 vW;
float h(vec2 q) {
  return texture2D(tNoise, q * 0.016 + vec2(uTime * 0.0012, uTime * 0.0008)).r * 0.6
       + texture2D(tNoise, q * 0.043 - vec2(uTime * 0.002, -uTime * 0.0011)).g * 0.4;
}
void main() {
  vec2 p = vW.xz;
  float e = 0.05;
  float dx = h(p + vec2(e, 0.0)) - h(p - vec2(e, 0.0));
  float dz = h(p + vec2(0.0, e)) - h(p - vec2(0.0, e));
  vec3 N = normalize(vec3(-dx * 1.1, 1.0, -dz * 1.1));
  vec3 V = normalize(cameraPosition - vW);
  float fres = 0.06 + 0.94 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec3 R = reflect(-V, N);
  float sunR = max(dot(R, uSunDir), 0.0);
  vec3 sky = mix(uHorizon, uSkyHi, clamp(R.y * 2.2, 0.0, 1.0)) + uSunCol * pow(sunR, 10.0) * 0.4;
  float g = texture2D(tNoise, vW.xz * 0.09 + vec2(uTime * 0.004, -uTime * 0.003)).r * texture2D(tNoise, vW.xz * 0.13 - vec2(uTime * 0.005, 0.0)).g;
  float glint = smoothstep(0.62, 0.8, g) * (0.08 + 3.0 * pow(sunR, 5.0));
  vec3 body = mix(uDeep, uShallow, 0.3 + 0.4 * h(p * 0.35));
  vec3 c = mix(body, sky, fres) + uSunCol * glint * 2.0;
  gl_FragColor = vec4(hazed(c, vW), 1.0);
}
`;

/** the key of light: emissive, a jade core and a warm rim; it flashes when the turn completes */
export const keyVertex = /* glsl */ `
varying vec3 vW, vN, vO;
void main() {
  vO = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const keyFragment = /* glsl */ `
precision highp float;
uniform vec3 uCore, uEdge;
uniform float uGlow, uFlash, uTime;
varying vec3 vW, vN, vO;
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float f = pow(1.0 - abs(dot(N, V)), 2.2);
  float run = 0.8 + 0.2 * sin(vO.x * 5.0 - uTime * 2.2);
  vec3 c = mix(uCore * 1.5, uEdge * 3.2, f) * run * uGlow + uEdge * uFlash * 5.0;
  gl_FragColor = vec4(c, 1.0);
}
`;
/** soft billboards: the key's halo, the doorway's spill (additive) */
export const haloVertex = /* glsl */ `
uniform float uSize;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  mv.xy += position.xy * uSize;
  gl_Position = projectionMatrix * mv;
}
`;
export const haloFragment = /* glsl */ `
precision highp float;
uniform vec3 uCol;
uniform float uAmt, uRays;
varying vec2 vUv;
void main() {
  vec2 q = vUv * 2.0 - 1.0;
  float r = length(q);
  float g = exp(-r * r * 5.0) * 0.6 + exp(-r * 14.0) * 0.8;
  float rays = (exp(-abs(q.x) * 40.0) + exp(-abs(q.y) * 40.0)) * exp(-r * 2.4) * uRays;
  gl_FragColor = vec4(uCol * (g + rays) * uAmt * (1.0 - smoothstep(0.85, 1.0, r)), 1.0);
}
`;

/** the dusk sky (one dome around the camera): navy zenith, rose and amber at the horizon, the low sun, a few stars */
export const skyVertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  gl_Position.z = gl_Position.w;
}
`;
export const skyFragment = /* glsl */ `
precision highp float;
uniform vec3 uZenith, uMid, uHorizon, uGlowC, uBelow, uSunC, uSunD;
uniform float uTime;
varying vec3 vDir;
float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main() {
  vec3 d = normalize(vDir);
  float e = d.y;
  float sd = max(dot(d, uSunD), 0.0);
  vec3 c = mix(uHorizon, uMid, smoothstep(0.0, 0.14, e));
  c = mix(c, uZenith, smoothstep(0.14, 0.6, e));
  c += uGlowC * pow(sd, 5.0) * (1.0 - smoothstep(0.0, 0.3, abs(e))) * 0.7;
  c += uGlowC * pow(sd, 24.0) * 0.6;
  c = mix(c, uBelow, smoothstep(0.0, -0.25, e));
  c += uSunC * smoothstep(0.9975, 0.9992, sd) * 6.0;
  vec3 g = floor(d * 260.0);
  float s = step(0.9965, h3(g)) * smoothstep(0.25, 0.7, e);
  c += vec3(s) * (0.4 + 0.6 * sin(uTime * 1.5 + h3(g + 3.0) * 30.0)) * 0.35;
  gl_FragColor = vec4(c, 1.0);
}
`;

/** clouds below and between the islands: ONE instanced mesh of soft billboards, lit from the low sun's side */
export const cloudVertex = /* glsl */ `
attribute vec4 aCl;                        // x size · y seed · z aspect · w opacity
varying vec2 vUv;
varying float vSeed, vOp;
varying vec3 vW;
void main() {
  vUv = uv; vSeed = aCl.y; vOp = aCl.w;
  vec3 c = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 p = c + right * position.x * aCl.x * aCl.z + up * position.y * aCl.x;
  vW = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;
export const cloudFragment = /* glsl */ `
precision highp float;
uniform sampler2D tNoise;
uniform vec3 uLitC, uShadeC;
uniform float uTime, uAmt;
${LIGHT}
varying vec2 vUv;
varying float vSeed, vOp;
varying vec3 vW;
float fbm(vec2 p) { return texture2D(tNoise, p).r * 0.5 + texture2D(tNoise, p * 2.03 + 0.37).g * 0.3 + texture2D(tNoise, p * 4.1 + 0.71).r * 0.2; }
void main() {
  vec2 q = vUv - 0.5;
  vec2 p = vUv * 0.014 + vSeed * 0.37 + vec2(uTime * 0.00008, 0.0);
  float n = fbm(p);
  float r = length(q * vec2(1.0, 1.7));
  float d = smoothstep(0.5, 0.1, r + (n - 0.5) * 0.7);
  d *= smoothstep(0.5, 0.34, max(abs(q.x), abs(q.y)));            // never reach the quad's edges
  if (d * vOp * uAmt < 0.01) discard;
  float l = clamp(0.45 + (vUv.y - 0.5) * 1.2 + (n - fbm(p + vec2(0.0012 * sign(uSunDir.x), 0.0012))) * 9.0, 0.0, 1.0);
  vec3 c = mix(uShadeC, uLitC, l);
  c = hazed(c, vW);
  gl_FragColor = vec4(c, d * vOp * uAmt);
}
`;

/** the hero's cloud veil: one quad held in front of the camera, behind the key; it parts from the middle */
export const veilVertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
export const veilFragment = /* glsl */ `
precision highp float;
uniform sampler2D tNoise;
uniform float uPart, uTime, uAspect, uSide;
uniform vec3 uLitC, uShadeC, uGlowC;
varying vec2 vUv;
float fbm(vec2 p) { return texture2D(tNoise, p).r * 0.5 + texture2D(tNoise, p * 2.03 + 0.37).g * 0.28 + texture2D(tNoise, p * 4.1 + 0.71).r * 0.14 + texture2D(tNoise, p * 8.3 + 0.13).g * 0.08; }
void main() {
  vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0);
  float sg = q.x < 0.0 ? -1.0 : 1.0;
  float slide = uPart * uPart * 1.3;
  vec2 p = vec2(q.x - sg * slide, q.y) * 0.011 + vec2(uTime * 0.00012, 0.0);
  float n = fbm(p);
  float gap = mix(0.05, 1.5, uPart);
  float edge = smoothstep(gap, gap + 0.4, abs(q.x) + (n - 0.5) * 0.5 + abs(q.y) * 0.18);
  float dens = edge * smoothstep(0.25, 0.5, n + 0.1 + 0.3 * (1.0 - uPart)) * (1.0 - smoothstep(0.82, 1.0, uPart));
  if (dens < 0.004) discard;
  float l = clamp(0.45 + (n - fbm(p + vec2(0.0008 * uSide, 0.001))) * 10.0 + q.y * 0.6, 0.0, 1.0);
  vec3 c = mix(uShadeC, uLitC, l) + uGlowC * (1.0 - edge) * 0.8;
  gl_FragColor = vec4(c, clamp(dens * 1.7, 0.0, 1.0));
}
`;

/** fireflies around the islands: points that follow their island */
export const flyVertex = /* glsl */ `
attribute vec3 aOff;
attribute vec2 aFly;                       // x island (0 · 1 · 2) · y seed
uniform vec3 uI0, uI1, uI2;
uniform float uTime, uSize;
varying float vSeed, vTw;
void main() {
  vec3 c = aFly.x < 0.5 ? uI0 : aFly.x < 1.5 ? uI1 : uI2;
  float s = aFly.y * 6.2831;
  vec3 p = c + aOff + vec3(sin(uTime * 0.31 + s) * 0.5, sin(uTime * 0.23 + s * 1.7) * 0.35, cos(uTime * 0.27 + s) * 0.5);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vSeed = aFly.y; vTw = 0.55 + 0.45 * sin(uTime * (1.2 + aFly.y) + s);
  gl_PointSize = uSize * (0.6 + aFly.y * 0.6) / -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;
export const flyFragment = /* glsl */ `
precision highp float;
uniform vec3 uWarm, uCool;
uniform float uAmt;
varying float vSeed, vTw;
void main() {
  float r = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, r);
  vec3 c = mix(uWarm, uCool, step(0.72, vSeed)) * a * a * vTw * 2.2 * uAmt;
  gl_FragColor = vec4(c, 1.0);
}
`;

/** the finish pass: tilt-shift from the target's mips, bloom from the same mips, ACES, vignette, grain */
export const finishVertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
export const finishFragment = /* glsl */ `
precision highp float;
uniform sampler2D tScene;
uniform vec2 uRes, uScale;
uniform float uTime, uExposure, uVig, uGrain, uBloom, uFocus, uBand, uBlur, uSat;
uniform vec3 uNavy;
varying vec2 vUv;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
vec3 bright(vec2 uv, float lod) { return max(textureLod(tScene, uv, lod).rgb - 0.9, 0.0); }
void main() {
  vec2 suv = vUv * uScale;
  vec3 col = texture2D(tScene, suv).rgb;
  // tilt-shift: out of the focus band the picture is read from the mips (four rotated taps)
  float off = max(abs(vUv.y - uFocus) - uBand, 0.0);
  float b = clamp(off / 0.32, 0.0, 1.0);
  float lod = b * b * uBlur;
  if (lod > 0.04) {
    vec2 px = uScale / uRes * exp2(lod) * 0.75;
    vec3 acc = textureLod(tScene, suv + vec2(px.x, px.y * 0.35), lod).rgb + textureLod(tScene, suv - vec2(px.x, px.y * 0.35), lod).rgb
             + textureLod(tScene, suv + vec2(-px.x * 0.35, px.y), lod).rgb + textureLod(tScene, suv - vec2(-px.x * 0.35, px.y), lod).rgb;
    col = mix(col, acc * 0.25, smoothstep(0.0, 1.2, lod));
  }
  vec3 bloom = bright(suv, 2.5) * 0.4 + bright(suv, 4.0) * 0.4 + bright(suv, 5.5) * 0.35;
  col += bloom * uBloom;
  col = aces(col * uExposure);
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, uSat);
  col = toSRGB(col);
  vec2 v = vUv - 0.5;
  float vig = smoothstep(0.4, 0.98, length(v * vec2(1.0, 1.2)));
  col = mix(col, uNavy, vig * uVig);
  col += (hash(vUv * uRes + fract(uTime * 0.37) * 91.0) - 0.5) * uGrain;
  gl_FragColor = vec4(col, 1.0);
}
`;
