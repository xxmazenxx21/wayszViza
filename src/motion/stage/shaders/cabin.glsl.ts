/**
 * Shaders of the act `cabin` — Home «مقعد الشباك» (docs/home-creative-treatment.md).
 *   pane     the window glass: traces the eye ray through the pane to a plane far behind the window and samples the
 *            footage there (true parallax with the frame), crossfades two views, darkens at the seal, adds the faint
 *            two-layer reflection of the cabin (double glazing) and the breather hole of the inner pane.
 *   spill    patched into three's standard materials (wall, bezel, shade, seats, bins): the light of the nearest
 *            windows — the average colour of each window's view, times how open its shade is — falls on the plastic.
 *   stipple  renders the plastic's fine stipple as a tiling normal map, once, on the GPU (no canvas work on the CPU).
 *   finish   puts the linear HDR picture of the render target on the canvas: a shoulder that leaves footage untouched,
 *            sRGB, vignette, grain, the fade into the page navy at the host's exit.
 * Every colour arrives as a uniform read from the tokens; footage is decoded from sRGB to linear and back exactly.
 */

const SRGB = /* glsl */ `
  vec3 toLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
  vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
`;

export const paneVertex = /* glsl */ `
  varying vec2 vP;
  void main() {
    vP = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const paneFragment = /* glsl */ `
  uniform sampler2D uA;
  uniform sampler2D uB;
  uniform float uMix;
  uniform vec2 uFocusA;        // uv offset of each view on its far plane (framing)
  uniform vec2 uFocusB;
  uniform float uAspect;       // texture width / height
  uniform vec3 uEye;           // the camera in the pane's own frame (metres): the pane is z = 0, the cabin z > 0
  uniform float uDepth;        // how far behind the glass the view's plane stands
  uniform float uSizeA;        // that plane's height for each view (metres)
  uniform float uSizeB;
  uniform vec2 uHalf;          // the pane's half size (superellipse a, b)
  uniform float uPow;          // superellipse exponent
  uniform float uExposure;
  uniform vec3 uReflLow;       // the cabin seen in the glass: below, above, the mood strip
  uniform vec3 uReflTop;
  uniform vec3 uReflStrip;
  uniform float uRefl;
  varying vec2 vP;
  ${SRGB}

  // far outside the frame (oblique windows seen from the aisle) the view is compressed, never repeated or smeared
  float soft1(float u) {
    float c = u - 0.5, a = abs(c);
    const float k = 0.36, m = 0.495;
    if (a > k) a = k + (m - k) * (1.0 - exp(-(a - k) / (m - k)));
    return 0.5 + sign(c) * a;
  }
  vec3 view(sampler2D tex, vec2 hit, vec2 focus, float size) {
    vec2 uv = hit / vec2(size * uAspect, size) + 0.5 + focus;
    uv = vec2(soft1(uv.x), soft1(uv.y));
    return toLinear(texture2D(tex, vec2(uv.x, 1.0 - uv.y)).rgb);   // frames arrive top-down
  }

  void main() {
    vec3 p = vec3(vP, 0.0);
    vec3 d = p - uEye;
    float t = (-uDepth - uEye.z) / min(d.z, -1e-4);
    vec2 hit = uEye.xy + d.xy * t;
    vec3 outside = view(uA, hit, uFocusA, uSizeA);
    if (uMix > 0.001) outside = mix(outside, view(uB, hit, uFocusB, uSizeB), uMix);
    outside *= uExposure;

    // the seal of the outer pane darkens the view near the frame
    vec2 q = abs(vP / uHalf);
    float r = pow(pow(q.x, uPow) + pow(q.y, uPow), 1.0 / uPow);
    outside *= mix(1.0, 0.42, smoothstep(0.84, 1.0, r));

    // the cabin in the glass (Fresnel): two faint layers, the outer pane's a little offset (double glazing)
    vec3 V = normalize(-d);
    float F = 0.04 + 0.96 * pow(1.0 - clamp(V.z, 0.0, 1.0), 5.0);
    vec3 R = reflect(-V, vec3(0.0, 0.0, 1.0));
    float y1 = R.y, y2 = R.y + 0.06 + 0.25 * R.x;
    vec3 c1 = mix(uReflLow, uReflTop, smoothstep(-0.5, 0.9, y1)) + uReflStrip * exp(-pow((y1 - 0.62) * 9.0, 2.0));
    vec3 c2 = mix(uReflLow, uReflTop, smoothstep(-0.5, 0.9, y2)) + uReflStrip * exp(-pow((y2 - 0.62) * 9.0, 2.0));
    vec3 refl = (c1 + 0.6 * c2) * (F + 0.025) * uRefl;
    vec3 col = outside * (1.0 - F) + refl;

    // the breather hole of the inner pane (a tiny dark dot with a bright rim, low on the glass)
    float h = length(vP - vec2(0.0, -uHalf.y * 0.62));
    col = mix(col * 0.6, col, smoothstep(0.0011, 0.0018, h)) + 0.02 * exp(-pow((h - 0.0019) * 1800.0, 2.0));
    gl_FragColor = vec4(col, 1.0);
  }
`;

/** onBeforeCompile pieces: the light of the windows on the cabin's plastic */
export const spillVertexHead = /* glsl */ `
  varying vec3 vSpillP;
`;
export const spillVertex = /* glsl */ `
  {
    vec4 sp = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      sp = instanceMatrix * sp;
    #endif
    vSpillP = (modelMatrix * sp).xyz;
  }
`;
export const spillFragmentHead = /* glsl */ `
  varying vec3 vSpillP;
  uniform vec3 uWin[WIN_COUNT];   // the light a window gives (its view's colour × how open it is)
  uniform vec3 uWinC;             // the pane centre of window 0 (the others step along z by uPitch)
  uniform vec3 uWinN;             // inward normal of the panes
  uniform float uPitch;
  uniform float uSpill;
`;
export const spillFragment = /* glsl */ `
  {
    vec3 nW = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
    float base = floor(vSpillP.z / uPitch + 0.5);
    vec3 spill = vec3(0.0);
    for (int k = -2; k <= 2; k++) {
      float idx = base + float(k);
      int ii = int(idx) + WIN_HALF;
      if (ii < 0 || ii >= WIN_COUNT) continue;
      vec3 L = uWinC + vec3(0.0, 0.0, idx * uPitch) - vSpillP;
      float d2 = dot(L, L);
      vec3 l = L * inversesqrt(d2);
      float leave = max(dot(-l, uWinN), 0.0);
      spill += uWin[ii] * max(dot(nW, l), 0.0) * (0.3 + 0.7 * leave) / (d2 + 0.02);
    }
    reflectedLight.indirectDiffuse += spill * uSpill * diffuseColor.rgb;
  }
`;

export const stippleVertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
export const stippleFragment = /* glsl */ `
  varying vec2 vUv;
  // tiling value noise (period 1 in uv)
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p, float n) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash(mod(i, n)), b = hash(mod(i + vec2(1.0, 0.0), n));
    float c = hash(mod(i + vec2(0.0, 1.0), n)), d = hash(mod(i + vec2(1.0, 1.0), n));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }
  float height(vec2 uv) {
    return 0.55 * noise(uv * 96.0, 96.0) + 0.3 * noise(uv * 192.0, 192.0) + 0.15 * noise(uv * 24.0, 24.0);
  }
  void main() {
    float e = 1.0 / 512.0;
    float hx = height(vUv + vec2(e, 0.0)) - height(vUv - vec2(e, 0.0));
    float hy = height(vUv + vec2(0.0, e)) - height(vUv - vec2(0.0, e));
    vec3 n = normalize(vec3(-hx * 6.0, -hy * 6.0, 1.0));
    gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);
  }
`;

export const finishVertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
export const finishFragment = /* glsl */ `
  uniform sampler2D tScene;
  uniform vec2 uRes;
  uniform float uTime;
  uniform float uDim;          // 0…1 into the page navy (host exits)
  uniform float uVig;
  uniform float uGrain;
  uniform float uExposure;
  uniform vec3 uNavy;
  varying vec2 vUv;
  ${SRGB}
  void main() {
    vec3 c = texture2D(tScene, vUv).rgb * uExposure;
    // a shoulder only above 0.9: footage (≤ 1) passes untouched, lamps and speculars roll off softly
    vec3 over = max(c - 0.9, 0.0);
    c = min(c, 0.9) + 0.1 * (1.0 - exp(-over / 0.1));
    c = toSRGB(clamp(c, 0.0, 1.0));
    vec2 q = vUv - 0.5;
    q.x *= uRes.x / uRes.y;
    c *= 1.0 - uVig * smoothstep(0.3, 1.1, length(q));
    c = mix(c, uNavy, uDim);
    float n = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 97.0, vec2(12.9898, 78.233))) * 43758.5453);
    c += (n - 0.5) * uGrain;
    gl_FragColor = vec4(c, 1.0);
  }
`;
