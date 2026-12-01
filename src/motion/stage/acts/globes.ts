/**
 * Act "globes" — «تأشيرات الزيارة», «كرات الذكريات» / "Globes of Memories" (docs/visit-creative-treatment.md).
 * Three glass globes on a dark velvet shelf under soft spotlights, each holding a tiny world built in code: an old town at
 * golden hour (tourist), a winter house where a visitor meets the host at the door (family), a conference hall whose spots
 * switch on (business). Scrolling flies the camera INTO each globe — the glass slides past, the miniature grows around you —
 * and out again into the next. A lantern lights in the world for every destination name the DOM lights.
 *
 * ONE host for the whole page (`.globes__stage`, CSS sticky). The scenes write bridge.globes; this act only draws.
 * Solid 3D: the world goes into the act's own render target (depth, 4× MSAA, half float, mipmaps) in `prerender`; the act's
 * `scene` is ONE finish pass (the glass's ball-lens bend, the crossing, a gentle tilt-shift inside, bloom, ACES, grade).
 * The glass is faked: fresnel, a procedural studio reflection, the key highlight, additive (no transmission pass); an
 * atmosphere dome inside each globe turns into the world's sky as the camera crosses the glass. The near plane follows the
 * scale. Our own light model in every shader; each world and the room have their own light. No textures downloaded (one
 * noise texture made in code), no environment map, no shadow maps.
 * BUDGET ≤ 60 draw calls (≈ 22); ≤ 1500 particles; every program and buffer reaches the GPU in `prepare`.
 * RTL: the world mirrors (globe positions × side, world groups scale.x = side, the camera path × side).
 */
import {
  AdditiveBlending, BackSide, BoxGeometry, BufferGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry,
  DataTexture, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, Group, HalfFloatType, IcosahedronGeometry,
  InstancedBufferAttribute, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, Object3D,
  OrthographicCamera, PerspectiveCamera, PlaneGeometry, Quaternion, RepeatWrapping, RGBAFormat, Scene, Shape,
  ShaderMaterial, SphereGeometry, TorusGeometry, UnsignedByteType, Vector2, Vector3, WebGLRenderTarget,
  type Texture, type WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Act } from '../stage';
import { globes, type GlobesShot } from '../bridge';
import * as G from '../shaders/globes.glsl';
import { token } from './util';

const clamp = (v: number, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const ramp = (v: number, a: number, b: number) => smooth(clamp((v - a) / (b - a)));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
type V3 = [number, number, number];

const ALL: GlobesShot[] = ['hero', 'tourist', 'family', 'business', 'unsure', 'cta'];
const WORLD: Record<string, number> = { tourist: 0, family: 1, business: 2 };
/** stills (css tier): the progress at which each section is rendered */
const STILL: Record<string, number> = { hero: 0, tourist: 0.6, family: 0.8, business: 0.74, cta: 0.95 };
const GY = -0.32;                 // the ground of every world (globe space, radius 1)
const RIN = 0.965;                // the inside of the glass (ground caps stop just short of it)
const BASE_H = 0.34;
const CY = 1.2;                   // globe centres above the velvet
const G_POS: V3[] = [[1.75, CY, 1.1], [-0.35, CY, -0.35], [-2.45, CY, -1.8]];
const SPOT: V3 = [0.75, 3.4, 1.05];                        // each spotlight, relative to its globe
const NP = 1500;                  // particles: 3 × 450 in the globes + 150 dust in the spotlights

/** camera keyframes inside each world (globe space, before the mirror): [f, px, py, pz, tx, ty, tz] */
type K = [number, number, number, number, number, number, number];
const WK: K[][] = [
  [ // the old town: in over the river, along it toward the clock tower, up and out
    [0.08, 0.6, 0.55, 3.0, 0, -0.1, 0], [0.16, 0.28, 0.22, 1.75, 0, -0.16, 0], [0.22, 0.12, 0.02, 1.02, 0, -0.22, -0.2],
    [0.3, 0.1, GY + 0.19, 0.62, 0.0, GY + 0.08, 0.0], [0.55, -0.04, GY + 0.155, 0.3, 0.12, GY + 0.12, -0.3],
    [0.82, 0.04, GY + 0.13, -0.02, 0.28, GY + 0.2, -0.4], [0.9, 0.05, 0.3, 0.25, 0.05, 0.0, -0.3],
    [0.96, 0.12, 0.85, 0.65, 0, 0.25, 0], [1.0, 0.25, 1.4, 1.5, 0, 0.45, 0],
  ],
  [ // the winter house: in behind the visitor, up the path, the meeting at the door
    [0.08, -0.55, 0.6, 3.0, 0, -0.1, 0], [0.16, -0.25, 0.24, 1.75, 0, -0.16, 0], [0.22, -0.08, 0.02, 1.02, 0, -0.2, -0.1],
    [0.3, -0.03, GY + 0.15, 0.74, 0, GY + 0.07, 0.2], [0.55, -0.03, GY + 0.12, 0.46, 0, GY + 0.08, -0.06],
    [0.82, 0.03, GY + 0.1, 0.17, -0.01, GY + 0.08, -0.13], [0.9, 0.06, 0.3, 0.3, 0, 0.0, -0.2],
    [0.96, 0.02, 0.85, 0.7, 0, 0.25, 0], [1.0, -0.2, 1.4, 1.55, 0, 0.45, 0],
  ],
  [ // the hall: in over the back rows, down the aisle toward the stage
    [0.08, 0.55, 0.6, 3.0, 0, -0.1, 0], [0.16, 0.24, 0.3, 1.75, 0, -0.16, 0], [0.22, 0.1, 0.1, 1.02, 0, -0.15, -0.2],
    [0.3, 0.02, GY + 0.24, 0.62, 0, GY + 0.1, -0.3], [0.55, 0.08, GY + 0.17, 0.36, 0, GY + 0.12, -0.46],
    [0.82, 0.05, GY + 0.12, 0.08, 0, GY + 0.13, -0.5], [0.9, 0.0, 0.32, 0.2, 0, 0.0, -0.3],
    [0.96, 0.1, 0.85, 0.62, 0, 0.25, 0], [1.0, 0.45, 1.5, 1.7, -0.6, 0.6, -0.5],
  ],
];

export function createGlobesAct(host: HTMLElement): Act {
  const keep: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(x: T) => { keep.push(x); return x; };
  const side = globes.side;

  // ---------- colours (tokens → linear light) ----------
  const lin = (c: Color) => c.clone().convertSRGBToLinear();
  const navyD = token('--color-bg', host);
  const navy = lin(navyD);
  const brand = lin(token('--color-brand', host));
  const accent = lin(token('--color-accent', host));
  const ink = lin(token('--color-ink', host));
  const sky = lin(token('--color-emblem-visit', host));
  const amber = lin(token('--color-emblem-work', host));
  const rose = lin(token('--color-emblem-services', host));
  const lav = lin(token('--color-emblem-study', host));
  const jade = lin(token('--color-emblem-residence', host));
  const bronze = lin(token('--color-area-legal', host));
  const warmWhite = lin(token('--color-ink', host, ['--color-emblem-work', 74]));
  const C = (c: Color, k = 1) => c.clone().multiplyScalar(k);
  const L = (a: Color, b: Color, t: number, k = 1) => a.clone().lerp(b, t).multiplyScalar(k);

  // ---------- the noise texture (made in code) ----------
  const NS = 256;
  const noiseData = new Uint8Array(NS * NS * 4);
  for (let i = 0; i < NS * NS; i++) {
    noiseData[i * 4] = Math.floor(rnd(i * 1.37) * 255);
    noiseData[i * 4 + 1] = Math.floor(rnd(i * 2.91 + 17) * 255);
    noiseData[i * 4 + 2] = 0; noiseData[i * 4 + 3] = 255;
  }
  const noise = own(new DataTexture(noiseData, NS, NS, RGBAFormat, UnsignedByteType));
  noise.wrapS = noise.wrapT = RepeatWrapping;
  noise.magFilter = LinearFilter; noise.minFilter = LinearFilter;
  noise.needsUpdate = true;

  // ---------- light sets: the room, the golden town, the winter night, the hall ----------
  const lightSet = (sun: V3, sunCol: Color, rimCol: Color, skyCol: Color, groundCol: Color, hazeCol: Color, haze: number, hazeMax: number) => ({
    uSunDir: { value: new Vector3(sun[0] * side, sun[1], sun[2]).normalize() }, uSunCol: { value: sunCol },
    uRimDir: { value: new Vector3(-0.5 * side, 0.4, -0.8).normalize() }, uRimCol: { value: rimCol },
    uSkyCol: { value: skyCol }, uGroundCol: { value: groundCol }, uHazeCol: { value: hazeCol },
    uHaze: { value: haze }, uHazeMax: { value: hazeMax },
  });
  const LROOM = lightSet([0.3, 1, 0.55], L(amber, warmWhite, 0.55, 1.9), C(accent, 0.9), C(navy, 0.6), C(navy, 0.3), C(navy, 0.4), 0.02, 20);
  const LGOLD = lightSet([-0.8, 0.28, -0.45], L(amber, rose, 0.18, 2.7), C(accent, 0.45), L(rose, amber, 0.4, 0.28).add(C(navy, 0.5)), C(amber, 0.16), L(rose, amber, 0.5, 0.7), 0.22, 1.1);
  const LNIGHT = lightSet([0.45, 0.6, -0.65], L(sky, ink, 0.5, 0.55), C(accent, 0.7), L(navy, sky, 0.18, 1.4), L(ink, sky, 0.3, 0.12), L(navy, sky, 0.22, 1.2), 0.3, 1.1);
  const LHALL = lightSet([0.15, 1, 0.6], C(warmWhite, 0.25), C(accent, 0.9), C(navy, 0.7), C(navy, 0.35), C(navy, 0.8), 0.3, 1.1);
  const WL = [LGOLD, LNIGHT, LHALL];
  const uTime = { value: 0 };
  const tNoise = { value: noise };
  const shader = (vertexShader: string, fragmentShader: string, light: object, uniforms: Record<string, { value: unknown }>, extra: Partial<ShaderMaterial> = {}) =>
    own(Object.assign(new ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...light, uTime, ...uniforms } }), extra));

  // ---------- the world ----------
  const world = new Scene();
  const camera = new PerspectiveCamera(34, 1, 0.05, 80);
  const centre = G_POS.map(([x, y, z]) => new Vector3(x * side, y, z));
  const groups = centre.map((c) => { const g = new Group(); g.position.copy(c); g.scale.x = side; world.add(g); return g; });
  const dummy = new Object3D();

  // ---------- geometry helpers ----------
  type Part = { g: BufferGeometry; c: Color; gloss?: number; emit?: number };
  /** plain-colour parts → ONE geometry (position + aCol + aMat), for a mesh or an instanced mesh */
  const solidGeo = (parts: Part[]) => {
    const geos = parts.map(({ g, c, gloss = 0.1, emit = 0 }) => {
      const src = g.index ? g.toNonIndexed() : g;
      const n = src.getAttribute('position').count;
      const out = new BufferGeometry();
      out.setAttribute('position', src.getAttribute('position').clone());
      const cc = new Float32Array(n * 3), mm = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) { cc.set([c.r, c.g, c.b], i * 3); mm.set([gloss, emit], i * 2); }
      out.setAttribute('aCol', new Float32BufferAttribute(cc, 3));
      out.setAttribute('aMat', new Float32BufferAttribute(mm, 2));
      if (src !== g) src.dispose();
      g.dispose();
      return out;
    });
    const merged = own(mergeGeometries(geos, false)!);
    geos.forEach((x) => x.dispose());
    return merged;
  };
  const solidMat = (light: object, e1: Color, e2: Color, e3: Color, e4: Color) => shader(G.solidVertex, G.solidFragment, light, {
    uEmit: { value: [1, 0, 1, 1] }, uE1: { value: e1 }, uE2: { value: e2 }, uE3: { value: e3 }, uE4: { value: e4 },
  });
  const B = (w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) => {
    const g = new BoxGeometry(w, h, d);
    if (ry) g.rotateY(ry);
    return g.translate(x, y, z);
  };
  const person = (h: number, w: number) => {
    const s = new Shape(), sh = 0.76 * h, hw = w / 2;
    s.moveTo(-hw * 0.72, 0); s.lineTo(hw * 0.72, 0); s.lineTo(hw * 0.86, sh * 0.55); s.quadraticCurveTo(hw * 1.02, sh, hw * 0.55, sh);
    s.lineTo(-hw * 0.55, sh); s.quadraticCurveTo(-hw * 1.02, sh, -hw * 0.86, sh * 0.55); s.lineTo(-hw * 0.72, 0);
    const head = new Shape();
    head.absarc(0, sh + 0.13 * h, 0.105 * h, 0, Math.PI * 2, false);
    return [s, head].map((x) => new ExtrudeGeometry(x, { depth: h * 0.12, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -h * 0.06));
  };
  const spline = (cps: [number, number][], n = 10) => {
    const out: [number, number][] = [];
    for (let i = 0; i < cps.length - 1; i++) {
      const p0 = cps[Math.max(i - 1, 0)], p1 = cps[i], p2 = cps[i + 1], p3 = cps[Math.min(i + 2, cps.length - 1)];
      for (let s = 0; s < n; s++) {
        const t = s / n, t2 = t * t, t3 = t2 * t;
        const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
      }
    }
    out.push(cps[cps.length - 1]);
    return out;
  };
  const distTo = (pts: [number, number][], x: number, z: number) => {
    let best = 1e9;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1));
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
    }
    return best;
  };
  const ribbon = (pts: [number, number][], w: number, y: number) => {
    const p: number[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
      const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * w / 2, nz = (dx / l) * w / 2;
      p.push(x0 - nx, y, z0 - nz, x1 - nx, y, z1 - nz, x0 + nx, y, z0 + nz, x0 + nx, y, z0 + nz, x1 - nx, y, z1 - nz, x1 + nx, y, z1 + nz);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(p, 3));
    return g;
  };

  // ======================================================================================================
  // the room: velvet shelf and curtain, the bases
  // ======================================================================================================
  const velvetGeo = own(mergeGeometries([
    new PlaneGeometry(40, 40).rotateX(-Math.PI / 2),
    new PlaneGeometry(40, 14).translate(0, 7, -5.2),
  ], false)!);
  const poolC = centre.map((c) => new Vector3(c.x, 0, c.z));
  const velvetMat = own(new ShaderMaterial({
    vertexShader: G.velvetVertex, fragmentShader: G.velvetFragment,
    uniforms: {
      tNoise, uBase: { value: L(brand, sky, 0.1, 0.9) }, uSheen: { value: L(sky, ink, 0.25, 0.2) }, uSpot: { value: L(amber, warmWhite, 0.55, 2.2) },
      uP0: { value: poolC[0].clone() }, uP1: { value: poolC[1].clone() }, uP2: { value: poolC[2].clone() },
      uB0: { value: poolC[0] }, uB1: { value: poolC[1] }, uB2: { value: poolC[2] }, uSpotAmt: { value: 1 }, uGlow: { value: 0 },
    },
  }));
  world.add(new Mesh(velvetGeo, velvetMat));
  const wood = L(amber, navy, 0.8, 0.22), brass = C(bronze, 0.6);
  const baseParts: Part[] = [];
  centre.forEach((c) => {
    baseParts.push({ g: new CylinderGeometry(0.8, 0.9, BASE_H, 56).translate(c.x, BASE_H / 2, c.z), c: wood, gloss: 0.45 });
    baseParts.push({ g: new TorusGeometry(0.8, 0.028, 10, 64).rotateX(Math.PI / 2).translate(c.x, BASE_H, c.z), c: brass, gloss: 0.85 });
    baseParts.push({ g: new TorusGeometry(0.9, 0.022, 10, 64).rotateX(Math.PI / 2).translate(c.x, 0.03, c.z), c: brass, gloss: 0.85 });
  });
  const roomMat = solidMat(LROOM, C(warmWhite), C(warmWhite), C(warmWhite), C(warmWhite));
  world.add(new Mesh(solidGeo(baseParts), roomMat));

  // ======================================================================================================
  // the worlds' ground caps (a domed disc at GY + the cut below it, filling the lower globe)
  // ======================================================================================================
  const rTop = Math.sqrt(RIN * RIN - GY * GY);
  const groundMats: ShaderMaterial[] = [];
  const buildGround = (k: number, height: (x: number, z: number) => number, col: (x: number, z: number, y: number) => Color, under: [Color, Color], grain: number, gloss: number) => {
    const SEG = 72, RINGS = 18, UR = 7;
    const pos: number[] = [], cl: number[] = [], fl: number[] = [], idx: number[] = [];
    const add = (x: number, y: number, z: number, c: Color, f: number) => { pos.push(x, y, z); cl.push(c.r, c.g, c.b); fl.push(f); return pos.length / 3 - 1; };
    const hAt = (x: number, z: number) => { const t = Math.hypot(x, z) / rTop; return GY + height(x, z) * (1 - Math.pow(t, 6)); };
    const ctr = add(0, hAt(0, 0), 0, col(0, 0, hAt(0, 0)), 0);
    const rings: number[][] = [];
    for (let j = 1; j <= RINGS; j++) {
      const ring: number[] = [];
      for (let i = 0; i < SEG; i++) {
        const a = (i / SEG) * Math.PI * 2, r = rTop * (j / RINGS), x = Math.cos(a) * r, z = Math.sin(a) * r, y = hAt(x, z);
        ring.push(add(x, y, z, col(x, z, y), 0));
      }
      rings.push(ring);
    }
    for (let i = 0; i < SEG; i++) idx.push(ctr, rings[0][(i + 1) % SEG], rings[0][i]);
    for (let j = 1; j < RINGS; j++) for (let i = 0; i < SEG; i++) { const I = rings[j - 1], O = rings[j], n = (i + 1) % SEG; idx.push(I[i], O[n], O[i], I[i], I[n], O[n]); }
    const phi0 = Math.asin(GY / RIN), low: number[][] = [];
    for (let u = 0; u <= UR; u++) {
      const ph = mix(phi0, -Math.PI / 2 + 0.12, u / UR), r = RIN * Math.cos(ph), y = RIN * Math.sin(ph), ring: number[] = [];
      const c = under[0].clone().lerp(under[1], u === 0 ? 0 : 0.3 + 0.7 * (u / UR));
      for (let i = 0; i < SEG; i++) { const a = (i / SEG) * Math.PI * 2; ring.push(add(Math.cos(a) * r, y, Math.sin(a) * r, c.clone().multiplyScalar(0.9 + 0.2 * rnd(i + u * 9)), 1)); }
      low.push(ring);
    }
    for (let u = 0; u < UR; u++) for (let i = 0; i < SEG; i++) { const U = low[u], D = low[u + 1], n = (i + 1) % SEG; idx.push(U[i], U[n], D[i], U[n], D[n], D[i]); }
    const pole = add(0, -RIN, 0, under[1], 1);
    for (let i = 0; i < SEG; i++) idx.push(low[UR][i], low[UR][(i + 1) % SEG], pole);
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('aCol', new Float32BufferAttribute(cl, 3));
    g.setAttribute('aFlat', new Float32BufferAttribute(fl, 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = shader(G.groundVertex, G.groundFragment, WL[k], { tNoise, uGrain: { value: grain }, uGloss: { value: gloss } });
    groundMats.push(m);
    groups[k].add(new Mesh(own(g), m));
    return hAt;
  };
  /** an instanced decor mesh (trees, chairs, audience) in a world */
  const decor = (parts: Part[], mat: ShaderMaterial, list: { x: number; y: number; z: number; ry?: number; s?: V3 | number }[], parent: Object3D) => {
    const m = new InstancedMesh(solidGeo(parts), mat, list.length);
    list.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(0, p.ry ?? 0, 0);
      if (Array.isArray(p.s)) dummy.scale.set(...p.s); else dummy.scale.setScalar(p.s ?? 1);
      dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
    });
    m.frustumCulled = false;
    parent.add(m);
    return m;
  };
  /** lanterns, pools and spills: world-space glows, gathered in ONE instanced mesh at the end */
  interface Glow { k: number; local: Vector3; size: number; col: Color; flat?: boolean }
  const glowList: Glow[] = [];
  const lanterns: number[][] = [[], [], []];                   // per world: glow indices, one per destination name

  // ======================================================================================================
  // world 0 · the old town at golden hour
  // ======================================================================================================
  const river = spline([[0.32, 0.92], [0.08, 0.45], [-0.06, 0.05], [0.02, -0.35], [0.2, -0.92]], 10);
  const TOWER = new Vector2(0.3, -0.38);
  const cobble = L(ink, amber, 0.32, 0.36), garden = L(jade, amber, 0.45, 0.2), quay = L(ink, amber, 0.2, 0.5);
  const h0 = buildGround(0, (x, z) => { const d = distTo(river, x, z); return d < 0.1 ? -0.026 * smooth((0.1 - d) / 0.1) : 0.003 * Math.sin(x * 20) * Math.cos(z * 17); },
    (x, z) => { const d = distTo(river, x, z), r = Math.hypot(x, z); return (d < 0.11 ? quay : r > 0.66 ? garden : cobble).clone().multiplyScalar(0.9 + 0.2 * rnd(x * 71 + z * 37)); },
    [L(amber, navy, 0.55, 0.3), L(amber, navy, 0.8, 0.12)], 0.12, 0.15);
  {
    const water = new Mesh(ribbon(river, 0.165, GY - 0.012), shader(G.waterVertex, G.waterFragment, LGOLD, {
      tNoise, uDeep: { value: L(brand, sky, 0.3, 0.9) }, uSkyLo: { value: L(amber, rose, 0.35, 0.9) }, uSkyHi: { value: L(rose, sky, 0.5, 0.6) },
    }));
    own(water.geometry);
    groups[0].add(water);
  }
  // townhouses along both banks
  const houseGeo = (() => {
    const body = new BoxGeometry(1, 0.8, 1).translate(0, 0.4, 0).toNonIndexed();
    const tri = new Shape();
    tri.moveTo(-0.56, 0); tri.lineTo(0.56, 0); tri.lineTo(0, 0.6); tri.lineTo(-0.56, 0);
    const roof = new ExtrudeGeometry(tri, { depth: 1.08, bevelEnabled: false }).translate(0, 0.8, -0.54);
    const parts = [body, roof].map((g, i) => {
      const out = new BufferGeometry();
      out.setAttribute('position', g.getAttribute('position').clone());
      out.setAttribute('normal', g.getAttribute('normal').clone());
      out.setAttribute('aPart', new Float32BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(i), 1));
      return out;
    });
    body.dispose(); roof.dispose();
    const m = own(mergeGeometries(parts, false)!);
    parts.forEach((p) => p.dispose());
    return m;
  })();
  const homes: { x: number; z: number; ry: number; w: number; h: number; d: number }[] = [];
  const bridgeAt = river[Math.round(river.length * 0.5)];
  for (const s of [-1, 1]) for (const o of [0.15, 0.255, 0.36]) {
    let acc = 0;
    for (let i = 1; i < river.length; i++) {
      const [x0, z0] = river[i - 1], [x1, z1] = river[i];
      acc += Math.hypot(x1 - x0, z1 - z0);
      if (acc < 0.078) continue;
      acc = 0;
      const tx = x1 - x0, tz = z1 - z0, l = Math.hypot(tx, tz), nx = -tz / l, nz = tx / l;
      const x = x1 + nx * s * o, z = z1 + nz * s * o;
      if (Math.hypot(x, z) > 0.8 - 0.06 * (o / 0.36)) continue;
      if (Math.hypot(x - TOWER.x, z - TOWER.y) < 0.11) continue;
      if (Math.hypot(x - bridgeAt[0], z - bridgeAt[1]) < 0.17 && o < 0.2) continue;
      if (distTo(river, x, z) < 0.12) continue;
      const seed = homes.length;
      homes.push({ x, z, ry: Math.atan2(-s * nx, -s * nz), w: 0.058 + 0.02 * rnd(seed * 3.1), h: 0.085 + 0.05 * rnd(seed * 5.7) + (o > 0.3 ? -0.01 : 0), d: 0.066 });
    }
  }
  const houseMat = shader(G.houseVertex, G.houseFragment, LGOLD, {
    uLit: { value: 0.4 },
    uWallA: { value: L(ink, amber, 0.25, 0.62) }, uWallB: { value: L(amber, ink, 0.35, 0.5) }, uWallC: { value: L(rose, amber, 0.35, 0.45) }, uWallD: { value: L(rose, navy, 0.25, 0.4) },
    uRoofA: { value: L(rose, amber, 0.4, 0.32) }, uRoofB: { value: L(brand, sky, 0.12, 1.4) }, uWin: { value: L(amber, warmWhite, 0.2, 1.3) }, uGlass: { value: C(navy, 0.8) }, uWood: { value: L(amber, navy, 0.7, 0.2) },
  });
  const houses = new InstancedMesh(houseGeo, houseMat, homes.length);
  const houseData = new Float32Array(homes.length * 4);
  homes.forEach((p, i) => {
    dummy.position.set(p.x, h0(p.x, p.z) - 0.004, p.z); dummy.rotation.set(0, p.ry, 0); dummy.scale.set(p.w, p.h / 1.4, p.d); dummy.updateMatrix();
    houses.setMatrixAt(i, dummy.matrix);
    houseData.set([rnd(i * 2.3) * 0.5, rnd(i * 7.9), rnd(i * 4.1) > 0.3 ? 0 : 1, rnd(i * 9.3)], i * 4);
  });
  houseGeo.setAttribute('aHouse', new InstancedBufferAttribute(houseData, 4));
  houses.frustumCulled = false;
  groups[0].add(houses);
  // the clock tower, the bridge, the quay walls
  const townMat = solidMat(LGOLD, L(amber, warmWhite, 0.4, 2.6), C(warmWhite), C(warmWhite), L(amber, warmWhite, 0.3, 3));
  {
    const ty = h0(TOWER.x, TOWER.y), stone = L(ink, amber, 0.3, 0.5), dark = L(brand, navy, 0.4);
    const parts: Part[] = [
      { g: B(0.07, 0.27, 0.07, TOWER.x, ty + 0.135, TOWER.y), c: stone, gloss: 0.15 },
      { g: B(0.084, 0.012, 0.084, TOWER.x, ty + 0.27, TOWER.y), c: C(stone, 1.15) },
      { g: B(0.074, 0.055, 0.074, TOWER.x, ty + 0.302, TOWER.y), c: stone },
      { g: B(0.084, 0.01, 0.084, TOWER.x, ty + 0.334, TOWER.y), c: C(stone, 1.15) },
      { g: new ConeGeometry(0.062, 0.13, 4).rotateY(Math.PI / 4).translate(TOWER.x, ty + 0.404, TOWER.y), c: L(brand, sky, 0.15, 1.6), gloss: 0.4 },
      { g: new CylinderGeometry(0.002, 0.002, 0.05, 6).translate(TOWER.x, ty + 0.49, TOWER.y), c: C(bronze, 0.8), gloss: 0.8 },
    ];
    for (let f = 0; f < 4; f++) {
      const a = (f * Math.PI) / 2, dx = Math.sin(a) * 0.0365, dz = Math.cos(a) * 0.0365;
      parts.push({ g: new CircleGeometry(0.022, 28).rotateY(a).translate(TOWER.x + dx, ty + 0.22, TOWER.y + dz), c: C(warmWhite, 0.4), emit: 1 });
      parts.push({ g: new TorusGeometry(0.023, 0.002, 6, 28).rotateY(a).translate(TOWER.x + dx * 1.01, ty + 0.22, TOWER.y + dz * 1.01), c: dark, gloss: 0.6 });
      parts.push({ g: B(0.0015, 0.015, 0.001, 0, 0.006, 0).rotateY(a).translate(TOWER.x + dx * 1.04, ty + 0.22, TOWER.y + dz * 1.04), c: dark });
    }
    // the bridge across the river, perpendicular to it
    const bi = Math.round(river.length * 0.5), [bx, bz] = river[bi], [nx0, nz0] = river[bi + 1];
    const ang = Math.atan2(nx0 - bx, nz0 - bz) + Math.PI / 2;
    const by = GY + 0.012;
    parts.push({ g: B(0.05, 0.016, 0.27, 0, 0, 0).rotateY(ang).translate(bx, by, bz), c: stone, gloss: 0.15 });
    for (const sx of [-1, 1]) {
      parts.push({ g: B(0.004, 0.014, 0.27, sx * 0.023, 0.014, 0).rotateY(ang).translate(bx, by, bz), c: C(stone, 1.1) });
      parts.push({ g: B(0.04, 0.03, 0.02, 0, -0.018, sx * 0.05).rotateY(ang).translate(bx, by, bz), c: C(stone, 0.85) });
    }
    // quay walls: a low stone edge along both banks
    for (const s of [-1, 1]) for (let i = 1; i < river.length; i++) {
      const [x0, z0] = river[i - 1], [x1, z1] = river[i], tx = x1 - x0, tz = z1 - z0, l = Math.hypot(tx, tz), nx = -tz / l, nz = tx / l;
      const mx = (x0 + x1) / 2 + nx * s * 0.086, mz = (z0 + z1) / 2 + nz * s * 0.086;
      if (Math.hypot(mx, mz) > 0.88 || Math.hypot(mx - bx, mz - bz) < 0.03) continue;
      parts.push({ g: B(0.008, 0.01, l * 1.02, 0, 0, 0).rotateY(Math.atan2(tx, tz)).translate(mx, GY + 0.004, mz), c: C(quay, 1.1) });
    }
    groups[0].add(new Mesh(solidGeo(parts), townMat));
    // lanterns on the quays, one per destination name
    for (let k = 0; k < 9; k++) {
      const i = Math.round(mix(4, river.length - 5, k / 8)), [x0, z0] = river[i], [x1, z1] = river[i + 1];
      const l = Math.hypot(x1 - x0, z1 - z0), s = k % 2 ? 1 : -1;
      lanterns[0].push(glowList.length);
      glowList.push({ k: 0, local: new Vector3(x0 + (-(z1 - z0) / l) * s * 0.1, GY + 0.045, z0 + ((x1 - x0) / l) * s * 0.1), size: 0.035, col: L(amber, warmWhite, 0.3, 1.6) });
    }
  }
  const treeParts = (crown: Color, trunk: Color) => [
    { g: new CylinderGeometry(0.06, 0.09, 0.5, 6).translate(0, 0.25, 0), c: trunk },
    { g: new IcosahedronGeometry(0.42, 1).translate(0, 0.78, 0), c: crown, gloss: 0.05 },
  ];
  {
    const spots: { x: number; y: number; z: number; ry: number; s: number }[] = [];
    for (let i = 0; i < 120 && spots.length < 30; i++) {
      const a = rnd(i * 3.1) * 6.28, r = Math.sqrt(rnd(i * 5.3)) * 0.84, x = Math.cos(a) * r, z = Math.sin(a) * r, d = distTo(river, x, z);
      const ok = (d > 0.105 && d < 0.13) || r > 0.66;
      if (!ok || homes.some((p) => Math.hypot(p.x - x, p.z - z) < 0.06) || Math.hypot(x - TOWER.x, z - TOWER.y) < 0.07) continue;
      if (spots.some((p) => Math.hypot(p.x - x, p.z - z) < 0.05)) continue;
      spots.push({ x, y: h0(x, z), z, ry: rnd(i) * 6.28, s: 0.05 + 0.03 * rnd(i * 7.7) });
    }
    decor(treeParts(L(jade, amber, 0.4, 0.22), L(amber, navy, 0.6, 0.2)), townMat, spots, groups[0]);
  }

  // ======================================================================================================
  // world 1 · the winter house (family)
  // ======================================================================================================
  const path1 = spline([[0.02, 0.9], [-0.04, 0.55], [0.03, 0.25], [0.0, -0.13]], 8);
  const snow = L(ink, sky, 0.12, 0.72), trodden = L(ink, amber, 0.15, 0.5);
  const h1 = buildGround(1, (x, z) => { const d = distTo(path1, x, z); return 0.012 * Math.sin(x * 9 + 1) * Math.cos(z * 7) + 0.01 - (d < 0.04 ? 0.006 : 0); },
    (x, z) => (distTo(path1, x, z) < 0.04 ? trodden : snow).clone().multiplyScalar(0.94 + 0.08 * rnd(x * 51 + z * 29)),
    [L(ink, sky, 0.1, 0.65), L(amber, navy, 0.75, 0.12)], 0.05, 0.35);
  const famMat = solidMat(LNIGHT, L(amber, warmWhite, 0.12, 1.25), L(amber, warmWhite, 0.3, 1.25), C(warmWhite), L(amber, warmWhite, 0.3, 2.4));
  const HZ = -0.27, HY = h1(0, HZ) - 0.005;
  {
    const timber = L(amber, rose, 0.3, 0.2), trim = C(warmWhite, 0.55), glass = C(navy, 0.6);
    const tri = new Shape();
    tri.moveTo(-0.19, 0); tri.lineTo(0.19, 0); tri.lineTo(0, 0.13); tri.lineTo(-0.19, 0);
    const roof = new ExtrudeGeometry(tri, { depth: 0.29, bevelEnabled: false }).translate(0, HY + 0.19, HZ - 0.145);
    const parts: Part[] = [
      { g: B(0.34, 0.19, 0.24, 0, HY + 0.095, HZ), c: timber, gloss: 0.15 },
      { g: roof, c: snow, gloss: 0.3 },
      { g: B(0.36, 0.008, 0.27, 0, HY + 0.19, HZ), c: L(navy, amber, 0.3, 0.5) },
      { g: B(0.035, 0.08, 0.035, 0.1, HY + 0.28, HZ - 0.04), c: L(rose, navy, 0.4, 0.4) },
      { g: B(0.04, 0.008, 0.04, 0.1, HY + 0.322, HZ - 0.04), c: snow },
      { g: B(0.06, 0.055, 0.004, -0.1, HY + 0.11, HZ + 0.121), c: glass, emit: 1, gloss: 0.6 },
      { g: B(0.06, 0.055, 0.004, 0.1, HY + 0.11, HZ + 0.121), c: glass, emit: 1, gloss: 0.6 },
      { g: B(0.07, 0.006, 0.006, -0.1, HY + 0.08, HZ + 0.124), c: trim }, { g: B(0.07, 0.006, 0.006, 0.1, HY + 0.08, HZ + 0.124), c: trim },
      ...[-0.1, 0.1].flatMap((wx) => [
        { g: B(0.004, 0.055, 0.003, wx, HY + 0.11, HZ + 0.124), c: L(amber, navy, 0.6, 0.25) },
        { g: B(0.06, 0.004, 0.003, wx, HY + 0.11, HZ + 0.124), c: L(amber, navy, 0.6, 0.25) },
        { g: B(0.068, 0.004, 0.004, wx, HY + 0.139, HZ + 0.124), c: trim },
      ]),
      { g: B(0.004, 0.05, 0.05, 0.171, HY + 0.11, HZ), c: glass, emit: 1, gloss: 0.6 },
      { g: B(0.004, 0.05, 0.05, -0.171, HY + 0.11, HZ), c: glass, emit: 1, gloss: 0.6 },
      { g: B(0.05, 0.095, 0.004, 0, HY + 0.0475, HZ + 0.121), c: L(amber, navy, 0.5, 0.15), emit: 2 },
      { g: B(0.064, 0.006, 0.01, 0, HY + 0.098, HZ + 0.123), c: trim },
      { g: B(0.08, 0.008, 0.05, 0, HY + 0.004, HZ + 0.145), c: L(ink, amber, 0.2, 0.4) },
      { g: B(0.008, 0.008, 0.008, 0.042, HY + 0.085, HZ + 0.126), c: C(navy, 0.4), emit: 4 },
    ];
    // lamp posts along the path, one per destination name (their light is a glow)
    for (let k = 0; k < 8; k++) {
      const t = k / 7, i = Math.round(mix(2, path1.length - 6, t)), [px, pz] = path1[i], s = k % 2 ? 1 : -1, x = px + s * 0.1;
      parts.push({ g: B(0.004, 0.06, 0.004, x, h1(x, pz) + 0.03, pz), c: L(navy, ink, 0.1, 0.5), gloss: 0.5 });
      lanterns[1].push(glowList.length);
      glowList.push({ k: 1, local: new Vector3(x, h1(x, pz) + 0.064, pz), size: 0.03, col: L(amber, warmWhite, 0.35, 1.6) });
    }
    groups[1].add(new Mesh(solidGeo(parts), famMat));
  }
  const doorSpill = glowList.length;
  glowList.push({ k: 1, local: new Vector3(0, HY + 0.004, HZ + 0.2), size: 0.11, col: L(amber, warmWhite, 0.3, 1.0), flat: true });
  const porch = glowList.length;
  glowList.push({ k: 1, local: new Vector3(0.042, HY + 0.085, HZ + 0.13), size: 0.03, col: L(amber, warmWhite, 0.3, 1.2) });
  // the two silhouettes: the host in the doorway, the visitor with a small suitcase on the path
  const silhouette = C(navy, 0.1);
  const hostMesh = new Mesh(solidGeo(person(0.078, 0.032).map((g) => ({ g, c: silhouette, gloss: 0 }))), famMat);
  hostMesh.position.set(0, HY, HZ + 0.128);
  groups[1].add(hostMesh);
  const visitor = new Mesh(solidGeo([
    ...person(0.075, 0.03).map((g) => ({ g, c: silhouette, gloss: 0 })),
    { g: B(0.02, 0.026, 0.009, 0.026, 0.013, 0), c: L(navy, amber, 0.2, 0.25), gloss: 0.3 },
    { g: B(0.002, 0.008, 0.002, 0.026, 0.03, 0), c: silhouette },
  ]), famMat);
  groups[1].add(visitor);
  {
    const pines: { x: number; y: number; z: number; ry: number; s: number }[] = [];
    for (let i = 0; i < 160 && pines.length < 26; i++) {
      const a = rnd(i * 2.7 + 5) * 6.28, r = 0.18 + Math.sqrt(rnd(i * 4.9)) * 0.68, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (distTo(path1, x, z) < 0.09 || (Math.abs(x) < 0.26 && z < 0.0 && z > -0.45) || pines.some((p) => Math.hypot(p.x - x, p.z - z) < 0.07)) continue;
      pines.push({ x, y: h1(x, z), z, ry: rnd(i) * 6.28, s: 0.08 + 0.06 * rnd(i * 3.3) });
    }
    decor([
      { g: new CylinderGeometry(0.05, 0.07, 0.3, 6).translate(0, 0.15, 0), c: L(amber, navy, 0.6, 0.18) },
      { g: new ConeGeometry(0.5, 0.8, 7).translate(0, 0.62, 0), c: L(jade, navy, 0.55, 0.22), gloss: 0.05 },
      { g: new ConeGeometry(0.36, 0.6, 7).translate(0, 1.0, 0), c: L(jade, ink, 0.45, 0.3), gloss: 0.05 },
      { g: new ConeGeometry(0.2, 0.32, 7).translate(0, 1.3, 0), c: L(ink, sky, 0.1, 0.6), gloss: 0.2 },
    ], famMat, pines, groups[1]);
  }

  // ======================================================================================================
  // world 2 · the conference hall (business)
  // ======================================================================================================
  const floorC = L(amber, navy, 0.62, 0.3);
  const h2 = buildGround(2, () => 0, (x, z) => floorC.clone().multiplyScalar(0.9 + 0.12 * Math.sin(x * 140) * 0.5 + 0.06 * rnd(Math.floor(x * 40) + z)),
    [L(amber, navy, 0.7, 0.2), C(navy, 0.4)], 0.08, 0.35);
  const hallMat = solidMat(LHALL, L(amber, warmWhite, 0.3, 2.2), C(warmWhite, 2), L(sky, accent, 0.4, 1.7), C(accent, 2.2));
  const SZ = -0.46, SY = h2(0, SZ);
  const STAGE_TOP = SY + 0.045;
  {
    const dark = L(brand, navy, 0.3, 0.9), stageC = L(amber, navy, 0.75, 0.22);
    const parts: Part[] = [
      { g: B(0.64, 0.045, 0.24, 0, SY + 0.0225, SZ), c: stageC, gloss: 0.5 },
      { g: B(0.64, 0.004, 0.004, 0, SY + 0.044, SZ + 0.121), c: C(accent, 0.3), emit: 4 },
      { g: B(0.5, 0.25, 0.012, 0, SY + 0.19, SZ - 0.11), c: dark, gloss: 0.4 },
      { g: B(0.46, 0.21, 0.004, 0, SY + 0.19, SZ - 0.102), c: C(navy, 0.3), emit: 3 },
      { g: B(0.05, 0.075, 0.035, 0.17, STAGE_TOP + 0.0375, SZ + 0.02), c: L(brand, sky, 0.2, 1.1), gloss: 0.5 },
      { g: B(0.058, 0.006, 0.04, 0.17, STAGE_TOP + 0.078, SZ + 0.018), c: dark },
      ...person(0.072, 0.03).map((g) => ({ g: g.translate(0.11, STAGE_TOP, SZ + 0.03), c: C(navy, 0.1), gloss: 0 })),
      { g: B(0.012, 0.5, 0.012, -0.36, SY + 0.25, SZ - 0.05), c: dark }, { g: B(0.012, 0.5, 0.012, 0.36, SY + 0.25, SZ - 0.05), c: dark },
    ];
    groups[2].add(new Mesh(solidGeo(parts), hallMat));
    // footlights along the stage's edge, one per destination name
    for (let k = 0; k < 7; k++) {
      lanterns[2].push(glowList.length);
      glowList.push({ k: 2, local: new Vector3(mix(-0.27, 0.27, k / 6), SY + 0.05, SZ + 0.13), size: 0.03, col: L(amber, warmWhite, 0.3, 1.5) });
    }
    // chairs and the audience
    const chairs: { x: number; y: number; z: number }[] = [], people: { x: number; y: number; z: number; s: number }[] = [];
    for (let r = 0; r < 7; r++) for (let c = 0; c < 10; c++) {
      const x = (c - 4.5) * 0.064 + (c > 4 ? 0.03 : -0.03), z = -0.22 + r * 0.1;
      if (Math.hypot(x, z) > 0.84) continue;
      chairs.push({ x, y: h2(x, z), z });
      if (rnd(r * 13 + c * 7) > 0.42) people.push({ x, y: h2(x, z), z: z + 0.004, s: 0.9 + 0.2 * rnd(r + c * 3) });
    }
    const seat = L(brand, sky, 0.25, 1.0);
    decor([
      { g: B(0.034, 0.006, 0.032, 0, 0.022, 0), c: seat, gloss: 0.2 },
      { g: B(0.034, 0.034, 0.006, 0, 0.042, 0.014), c: seat, gloss: 0.2 },
      { g: B(0.003, 0.022, 0.003, -0.014, 0.011, -0.012), c: C(navy, 0.4) }, { g: B(0.003, 0.022, 0.003, 0.014, 0.011, -0.012), c: C(navy, 0.4) },
      { g: B(0.003, 0.022, 0.003, -0.014, 0.011, 0.012), c: C(navy, 0.4) }, { g: B(0.003, 0.022, 0.003, 0.014, 0.011, 0.012), c: C(navy, 0.4) },
    ], hallMat, chairs, groups[2]);
    decor([
      { g: B(0.022, 0.03, 0.016, 0, 0.04, 0.002), c: C(navy, 0.12), gloss: 0 },
      { g: new IcosahedronGeometry(0.0095, 1).translate(0, 0.066, 0.002), c: C(navy, 0.12), gloss: 0 },
    ], hallMat, people, groups[2]);
  }
  const STAGE_SPOTS: [V3, V3][] = [
    [[-0.3, 0.52, -0.12], [-0.18, STAGE_TOP, SZ]], [[0.3, 0.52, -0.12], [0.18, STAGE_TOP, SZ]],
    [[-0.1, 0.6, -0.05], [-0.05, STAGE_TOP, SZ + 0.03]], [[0.1, 0.6, -0.05], [0.1, STAGE_TOP, SZ + 0.03]],
  ];
  const stagePools = STAGE_SPOTS.map(([, t]) => { glowList.push({ k: 2, local: new Vector3(t[0], t[1] + 0.002, t[2]), size: 0.09, col: L(warmWhite, amber, 0.2, 0.9), flat: true }); return glowList.length - 1; });

  // ======================================================================================================
  // the glass, the atmosphere domes, the cones, the glows, the particles
  // ======================================================================================================
  const glassGeo = own(new SphereGeometry(1, 72, 48));
  const glassA = new InstancedBufferAttribute(new Float32Array(6), 2);
  glassGeo.setAttribute('aG', glassA);
  const keyDir = new Vector3(SPOT[0] * side, SPOT[1], SPOT[2]).normalize();
  const glassMat = own(new ShaderMaterial({
    vertexShader: G.glassVertex, fragmentShader: G.glassFragment, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    uniforms: { uRim: { value: L(sky, ink, 0.35, 0.9) }, uEnv: { value: L(warmWhite, sky, 0.2, 1.1) }, uKey: { value: L(warmWhite, amber, 0.25, 1.4) }, uKeyDir: { value: keyDir } },
  }));
  const shells = new InstancedMesh(glassGeo, glassMat, 3);
  shells.frustumCulled = false;
  shells.renderOrder = 6;
  world.add(shells);
  const domeGeo = own(new SphereGeometry(0.975, 48, 32));
  const domeA = new InstancedBufferAttribute(new Float32Array(9), 3);
  domeGeo.setAttribute('aD', domeA);
  const sun0 = new Vector3(-0.8 * side, 0.12, -0.55).normalize(), moon1 = new Vector3(0.4 * side, 0.5, -0.75).normalize();
  const domeMat = own(new ShaderMaterial({
    vertexShader: G.domeVertex, fragmentShader: G.domeFragment, transparent: true, depthWrite: true, side: BackSide,
    uniforms: {
      uTime, uSide: { value: side },
      uGoldLo: { value: L(rose, amber, 0.6, 0.7) }, uGoldMid: { value: L(amber, warmWhite, 0.3, 0.95) }, uGoldHi: { value: L(rose, sky, 0.45, 0.55) }, uGoldSun: { value: L(amber, warmWhite, 0.4, 1.2) },
      uNightLo: { value: L(navy, sky, 0.25, 1.3) }, uNightHi: { value: C(navy, 0.9) }, uMoon: { value: L(ink, sky, 0.2, 0.9) },
      uHallLo: { value: C(navy, 0.6) }, uHallHi: { value: C(navy, 0.35) }, uHallGlow: { value: L(amber, rose, 0.3, 0.14) },
      uSun0: { value: sun0 }, uMoon1: { value: moon1 },
    },
  }));
  const domes = new InstancedMesh(domeGeo, domeMat, 3);
  domes.frustumCulled = false;
  domes.renderOrder = 2;
  world.add(domes);

  const coneGeo = own(new CylinderGeometry(0.035, 1, 1, 40, 1, true).translate(0, -0.5, 0));
  const NCONE = 3 + STAGE_SPOTS.length;
  const coneA = new InstancedBufferAttribute(new Float32Array(NCONE), 1);
  coneGeo.setAttribute('aAmt', coneA);
  const coneMat = own(new ShaderMaterial({
    vertexShader: G.coneVertex, fragmentShader: G.coneFragment, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    uniforms: { uCol: { value: L(warmWhite, amber, 0.35, 0.55) } },
  }));
  const cones = new InstancedMesh(coneGeo, coneMat, NCONE);
  cones.frustumCulled = false;
  cones.renderOrder = 7;
  world.add(cones);

  const NG = glowList.length;
  const glowGeo = own(new PlaneGeometry(1, 1));
  const glowPos = new InstancedBufferAttribute(new Float32Array(NG * 3), 3), glowGl = new InstancedBufferAttribute(new Float32Array(NG * 4), 4);
  const glowCol = new Float32Array(NG * 3);
  glowList.forEach((g, i) => { glowGl.setXYZW(i, g.size, 0, g.flat ? 1 : 0, rnd(i * 3.7)); glowCol.set([g.col.r, g.col.g, g.col.b], i * 3); });
  glowGeo.setAttribute('aPos', glowPos); glowGeo.setAttribute('aGl', glowGl); glowGeo.setAttribute('aCol', new InstancedBufferAttribute(glowCol, 3));
  const glowMat = own(new ShaderMaterial({ vertexShader: G.glowVertex, fragmentShader: G.glowFragment, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, uniforms: { uTime } }));
  const glows = new InstancedMesh(glowGeo, glowMat, NG);
  glows.frustumCulled = false;
  glows.renderOrder = 5;
  world.add(glows);

  const partGeo = own(new PlaneGeometry(1, 1));
  const aP = new Float32Array(NP * 4), aO = new Float32Array(NP * 3);
  for (let i = 0; i < NP; i++) {
    if (i < 1350) {
      const g = Math.floor(i / 450);
      let x = 0, y = 0, z = 0;
      for (let tr = 0; tr < 12; tr++) {
        x = (rnd(i * 3.1 + tr) * 2 - 1) * 0.86; z = (rnd(i * 5.7 + tr) * 2 - 1) * 0.86; y = GY + 0.02 + rnd(i * 7.3 + tr) * (0.86 - GY);
        if (x * x + y * y + z * z < 0.8) break;
      }
      const size = g === 0 ? 0.012 + 0.008 * rnd(i) : g === 1 ? 0.007 + 0.005 * rnd(i) : 0.009 + 0.004 * rnd(i);
      aP.set([g, g, rnd(i * 9.1), size], i * 4); aO.set([x, y, z], i * 3);
    } else {
      const g = i % 3, u = rnd(i * 2.3), jx = (rnd(i * 4.1) - 0.5) * 0.9 * u, jz = (rnd(i * 6.7) - 0.5) * 0.9 * u;
      aP.set([g, 3, rnd(i * 9.1), 0.01 + 0.008 * rnd(i)], i * 4);
      aO.set([mix(SPOT[0], 0, u) + jx, mix(SPOT[1], 0.2 - CY, u), mix(SPOT[2], 0, u) + jz], i * 3);
    }
  }
  partGeo.setAttribute('aP', new InstancedBufferAttribute(aP, 4));
  partGeo.setAttribute('aO', new InstancedBufferAttribute(aO, 3));
  const partMat = own(new ShaderMaterial({
    vertexShader: G.particleVertex, fragmentShader: G.particleFragment, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    uniforms: {
      uC0: { value: centre[0].clone() }, uC1: { value: centre[1].clone() }, uC2: { value: centre[2].clone() }, uE: { value: new Vector3(0.1, 0.1, 0) },
      uTime, uSide: { value: side }, uGY: { value: GY },
      uLeaf: { value: L(amber, warmWhite, 0.25, 1.6) }, uSnow: { value: L(ink, sky, 0.15, 0.9) },
      uConA: { value: C(sky, 1.6) }, uConB: { value: L(amber, warmWhite, 0.3, 1.6) }, uConC: { value: C(lav, 1.4) }, uDust: { value: L(warmWhite, amber, 0.3, 0.5) },
    },
  }));
  const particles = new InstancedMesh(partGeo, partMat, NP);
  particles.frustumCulled = false;
  particles.renderOrder = 8;
  world.add(particles);

  // =====================================================================================
  // the finish pass
  // =====================================================================================
  let target: WebGLRenderTarget | null = null;
  const scene = new Scene();
  const flatCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const finish = own(new ShaderMaterial({
    vertexShader: G.finishVertex, fragmentShader: G.finishFragment, depthTest: false, depthWrite: false,
    uniforms: {
      tScene: { value: null as Texture | null }, uRes: { value: new Vector2(1, 1) }, uScale: { value: new Vector2(1, 1) },
      uD0: { value: [0, 0, 0, 0] }, uD1: { value: [0, 0, 0, 0] }, uD2: { value: [0, 0, 0, 0] },
      uTime, uExposure: { value: 1.1 }, uVig: { value: 0.45 }, uGrain: { value: 0.024 }, uBloom: { value: 0.75 },
      uFocus: { value: 0.5 }, uBand: { value: 0.15 }, uBlur: { value: 0 }, uCross: { value: 0 }, uAspect: { value: 1 }, uNavy: { value: navyD },
    },
  }));
  const screen = new Mesh(own(new PlaneGeometry(2, 2)), finish);
  screen.frustumCulled = false;
  scene.add(screen);

  // =====================================================================================
  // the camera: room poses (world) and keyframes inside each world (globe space, × side)
  // =====================================================================================
  interface Pose { p: Vector3; t: Vector3; fov: number; shift: number; rise: number }
  const pose = (): Pose => ({ p: new Vector3(), t: new Vector3(), fov: 34, shift: 0, rise: 0 });
  const lerpPose = (o: Pose, a: Pose, b: Pose, f: number) => {
    o.p.lerpVectors(a.p, b.p, f); o.t.lerpVectors(a.t, b.t, f);
    o.fov = mix(a.fov, b.fov, f); o.shift = mix(a.shift, b.shift, f); o.rise = mix(a.rise, b.rise, f);
    return o;
  };
  const W3 = (out: Vector3, x: number, y: number, z: number) => out.set(x * side, y, z);
  const cr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  const sampleK = (o: Pose, k: number, f: number) => {
    const list = WK[k];
    let i = 0;
    while (i < list.length - 2 && f >= list[i + 1][0]) i++;
    const a = list[Math.max(i - 1, 0)], b = list[i], c = list[i + 1], d = list[Math.min(i + 2, list.length - 1)];
    const t = clamp((f - b[0]) / (c[0] - b[0]));
    const v = [1, 2, 3, 4, 5, 6].map((j) => cr(a[j], b[j], c[j], d[j], t));
    const g = centre[k];
    o.p.set(v[0] * side, v[1], v[2]).add(g);
    o.t.set(v[3] * side, v[4], v[5]).add(g);
  };
  let tall = false, aspect = 1, width = 2, height = 2;
  const poseOf = (o: Pose, name: GlobesShot, f: number) => {
    o.fov = tall ? 50 : 34; o.shift = tall ? 0 : 0.15; o.rise = tall ? 0.14 : 0;
    if (name in WORLD) {
      const k = WORLD[name];
      sampleK(o, k, Math.max(f, 0.08));
      const inside = ramp(f, 0.2, 0.3) * (1 - ramp(f, 0.86, 0.94));
      o.fov = mix(o.fov, tall ? 64 : 50, inside);
      o.shift = tall ? 0 : mix(0.15, 0.12, inside);
      o.rise = tall ? mix(0.14, 0.22, inside) : 0;
      return o;
    }
    switch (name) {
      case 'hero': {
        const p = ease(ramp(f, 0.08, 1));
        W3(o.p, mix(tall ? -0.1 : 3.0, 3.4, p), mix(tall ? 6.4 : 2.9, 2.0, p), mix(tall ? 14.2 : 9.4, 4.4, p));
        W3(o.t, mix(tall ? -0.35 : -0.45, G_POS[0][0] - 0.2, p), mix(tall ? 1.5 : 1.05, 1.0, p), mix(-0.35, G_POS[0][2] - 0.1, p));
        if (tall) o.rise = mix(0.16, 0.2, p);
        break;
      }
      case 'unsure': {
        const p = ease(f);
        W3(o.p, mix(1.6, -2.0, p), mix(2.3, 2.1, p), mix(5.2, 4.2, p));
        W3(o.t, mix(0.4, -1.3, p), 1.0, mix(0.0, -1.0, p));
        o.shift = 0; o.rise = tall ? 0.1 : 0;
        if (tall) o.p.multiplyScalar(1.25);
        break;
      }
      default: {
        const p = ease(ramp(f, 0, 0.6));
        W3(o.p, mix(-2.2, tall ? -0.2 : 1.3, p), mix(2.4, tall ? 6.2 : 3.9, p), mix(4.6, tall ? 14.0 : 9.4, p));
        W3(o.t, mix(-1.2, tall ? -0.35 : 0.42, p), mix(1.0, tall ? 2.6 : 2.4, p), mix(-0.8, -0.3, p));
        o.shift = 0; o.rise = tall ? mix(0.1, 0, p) : 0;
      }
    }
    if (globes.poster === 'hero' && !tall) { o.shift = 0.1; o.fov = 27; }
    return o;
  };
  const goal = pose(), cur = pose(), A = pose();
  const tmp = new Vector3(), tmp2 = new Vector3(), up = new Vector3(0, 1, 0), dn = new Vector3(0, -1, 0), q = new Quaternion();
  const m4 = new Matrix4();

  // =====================================================================================
  // state
  // =====================================================================================
  let ready = false, first = true, drawn = 0, shownAt = -1, wakeAt = -1;
  const pointer = { x: 0, y: 0 };
  const at = { name: 'hero' as GlobesShot, f: 0, shots: ALL as readonly GlobesShot[], shot: 0 };
  const progressOf = (n: GlobesShot) => { const i = at.shots.indexOf(n), c = at.shots.indexOf(at.name); return i < 0 ? 0 : i < c ? 1 : i > c ? 0 : at.f; };
  const readAt = () => {
    if (globes.poster) { at.shots = ALL; at.name = globes.poster; at.f = STILL[globes.poster] ?? 0; at.shot = ALL.indexOf(at.name) + at.f; return; }
    at.shots = globes.shots.length ? globes.shots : ALL;
    at.shot = clamp(globes.shot, 0, at.shots.length - 0.001);
    const i = Math.floor(at.shot);
    at.name = at.shots[i]; at.f = at.shot - i;
    if (at.name === 'cta') { at.f = clamp(Math.max(globes.final, at.f)); at.shot = i + Math.min(at.f, 0.999); }
  };
  const fit = () => {
    if (!target) return;
    if (width > target.width || height > target.height) target.setSize(Math.max(width, target.width), Math.max(height, target.height));
    target.viewport.set(0, 0, width, height);
    finish.uniforms.uScale.value.set(width / target.width, height / target.height);
  };
  const offs = [new Vector3(), new Vector3(), new Vector3()];
  const cDir = new Vector3(), cPos = new Vector3(), cScale = new Vector3();
  const setCone = (i: number, apex: Vector3, aim: Vector3, radius: number, amt: number) => {
    cPos.copy(apex);
    cDir.subVectors(aim, apex);
    const len = cDir.length();
    q.setFromUnitVectors(dn, cDir.normalize());
    m4.compose(cPos, q, cScale.set(radius, len, radius));
    cones.setMatrixAt(i, m4);
    coneA.setX(i, amt);
  };
  const lens = [finish.uniforms.uD0.value, finish.uniforms.uD1.value, finish.uniforms.uD2.value] as number[][];

  return {
    host,
    scene,
    camera: flatCam,
    ready: () => ready,

    async prepare(renderer: WebGLRenderer) {
      renderer.initTexture(noise);
      const float = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
      const opts = {
        type: float ? HalfFloatType : UnsignedByteType, depthBuffer: true, stencilBuffer: false, samples: 4,
        minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true,
      } as const;
      target = own(new WebGLRenderTarget(Math.max(width, 2), Math.max(height, 2), opts));
      finish.uniforms.tScene.value = target.texture;
      fit();
      renderer.initRenderTarget(target);
      [hostMesh, visitor].forEach((o) => { o.visible = true; });
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      const compiling = renderer.compileAsync(world, camera);
      renderer.setRenderTarget(before);
      await compiling;
      const warm = new WebGLRenderTarget(1, 1, opts);
      const culled: Object3D[] = [];
      world.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
      renderer.setRenderTarget(warm);
      renderer.render(world, camera);
      renderer.setRenderTarget(before);
      warm.dispose();
      culled.forEach((o) => { o.frustumCulled = true; });
      ready = true;
    },

    update(t, deltaMs) {
      const dt = Math.min(deltaMs, 50) / 1000;
      const still = !!globes.poster;
      const now = still ? 7.4 : t;
      uTime.value = now;
      tall = globes.compact || aspect < 0.85;
      readAt();
      const { name, f } = at;

      const pk = 1 - Math.exp(-dt / 0.6);
      pointer.x += ((still ? 0 : globes.pointer.x) - pointer.x) * pk;
      pointer.y += ((still ? 0 : globes.pointer.y) - pointer.y) * pk;

      // the tremble (once the title is up) and the glint over each glass
      if (globes.wake && ready && wakeAt < 0 && drawn > 0 && !still) wakeAt = now + Math.max(0, 0.9 - (now - shownAt));
      const since = wakeAt < 0 ? -1 : now - wakeAt;
      const shake = since < 0 ? 0 : Math.exp(-since * 1.4) * clamp(since * 8);
      const final = progressOf('cta');
      const glow = ramp(final, 0.2, 0.75);
      for (let k = 0; k < 3; k++) {
        offs[k].set(Math.sin(now * 31 + k * 2) * 0.012 * shake, Math.abs(Math.sin(now * 19 + k)) * 0.006 * shake, Math.cos(now * 27 + k) * 0.008 * shake);
        groups[k].position.copy(centre[k]).add(offs[k]);
        groups[k].rotation.z = Math.sin(now * 23 + k) * 0.03 * shake;
        groups[k].updateMatrixWorld();
      }

      // the camera
      poseOf(goal, name, name === 'hero' && !still ? Math.max(globes.push, f) : f);
      const i = at.shots.indexOf(name);
      const blend = name in WORLD ? 0.08 : name === 'unsure' ? 0.28 : name === 'cta' ? 0.2 : 0;
      if (i > 0 && f < blend) lerpPose(goal, poseOf(A, at.shots[i - 1], 1), goal, ease(f / blend));
      const ck = first || still ? 1 : 1 - Math.exp(-dt / 0.22);
      first = false;
      lerpPose(cur, cur, goal, ck);
      camera.position.copy(cur.p);
      tmp.copy(cur.t).sub(cur.p);
      const dist0 = tmp.length();
      tmp.applyAxisAngle(up, -pointer.x * 0.03).add(cur.p);
      tmp.y += pointer.y * 0.02 * dist0 * 0.1;
      camera.lookAt(tmp);
      camera.fov = cur.fov;
      camera.aspect = aspect;
      // how close is each glass? (shell fade, the sky inside, the near plane, the crossing, the lens)
      let nearest = 99, cross = 0, inside = 0;
      const d = centre.map((c, k) => { const v = camera.position.distanceTo(tmp2.copy(c).add(offs[k])); nearest = Math.min(nearest, v); return v; });
      d.forEach((v) => {
        cross = Math.max(cross, Math.exp(-Math.pow((v - 1) / 0.07, 2)));
        inside = Math.max(inside, 1 - ramp(v, 0.93, 1.0));
      });
      camera.near = nearest < 1.08 ? 0.0025 : clamp((nearest - 1) * 0.25, 0.0025, 0.08);
      camera.far = 60;
      camera.setViewOffset(width, height, -cur.shift * side * width, cur.rise * height, width, height);
      camera.updateMatrixWorld();

      // shells, domes, lenses
      const fu = finish.uniforms;
      for (let k = 0; k < 3; k++) {
        tmp2.copy(centre[k]).add(offs[k]);
        dummy.position.copy(tmp2); dummy.rotation.set(0, 0, groups[k].rotation.z); dummy.scale.setScalar(1); dummy.updateMatrix();
        shells.setMatrixAt(k, dummy.matrix); domes.setMatrixAt(k, dummy.matrix);
        const g = since < 0 ? -2 : clamp((since - 0.15 - k * 0.22) / 1.3);
        const idle = ((now * 0.1 + k * 0.33) % 1) * 3.4 - 1.2;
        glassA.setXY(k, ramp(d[k], 1.03, 1.4), since >= 0 && g < 1 ? mix(-1.3, 1.3, g) : idle);
        domeA.setXYZ(k, k, 1 - ramp(d[k], 0.93, 1.0), glow + (k === 2 ? 0.15 * ramp(progressOf('business'), 0.3, 0.7) : 0));
        // the ball lens: the picture bends inside the globe's disc on screen (only from outside)
        const s = 0.13 * ramp(d[k], 1.25, 1.9);
        if (s > 0.001) {
          tmp.copy(tmp2).project(camera);
          const r = 1 / (d[k] * Math.tan((camera.fov * Math.PI) / 360));
          lens[k][0] = tmp.x * 0.5 + 0.5; lens[k][1] = tmp.y * 0.5 + 0.5; lens[k][2] = r * 0.5 * 1.04; lens[k][3] = tmp.z < 1 ? s : 0;
        } else lens[k][3] = 0;
      }
      shells.instanceMatrix.needsUpdate = true; domes.instanceMatrix.needsUpdate = true;
      glassA.needsUpdate = true; domeA.needsUpdate = true;
      fu.uCross.value = still ? 0 : cross;
      fu.uAspect.value = aspect;
      fu.uBlur.value = inside * 2.2;
      tmp.copy(cur.t).project(camera);
      fu.uFocus.value = clamp(tmp.y * 0.5 + 0.5, 0.2, 0.8);
      fu.uBand.value = 0.14;

      // the room: spotlights follow the pointer, their pools on the velvet
      const vu = velvetMat.uniforms;
      for (let k = 0; k < 3; k++) {
        const aim = tmp2.set(centre[k].x + pointer.x * 0.7, 0, centre[k].z - pointer.y * 0.5);
        (vu[`uP${k}`].value as Vector3).copy(aim);
        setCone(k, tmp.set(centre[k].x + SPOT[0] * side, SPOT[1] + CY, centre[k].z + SPOT[2]), aim, 1.35, 0.32 * (1 - inside));
      }
      keyDir.set(SPOT[0] * side - pointer.x * 0.5, SPOT[1], SPOT[2] + pointer.y * 0.4).normalize();
      vu.uGlow.value = glow;

      // world 0: windows warm as the town is entered
      const tF = progressOf('tourist');
      houseMat.uniforms.uLit.value = 0.38 + 0.3 * ramp(tF, 0.25, 0.6);
      // world 1: the visitor walks up the path, the door opens, the two meet
      const fF = progressOf('family');
      const walk = ramp(fF, 0.3, 0.76);
      const vz = mix(0.66, HZ + 0.175, walk);
      const vx = Math.sin(vz * 9) * 0.012 * (1 - walk) + 0.036 * ramp(walk, 0.7, 1);
      visitor.position.set(vx, h1(vx, vz) + Math.abs(Math.sin(walk * 40)) * 0.002 * (1 - ramp(walk, 0.95, 1)), vz);
      const open = ramp(fF, 0.48, 0.62);
      (famMat.uniforms.uEmit.value as number[])[1] = open;
      hostMesh.visible = open > 0.15;
      // world 2: the spotlights switch on one after another, the confetti rises
      const bF = progressOf('business');
      const spots = 4 * ramp(bF, 0.34, 0.7);
      (hallMat.uniforms.uEmit.value as number[])[2] = 0.35 + 0.65 * ramp(bF, 0.3, 0.45);
      LHALL.uSunCol.value.copy(warmWhite).multiplyScalar(0.18 + 0.32 * (spots / 4));
      STAGE_SPOTS.forEach(([a, tg], s) => {
        const amt = clamp(spots - s);
        tmp.set(a[0], a[1], a[2]); groups[2].localToWorld(tmp);
        tmp2.set(tg[0], tg[1], tg[2]); groups[2].localToWorld(tmp2);
        setCone(3 + s, tmp, tmp2, 0.07, amt * 0.9);
      });
      cones.instanceMatrix.needsUpdate = true; coneA.needsUpdate = true;

      // glows: lanterns per lit name, the door's spill, the porch, the stage pools
      const lit = still ? [9, 8, 7] : globes.lit;
      glowList.forEach((g, gi) => {
        tmp.copy(g.local); groups[g.k].localToWorld(tmp);
        glowPos.setXYZ(gi, tmp.x, tmp.y, tmp.z);
      });
      lanterns.forEach((ids, k) => ids.forEach((gi, n) => glowGl.setY(gi, ramp((still ? 99 : lit[k]) - n, 0, 1) + glow * 0.4)));
      glowGl.setY(doorSpill, open); glowGl.setY(porch, 0.4 + 0.6 * open);
      stagePools.forEach((gi, s) => glowGl.setY(gi, clamp(spots - s)));
      glowPos.needsUpdate = true; glowGl.needsUpdate = true;

      // particles: the swirl's energy per globe
      const pu = partMat.uniforms;
      (pu.uC0.value as Vector3).copy(centre[0]).add(offs[0]); (pu.uC1.value as Vector3).copy(centre[1]).add(offs[1]); (pu.uC2.value as Vector3).copy(centre[2]).add(offs[2]);
      (pu.uE.value as Vector3).set(0.12 + shake * 0.9 + glow * 0.5, 0.15 + shake * 0.9 + glow * 0.5, Math.max(ramp(spots, 2.5, 4), shake * 0.6, glow));

      fu.uExposure.value = mix(1.1, 1.18, glow);
      fu.uRes.value.set(width, height);
    },

    prerender(renderer: WebGLRenderer) {
      if (!target) return;
      if (drawn === 0) shownAt = uTime.value;
      drawn++;
      renderer.setRenderTarget(target);
      renderer.render(world, camera);
      renderer.setRenderTarget(null);
    },

    resize(w, h) {
      width = Math.max(w, 2); height = Math.max(h, 2); aspect = width / height;
      fit();
    },

    dispose() {
      keep.forEach((x) => x.dispose());
    },
  };
}
