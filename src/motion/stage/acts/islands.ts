/**
 * Act "islands" — «الإقامة والاستثمار», «جزر الحياة الجديدة» / "Islands of a New Life"
 * (docs/residence-investment-creative-treatment.md).
 * A dusk sky with three floating islands like architects' scale models, built in code: a neighbourhood (immigration &
 * permanent residence — trees grow, windows light up one by one, a family stands in a lit doorway), a city block (investor &
 * entrepreneur — buildings rise floor by floor, lines of light join the offices) and a Mediterranean coast (residency &
 * citizenship by investment — a villa above a glittering sea; bridges of light reach out to the DOM destination names).
 * A key of light opens the page (it turns, the clouds part) and settles beside the call at the end, when the islands have
 * drifted together.
 *
 * ONE host for the whole page (`.isles__stage`, CSS sticky). The scenes write bridge.isles; this act only draws.
 * Solid 3D: the world goes into the act's own render target (depth, 4× MSAA, half float, mipmaps) in `prerender`; the act's
 * `scene` is ONE finish pass (tilt-shift and bloom from the target's mips, ACES, vignette, grain).
 * Our own light model in every shader (shaders/islands.glsl.ts): low warm sun, the Visa-blue rim, hemisphere, haze. No
 * textures downloaded (one noise texture made in code), no environment map, no shadow maps.
 * BUDGET ≤ 60 draw calls (≈ 25 in view); every program, texture and buffer reaches the GPU in `prepare`.
 * RTL: the archipelago mirrors (island positions, island groups scale.x = side, the orbit, the sun): the same picture, read
 * the other way. Nothing in the world carries writing.
 */
import {
  AdditiveBlending, BackSide, BoxGeometry, BufferGeometry, Color, CylinderGeometry, DataTexture, ExtrudeGeometry,
  Float32BufferAttribute, Group, HalfFloatType, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, LinearFilter,
  LinearMipmapLinearFilter, Matrix4, Mesh, Object3D, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Points,
  Quaternion, RepeatWrapping, RGBAFormat, Scene, Shape, ShaderMaterial, SphereGeometry, TorusGeometry, UnsignedByteType,
  Vector2, Vector3, WebGLRenderTarget, type Texture, type WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Act } from '../stage';
import { isles, type IslesShot } from '../bridge';
import * as G from '../shaders/islands.glsl';
import { token } from './util';

const clamp = (v: number, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const ramp = (v: number, a: number, b: number) => smooth(clamp((v - a) / (b - a)));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const backOut = (t: number) => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
type V3 = [number, number, number];

const ALL: IslesShot[] = ['hero', 'home', 'invest', 'coast', 'bridges', 'unsure', 'cta'];
/** stills (css tier): the progress at which each section is rendered */
const STILL: Record<string, number> = { hero: 0, home: 0.9, invest: 0.84, coast: 0.62, bridges: 0.95, cta: 0.96 };
/** where the islands float: spread along the journey, then drawn together for the call (wide · portrait) */
const LAYOUT: Record<'wide' | 'tall', { spread: V3[]; cluster: V3[] }> = {
  wide: { spread: [[-24, 0, 4], [0, 3, -10], [24, -1.5, 2]], cluster: [[-14.2, 0, 2], [0, 2, -6], [14.8, -1, 2]] },
  tall: { spread: [[-4, 23, 0], [4, 0, -4], [-3, -23, 2]], cluster: [[-3, 12.5, 0], [3.5, 0, -2.5], [-2.5, -12.5, 1]] },
};
const RADIUS = [7, 6.5, 8];
const DEPTH = [6.5, 6, 7.5];
const PART0 = 0.06;              // the clouds' first gap (the hero still shows the same)
const FLOOR_H = 0.34;
const SEA_Y = -0.25;
const VEIL_D = 10;               // the cloud veil, in front of everything but the key
const KEY_D = 6.5;

export function createIslandsAct(host: HTMLElement): Act {
  const keep: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(x: T) => { keep.push(x); return x; };
  const side = isles.side;

  // ---------- colours (tokens → linear light) ----------
  const lin = (c: Color) => c.clone().convertSRGBToLinear();
  const navyD = token('--color-bg', host);
  const navy = lin(navyD);
  const brand = lin(token('--color-brand', host));
  const accent = lin(token('--color-accent', host));
  const ink = lin(token('--color-ink', host));
  const jade = lin(token('--color-emblem-residence', host));
  const amber = lin(token('--color-emblem-work', host));
  const rose = lin(token('--color-emblem-services', host));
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

  // ---------- the light (shared uniform objects) ----------
  const LU = {
    uSunDir: { value: new Vector3(-0.8 * side, 0.3, -0.12).normalize() },
    uSunCol: { value: L(L(amber, rose, 0.12), ink, 0.36, 2.4) },
    uRimDir: { value: new Vector3(0.7 * side, 0.35, -0.62).normalize() },
    uRimCol: { value: C(accent, 0.9) },
    uSkyCol: { value: C(accent, 0.14).add(C(navy, 0.9)) },
    uGroundCol: { value: C(amber, 0.1).add(C(rose, 0.05)).add(C(navy, 0.6)) },
    uHazeCol: { value: L(L(navy, amber, 0.28), rose, 0.14, 1.3) },
    uHaze: { value: 0.0055 },
  };
  const uTime = { value: 0 };
  const tNoise = { value: noise };
  const shader = (vertexShader: string, fragmentShader: string, uniforms: Record<string, { value: unknown }>, extra: Partial<ShaderMaterial> = {}) =>
    own(Object.assign(new ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...LU, uTime, ...uniforms } }), extra));

  // ---------- the world ----------
  const world = new Scene();
  const camera = new PerspectiveCamera(38, 1, 0.1, 3000);
  const groups = [0, 1, 2].map(() => { const g = new Group(); g.scale.x = side; world.add(g); return g; });
  const dummy = new Object3D();

  // ======================================================================================================
  // island bodies: a domed lawn cap with an irregular rim, a faceted rock underside that tapers to a point
  // ======================================================================================================
  const rimOf = (R: number, s: number) => (a: number) => R * (1 + 0.065 * Math.sin(3 * a + s) + 0.045 * Math.sin(5 * a + s * 2.3) + 0.025 * Math.sin(9 * a + s * 4.1));
  const islandMat = shader(G.islandVertex, G.islandFragment, { tNoise });
  const buildIsland = (k: number, height: (x: number, z: number, t: number) => number, lawnCol: (x: number, z: number, y: number, t: number) => Color) => {
    const R = RADIUS[k], D = DEPTH[k], rim = rimOf(R, k * 2.1 + 0.7);
    const SEG = 72, RINGS = 22, ROCK = 8;
    const pos: number[] = [], col: number[] = [], flat: number[] = [], idx: number[] = [];
    const add = (x: number, y: number, z: number, c: Color, f: number) => { pos.push(x, y, z); col.push(c.r, c.g, c.b); flat.push(f); return pos.length / 3 - 1; };
    const y0 = height(0, 0, 0);
    const centre = add(0, y0, 0, lawnCol(0, 0, y0, 0), 0);
    const rings: number[][] = [];
    for (let j = 1; j <= RINGS; j++) {
      const t = j / RINGS, ring: number[] = [];
      for (let i = 0; i < SEG; i++) {
        const a = (i / SEG) * Math.PI * 2, r = rim(a) * t;
        const x = Math.cos(a) * r, z = Math.sin(a) * r, y = height(x, z, t);
        ring.push(add(x, y, z, lawnCol(x, z, y, t), 0));
      }
      rings.push(ring);
    }
    for (let i = 0; i < SEG; i++) idx.push(centre, rings[0][(i + 1) % SEG], rings[0][i]);
    for (let j = 1; j < RINGS; j++) for (let i = 0; i < SEG; i++) {
      const I = rings[j - 1], O = rings[j], n = (i + 1) % SEG;
      idx.push(I[i], O[n], O[i], I[i], I[n], O[n]);
    }
    // the rock: from the rim down (the first band is the thin soil edge of the model)
    const soil = L(amber, navy, 0.6, 0.22), stoneA = L(C(ink, 0.1), amber, 0.1, 0.55), stoneB = L(stoneA, brand, 0.4);
    const rock: number[][] = [];
    for (let kk = 0; kk <= ROCK; kk++) {
      const ring: number[] = [];
      for (let i = 0; i < SEG; i++) {
        const a = (i / SEG) * Math.PI * 2, rr = rim(a);
        const top = pos[rings[RINGS - 1][i] * 3 + 1];
        const jag = kk === 0 ? 0 : (rnd(i * 3.7 + kk * 11.3 + k * 5) - 0.5) * 0.18 + 0.06 * Math.sin(a * 7 + kk);
        const shrink = kk === 0 ? 1 : kk === 1 ? 0.985 : (1 - Math.pow((kk - 1) / (ROCK - 1), 1.15) * 0.9) * (1 + jag);
        const y = kk === 0 ? top : kk === 1 ? top - 0.38 : top - 0.38 - D * Math.pow((kk - 1) / (ROCK - 1), 0.9) * (1 + jag * 0.6);
        const c = kk <= 1 ? soil : (kk % 2 ? stoneA : stoneB).clone().multiplyScalar(0.85 + 0.3 * rnd(i + kk * 7));
        ring.push(add(Math.cos(a) * rr * shrink, y, Math.sin(a) * rr * shrink, c, kk === 0 ? 0 : 1));
      }
      rock.push(ring);
    }
    for (let kk = 0; kk < ROCK; kk++) for (let i = 0; i < SEG; i++) {
      const U = rock[kk], Lr = rock[kk + 1], n = (i + 1) % SEG;
      idx.push(U[i], U[n], Lr[i], U[n], Lr[n], Lr[i]);
    }
    const tip = add(0.3, pos[rock[ROCK][0] * 3 + 1] - D * 0.35, -0.2, stoneB, 1);
    for (let i = 0; i < SEG; i++) idx.push(rock[ROCK][i], rock[ROCK][(i + 1) % SEG], tip);
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('aCol', new Float32BufferAttribute(col, 3));
    g.setAttribute('aFlat', new Float32BufferAttribute(flat, 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    groups[k].add(new Mesh(own(g), islandMat));
    return rim;
  };

  // ---------- solids: plain colour per vertex + an emission group, merged per island ----------
  const solidMat = shader(G.solidVertex, G.solidFragment, {
    uEmit: { value: [0, 0, 0.7, 0] },
    uE1: { value: L(amber, warmWhite, 0.4, 3.2) }, uE2: { value: L(amber, warmWhite, 0.5, 2.4) },
    uE3: { value: L(L(jade, accent, 0.5), ink, 0.2, 1.5) }, uE4: { value: C(warmWhite, 3.2) },
  });
  const solidEmit = solidMat.uniforms.uEmit.value as number[];
  type Part = { g: BufferGeometry; c: Color; gloss?: number; emit?: number };
  const solid = (parts: Part[], parent: Object3D) => {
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
    const m = new Mesh(merged, solidMat);
    parent.add(m);
    return m;
  };
  const B = (w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) => {
    const g = new BoxGeometry(w, h, d);
    if (ry) g.rotateY(ry);
    return g.translate(x, y, z);
  };
  /** a flat ribbon over the ground along a polyline (paths, roads) */
  const ribbon = (pts: [number, number][], w: number, yAt: (x: number, z: number) => number) => {
    const p: number[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
      const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * w / 2, nz = (dx / l) * w / 2;
      const a = [x0 - nx, yAt(x0 - nx, z0 - nz), z0 - nz], b = [x0 + nx, yAt(x0 + nx, z0 + nz), z0 + nz];
      const c = [x1 - nx, yAt(x1 - nx, z1 - nz), z1 - nz], d = [x1 + nx, yAt(x1 + nx, z1 + nz), z1 + nz];
      p.push(...a, ...c, ...b, ...b, ...c, ...d);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(p, 3));
    return g;
  };
  /** a smooth path through control points (Catmull-Rom, sampled) */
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

  // ---------- trees: one instanced mesh per island (trunk + crown) ----------
  const treeGeo = (() => {
    const trunk = new CylinderGeometry(0.045, 0.07, 0.5, 6).translate(0, 0.25, 0).toNonIndexed();
    const crown = new IcosahedronGeometry(0.42, 1).translate(0, 0.78, 0);
    [trunk, crown].forEach((g, i) => { g.deleteAttribute('uv'); g.deleteAttribute('normal'); g.setAttribute('aPart', new Float32BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(i), 1)); });
    const m = own(mergeGeometries([trunk, crown], false)!);
    trunk.dispose(); crown.dispose();
    return m;
  })();
  const treeMats: ShaderMaterial[] = [];
  type Tree = { x: number; z: number; y: number; th: number; kind: number; s: number };
  const trees = (list: Tree[], parent: Object3D) => {
    const mat = shader(G.treeVertex, G.treeFragment, {
      uGrow: { value: 0 },
      uLeaf: { value: L(jade, navy, 0.2, 0.3) }, uLeafB: { value: L(jade, amber, 0.32, 0.32) },
      uOlive: { value: L(jade, ink, 0.45, 0.22) }, uBark: { value: L(amber, navy, 0.6, 0.16) },
    });
    treeMats.push(mat);
    const geo = treeGeo.clone();
    const data = new Float32Array(list.length * 4);
    const mesh = new InstancedMesh(own(geo), mat, list.length);
    list.forEach((t, i) => {
      dummy.position.set(t.x, t.y - 0.02, t.z);
      dummy.rotation.set(0, rnd(i * 4.1) * 6.28, 0);
      if (t.kind === 1) dummy.scale.set(t.s * 0.5, t.s * 1.9, t.s * 0.5);
      else if (t.kind === 2) dummy.scale.set(t.s * 1.15, t.s * 0.8, t.s * 1.15);
      else dummy.scale.setScalar(t.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      data.set([t.th, t.kind, rnd(i * 7.7), rnd(i * 2.3)], i * 4);
    });
    geo.setAttribute('aTree', new InstancedBufferAttribute(data, 4));
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mat;
  };
  /** scatter trees on an island, away from the given obstacles */
  const scatter = (n: number, rMax: number, avoid: { x: number; z: number; r: number }[], yAt: (x: number, z: number) => number, kindOf: (i: number, x: number, z: number) => number, seed: number) => {
    const out: Tree[] = [];
    for (let i = 0, tries = 0; out.length < n && tries < n * 40; tries++, i++) {
      const a = rnd(seed + i * 1.9) * Math.PI * 2, r = Math.sqrt(rnd(seed + i * 3.3)) * rMax;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (avoid.some((o) => Math.hypot(o.x - x, o.z - z) < o.r)) continue;
      if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 0.62)) continue;
      out.push({ x, z, y: yAt(x, z), th: 0, kind: kindOf(i, x, z), s: 0.75 + 0.5 * rnd(seed + i * 5.1) });
    }
    return out;
  };

  // ======================================================================================================
  // 1 · the neighbourhood (immigration & permanent residence)
  // ======================================================================================================
  const H0 = (x: number, z: number) => { const t = Math.hypot(x, z) / RADIUS[0]; return 0.38 * (1 - t * t) + 0.05 * Math.sin(x * 0.9 + 1) * Math.cos(z * 0.7); };
  const HOUSES: [number, number, number, number][] = [   // x, z, turn, size — the first is the family's house
    [1.9, 2.9, 0.32, 1.45], [-2.3, 3.2, -0.3, 1.2], [-3.7, 0.5, 0.95, 1.15], [3.1, 0.2, -0.95, 1.25], [-1.6, -1.7, 0.4, 1.3],
    [3.3, -2.8, -0.6, 1.1], [-4.4, -2.4, 1.2, 1.0], [0.4, -4.3, 0.1, 1.2], [-2.3, -4.6, 0.55, 1.0], [4.5, 2.7, -0.4, 1.0], [-4.6, 3.2, 0.6, 0.95],
  ];
  const grass = L(jade, amber, 0.3, 0.22);
  const lawn0 = grass;
  buildIsland(0, (x, z) => H0(x, z), (x, z, _y, t) => {
    const c = lawn0.clone().multiplyScalar(0.9 + 0.2 * rnd(x * 13 + z * 7));
    let ao = 1;
    for (const [hx, hz, , s] of HOUSES) ao = Math.min(ao, 0.55 + 0.45 * clamp((Math.hypot(hx - x, hz - z) - 0.35 * s) / (0.9 * s)));
    return c.multiplyScalar(ao * (1 - 0.18 * Math.pow(t, 6)));
  });
  // houses: body + gabled roof
  const houseGeo = (() => {
    const body = new BoxGeometry(1, 0.8, 1).translate(0, 0.4, 0).toNonIndexed();
    const tri = new Shape();
    tri.moveTo(-0.6, 0); tri.lineTo(0.6, 0); tri.lineTo(0, 0.48); tri.lineTo(-0.6, 0);
    const roof = new ExtrudeGeometry(tri, { depth: 1.16, bevelEnabled: false });
    roof.rotateY(Math.PI / 2).translate(-0.58, 0.8, 0);
    const parts = [body, roof].map((g, i) => {
      const src = g.index ? g.toNonIndexed() : g;
      const out = new BufferGeometry();
      out.setAttribute('position', src.getAttribute('position').clone());
      out.setAttribute('normal', src.getAttribute('normal').clone());
      out.setAttribute('aPart', new Float32BufferAttribute(new Float32Array(src.getAttribute('position').count).fill(i), 1));
      return out;
    });
    body.dispose(); roof.dispose();
    const m = own(mergeGeometries(parts, false)!);
    parts.forEach((p) => p.dispose());
    return m;
  })();
  const houseMat = shader(G.houseVertex, G.houseFragment, {
    uLit: { value: 0 }, uDoor: { value: 0 },
    uWall: { value: L(ink, amber, 0.14, 0.62) }, uRoofA: { value: L(rose, amber, 0.35, 0.3) }, uRoofB: { value: L(brand, ink, 0.18, 1.2) },
    uWin: { value: L(amber, warmWhite, 0.15, 1.1) }, uGlass: { value: C(navy, 0.8) }, uWood: { value: L(amber, navy, 0.7, 0.2) },
  });
  const houses = new InstancedMesh(houseGeo, houseMat, HOUSES.length);
  const houseData = new Float32Array(HOUSES.length * 4);
  const houseM: Matrix4[] = [];
  HOUSES.forEach(([x, z, turn, s], i) => {
    dummy.position.set(x, H0(x, z) - 0.03, z);
    dummy.rotation.set(0, turn, 0);
    dummy.scale.set(s * (i === 0 ? 1.15 : 0.95 + 0.25 * rnd(i)), s, s * (0.85 + 0.2 * rnd(i * 3)));
    dummy.updateMatrix();
    houses.setMatrixAt(i, dummy.matrix);
    houseM.push(dummy.matrix.clone());
    const th = i === 0 ? 0.42 : 0.03 + 0.62 * rnd(i * 9.1 + 2);
    houseData.set([th, rnd(i * 5.5), rnd(i * 1.3) > 0.45 ? 1 : 0, i === 0 ? -1 : 1 + rnd(i * 2.2)], i * 4);
  });
  houseGeo.setAttribute('aHouse', new InstancedBufferAttribute(houseData, 4));
  houses.frustumCulled = false;
  groups[0].add(houses);
  // the path, the family's doorway step and the family (silhouettes, no faces)
  const fam = houseM[0];
  const toIsland = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(fam);
  const doorL = toIsland(0, 0.18, 0.5);                     // the family's door, island space
  const stepL = toIsland(0, 0, 0.95);
  const mainPath = spline([[0.6, 6.5], [0.2, 4.6], [-0.4, 2.0], [0.4, -0.3], [0.9, -2.2], [-0.2, -3.2], [-1.4, -3.4]], 8);
  const branch = spline([[0.0, 3.7], [0.9, 3.85], [stepL.x, stepL.z]], 6);
  const pathStone = L(ink, amber, 0.3, 0.42);
  const person = (h: number, w: number) => {
    const s = new Shape();
    const sh = 0.76 * h, hw = w / 2;
    s.moveTo(-hw * 0.72, 0); s.lineTo(hw * 0.72, 0); s.lineTo(hw * 0.86, sh * 0.55); s.quadraticCurveTo(hw * 1.02, sh, hw * 0.55, sh);
    s.lineTo(-hw * 0.55, sh); s.quadraticCurveTo(-hw * 1.02, sh, -hw * 0.86, sh * 0.55); s.lineTo(-hw * 0.72, 0);
    const head = new Shape();
    head.absarc(0, sh + 0.13 * h, 0.105 * h, 0, Math.PI * 2, false);
    return [s, head].map((x) => new ExtrudeGeometry(x, { depth: 0.035, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -0.0175));
  };
  const silhouette = C(navy, 0.12);
  const people: Part[] = [];
  [[-0.13, 0.64, 0.31, 0.125], [0.12, 0.63, 0.29, 0.12], [-0.005, 0.72, 0.19, 0.085]].forEach(([x, z, h, w]) => {
    person(h, w).forEach((g) => { g.applyMatrix4(new Matrix4().makeTranslation(x, 0.01, z)).applyMatrix4(fam); people.push({ g, c: silhouette, gloss: 0 }); });
  });
  solid([
    { g: ribbon(mainPath, 0.5, (x, z) => H0(x, z) + 0.025), c: pathStone, gloss: 0.15 },
    { g: ribbon(branch, 0.34, (x, z) => H0(x, z) + 0.026), c: pathStone, gloss: 0.15 },
    { g: B(0.42, 0.04, 0.3, 0, 0.02, 0.62).applyMatrix4(fam), c: pathStone.clone().multiplyScalar(1.15), gloss: 0.2 },
    ...people,
  ], groups[0]);
  const homeTrees = scatter(30, 6.1, [...HOUSES.map(([x, z, , s]) => ({ x, z, r: 0.95 * s })), ...mainPath.filter((_, i) => i % 2 === 0).map(([x, z]) => ({ x, z, r: 0.55 })), { x: stepL.x, z: stepL.z, r: 0.8 }],
    (x, z) => H0(x, z), (i) => (rnd(i * 6.6) > 0.82 ? 1 : 0), 3);
  homeTrees.sort((a, b) => Math.hypot(a.x - 1.9, a.z - 2.9) - Math.hypot(b.x - 1.9, b.z - 2.9)).forEach((t, i, a) => { t.th = (i / a.length) * 0.76; });
  const treeHome = trees(homeTrees, groups[0]);

  // ======================================================================================================
  // 2 · the city block (investor & entrepreneur)
  // ======================================================================================================
  const H1 = (x: number, z: number) => { const t = Math.hypot(x, z) / RADIUS[1]; return 0.16 * (1 - t * t); };
  const lawn1 = C(grass, 0.9);
  buildIsland(1, (x, z) => H1(x, z), (x, z, _y, t) => lawn1.clone().multiplyScalar((0.9 + 0.2 * rnd(x * 11 + z * 5)) * (1 - 0.2 * Math.pow(t, 6))));
  const CELL = 2.25, cells: { x: number; z: number }[] = [];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    if ((i === 1 || i === 2) && (j === 1 || j === 2)) continue;   // the plaza
    cells.push({ x: (i - 1.5) * CELL, z: (j - 1.5) * CELL });
  }
  const bldGeo = own(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0));
  const bldData = new Float32Array(cells.length * 4);
  const buildMat = shader(G.buildVertex, G.buildFragment, {
    uRise: { value: 0 }, uFloorH: { value: FLOOR_H },
    uStone: { value: L(ink, amber, 0.12, 0.5) }, uGlassB: { value: L(brand, accent, 0.12, 1.4) },
    uOffice: { value: L(amber, warmWhite, 0.55, 0.85) }, uOfficeB: { value: L(ink, accent, 0.4, 0.9) }, uEdge: { value: C(accent, 1.4) },
  });
  const blds = new InstancedMesh(bldGeo, buildMat, cells.length);
  const bldInfo: { x: number; z: number; w: number; d: number; floors: number }[] = [];
  const bldOrder: number[] = [];
  cells.forEach((c, i) => {
    const corner = Math.abs(c.x) > CELL && Math.abs(c.z) > CELL;
    const floors = Math.round(corner ? 3 + rnd(i * 3.1) * 3 : 5 + rnd(i * 3.1) * 7);
    const w = 1.35 + 0.4 * rnd(i * 1.7), d = 1.35 + 0.4 * rnd(i * 2.9);
    dummy.position.set(c.x, H1(c.x, c.z) - 0.02, c.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(w, 1, d); dummy.updateMatrix();
    blds.setMatrixAt(i, dummy.matrix);
    bldData.set([floors, 0, rnd(i * 6.3) > 0.42 ? 0 : 1, rnd(i * 8.8)], i * 4);
    bldInfo.push({ x: c.x, z: c.z, w, d, floors });
    bldOrder.push(Math.hypot(c.x, c.z) * 0.6 + rnd(i * 4.4) * 1.4);   // the inner blocks rise first
  });
  [...bldInfo.keys()].sort((a, b) => bldOrder[a] - bldOrder[b]).forEach((bi, rank) => { bldData[bi * 4 + 1] = (rank / bldInfo.length) * 0.64; });
  bldGeo.setAttribute('aBld', new InstancedBufferAttribute(bldData, 4));
  blds.frustumCulled = false;
  groups[1].add(blds);
  // plaza, ring road, lamps
  const paving = L(ink, amber, 0.22, 0.36);
  const lamps: Part[] = [];
  for (const [x, z] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6], [0, -1.9], [0, 1.9], [-1.9, 0], [1.9, 0]]) {
    lamps.push({ g: B(0.04, 0.42, 0.04, x, H1(x, z) + 0.21, z), c: C(navy, 0.6) });
    lamps.push({ g: B(0.09, 0.06, 0.09, x, H1(x, z) + 0.44, z), c: C(navy, 0.4), emit: 4 });
  }
  solid([
    { g: B(2 * CELL - 0.55, 0.05, 2 * CELL - 0.55, 0, H1(0, 0) + 0.0, 0), c: paving, gloss: 0.25 },
    { g: new CylinderGeometry(0.62, 0.66, 0.1, 28).translate(0, H1(0, 0) + 0.05, 0), c: C(paving, 1.2), gloss: 0.3 },
    { g: new CylinderGeometry(0.5, 0.5, 0.02, 28).translate(0, H1(0, 0) + 0.105, 0), c: C(navy, 0.4), gloss: 0.9, emit: 3 },
    { g: new CylinderGeometry(5.6, 5.7, 0.1, 56).translate(0, H1(0, 0) - 0.07, 0), c: L(paving, navy, 0.3), gloss: 0.15 },
    ...lamps,
  ], groups[1]);
  const treeInvest = trees([[-1.15, -1.15], [1.15, -1.15], [-1.15, 1.15], [1.15, 1.15], [-4.4, 1.0], [4.4, -1.0], [1.2, 4.4], [-1.2, -4.4]].map(([x, z], i) => ({ x, z, y: H1(x, z), th: i * 0.08, kind: i < 4 ? 0 : 1, s: i < 4 ? 0.7 : 0.8 })), groups[1]);
  // the business network: arcs of light between the offices (island space)
  const RSEG = 40;
  const ribbonGeo = (n: number) => {
    const g = new BufferGeometry();
    const vc = (RSEG + 1) * 2;
    g.setAttribute('position', new Float32BufferAttribute(new Float32Array(vc * 3), 3));
    const s = new Float32Array(vc), sd = new Float32Array(vc), ix: number[] = [];
    for (let i = 0; i <= RSEG; i++) { s[i * 2] = s[i * 2 + 1] = i / RSEG; sd[i * 2] = -1; sd[i * 2 + 1] = 1; }
    for (let i = 0; i < RSEG; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute('aS', new Float32BufferAttribute(s, 1));
    g.setAttribute('aSide', new Float32BufferAttribute(sd, 1));
    g.setIndex(ix);
    const A = new InstancedBufferAttribute(new Float32Array(n * 3), 3), Bb = new InstancedBufferAttribute(new Float32Array(n * 3), 3), P = new InstancedBufferAttribute(new Float32Array(n * 4), 4);
    g.setAttribute('aA', A); g.setAttribute('aB', Bb); g.setAttribute('aP', P);
    return { g: own(g), A, B: Bb, P };
  };
  const ribbonMat = (core: Color, glow: Color, span: number, worldSpace: boolean) => shader(G.ribbonVertex, G.ribbonFragment, {
    uDraw: { value: 0 }, uSpan: { value: span }, uWorld: { value: worldSpace ? 1 : 0 }, uCore: { value: core }, uGlow: { value: glow },
    uAmt: { value: 1 }, uPulse: { value: 1 },
  }, { transparent: true, depthWrite: false, blending: AdditiveBlending });
  const facade = (b: (typeof bldInfo)[number], to: { x: number; z: number }, f: number) => {
    const dx = to.x - b.x, dz = to.z - b.z;
    const t = Math.min((b.w / 2) / Math.max(Math.abs(dx), 1e-3), (b.d / 2) / Math.max(Math.abs(dz), 1e-3));
    return [b.x + dx * t * 1.02, H1(b.x, b.z) + Math.max(f, 1.5) * FLOOR_H, b.z + dz * t * 1.02] as V3;
  };
  const pairs: [number, number][] = [];
  for (let i = 0; i < bldInfo.length; i++) for (let j = i + 1; j < bldInfo.length; j++) {
    const d = Math.hypot(bldInfo[i].x - bldInfo[j].x, bldInfo[i].z - bldInfo[j].z);
    if (d > 2.5 && d < 5.4 && rnd(i * 13 + j * 7) > 0.45) pairs.push([i, j]);
  }
  const net = ribbonGeo(pairs.length);
  pairs.forEach(([i, j], k) => {
    const a = bldInfo[i], b = bldInfo[j];
    const fl = Math.min(a.floors, b.floors) * (0.55 + 0.35 * rnd(k * 3.3));
    net.A.setXYZ(k, ...facade(a, b, fl)); net.B.setXYZ(k, ...facade(b, a, fl * (0.8 + 0.3 * rnd(k))));
    net.P.setXYZW(k, 0.5 + Math.hypot(a.x - b.x, a.z - b.z) * 0.22, (k / pairs.length) * 0.7, 0.05, rnd(k * 5.7));
  });
  const netMat = ribbonMat(L(accent, ink, 0.2, 3.0), C(accent, 1.6), 0.3, false);
  const network = new InstancedMesh(net.g, netMat, pairs.length);
  network.frustumCulled = false;
  network.renderOrder = 3;
  groups[1].add(network);

  // ======================================================================================================
  // 3 · the coast (residency & citizenship by investment)
  // ======================================================================================================
  const LAND = new Vector2(-0.45, -0.89).normalize();       // toward the land (back-left); the sea faces the camera and the sun
  const H2 = (x: number, z: number, t = Math.hypot(x, z) / RADIUS[2]) => {
    const u = x * LAND.x + z * LAND.y + 0.45 * Math.sin((x * LAND.y - z * LAND.x) * 0.7 + 0.8);   // a curved bay
    const hgt = mix(-0.8, 0.8, smooth(clamp((u + 3.2) / 4.4))) + 0.1 * (1 - t * t) + 0.06 * Math.sin(x * 1.3) * Math.cos(z * 1.1);
    return t >= 0.999 ? Math.max(hgt, SEA_Y) : hgt;
  };
  const dryGrass = L(jade, amber, 0.5, 0.2), sand = L(amber, ink, 0.45, 0.45), bed = L(sand, navy, 0.5, 0.6);
  const rim2 = buildIsland(2, (x, z, t) => H2(x, z, t), (x, z, y) => {
    if (y < SEA_Y - 0.05) return bed.clone();
    if (y < -0.02) return sand.clone().multiplyScalar(0.9 + 0.2 * rnd(x * 9 + z * 3));
    return dryGrass.clone().multiplyScalar(0.85 + 0.3 * rnd(x * 17 + z * 5));
  });
  // the sea: a fan with the island's own rim, at the waterline
  {
    const SEG = 72, p: number[] = [0, SEA_Y, 0], ix: number[] = [];
    for (let i = 0; i < SEG; i++) { const a = (i / SEG) * Math.PI * 2, r = rim2(a) * 0.995; p.push(Math.cos(a) * r, SEA_Y, Math.sin(a) * r); }
    for (let i = 0; i < SEG; i++) ix.push(0, 1 + ((i + 1) % SEG), 1 + i);
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(p, 3)); g.setIndex(ix);
    const seaMat = shader(G.seaVertex, G.seaFragment, {
      tNoise, uDeep: { value: L(brand, accent, 0.3, 1.0) }, uShallow: { value: L(jade, accent, 0.45, 0.3) },
      uHorizon: { value: L(amber, rose, 0.25, 0.75) }, uSkyHi: { value: L(brand, accent, 0.32, 1.3) },
    });
    groups[2].add(new Mesh(own(g), seaMat));
  }
  // the villa (local frame: front = +z), turned to face the sea
  const villaAt = new Vector2(LAND.x * 3.35 + LAND.y * 0.5, LAND.y * 3.35 - LAND.x * 0.5);
  const villaY = H2(villaAt.x, villaAt.y) - 0.05;
  const villaM = new Matrix4().compose(new Vector3(villaAt.x, villaY, villaAt.y), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(-LAND.x, -LAND.y)), new Vector3(1, 1, 1));
  const white = L(ink, amber, 0.06, 0.82), stoneW = L(ink, amber, 0.2, 0.55), glassV = C(navy, 0.5);
  const V = (g: BufferGeometry) => g.applyMatrix4(villaM);
  const villa: Part[] = [
    { g: V(B(4.2, 0.4, 3.2, 0, -0.05, 0.1)), c: stoneW, gloss: 0.15 },
    { g: V(B(2.7, 0.72, 1.6, -0.45, 0.51, -0.5)), c: white, gloss: 0.2 },
    { g: V(B(2.9, 0.06, 1.8, -0.45, 0.9, -0.5)), c: white, gloss: 0.2 },
    { g: V(B(1.6, 0.6, 1.15, 0.25, 1.23, -0.72)), c: white, gloss: 0.2 },
    { g: V(B(1.8, 0.06, 1.35, 0.25, 1.56, -0.72)), c: white, gloss: 0.2 },
    { g: V(B(2.3, 0.44, 0.03, -0.45, 0.5, 0.31)), c: glassV, gloss: 0.8, emit: 2 },
    { g: V(B(1.3, 0.36, 0.03, 0.25, 1.22, -0.14)), c: glassV, gloss: 0.8, emit: 2 },
    { g: V(B(0.03, 0.4, 1.0, 0.86, 0.5, -0.5)), c: glassV, gloss: 0.8, emit: 2 },
    { g: V(B(1.7, 0.05, 0.8, 0.95, 0.17, 1.0)), c: C(navy, 0.4), gloss: 0.9, emit: 3 },
    { g: V(B(1.86, 0.08, 0.96, 0.95, 0.13, 1.0)), c: stoneW, gloss: 0.15 },
  ];
  for (const [x, z] of [[-1.7, 0.6], [-1.7, 1.45], [-0.6, 0.6], [-0.6, 1.45]]) villa.push({ g: V(B(0.05, 0.62, 0.05, x, 0.46, z)), c: white });
  for (let i = 0; i < 6; i++) villa.push({ g: V(B(1.2, 0.04, 0.05, -1.15, 0.78, 0.55 + i * 0.18)), c: white });
  villa.push({ g: V(B(4.1, 0.16, 0.04, 0, 0.23, 1.68)), c: white });
  // the pier from the beach into the sea, toward the camera
  const beach = new Vector2(LAND.x * -1.95 - LAND.y * 1.4, LAND.y * -1.95 + LAND.x * 1.4);
  const out = new Vector2(-LAND.x, -LAND.y), PIER = 2.6;
  const pierAng = Math.atan2(out.x, out.y);
  const wood = L(amber, navy, 0.45, 0.32);
  const pier: Part[] = [{ g: B(0.36, 0.05, PIER, 0, 0, PIER / 2, 0).rotateY(pierAng).translate(beach.x, SEA_Y + 0.1, beach.y), c: wood, gloss: 0.15 }];
  for (let i = 1; i <= 4; i++) for (const sx of [-0.15, 0.15]) {
    const g = B(0.05, 0.3, 0.05, sx, 0, (i / 4) * PIER - 0.1).rotateY(pierAng).translate(beach.x, SEA_Y, beach.y);
    pier.push({ g, c: C(wood, 0.7) });
  }
  pier.push({ g: B(0.08, 0.08, 0.08, 0, 0, PIER).rotateY(pierAng).translate(beach.x, SEA_Y + 0.17, beach.y), c: C(navy, 0.4), emit: 4 });
  const pierEnd = new Vector3(beach.x + out.x * PIER, SEA_Y + 0.22, beach.y + out.y * PIER);
  solid([...villa, ...pier], groups[2]);
  const coastAvoid = [{ x: villaAt.x, z: villaAt.y, r: 2.6 }];
  const coastTrees = scatter(24, 7.2, coastAvoid, (x, z) => H2(x, z), (i) => (rnd(i * 4.4) > 0.45 ? 1 : 2), 11)
    .filter((t) => t.y > 0.18);
  coastTrees.forEach((t, i, a) => { t.th = (i / a.length) * 0.7; });
  const treeCoast = trees(coastTrees, groups[2]);
  // the bridges of light (world space: from the pier to each DOM name)
  const NB = 16;
  const br = ribbonGeo(NB);
  const bridgeMat = ribbonMat(C(warmWhite, 2.2), C(jade, 1.2), 1, true);
  bridgeMat.uniforms.uPulse.value = 0.6;
  const bridges = new InstancedMesh(br.g, bridgeMat, NB);
  bridges.frustumCulled = false;
  bridges.renderOrder = 3;
  bridges.count = 0;
  world.add(bridges);

  // ======================================================================================================
  // the key of light, its halo, the doorway's spill
  // ======================================================================================================
  const keyGeo = (() => {
    const parts = [
      new TorusGeometry(0.42, 0.075, 14, 56),
      new TorusGeometry(0.19, 0.035, 8, 4).rotateZ(Math.PI / 4),
      new CylinderGeometry(0.058, 0.058, 1.95, 16).rotateZ(Math.PI / 2).translate(0.42 + 0.97, 0, 0),
      new TorusGeometry(0.085, 0.03, 8, 24).rotateY(Math.PI / 2).translate(0.62, 0, 0),
      new TorusGeometry(0.085, 0.03, 8, 24).rotateY(Math.PI / 2).translate(0.74, 0, 0),
      new BoxGeometry(0.09, 0.34, 0.07).translate(2.05, -0.17, 0),
      new BoxGeometry(0.09, 0.24, 0.07).translate(2.21, -0.12, 0),
      new BoxGeometry(0.32, 0.07, 0.07).translate(2.13, -0.33, 0),
    ].map((g) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); if (n !== g) g.dispose(); return n; });
    const m = own(mergeGeometries(parts, false)!);
    parts.forEach((p) => p.dispose());
    return m.translate(-1.15, 0, 0);
  })();
  const keyMat = shader(G.keyVertex, G.keyFragment, {
    uCore: { value: L(jade, ink, 0.3, 1.6) }, uEdge: { value: L(warmWhite, amber, 0.2, 1.1) }, uGlow: { value: 1 }, uFlash: { value: 0 },
  });
  const key = new Mesh(keyGeo, keyMat);
  key.frustumCulled = false;
  world.add(key);
  const quad = own(new PlaneGeometry(2, 2));
  const halo = (col: Color, size: number) => {
    const m = shader(G.haloVertex, G.haloFragment, { uCol: { value: col }, uAmt: { value: 1 }, uRays: { value: 0 }, uSize: { value: size } },
      { transparent: true, depthWrite: false, blending: AdditiveBlending });
    const o = new Mesh(quad, m);
    o.frustumCulled = false;
    return o;
  };
  const keyHalo = halo(L(jade, warmWhite, 0.5, 1.1), 1.6);
  keyHalo.renderOrder = 8;
  world.add(keyHalo);
  const spill = halo(L(amber, warmWhite, 0.35, 1.3), 0.55);
  spill.renderOrder = 4;
  spill.position.copy(doorL).add(toIsland(0, 0.18, 0.7).sub(doorL).multiplyScalar(0.6));
  groups[0].add(spill);

  // ======================================================================================================
  // sky, clouds, the hero's veil, fireflies
  // ======================================================================================================
  const skyMat = shader(G.skyVertex, G.skyFragment, {
    uZenith: { value: C(navy, 0.8) }, uMid: { value: L(brand, accent, 0.32, 1.3) }, uHorizon: { value: L(amber, rose, 0.3, 0.8) },
    uGlowC: { value: C(amber, 1.0) }, uBelow: { value: L(L(navy, amber, 0.18), rose, 0.1, 1.0) }, uSunC: { value: C(warmWhite, 1) },
    uSunD: { value: LU.uSunDir.value.clone().setY(0.05).normalize() },
  }, { side: BackSide, depthWrite: false, depthTest: false });
  const sky = new Mesh(own(new SphereGeometry(1500, 48, 24)), skyMat);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  world.add(sky);

  const NC = 34;
  const cloudGeo = new PlaneGeometry(1, 1);
  const cloudData = new Float32Array(NC * 4);
  for (let i = 0; i < NC; i++) cloudData.set([0, rnd(i * 3.7) * 10, 1.6 + rnd(i * 2.1) * 0.8, 0.5 + 0.4 * rnd(i * 9.1)], i * 4);
  cloudGeo.setAttribute('aCl', new InstancedBufferAttribute(cloudData, 4));
  const cloudMat = shader(G.cloudVertex, G.cloudFragment, {
    tNoise, uLitC: { value: L(warmWhite, amber, 0.5, 0.85) }, uShadeC: { value: L(L(navy, rose, 0.13), accent, 0.12, 1.25) }, uAmt: { value: 1 },
  }, { transparent: true, depthWrite: false });
  const clouds = new InstancedMesh(own(cloudGeo), cloudMat, NC);
  clouds.frustumCulled = false;
  clouds.renderOrder = 1;
  world.add(clouds);
  let cloudLayout = '';
  const placeClouds = (tall: boolean) => {
    const lay = LAYOUT[tall ? 'tall' : 'wide'].spread;
    for (let i = 0; i < NC; i++) {
      let x: number, y: number, z: number, s: number;
      if (i < 24) {
        const c = lay[i % 3], a = rnd(i * 5.3) * 6.28, r = 2 + rnd(i * 7.1) * 7;
        x = c[0] + Math.cos(a) * r; z = c[2] + Math.sin(a) * r - 2; y = c[1] - 6.5 - rnd(i * 1.7) * 4; s = 8 + rnd(i * 3.3) * 6;
      } else {
        const a = ((i - 24) / (NC - 24)) * 2.4 - 1.2;
        x = Math.sin(a) * 90; z = -Math.cos(a) * 90 + 10; y = (tall ? -36 : -16) - rnd(i) * 6; s = 26 + rnd(i * 4.1) * 14;
      }
      dummy.position.set(x * side, y, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      clouds.setMatrixAt(i, dummy.matrix);
      cloudData[i * 4] = s;
    }
    clouds.instanceMatrix.needsUpdate = true;
    (cloudGeo.getAttribute('aCl') as InstancedBufferAttribute).needsUpdate = true;
  };

  const veilMat = shader(G.veilVertex, G.veilFragment, {
    tNoise, uPart: { value: PART0 }, uAspect: { value: 1 }, uSide: { value: side },
    uLitC: { value: L(warmWhite, amber, 0.45, 1.0) }, uShadeC: { value: L(L(navy, rose, 0.14), accent, 0.12, 1.45) }, uGlowC: { value: C(amber, 0.6) },
  }, { transparent: true, depthWrite: false });
  const veil = new Mesh(quad, veilMat);
  veil.frustumCulled = false;
  veil.renderOrder = 6;
  world.add(veil);

  const NF = 210;
  const flyGeo = new BufferGeometry();
  const flyOff = new Float32Array(NF * 3), flyD = new Float32Array(NF * 2);
  for (let i = 0; i < NF; i++) {
    const k = i % 3, a = rnd(i * 2.7) * 6.28, r = Math.sqrt(rnd(i * 5.9)) * RADIUS[k] * 0.95;
    flyOff.set([Math.cos(a) * r, 0.5 + rnd(i * 1.3) * 2.6, Math.sin(a) * r], i * 3);
    flyD.set([k, rnd(i * 8.3)], i * 2);
  }
  flyGeo.setAttribute('position', new Float32BufferAttribute(new Float32Array(NF * 3), 3));
  flyGeo.setAttribute('aOff', new Float32BufferAttribute(flyOff, 3));
  flyGeo.setAttribute('aFly', new Float32BufferAttribute(flyD, 2));
  const flyMat = shader(G.flyVertex, G.flyFragment, {
    uI0: { value: new Vector3() }, uI1: { value: new Vector3() }, uI2: { value: new Vector3() }, uSize: { value: 60 },
    uWarm: { value: C(amber, 1.4) }, uCool: { value: C(jade, 1.3) }, uAmt: { value: 1 },
  }, { transparent: true, depthWrite: false, blending: AdditiveBlending });
  const flies = new Points(own(flyGeo), flyMat);
  flies.frustumCulled = false;
  flies.renderOrder = 5;
  world.add(flies);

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
      uTime, uExposure: { value: 1.05 }, uVig: { value: 0.42 }, uGrain: { value: 0.026 }, uBloom: { value: 0.7 },
      uFocus: { value: 0.5 }, uBand: { value: 0.12 }, uBlur: { value: 3 }, uSat: { value: 1.08 }, uNavy: { value: navyD },
    },
  }));
  const screen = new Mesh(own(new PlaneGeometry(2, 2)), finish);
  screen.frustumCulled = false;
  scene.add(screen);

  // =====================================================================================
  // the camera's path: an orbit (azimuth · elevation · distance) around a target that flies island to island
  // =====================================================================================
  interface Pose { t: Vector3; az: number; el: number; dist: number; fov: number; shift: number; rise: number }
  const pose = (): Pose => ({ t: new Vector3(), az: 0, el: 0, dist: 20, fov: 38, shift: 0, rise: 0 });
  const lerpPose = (o: Pose, a: Pose, b: Pose, f: number) => {
    o.t.lerpVectors(a.t, b.t, f); o.az = mix(a.az, b.az, f); o.el = mix(a.el, b.el, f); o.dist = mix(a.dist, b.dist, f);
    o.fov = mix(a.fov, b.fov, f); o.shift = mix(a.shift, b.shift, f); o.rise = mix(a.rise, b.rise, f);
    return o;
  };
  const isl = [new Vector3(), new Vector3(), new Vector3()];   // current island centres (world)
  const spreadC = new Vector3(), centroid = new Vector3(), doorW = new Vector3();
  let tall = false, aspect = 1, width = 2, height = 2, cssW = 1, cssH = 1;
  const poseOf = (o: Pose, name: IslesShot, f: number) => {
    const sh = 0.16;
    const D = tall ? 1.32 : 1;
    o.fov = tall ? 52 : 38; o.shift = tall ? 0 : sh; o.rise = 0;
    switch (name) {
      case 'hero': {
        const p = ease(ramp(f, 0.06, 1));
        o.t.copy(spreadC).add(tmp.set(0, -1.5, 0)).lerp(tmp2.copy(isl[0]).add(tmp.set(0, 0.6, 0)), p);
        o.az = mix(0.04, -0.3, p); o.el = mix(0.24, 0.5, p); o.dist = mix(tall ? 92 : 86, 26 * D, p);
        o.rise = tall ? mix(0.14, 0.2, p) : 0;
        break;
      }
      case 'home': {
        const lean = ramp(f, 0.42, 0.95);
        o.t.copy(isl[0]).add(tmp.set(0, 0.5, 0)).lerp(tmp2.copy(doorW).add(tmp.set(0, 0.22, 0)), lean);
        o.az = mix(-0.3, 0.42, ease(clamp(f / 0.95))); o.el = mix(0.5, 0.2, lean); o.dist = mix(24 * D, 7.5 * D, ease(lean));
        o.rise = tall ? 0.22 : 0;
        break;
      }
      case 'invest':
        o.t.copy(isl[1]).add(tmp.set(0, 1.5, 0));
        o.az = mix(0.55, -0.22, ease(f)); o.el = mix(0.55, 0.3, f); o.dist = mix(26, 18, f) * D;
        o.rise = tall ? 0.22 : 0;
        break;
      case 'coast':
        o.t.copy(isl[2]).add(tmp.set(0, 0.3, 0));
        o.az = mix(0.2, 0.62, ease(f)); o.el = mix(0.45, 0.24, f); o.dist = mix(25, 17, f) * D;
        o.rise = tall ? 0.22 : 0;
        break;
      case 'bridges':
        o.t.copy(isl[2]).add(tmp.set(0, 0.2, 0));
        o.az = mix(0.62, 0.78, f); o.el = mix(0.26, 0.34, ramp(f, 0, 0.3)); o.dist = mix(17, 25, ramp(f, 0, 0.35)) * D;
        o.shift = tall ? 0 : 0.2; o.rise = tall ? 0.3 : 0;
        break;
      case 'unsure':
        o.t.copy(centroid).add(tmp.set(0, 0.5, 0));
        o.az = mix(0.5, 0.1, ease(f)); o.el = mix(0.3, 0.4, f); o.dist = mix(tall ? 76 : 50, tall ? 84 : 62, f);
        o.shift = 0; o.rise = tall ? 0.04 : 0;
        break;
      default: {
        const k = ease(ramp(f, 0, 0.6));
        o.t.copy(centroid).add(tmp.set(0, mix(0.5, 2.2, k), 0));
        o.az = mix(0.1, 0.02, k); o.el = mix(0.4, 0.22, k); o.dist = mix(tall ? 84 : 62, tall ? 66 : 47, k);
        o.shift = 0; o.rise = tall ? mix(0.04, 0.14, k) : mix(0, -0.06, k);
      }
    }
    if (isles.poster) o.shift = name === 'bridges' ? o.shift : name === 'hero' ? 0.1 : 0;
    return o;
  };
  const goal = pose(), cur = pose(), A = pose();
  const tmp = new Vector3(), tmp2 = new Vector3(), tmp3 = new Vector3();
  const qa = new Quaternion(), qb = new Quaternion(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
  /** a point at `depth` in front of the camera, under a host-px screen point */
  const anchor = (out: Vector3, x: number, y: number, depth: number) => {
    out.set((x / cssW) * 2 - 1, -((y / cssH) * 2 - 1), 0.5).unproject(camera).sub(camera.position).normalize();
    return out.multiplyScalar(depth).add(camera.position);
  };

  // =====================================================================================
  // state
  // =====================================================================================
  let ready = false, first = true, drawn = 0, shownAt = -1, turnAt = -1;
  const pointer = { x: 0, y: 0 };
  const at = { name: 'hero' as IslesShot, f: 0, shots: ALL as readonly IslesShot[], shot: 0 };
  const progressOf = (n: IslesShot) => {
    const i = at.shots.indexOf(n), c = at.shots.indexOf(at.name);
    return i < 0 ? 0 : i < c ? 1 : i > c ? 0 : at.f;
  };
  const readAt = () => {
    if (isles.poster) {
      at.shots = ALL; at.name = isles.poster; at.f = STILL[isles.poster] ?? 0; at.shot = ALL.indexOf(at.name) + at.f;
      return;
    }
    at.shots = isles.shots.length ? isles.shots : ALL;
    at.shot = clamp(isles.shot, 0, at.shots.length - 0.001);
    const i = Math.floor(at.shot);
    at.name = at.shots[i]; at.f = at.shot - i;
    if (at.name === 'cta') { at.f = clamp(Math.max(isles.final, at.f)); at.shot = i + Math.min(at.f, 0.999); }
  };
  const fit = () => {
    if (!target) return;
    if (width > target.width || height > target.height) target.setSize(Math.max(width, target.width), Math.max(height, target.height));
    target.viewport.set(0, 0, width, height);
    finish.uniforms.uScale.value.set(width / target.width, height / target.height);
  };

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
      placeClouds(tall);
      // compile with a target bound (the programs then match the real draw), everything visible …
      const all = [key, keyHalo, veil, bridges, spill, flies];
      all.forEach((o) => { o.visible = true; });
      bridges.count = NB;
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      const compiling = renderer.compileAsync(world, camera);
      renderer.setRenderTarget(before);
      await compiling;
      // … then one draw of the whole world, culling off, into a 1×1 target: every buffer and texture reaches the GPU now
      const warm = new WebGLRenderTarget(1, 1, opts);
      const culled: Object3D[] = [];
      world.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
      renderer.setRenderTarget(warm);
      renderer.render(world, camera);
      renderer.setRenderTarget(before);
      warm.dispose();
      culled.forEach((o) => { o.frustumCulled = true; });
      bridges.count = 0;
      ready = true;
    },

    update(t, deltaMs) {
      const dt = Math.min(deltaMs, 50) / 1000;
      const still = !!isles.poster;
      const now = still ? 7.4 : t;
      uTime.value = now;
      tall = isles.compact || aspect < 0.85;
      const lay = tall ? 'tall' : 'wide';
      if (lay !== cloudLayout && ready) { cloudLayout = lay; placeClouds(tall); }
      readAt();
      const { name, f } = at;

      // pointer: the view tilts gently (touch never writes it)
      const pk = 1 - Math.exp(-dt / 0.7);
      pointer.x += ((still ? 0 : isles.pointer.x) - pointer.x) * pk;
      pointer.y += ((still ? 0 : isles.pointer.y) - pointer.y) * pk;

      // the islands: spread along the journey, drawn together for the call; each breathes a little
      const drift = name === 'unsure' ? 0.6 * ease(ramp(f, 0.05, 1)) : name === 'cta' ? 0.6 + 0.4 * ease(ramp(f, 0, 0.4)) : 0;
      const L2 = LAYOUT[lay];
      spreadC.set(0, 0, 0); centroid.set(0, 0, 0);
      for (let k = 0; k < 3; k++) {
        const s = L2.spread[k], c = L2.cluster[k];
        isl[k].set(mix(s[0], c[0], drift) * side, mix(s[1], c[1], drift) + Math.sin(now * 0.35 + k * 2.1) * 0.18, mix(s[2], c[2], drift));
        groups[k].position.copy(isl[k]);
        groups[k].rotation.y = Math.sin(now * 0.07 + k) * 0.03;
        groups[k].updateMatrixWorld();
        spreadC.add(tmp.set(s[0] * side, s[1], s[2]));
        centroid.add(isl[k]);
      }
      spreadC.multiplyScalar(1 / 3); centroid.multiplyScalar(1 / 3);
      doorW.copy(doorL).applyMatrix4(groups[0].matrixWorld);

      // the camera
      const push = still ? 0 : isles.push;
      poseOf(goal, name, name === 'hero' && !still ? Math.max(push, f) : f);
      const i = at.shots.indexOf(name);
      if (i > 0 && f < 0.3) {
        const e = ease(f / 0.3);
        lerpPose(goal, poseOf(A, at.shots[i - 1], 1), goal, e);
        goal.dist *= 1 + Math.sin(Math.PI * e) * (name === 'bridges' || name === 'cta' ? 0.04 : 0.22);
      }
      const ck = first || still ? 1 : 1 - Math.exp(-dt / 0.28);
      first = false;
      lerpPose(cur, cur, goal, ck);
      const az = (cur.az + pointer.x * 0.05 + Math.sin(now * 0.06) * 0.015) * side, el = cur.el + pointer.y * 0.03;
      camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(cur.dist).add(cur.t);
      camera.fov = cur.fov;
      camera.aspect = aspect;
      camera.lookAt(cur.t);
      camera.setViewOffset(width, height, -cur.shift * side * width, cur.rise * height, width, height);
      camera.updateMatrixWorld();
      // the tilt-shift band follows the subject
      tmp.copy(cur.t).project(camera);
      const fu = finish.uniforms;
      fu.uFocus.value = clamp(tmp.y * 0.5 + 0.5, 0.15, 0.85);
      fu.uBand.value = name === 'hero' ? mix(0.3, 0.12, ramp(push, 0, 0.5)) : name === 'bridges' || name === 'cta' || name === 'unsure' ? 0.2 : tall ? 0.1 : 0.13;

      // 1 · the neighbourhood
      const hF = progressOf('home');
      houseMat.uniforms.uLit.value = 0.04 + 0.96 * ramp(hF, 0.1, 0.6);
      treeHome.uniforms.uGrow.value = ramp(hF, 0.04, 0.5);
      const door = ramp(hF, 0.55, 0.7);
      houseMat.uniforms.uDoor.value = door;
      solidEmit[0] = door;
      (spill.material as ShaderMaterial).uniforms.uAmt.value = door;
      spill.visible = door > 0.001;
      // 2 · the city block
      const iF = progressOf('invest');
      buildMat.uniforms.uRise.value = ramp(iF, 0.05, 0.62);
      treeInvest.uniforms.uGrow.value = ramp(iF, 0.3, 0.7);
      netMat.uniforms.uDraw.value = ramp(iF, 0.45, 0.86);
      network.visible = iF > 0.45;
      solidEmit[3] = ramp(iF, 0.3, 0.6);
      // 3 · the coast
      const cF = progressOf('coast');
      solidEmit[1] = ramp(cF, 0.08, 0.4);
      solidEmit[2] = 0.6 + 0.4 * ramp(cF, 0.05, 0.3);
      treeCoast.uniforms.uGrow.value = ramp(cF, 0.0, 0.35);

      // the bridges: from the pier to each name (the scene measured them; stills use a fan on the text side)
      const showBr = name === 'bridges';
      const n = still ? 12 : Math.min(isles.labels.length, NB);
      bridges.visible = showBr && n > 0;
      if (bridges.visible) {
        const reach = still ? n : isles.reach;
        bridgeMat.uniforms.uDraw.value = reach;
        bridgeMat.uniforms.uAmt.value = 1 - ramp(f, 0.93, 1);
        bridges.count = n;
        const from = tmp3.copy(pierEnd).applyMatrix4(groups[2].matrixWorld);
        const depth = camera.position.distanceTo(from) * 0.45;
        for (let k = 0; k < n; k++) {
          let x: number, y: number;
          if (still || !isles.labels[k]) {
            if (tall) { x = cssW * (0.12 + 0.76 * ((k % 4) / 3)); y = cssH * (0.6 + 0.07 * Math.floor(k / 4)); }
            else { x = cssW * (side > 0 ? 0.3 : 0.7); y = cssH * (0.3 + 0.045 * k + (k > 6 ? 0.05 : 0)); }
          } else { x = isles.labels[k].x; y = isles.labels[k].y; }
          anchor(tmp, x, y, depth);
          br.A.setXYZ(k, from.x, from.y, from.z);
          br.B.setXYZ(k, tmp.x, tmp.y, tmp.z);
          br.P.setXYZW(k, 0.6 + from.distanceTo(tmp) * 0.12, k, 0.04 + depth * 0.002, rnd(k * 3.1));
        }
        br.A.needsUpdate = br.B.needsUpdate = br.P.needsUpdate = true;
      }

      // the key: turns in the hero, the clouds part; it flies ahead to the first island; it settles beside the call
      if (isles.turn && ready && turnAt < 0 && drawn > 0 && !still) turnAt = now + Math.max(0, 0.9 - (now - shownAt));
      const tk = turnAt < 0 ? 0 : clamp((now - turnAt) / 1.25);
      const turn = still ? 0 : Math.max(backOut(tk), ramp(push, 0, 0.12));
      const flash = turnAt < 0 || still ? 0 : Math.exp(-Math.pow((now - turnAt - 1.0) / 0.22, 2));
      const part = still ? PART0 : Math.max(turnAt < 0 ? PART0 : PART0 + (1 - PART0) * ease(clamp((now - turnAt - 1.1) / 2.6)), mix(PART0, 1, ramp(push, 0.02, 0.32)));
      let kVis = 0, kScale = 0.5;
      if (name === 'hero') {
        const fly = ease(ramp(push, 0.12, 0.62));
        anchor(tmp, tall ? cssW * 0.5 : cssW * (0.5 + 0.2 * side), tall ? cssH * 0.3 : cssH * 0.42, KEY_D);
        key.position.copy(tmp).lerp(tmp2.copy(isl[0]).add(tmp3.set(0, 3, 0)), fly);
        kScale = 0.5 * (1 - 0.88 * fly);
        kVis = 1 - ramp(push, 0.5, 0.64);
        camera.getWorldQuaternion(qa);
        qb.setFromAxisAngle(Y, -0.5 * side + Math.sin(now * 0.4) * 0.04); qa.multiply(qb);
        qb.setFromAxisAngle(Z, 0.22 * side + Math.sin(now * 0.33) * 0.03); qa.multiply(qb);
        qb.setFromAxisAngle(X, -0.85 + turn * 1.15 + fly * 4); qa.multiply(qb);
        key.quaternion.copy(qa);
      } else if (name === 'cta') {
        const k = ease(ramp(f, 0.15, 0.6));
        const dx = still || !isles.dock.on ? cssW * (0.5 + 0.2 * side) : isles.dock.x, dy = still || !isles.dock.on ? cssH * (tall ? 0.38 : 0.62) : isles.dock.y;
        anchor(tmp, dx, dy, KEY_D);
        tmp2.copy(centroid).add(tmp3.set(-8 * side, 16, -36));
        key.position.lerpVectors(tmp2, tmp, k);
        key.position.y += Math.sin(Math.PI * k) * 3 + Math.sin(now * 0.8) * 0.04 * k;
        kScale = (tall ? 0.3 : 0.4) * (0.4 + 0.6 * k);
        kVis = ramp(f, 0.1, 0.24);
        camera.getWorldQuaternion(qa);
        qb.setFromAxisAngle(Y, -0.4 * side + (1 - k) * 2.5 + Math.sin(now * 0.35) * 0.25 * k); qa.multiply(qb);
        qb.setFromAxisAngle(Z, (0.35 + 0.05 * Math.sin(now * 0.5)) * side); qa.multiply(qb);
        qb.setFromAxisAngle(X, 0.3 + (1 - k) * 3); qa.multiply(qb);
        key.quaternion.copy(qa);
      }
      key.visible = keyHalo.visible = kVis > 0.002;
      if (key.visible) {
        key.scale.set(kScale * side, kScale, kScale);
        keyMat.uniforms.uGlow.value = kVis;
        keyMat.uniforms.uFlash.value = flash;
        keyHalo.position.copy(key.position);
        const hm = (keyHalo.material as ShaderMaterial).uniforms;
        hm.uAmt.value = kVis * (0.55 + flash * 1.4);
        hm.uRays.value = flash * 1.5;
        hm.uSize.value = kScale * 5.5;
      }
      // the veil: in front of everything but the key, until the clouds have parted
      veil.visible = name === 'hero' && part < 0.999;
      if (veil.visible) {
        veilMat.uniforms.uPart.value = part;
        const vh = 2 * VEIL_D * Math.tan((camera.fov * Math.PI) / 360) * 1.8;
        camera.getWorldDirection(tmp);
        veil.position.copy(camera.position).addScaledVector(tmp, VEIL_D);
        veil.quaternion.copy(camera.quaternion);
        veil.scale.set((vh * aspect) / 2, vh / 2, 1);
        veilMat.uniforms.uAspect.value = aspect;
      }

      // fireflies follow their islands; the sky follows the camera
      flyMat.uniforms.uI0.value.copy(isl[0]); flyMat.uniforms.uI1.value.copy(isl[1]); flyMat.uniforms.uI2.value.copy(isl[2]);
      flyMat.uniforms.uSize.value = height * 0.05;
      sky.position.copy(camera.position);
      fu.uBlur.value = name === 'hero' ? mix(1.5, 3, ramp(push, 0, 0.5)) : 3;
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
      cssW = Math.max(host.clientWidth, 1); cssH = Math.max(host.clientHeight, 1);
      fit();
    },

    dispose() {
      keep.forEach((d) => d.dispose());
    },
  };
}
