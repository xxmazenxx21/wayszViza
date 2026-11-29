/**
 * Act "cabin" — WaysZ Visa Home «مقعد الشباك» / "The Window Seat" (docs/home-creative-treatment.md).
 * A real 3D aircraft cabin at blue hour, built in code: the curved sidewall (one tile with its window hole, a ring mesh
 * bent onto the fuselage cylinder), the deep window bezel (a tunnel lofted from a superellipse), the pull-down shades,
 * the overhead bins and ceiling (one swept profile), the mood-light strip, the floor.
 * Through every window: REAL footage (motion/loops.ts) on a plane far behind the glass, traced by the pane shader, so
 * the frame and the view part with true parallax when the head (the mouse) moves. No airline, logo or livery anywhere.
 *
 *   journey  host `.cabin__stage` behind hero → §1.1 → §1.2–1.5 (bridge.cabin.shot · enter · rest · exit): the shade
 *            of W0 slides up when the canvas first draws; the camera pushes in, eases back into the cabin, then glides
 *            from window to window — each service window looks out on its own scene
 *   window   host `.hwin__stage` behind §1.6b → §1.6c (stop · regions · wshot): back at W0, the view crossfades to each
 *            region's loop; at the end the camera steps back and the cabin dims into the page navy
 *   finale   host `.ccta__stage` in §1.8 (finale): the shade comes down halfway, a warm reading light comes on
 *
 * ONE world per page, shared by the three hosts (the active one sets the views, shades, light and camera). DEPTH: the
 * shared canvas has none, so the world is drawn into the world's own render target (depth, 4× MSAA, half float) in
 * `prerender`; each act's `scene` is one full-screen finish pass. Still one renderer, one context (stage.ts).
 * BUDGET: wall · bezels · shades (instanced) · bins + ceiling · strip · floor · one pane per visible window · finish
 * ≈ 10–16 draw calls. Textures: one per view (posters → video frames, same storage), the stipple normal map
 * (rendered once on the GPU), the dusk HDRI already shipped (Poly Haven, CC0). No model file.
 * Every visitor gets the full scene (quality policy); only the stage's render scale adapts.
 */
import { gsap } from 'gsap';
import {
  BufferAttribute, BufferGeometry, Color, DirectionalLight, DoubleSide, EquirectangularReflectionMapping, HalfFloatType,
  HemisphereLight, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, NoColorSpace, NoToneMapping, OrthographicCamera, PerspectiveCamera, PlaneGeometry, PMREMGenerator,
  PointLight, RepeatWrapping, Scene, ShaderMaterial, Texture, UnsignedByteType, Vector2, Vector3, WebGLRenderTarget,
  type Material, type Object3D, type WebGLRenderer,
} from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import type { Act } from '../stage';
import { CABIN_VIEWS, cabin } from '../bridge';
import { cabinPoster, cabinViewSize } from '../../loops';
import {
  finishFragment, finishVertex, paneFragment, paneVertex, spillFragment, spillFragmentHead, spillVertex, spillVertexHead,
  stippleFragment, stippleVertex,
} from '../shaders/cabin.glsl';
import { token } from './util';

// ---------- the cabin (metres; floor y = 0; the cabin runs along z; our wall is on +x) ----------
const R = 1.95, YC = 1.5;                               // fuselage cylinder: radius, height of its axis
const PITCH = 0.53;                                     // window to window
const WIN_Y = 1.06;                                     // window centre height
const PHI0 = Math.asin((WIN_Y - YC) / R);
const WIN_HALF = 16, WIN_COUNT = WIN_HALF * 2 + 1;      // windows −16 … +16 (the cabin runs out of sight)
const OUT = { a: 0.155, b: 0.225, n: 3.0 };             // the bezel's opening on the wall (half sizes, superellipse)
const PROFILE: [number, number][] = [                   // the bezel tunnel: [scale of the opening, depth into the wall]
  [1.0, 0.0], [0.992, 0.006], [0.976, 0.013], [0.955, 0.019], [0.905, 0.03], [0.84, 0.045], [0.78, 0.058],
  [0.745, 0.066], [0.728, 0.071], [0.72, 0.076],
];
const PANE_S = 0.722, PANE_D = 0.077, SHADE_D = 0.069, SHADE_SCALE = 0.736;
const TILE_V: [number, number] = [-1.15, 0.6];          // the wall tile, along the arc from the window centre
const M = 96;                                           // points around a window
const SHADE_TRAVEL = 2 * OUT.b * SHADE_SCALE + 0.008;
/** decorative shades of the other windows (by signed index in the reading direction): a lived-in cabin */
const DECOR: Record<number, number> = { [-4]: 0.35, [-3]: 0.12, [-2]: 0.62, [-1]: 0.0, 5: 0.45, 6: 0.18, 7: 0.7, 8: 0.0, 9: 0.4, 10: 0.15, [-5]: 0.0, [-6]: 0.5, [-7]: 0.25, [-8]: 0.6, [-9]: 0.1, [-10]: 0.3 };
/** framing of each view: uv offset of its subject and the height of its far plane (smaller = more of the frame shows) */
const FOCUS: Record<string, [number, number, number]> = {
  sky: [0.0, 0.13, 1.55], consult: [0, 0.02, 1.05], docs: [0.02, 0.02, 1.0], form: [0, 0, 1.0], lounge: [0.12, 0.04, 1.0],
  europe: [0.15, 0.06, 1.2], namerica: [0, 0.2, 1.15], oceania: [0, -0.12, 1.1], asia: [0, 0.05, 1.1], caribbean: [0, 0.02, 1.2],
};

const clamp = (v: number, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const smooth = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };
const mixN = (a: number, b: number, t: number) => a + (b - a) * t;
const breathe = () => new Promise<void>((done) => { window.setTimeout(done, 0); });
const easeIO = gsap.parseEase('power2.inOut');

const N = new Vector3(Math.cos(PHI0), Math.sin(PHI0), 0);     // outward (into the wall)
const V = new Vector3(-Math.sin(PHI0), Math.cos(PHI0), 0);    // up along the wall
const U = new Vector3(0, 0, 1);                               // along the cabin (screen right when facing the wall)
const C0 = new Vector3(R * Math.cos(PHI0), YC + R * Math.sin(PHI0), 0);   // window 0's centre on the wall surface
const bend = (u: number, v: number, out: number[]) => {
  const phi = PHI0 + v / R;
  out.push(R * Math.cos(phi), YC + R * Math.sin(phi), u);
};
/** a superellipse outline: [u, v] of M points, counter-clockwise from +u */
const outline = (a: number, b: number, n: number) => Array.from({ length: M }, (_, k) => {
  const t = (k / M) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
  return [a * Math.sign(c) * Math.abs(c) ** (2 / n), b * Math.sign(s) * Math.abs(s) ** (2 / n)] as [number, number];
});

/**
 * A view texture. Flagged like three's VideoTexture so every upload — the poster in `ready`, then each presented video
 * frame — goes through texImage2D, the call for which the browser copies a <video> frame GPU to GPU (texSubImage2D into
 * immutable storage falls back to a CPU copy: ~17 ms a frame on an integrated GPU). Uploads happen only when a new frame
 * was presented (the act checks the frame id); `update` is a no-op because the act decides when.
 */
class FrameTexture extends Texture {
  readonly isVideoTexture = true;
  update() { /* the act sets needsUpdate itself, once per presented frame */ }
}

// ---------- geometry ----------
/** the sidewall tile around one window: a ring mesh between the bezel opening and the tile's rectangle, bent onto the cylinder */
function wallTile() {
  const inner = outline(OUT.a, OUT.b, OUT.n);
  const [vb, vt] = TILE_V, hu = PITCH / 2;
  const outer = inner.map(([u, v]) => {
    const t = Math.min(Math.abs((u >= 0 ? hu : -hu) / (u || 1e-9)), Math.abs((v >= 0 ? vt : vb) / (v || 1e-9)));
    return [u * t, v * t] as [number, number];
  });
  for (const corner of [[hu, vt], [-hu, vt], [-hu, vb], [hu, vb]] as [number, number][]) {   // the tiles meet exactly at their corners
    const want = Math.atan2(corner[1], corner[0]);
    let best = 0, bestD = 9;
    outer.forEach(([u, v], k) => { const d = Math.abs(Math.atan2(Math.sin(Math.atan2(v, u) - want), Math.cos(Math.atan2(v, u) - want))); if (d < bestD) { bestD = d; best = k; } });
    outer[best] = corner;
  }
  const RINGS = 9;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], hole: number[] = [], idx: number[] = [];
  for (let j = 0; j < RINGS; j++) {
    const t = (j / (RINGS - 1)) ** 1.7;
    for (let k = 0; k < M; k++) {
      const u = inner[k][0] + (outer[k][0] - inner[k][0]) * t, v = inner[k][1] + (outer[k][1] - inner[k][1]) * t;
      bend(u, v, pos);
      const phi = PHI0 + v / R;
      nor.push(-Math.cos(phi), -Math.sin(phi), 0);
      uv.push((u + hu) * 7, (v - vb) * 7);
      hole.push(u, v);
    }
  }
  for (let j = 0; j < RINGS - 1; j++) for (let k = 0; k < M; k++) {
    const a = j * M + k, b = j * M + ((k + 1) % M), c = (j + 1) * M + ((k + 1) % M), d = (j + 1) * M + k;
    idx.push(a, c, b, a, d, c);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('aHole', new BufferAttribute(new Float32Array(hole), 2));
  g.setIndex(idx);
  return g;
}

/** the bezel: from the opening on the wall (exactly the tile's hole) down a tapering tunnel to the pane */
function bezel() {
  const ring = outline(OUT.a, OUT.b, OUT.n);
  const pos: number[] = [], uv: number[] = [], depth: number[] = [], idx: number[] = [];
  const p = new Vector3(), tmp: number[] = [];
  PROFILE.forEach(([s, d], j) => {
    ring.forEach(([u, v], k) => {
      if (j === 0) { tmp.length = 0; bend(u, v, tmp); pos.push(tmp[0], tmp[1], tmp[2]); }
      else {
        const w = Math.max(0, 1 - j / 3);                       // the wall's curvature fades out down the tunnel
        p.copy(C0).addScaledVector(U, u * s).addScaledVector(V, v * s).addScaledVector(N, d - (w * (v * s) ** 2) / (2 * R));
        pos.push(p.x, p.y, p.z);
      }
      uv.push((k / M) * 6, j / (PROFILE.length - 1));
      depth.push(j / (PROFILE.length - 1));
    });
  });
  for (let j = 0; j < PROFILE.length - 1; j++) for (let k = 0; k < M; k++) {
    const a = j * M + k, b = j * M + ((k + 1) % M), c = (j + 1) * M + ((k + 1) % M), d = (j + 1) * M + k;
    idx.push(a, b, c, a, c, d);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('aDepth', new BufferAttribute(new Float32Array(depth), 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** the glass: a superellipse fan in the pane's own frame (x along the cabin, y up the wall, z toward the cabin) */
function pane() {
  const ring = outline(OUT.a * PANE_S, OUT.b * PANE_S, OUT.n);
  const pos = [0, 0, 0], idx: number[] = [];
  ring.forEach(([x, y]) => pos.push(x, y, 0));
  for (let k = 0; k < M; k++) idx.push(0, 1 + k, 1 + ((k + 1) % M));
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** the shade (closed position): a plate a little wider than the tunnel at its depth (its edges vanish into the slot) and
 *  the lip you pull it by — in the pane's frame */
function shade() {
  const hw = OUT.a * SHADE_SCALE * 1.07, hb = OUT.b * SHADE_SCALE;
  const g = new BufferGeometry();
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], n: number[]) => {
    const o = pos.length / 3;
    pos.push(...a, ...b, ...c, ...d);
    for (let i = 0; i < 4; i++) nor.push(...n);
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  const y0 = -hb, y1 = hb + 0.012;
  quad([-hw, y0, 0], [hw, y0, 0], [hw, y1, 0], [-hw, y1, 0], [0, 0, 1]);                 // the plate
  const lw = 0.055, lz = 0.011, ly = y0 + 0.004, lh = 0.012;
  quad([-lw, ly, lz], [lw, ly, lz], [lw, ly + lh, lz], [-lw, ly + lh, lz], [0, 0, 1]);    // the lip: front
  quad([-lw, ly, 0], [lw, ly, 0], [lw, ly, lz], [-lw, ly, lz], [0, -1, 0]);              // under
  quad([-lw, ly + lh, lz], [lw, ly + lh, lz], [lw, ly + lh, 0], [-lw, ly + lh, 0], [0, 1, 0]);   // top
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(pos.length / 3 * 2).map((_, i) => (i % 2 ? pos[(i >> 1) * 3 + 1] : pos[(i >> 1) * 3]) * 14), 2));
  g.setIndex(idx);
  return g;
}

/** the overhead bins and the ceiling: one profile in x–y swept along the cabin */
function sweep(profile: [number, number][], z0: number, z1: number) {
  const pos: number[] = [], idx: number[] = [];
  profile.forEach(([x, y]) => { pos.push(x, y, z0, x, y, z1); });
  for (let i = 0; i < profile.length - 1; i++) {
    const a = i * 2, b = a + 1, c = a + 3, d = a + 2;
    idx.push(a, b, c, a, c, d);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array((pos.length / 3) * 2).map((_, i) => (i % 2 ? (i >> 2) * 0.3 : ((i >> 1) % 2) * 8)), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------- the world, shared by the three hosts ----------
interface World {
  scene: Scene;
  target: WebGLRenderTarget;
  textures: Texture[];                 // one per view
  avg: Color[];                        // average colour of each view (linear) — the light it throws into the cabin
  panes: Mesh<BufferGeometry, ShaderMaterial>[];
  paneInv: Matrix4[];
  shades: InstancedMesh;
  shadeAt: Float32Array;               // per window 0 (open) … 1 (closed)
  win: Vector3[];                      // uWin values (rgb)
  spillMats: MeshStandardMaterial[];
  lamp: PointLight;
  hemi: HemisphereLight;
  colors: { navy: Color };
  ready: (renderer: WebGLRenderer) => Promise<void>;
  users: number;
  dispose(): void;
}
let shared: World | null = null;

function buildWorld(host: HTMLElement): World {
  const keep: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(d: T) => { keep.push(d); return d; };
  const lin = (c: Color) => c.clone().convertSRGBToLinear();
  const ink = token('--color-ink', host);                     // the cabin's off-white plastic (ink of the dark theme)
  const navy = token('--color-bg', host);
  const surface = token('--color-surface', host);
  const accent = token('--color-accent', host);
  const warm = token('--color-area-travel', host, ['--color-ink', 55]);
  const scene = new Scene();
  scene.background = lin(navy).multiplyScalar(0.6);

  // the stipple normal map (filled on the GPU in `ready`)
  const stipple = own(new WebGLRenderTarget(512, 512, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, depthBuffer: false }));
  stipple.texture.wrapS = stipple.texture.wrapT = RepeatWrapping;

  const win = Array.from({ length: WIN_COUNT }, () => new Vector3());
  const spillUniforms = {
    uWin: { value: win },
    uWinC: { value: C0.clone().addScaledVector(N, PANE_D) },
    uWinN: { value: N.clone().negate() },
    uPitch: { value: PITCH },
    uSpill: { value: 0.035 },
  };
  const spillMats: MeshStandardMaterial[] = [];
  /** a standard material that also receives the light of the windows (+ an optional AO term near the bezel lip) */
  const plastic = (opts: ConstructorParameters<typeof MeshStandardMaterial>[0], ao: '' | 'hole' | 'depth' = '') => {
    const m = own(new MeshStandardMaterial(opts));
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, spillUniforms);
      sh.defines = { ...(sh.defines ?? {}), WIN_COUNT, WIN_HALF };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${spillVertexHead}${ao === 'hole' ? 'attribute vec2 aHole; varying vec2 vHole;' : ao === 'depth' ? 'attribute float aDepth; varying float vDepth;' : ''}`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n${spillVertex}${ao === 'hole' ? 'vHole = aHole;' : ao === 'depth' ? 'vDepth = aDepth;' : ''}`);
      const aoCode = ao === 'hole'
        ? `{ vec2 q = abs(vHole / vec2(${OUT.a}, ${OUT.b})); float r = pow(pow(q.x, ${OUT.n.toFixed(1)}) + pow(q.y, ${OUT.n.toFixed(1)}), ${(1 / OUT.n).toFixed(4)});
             float ao = 1.0 - 0.32 * exp(-(r - 1.0) * 9.0); reflectedLight.indirectDiffuse *= ao; reflectedLight.directDiffuse *= ao; }`
        : ao === 'depth' ? `{ float ao = 1.0 - 0.3 * smoothstep(0.82, 1.0, vDepth) - 0.12 * smoothstep(0.25, 0.0, vDepth) * 0.0; reflectedLight.indirectDiffuse *= ao; }` : '';
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\n${spillFragmentHead}${ao === 'hole' ? 'varying vec2 vHole;' : ao === 'depth' ? 'varying float vDepth;' : ''}`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${spillFragment}\n${aoCode}`);
    };
    m.customProgramCacheKey = () => `cabin-${ao}`;
    spillMats.push(m);
    return m;
  };
  const wallMat = plastic({ color: lin(ink).multiplyScalar(0.8), roughness: 0.62, metalness: 0, normalMap: stipple.texture, normalScale: new Vector2(0.07, 0.07), envMapIntensity: 0.6 }, 'hole');
  const bezelMat = plastic({ color: lin(ink).multiplyScalar(0.86), roughness: 0.5, metalness: 0, normalMap: stipple.texture, normalScale: new Vector2(0.05, 0.05), envMapIntensity: 0.7 }, 'depth');
  const shadeMat = plastic({ color: lin(ink).multiplyScalar(0.78), roughness: 0.55, metalness: 0, normalMap: stipple.texture, normalScale: new Vector2(0.035, 0.035), envMapIntensity: 0.5 });
  const binMat = plastic({ color: lin(ink).multiplyScalar(0.8), roughness: 0.6, metalness: 0, normalMap: stipple.texture, normalScale: new Vector2(0.06, 0.06), envMapIntensity: 0.6, side: DoubleSide });
  const floorMat = own(new MeshStandardMaterial({ color: lin(surface).lerp(lin(ink), 0.18).multiplyScalar(0.7), roughness: 1, metalness: 0, envMapIntensity: 0.2 }));
  const stripMat = own(new MeshBasicMaterial({ color: lin(accent).multiplyScalar(1.15), toneMapped: false }));

  const zAt = (i: number) => (i - WIN_HALF) * PITCH;
  const mat = new Matrix4();
  const instanced = (geo: BufferGeometry, m: Material, count: number, place: (i: number, out: Matrix4) => void) => {
    const mesh = new InstancedMesh(own(geo), m, count);
    for (let i = 0; i < count; i++) { place(i, mat); mesh.setMatrixAt(i, mat); }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;                               // one mesh along the whole cabin
    scene.add(mesh);
    return mesh;
  };
  instanced(wallTile(), wallMat, WIN_COUNT, (i, out) => out.makeTranslation(0, 0, zAt(i)));
  instanced(bezel(), bezelMat, WIN_COUNT, (i, out) => out.makeTranslation(0, 0, zAt(i)));

  // the panes: one mesh each (each samples its own view); culled when off screen
  const paneGeo = own(pane());
  const reflLow = lin(navy).multiplyScalar(0.7), reflTop = lin(ink).multiplyScalar(0.16), reflStrip = lin(accent).multiplyScalar(0.5);
  const panes: World['panes'] = [], paneInv: Matrix4[] = [];
  const basis = new Matrix4().makeBasis(U, V, N.clone().negate());
  for (let i = 0; i < WIN_COUNT; i++) {
    const material = own(new ShaderMaterial({
      vertexShader: paneVertex, fragmentShader: paneFragment,
      uniforms: {
        uA: { value: null as Texture | null }, uB: { value: null as Texture | null }, uMix: { value: 0 },
        uFocusA: { value: new Vector2() }, uFocusB: { value: new Vector2() },
        uAspect: { value: 1 }, uEye: { value: new Vector3(0, 0, 1) }, uDepth: { value: 1.6 }, uSizeA: { value: 1.4 }, uSizeB: { value: 1.4 },
        uHalf: { value: new Vector2(OUT.a * PANE_S, OUT.b * PANE_S) }, uPow: { value: OUT.n }, uExposure: { value: 1 },
        uReflLow: { value: reflLow }, uReflTop: { value: reflTop }, uReflStrip: { value: reflStrip }, uRefl: { value: 1 },
      },
    }));
    const m = new Mesh(paneGeo, material);
    m.matrixAutoUpdate = false;
    m.matrix.copy(basis).setPosition(C0.clone().addScaledVector(N, PANE_D).addScaledVector(U, zAt(i)));
    m.matrixWorld.copy(m.matrix);
    paneInv.push(m.matrix.clone().invert());
    scene.add(m);
    panes.push(m);
  }

  // the shades (instance matrices follow each window's shade position)
  const shades = instanced(shade(), shadeMat, WIN_COUNT, () => mat.identity());
  const shadeAt = new Float32Array(WIN_COUNT).fill(0);

  // overhead bins + ceiling (one swept profile), the mood strip under the bins' lip, the floor
  const binProfile: [number, number][] = [
    [1.96, 1.64], [1.8, 1.665], [1.48, 1.7], [1.37, 1.712], [1.34, 1.74], [1.31, 1.88], [1.28, 2.0], [1.2, 2.09], [0.9, 2.19], [0.4, 2.26], [-0.2, 2.28],
  ];
  const bins = new Mesh(own(sweep(binProfile, -9, 9)), binMat);
  scene.add(bins);
  const strip = new Mesh(own(sweep([[1.371, 1.707], [1.362, 1.716]], -9, 9)), stripMat);
  scene.add(strip);
  const floor = new Mesh(own(new PlaneGeometry(2.4, 18)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0.8, 0.0, 0);
  scene.add(floor);

  // light: a cool fill, the windows (spill, in the shaders), the warm reading light of the finale, the dusk HDRI
  const hemi = new HemisphereLight(lin(accent).lerp(lin(ink), 0.6), lin(navy), 0.55);
  scene.add(hemi);
  // the cabin's own dimmed lighting: a soft wash from above the aisle onto the wall
  const wash = new DirectionalLight(lin(ink).lerp(lin(warm), 0.25), 1.35);
  wash.position.set(0.1, 2.7, 0.6);
  wash.target.position.set(1.9, 0.9, 0);
  scene.add(wash, wash.target);
  const lamp = new PointLight(lin(warm), 0, 3.4, 2);
  lamp.position.set(1.6, 1.62, -0.06);                       // the reading light in the panel above the seat
  scene.add(lamp);

  // the views: one texture each; filled with the poster in `ready` (same size as the video), refilled by video frames
  const textures = CABIN_VIEWS.map(() => {
    const t = own(new FrameTexture());
    t.flipY = false;                                          // frames and bitmaps arrive top-down: the shader reads v = 1 − y
    t.premultiplyAlpha = false;
    t.colorSpace = NoColorSpace;                              // decoded to linear in the shader, exactly
    t.minFilter = t.magFilter = LinearFilter;
    t.generateMipmaps = false;
    return t;
  });
  const avg = CABIN_VIEWS.map(() => new Color(0.3, 0.35, 0.45));

  const target = own(new WebGLRenderTarget(2, 2, {
    type: HalfFloatType, depthBuffer: true, stencilBuffer: false, samples: 4,
    minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false,
  }));

  let building: Promise<void> | null = null;
  const ready = (renderer: WebGLRenderer) => (building ??= (async () => {
    // 1 · the stipple, once, on the GPU
    const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const fill = new Scene();
    const quad = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ vertexShader: stippleVertex, fragmentShader: stippleFragment, depthTest: false, depthWrite: false }));
    quad.frustumCulled = false;
    fill.add(quad);
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(stipple);
    renderer.render(fill, flat);
    renderer.setRenderTarget(before);
    quad.geometry.dispose(); (quad.material as Material).dispose();
    await breathe();
    // 2 · the dusk HDRI as the environment of the plastic (small: reflections on rough plastic need no detail)
    try {
      const hdr = await new HDRLoader().loadAsync('/media/img/dusk-env.hdr');
      hdr.mapping = EquirectangularReflectionMapping;
      const pmrem = new PMREMGenerator(renderer);
      const env = own(pmrem.fromEquirectangular(hdr));
      scene.environment = env.texture;
      scene.environmentIntensity = 0.16;
      pmrem.dispose();
      hdr.dispose();
    } catch { /* no environment: the fill light and the windows still light the cabin */ }
    // 3 · every view's poster: decoded off the main thread, uploaded into its texture (this allocates its storage)
    const probe = document.createElement('canvas');
    probe.width = probe.height = 6;
    const ctx = probe.getContext('2d', { willReadFrequently: true })!;
    const size = cabinViewSize();
    for (let v = 0; v < CABIN_VIEWS.length; v++) {
      try {
        const blob = await (await fetch(cabinPoster(v))).blob();
        const bmp = await createImageBitmap(blob);
        if (bmp.width !== size.width || bmp.height !== size.height) console.warn('[cabin] poster size differs from its video', CABIN_VIEWS[v]);
        textures[v].image = bmp;
        textures[v].needsUpdate = true;
        renderer.initTexture(textures[v]);
        ctx.drawImage(bmp, 0, 0, 6, 6);
        const d = ctx.getImageData(0, 0, 6, 6).data;
        let r = 0, g = 0, b = 0;
        for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
        avg[v].setRGB(r / 36 / 255, g / 36 / 255, b / 36 / 255).convertSRGBToLinear();
      } catch (err) { console.warn('[cabin] view', CABIN_VIEWS[v], err); }
      await breathe();
    }
    panes.forEach((p) => { p.material.uniforms.uA.value = textures[0]; p.material.uniforms.uB.value = textures[0]; });
    // 4 · compile every program, then one draw into a 1×1 target: every buffer is on the GPU before a host shows
    const cam = new PerspectiveCamera(40, 1, 0.05, 30);
    await renderer.compileAsync(scene, cam);
    await breathe();
    const one = new WebGLRenderTarget(1, 1, { depthBuffer: true });
    const culled: Object3D[] = [];
    scene.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
    const mapping = renderer.toneMapping;
    renderer.toneMapping = NoToneMapping;
    renderer.setRenderTarget(one);
    renderer.render(scene, cam);
    renderer.setRenderTarget(before);
    renderer.toneMapping = mapping;
    culled.forEach((o) => { o.frustumCulled = true; });
    one.dispose();
  })());

  return {
    scene, target, textures, avg, panes, paneInv, shades, shadeAt, win, spillMats, lamp, hemi, colors: { navy },
    ready, users: 0,
    dispose() {
      keep.forEach((d) => d.dispose());
      textures.forEach((t) => { (t.image as ImageBitmap | undefined)?.close?.(); });
      scene.environment = null;
    },
  };
}

// ---------- the camera ----------
interface Pose { eye: Vector3; look: Vector3; fov: number; shift: number; rise: number }
const pose = (): Pose => ({ eye: new Vector3(), look: new Vector3(), fov: 34, shift: 0, rise: 0 });
const lerpPose = (out: Pose, a: Pose, b: Pose, t: number) => {
  out.eye.copy(a.eye).lerp(b.eye, t);
  out.look.copy(a.look).lerp(b.look, t);
  out.fov = mixN(a.fov, b.fov, t); out.shift = mixN(a.shift, b.shift, t); out.rise = mixN(a.rise, b.rise, t);
  return out;
};

export type CabinMode = 'journey' | 'window' | 'finale';

export function createCabinAct(host: HTMLElement, mode: CabinMode, desktop: boolean): Act {
  shared ??= buildWorld(host);
  const world = shared;
  world.users++;

  // the finish pass of this host
  const finishScene = new Scene();
  const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const finish = new ShaderMaterial({
    vertexShader: finishVertex, fragmentShader: finishFragment, depthTest: false, depthWrite: false,
    uniforms: {
      tScene: { value: world.target.texture }, uRes: { value: new Vector2(1, 1) }, uTime: { value: 0 },
      uDim: { value: 0 }, uVig: { value: 0.42 }, uGrain: { value: 0.028 }, uExposure: { value: 1 },
      uNavy: { value: world.colors.navy.clone() },
    },
  });
  const screen = new Mesh(new PlaneGeometry(2, 2), finish);
  screen.frustumCulled = false;
  finishScene.add(screen);

  const camera = new PerspectiveCamera(34, 1, 0.03, 30);
  let width = 2, height = 2, aspect = 1, ready = false, float = true;
  let arrivedAt = -1;
  const uploaded = new Int32Array(CABIN_VIEWS.length).fill(-1);
  const rvfc = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;
  const head = { x: 0, y: 0 };
  const cur = pose(), goal = pose(), A = pose(), B = pose();
  let first = true;
  const tmp = new Vector3(), eyeL = new Vector3(), m4 = new Matrix4();

  /** a pose in front of window index `w` (fractional: between windows): inward / up / along offsets from its centre */
  const at = (out: Pose, w: number, inward: number, up: number, along: number, fov: number, shift: number, rise = 0, lookUp = 0) => {
    const side = cabin.side;
    const c = tmp.copy(C0).addScaledVector(U, w * PITCH * side);
    out.look.copy(c).addScaledVector(V, lookUp);
    out.eye.copy(c).addScaledVector(N, -inward).addScaledVector(V, up).addScaledVector(U, along * side);
    out.fov = fov; out.shift = shift; out.rise = rise;
    return out;
  };
  /** the camera in the aisle looking along the wall (the wide view of §1.1) */
  const wide = (out: Pose, compact: boolean) => {
    const side = cabin.side;
    out.eye.set(compact ? 0.4 : 0.58, 1.4, -1.0 * side);
    out.look.set(1.8, compact ? 1.18 : 1.1, (compact ? 0.4 : 0.6) * side);
    out.fov = compact ? 62 : 50; out.shift = compact ? 0 : 0.1; out.rise = compact ? 0.08 : 0;
    return out;
  };
  const back = (out: Pose, compact: boolean) => {
    const side = cabin.side;
    out.eye.set(compact ? 0.55 : 0.75, 1.32, -0.85 * side);
    out.look.set(1.8, 1.12, 0.35 * side);
    out.fov = compact ? 60 : 48; out.shift = 0; out.rise = compact ? 0.06 : 0;
    return out;
  };

  /** the view each window shows this frame, and which views must have fresh frames */
  const used = new Set<number>();
  const showView = (i: number, a: number, b = a, m = 0) => {
    const u = world.panes[i].material.uniforms;
    u.uA.value = world.textures[a]; u.uB.value = world.textures[b]; u.uMix.value = a === b ? 0 : m;
    const fa = FOCUS[CABIN_VIEWS[a]] ?? [0, 0, 1.4], fb = FOCUS[CABIN_VIEWS[b]] ?? [0, 0, 1.4];
    u.uFocusA.value.set(fa[0], fa[1]); u.uFocusB.value.set(fb[0], fb[1]);
    u.uSizeA.value = fa[2]; u.uSizeB.value = fb[2];
    const ca = world.avg[a], cb = world.avg[b], mm = u.uMix.value;
    world.win[i].set(ca.r + (cb.r - ca.r) * mm, ca.g + (cb.g - ca.g) * mm, ca.b + (cb.b - ca.b) * mm);
    used.add(a); if (u.uMix.value > 0) used.add(b);
  };
  const decorShades = () => {
    for (let i = 0; i < WIN_COUNT; i++) world.shadeAt[i] = DECOR[(i - WIN_HALF) * cabin.side] ?? 0;
  };

  const journey = (t: number, compact: boolean) => {
    const shot = clamp(cabin.shot, 0, 2.999), s = Math.floor(shot), f = shot - s;
    const k = compact ? 1.28 : 1;
    const fov = compact ? 52 : 33, sh = compact ? 0 : 0.21, rise = compact ? 0.16 : 0;
    const H0 = at(A, 0, 0.98 * k, 0.05, -0.15, fov, sh, rise);
    if (cabin.poster === 'hero') { lerpPose(goal, H0, H0, 0); }
    else if (cabin.poster === 'wide') { wide(goal, compact); }
    else if (s === 0) lerpPose(goal, H0, at(B, 0, 0.74 * k, 0.04, -0.1, fov, compact ? 0 : 0.17, rise), smooth(f));
    else if (s === 1) lerpPose(goal, at(A, 0, 0.74 * k, 0.04, -0.1, fov, compact ? 0 : 0.17, rise), wide(B, compact), smooth((f - 0.04) / 0.82));
    else {
      const S = (r: number, out: Pose) => at(out, 1 + r, 0.9 * k, 0.07, -0.16, compact ? 50 : 34, compact ? 0 : 0.2, compact ? 0.15 : 0);
      if (cabin.enter < 1) lerpPose(goal, wide(A, compact), S(0, B), smooth(cabin.enter));
      else S(clamp(cabin.rest, 0, 3), goal);
    }
    // views: the sky everywhere; the four service windows turn to their scenes as the camera arrives at them
    const enter = s >= 2 ? smooth(cabin.enter * 1.4) : 0;
    for (let i = 0; i < WIN_COUNT; i++) {
      const j = (i - WIN_HALF) * cabin.side;
      if (j >= 1 && j <= 4) showView(i, 0, j, enter); else showView(i, 0);
    }
    decorShades();
    for (let j = 1; j <= 4; j++) world.shadeAt[WIN_HALF + j * cabin.side] = 0;
    // W0: half down until the canvas first draws, then it slides up
    const since = arrivedAt < 0 ? -1 : t - arrivedAt;
    world.shadeAt[WIN_HALF] = cabin.poster === 'hero' ? 0.55 : since < 0.45 ? 0.55 : 0.55 * (1 - easeIO(clamp((since - 0.45) / 2.4)));
    finish.uniforms.uDim.value = cabin.exit;
    world.lamp.intensity = 0;
  };

  const windowSeat = (compact: boolean) => {
    const k = compact ? 1.28 : 1;
    const Wp = at(A, 0, 0.8 * k, 0.06, -0.13, compact ? 52 : 33, compact ? 0 : 0.22, compact ? 0.16 : 0);
    const ws = clamp(cabin.wshot, 0, 1.999);
    if (ws < 1) lerpPose(goal, Wp, Wp, 0);
    else lerpPose(goal, Wp, back(B, compact), smooth((ws - 1) / 0.7));
    const n = cabin.regions.length;
    const stop = clamp(cabin.stop, 0, Math.max(n - 1, 0));
    const r0 = Math.floor(stop), r1 = Math.min(r0 + 1, n - 1);
    for (let i = 0; i < WIN_COUNT; i++) showView(i, 0);
    if (n) showView(WIN_HALF, cabin.regions[r0] ?? 0, cabin.regions[r1] ?? 0, smooth((stop - r0) / 0.85));
    decorShades();
    world.shadeAt[WIN_HALF] = 0;
    finish.uniforms.uDim.value = ws < 1 ? 0 : smooth((ws - 1.5) / 0.38);
    world.lamp.intensity = 0;
  };

  const finale = (compact: boolean) => {
    const k = compact ? 1.28 : 1;
    const f = cabin.finale;
    lerpPose(goal, at(A, 0, 0.82 * k, 0.1, -0.12, compact ? 52 : 33, compact ? 0 : 0.2, compact ? 0.16 : 0, 0.01),
      at(B, 0, 0.72 * k, 0.09, -0.1, compact ? 52 : 33, compact ? 0 : 0.2, compact ? 0.16 : 0, 0.01), smooth(f));
    for (let i = 0; i < WIN_COUNT; i++) showView(i, 0);
    decorShades();
    world.shadeAt[WIN_HALF] = 0.5 * smooth(f);
    world.lamp.intensity = 4.2 * smooth((f - 0.15) / 0.7);
    finish.uniforms.uDim.value = 0;
  };

  return {
    host,
    scene: finishScene,
    camera: flat,
    ready: () => ready,

    async prepare(renderer) {
      float = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
      if (!float) { world.target.texture.type = UnsignedByteType; finish.uniforms.uExposure.value = 1.1; }
      await world.ready(renderer);
      await renderer.compileAsync(finishScene, flat);
      ready = true;
    },

    update(t, deltaMs) {
      const dt = Math.min(deltaMs, 50) / 1000;
      if (ready && arrivedAt < 0) arrivedAt = t;
      const still = !!cabin.poster;
      const compact = cabin.compact || aspect < 0.85;
      used.clear();
      if (mode === 'journey') journey(t, compact);
      else if (mode === 'window') windowSeat(compact);
      else finale(compact);

      // the camera eases toward its goal; the head (mouse) moves the eye only — the look stays → parallax
      const kk = first || still ? 1 : 1 - Math.exp(-dt / 0.35);
      first = false;
      lerpPose(cur, cur, goal, kk);
      const hk = 1 - Math.exp(-dt / 0.5);
      head.x += ((desktop && !still ? cabin.pointer.x : 0) - head.x) * hk;
      head.y += ((desktop && !still ? cabin.pointer.y : 0) - head.y) * hk;
      const sway = still ? 0 : 1;
      camera.position.copy(cur.eye)
        .addScaledVector(U, (head.x * 0.07 + Math.sin(t * 0.31) * 0.004 * sway) * 1)
        .addScaledVector(V, head.y * 0.045 + Math.sin(t * 0.23 + 1) * 0.003 * sway);
      camera.up.set(0, 1, 0);
      camera.lookAt(cur.look);
      camera.fov = cur.fov;
      camera.aspect = aspect;
      camera.setViewOffset(width, height, -cur.shift * cabin.side * width, cur.rise * height, width, height);
      camera.updateMatrixWorld();

      // shades and the light each window gives
      for (let i = 0; i < WIN_COUNT; i++) {
        const a = world.shadeAt[i];
        m4.makeBasis(U, V, tmp.copy(N).negate())
          .setPosition(tmp.copy(C0).addScaledVector(N, SHADE_D).addScaledVector(U, (i - WIN_HALF) * PITCH).addScaledVector(V, (1 - a) * SHADE_TRAVEL));
        world.shades.setMatrixAt(i, m4);
        world.win[i].multiplyScalar(1 - a * 0.96);              // the light a window gives: its view × how open it is
      }
      world.shades.instanceMatrix.needsUpdate = true;

      // new video frames: uploaded only when one was presented (rVFC) — the browser's GPU copy path (FrameTexture)
      used.forEach((v) => {
        const fr = cabin.frames[v];
        const video = fr.video;
        if (!video || video.readyState < 2 || still) return;
        if (rvfc ? fr.id === uploaded[v] : video.paused && uploaded[v] >= 0) return;
        const tex = world.textures[v];
        tex.image = video;
        tex.needsUpdate = true;
        uploaded[v] = fr.id;
      });

      // every pane needs the eye in its own frame (the trace through the glass)
      const size = cabinViewSize();
      for (let i = 0; i < WIN_COUNT; i++) {
        const u = world.panes[i].material.uniforms;
        eyeL.copy(camera.position).applyMatrix4(world.paneInv[i]);
        u.uEye.value.copy(eyeL);
        u.uAspect.value = size.width / size.height;
      }
      finish.uniforms.uTime.value = t;
    },

    prerender(renderer: WebGLRenderer) {
      const mapping = renderer.toneMapping;
      renderer.toneMapping = NoToneMapping;
      renderer.setRenderTarget(world.target);
      renderer.render(world.scene, camera);
      renderer.setRenderTarget(null);
      renderer.toneMapping = mapping;
    },

    resize(w, h) {
      width = Math.max(w, 2); height = Math.max(h, 2); aspect = width / height;
      world.target.setSize(width, height);
      finish.uniforms.uRes.value.set(width, height);
    },

    dispose() {
      screen.geometry.dispose();
      finish.dispose();
      if (--world.users <= 0) { world.dispose(); shared = null; }
    },
  };
}
