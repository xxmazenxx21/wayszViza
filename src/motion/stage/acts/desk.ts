/**
 * Act "desk" — «خدماتنا», «مكتب المستشار» / "The Consultant's Desk" (docs/our-services-creative-treatment.md).
 * A consultant's desk at night, built in code: dark wood (Poly Haven "Dark Wood", CC0), a navy leather pad (Poly Haven
 * "Brown Leather", CC0, re-tinted to the brand), a brass lamp, paper, the Visa blue of the city through the blinds. Nine
 * objects rest in the lamp's pool, one per service (brief v3 §3 order, DESK_SERVICES in bridge.ts). As the page scrolls
 * the camera glides from station to station like a crane, the lamp turns its head to the object of the section, and that
 * object lifts, transforms in the air and settles back, changed. The call: the lamp narrows its light onto the pad.
 *
 * ONE host for the whole page (`.desk__stage`, CSS sticky). The scenes write bridge.desk; this act only draws.
 * Solid 3D: the world goes into the act's own render target (depth, 4× MSAA, half float, mipmaps) in `prerender`; the
 * act's `scene` is ONE finish pass (tone mapping, bloom from the mips, the macro focus band, vignette, grain).
 * Lights never change in number (nothing recompiles): the lamp (spot), the moon through the blinds (directional, the rim),
 * a navy hemisphere fill, and one small point light tinted with the active service's emblem colour. The environment is a
 * tiny room built from the tokens (PMREM) — no HDRI download. Shadows: soft blobs (one instanced mesh), no shadow maps.
 * BUDGET ≤ 60 draw calls (≈ 45 with everything in view); every texture, buffer and program reaches the GPU in `prepare`.
 * RTL: the stations' order and the free side mirror (× side); the papers, the desk and the lamp never do.
 */
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry,
  DirectionalLight, DoubleSide, Float32BufferAttribute, Group, HalfFloatType, HemisphereLight, IcosahedronGeometry,
  InstancedBufferAttribute, InstancedMesh, LatheGeometry, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh,
  MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, OrthographicCamera, PerspectiveCamera,
  PlaneGeometry, PMREMGenerator, PointLight, Points, Quaternion, RepeatWrapping, Scene, ShaderMaterial, SphereGeometry,
  SpotLight, SRGBColorSpace, Texture, TorusGeometry, UnsignedByteType, Vector2, Vector3, WebGLRenderTarget, BackSide,
  type Material, type WebGLRenderer,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Act } from '../stage';
import { desk, DESK_SERVICES, DESK_TINT } from '../bridge';
import * as G from '../shaders/desk.glsl';
import { token } from './util';

const clamp = (v: number, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const ramp = (v: number, a: number, b: number) => smooth(clamp((v - a) / (b - a)));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const UP = new Vector3(0, 1, 0);

// ---------- the desk's layout (metres; the pad's top is y = 0.006) ----------
const PAD_Y = 0.006;
const LAMP = new Vector3(0, PAD_Y, -0.62);   // the lamp's base: back centre
const ARC_R = 1.0;                           // the stations lie on an arc in front of the lamp
const ARC_DEG = 21.5;                           // between two stations
const N = DESK_SERVICES.length;
/** the station angle (0 = straight in front of the lamp), in the reading direction */
const angleOf = (i: number, side: number) => side * ((i - (N - 1) / 2) * ARC_DEG * Math.PI) / 180;
/** the progress at which each station is rendered for its still (css tier): the transformation at its clearest */
const STILL_P = [0.6, 0.52, 0.58, 0.56, 0.32, 0.92, 0.5, 0.7, 0.62];

/** service progress → the three phases every object shares */
const phases = (p: number) => ({
  lift: ramp(p, 0.18, 0.34) * (1 - ramp(p, 0.8, 0.95)),
  tf: ramp(p, 0.3, 0.8),
  settle: ramp(p, 0.8, 0.95),
});

interface Caster { obj: Object3D; size: number }
interface Station { group: Group; casters: Caster[]; update(p: number, t: number): void }

export function createDeskAct(host: HTMLElement): Act {
  const keep: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(x: T) => { keep.push(x); return x; };
  const side = desk.side;

  // ---------- colours (tokens → linear light) ----------
  const lin = (c: Color) => c.clone().convertSRGBToLinear();
  const navyD = token('--color-bg', host);
  const navy = lin(navyD);
  const brand = lin(token('--color-brand', host));
  const accent = lin(token('--color-accent', host));
  const brass = lin(token('--color-area-legal', host));
  const warm = lin(token('--color-area-legal', host, ['--color-on-brand', 42]));   // the bulb: brass toward white
  const paperC = lin(token('--color-on-brand', host, ['--color-area-legal', 92]));  // paper: white with a breath of warmth
  const tints = DESK_SERVICES.map((s) => lin(token(`--color-emblem-${DESK_TINT[s]}`, host)));
  const team = (['visit', 'study', 'residence', 'services', 'work'] as const).map((k) => lin(token(`--color-emblem-${k}`, host)));

  // ---------- the world ----------
  const world = new Scene();
  world.background = navy.clone().multiplyScalar(0.55);
  const camera = new PerspectiveCamera(32, 1, 0.02, 12);

  // materials shared by many parts
  const brassMat = own(new MeshStandardMaterial({ color: brass, metalness: 1, roughness: 0.3 }));
  const chromeMat = own(new MeshStandardMaterial({ color: navy.clone().lerp(paperC, 0.55), metalness: 1, roughness: 0.22 }));
  const lacquerMat = own(new MeshStandardMaterial({ color: brand.clone().multiplyScalar(0.5), metalness: 0.2, roughness: 0.16 }));
  const coverMat = own(new MeshStandardMaterial({ color: brand.clone().multiplyScalar(1.35), metalness: 0, roughness: 0.55 }));
  const woodTex = new Texture(), woodN = new Texture(), leatherTex = new Texture(), leatherN = new Texture();
  for (const t of [woodTex, woodN, leatherTex, leatherN]) { own(t); t.wrapS = t.wrapT = RepeatWrapping; t.flipY = false; t.anisotropy = 4; }
  woodTex.colorSpace = SRGBColorSpace; leatherTex.colorSpace = SRGBColorSpace;
  woodTex.repeat.set(2.4, 1.2); woodN.repeat.copy(woodTex.repeat);
  leatherTex.repeat.set(4, 2.1); leatherN.repeat.copy(leatherTex.repeat);
  const woodMat = own(new MeshPhysicalMaterial({
    map: woodTex, normalMap: woodN, normalScale: new Vector2(0.55, 0.55), color: new Color(0.62, 0.6, 0.6),
    roughness: 0.5, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.34,
  }));
  const padMat = own(new MeshStandardMaterial({
    map: leatherTex, normalMap: leatherN, normalScale: new Vector2(0.7, 0.7), color: brand.clone().multiplyScalar(1.15),
    roughness: 0.58, metalness: 0,
  }));

  // the paper program: one patched MeshStandardMaterial, three variants (plain · instanced · flakes)
  const shared = {
    uInk: { value: brand.clone().multiplyScalar(0.55) }, uAccent: { value: accent }, uPaperGlow: { value: brass },
    uTints: { value: team },
  };
  type Paper = MeshStandardMaterial & { u: Record<string, { value: number | Color | Vector2 }> };
  const paper = (kind: number, w: number, h: number, o: { tint?: Color; seed?: number; instanced?: boolean; shatter?: boolean } = {}) => {
    const m = own(new MeshStandardMaterial({ color: paperC, roughness: 0.84, metalness: 0, side: DoubleSide })) as Paper;
    m.u = {
      uKind: { value: kind }, uT: { value: 0 }, uAux: { value: 0 }, uSeed: { value: o.seed ?? 1 }, uSwap: { value: 0 },
      uBend: { value: 0 }, uShatter: { value: 0 }, uSize: { value: new Vector2(w, h) }, uTint: { value: o.tint ?? accent },
    };
    if (o.instanced) m.defines = { ...m.defines, PAPER_INSTANCED: '' };
    if (o.shatter) m.defines = { ...m.defines, PAPER_SHATTER: '' };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, shared, m.u);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${G.paperVertexHead}`)
        .replace('#include <beginnormal_vertex>', G.paperNormal)
        .replace('#include <begin_vertex>', G.paperBegin);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\n${G.paperFragmentHead}`)
        .replace('#include <color_fragment>', G.paperColor)
        .replace('#include <emissivemap_fragment>', G.paperEmissive);
    };
    m.customProgramCacheKey = () => `desk-paper${o.instanced ? '-i' : ''}${o.shatter ? '-s' : ''}`;
    return m;
  };
  const glowMat = (blend = AdditiveBlending) => own(new ShaderMaterial({
    vertexShader: G.bubbleVertex, fragmentShader: G.bubbleFragment, transparent: true, depthWrite: false, blending: blend,
  }));
  const sparkMat = () => own(new ShaderMaterial({
    vertexShader: G.sparkVertex, fragmentShader: G.sparkFragment, transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uScale: { value: 400 } },
  }));
  const sparks: ShaderMaterial[] = [];

  const lathe = (pts: [number, number][], seg = 40) => own(new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), seg));
  const geo = <T extends BufferGeometry>(g: T) => own(g);
  const merged = (parts: BufferGeometry[]) => {
    const g = own(mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)), false)!);
    parts.forEach((p) => p.dispose());
    return g;
  };
  const at = (g: BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    const o = new Object3D(); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.updateMatrix();
    return g.applyMatrix4(o.matrix);
  };

  // ---------- the room: desk, pad, window, books ----------
  const deskTop = new Mesh(geo(new RoundedBoxGeometry(3.6, 0.06, 1.75, 4, 0.014)), woodMat);
  deskTop.position.set(0, -0.03, -0.12);
  world.add(deskTop);
  const pad = new Mesh(geo(new RoundedBoxGeometry(2.25, 0.006, 1.2, 2, 0.0028)), padMat);
  pad.position.set(0, 0.003, -0.08);
  world.add(pad);

  const windowMat = own(new ShaderMaterial({
    vertexShader: G.windowVertex, fragmentShader: G.windowFragment,
    uniforms: { uBlue: { value: accent }, uNight: { value: navy }, uWarm: { value: warm }, uTime: { value: 0 } },
  }));
  const win = new Mesh(geo(new PlaneGeometry(3.6, 2.4)), windowMat);
  win.position.set(0, 1.25, -3.2);
  world.add(win);

  {
    // two closed books at the back, on the side away from the window's glare (covers in the brand, page edges paper)
    const parts: BufferGeometry[] = [];
    const colors: number[] = [];
    const add = (g: BufferGeometry, c: Color) => { const n = (g.index ? g.toNonIndexed() : g); for (let i = 0; i < n.getAttribute('position').count; i++) colors.push(c.r, c.g, c.b); parts.push(n); };
    const cover1 = brand.clone().multiplyScalar(1.6), cover2 = brand.clone().lerp(accent, 0.18).multiplyScalar(1.1);
    add(at(new BoxGeometry(0.25, 0.03, 0.18), 0, 0.015, 0), cover1);
    add(at(new BoxGeometry(0.24, 0.022, 0.172), 0.006, 0.015, 0), paperC.clone().multiplyScalar(0.8));
    add(at(new BoxGeometry(0.22, 0.026, 0.16), 0.01, 0.043, 0.004, 0, 0.12), cover2);
    add(at(new BoxGeometry(0.21, 0.018, 0.152), 0.016, 0.043, 0.004, 0, 0.12), paperC.clone().multiplyScalar(0.8));
    const g = merged(parts);
    g.setAttribute('color', new Float32BufferAttribute(colors, 3));
    const books = new Mesh(g, own(new MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })));
    books.position.set(-side * 1.32, PAD_Y - 0.006, -0.6);
    books.rotation.y = side * 0.25;
    world.add(books);
  }

  // ---------- the lamp: base + stem, a head that turns (arm), a shade that aims, the bulb, its cone of light ----------
  const lampBase = new Mesh(merged([
    lathe([[0, 0], [0.086, 0], [0.093, 0.005], [0.091, 0.016], [0.07, 0.026], [0.03, 0.032], [0.013, 0.037], [0, 0.037]], 48),
    at(new CylinderGeometry(0.0075, 0.0075, 0.41, 16), 0, 0.037 + 0.205, 0),
  ]), brassMat);
  lampBase.position.copy(LAMP);
  world.add(lampBase);
  const head = new Group();
  head.position.set(LAMP.x, LAMP.y + 0.45, LAMP.z);
  world.add(head);
  const ARM = 0.21;
  head.add(new Mesh(merged([
    new SphereGeometry(0.016, 20, 14),
    at(new CylinderGeometry(0.0062, 0.0062, ARM, 14), 0, 0, ARM / 2, Math.PI / 2),
    at(new SphereGeometry(0.011, 16, 12), 0, 0, ARM),
  ]), brassMat));
  const shade = new Group();
  shade.position.set(0, 0, ARM);
  head.add(shade);
  const shadeGeo = lathe([[0.012, 0.008], [0.02, 0.0], [0.042, -0.022], [0.062, -0.064], [0.073, -0.104], [0.075, -0.108]], 48);
  shade.add(new Mesh(shadeGeo, brassMat));
  const innerMat = own(new MeshBasicMaterial({ color: warm.clone(), side: BackSide }));
  shade.add(new Mesh(shadeGeo, innerMat));
  const bulbMat = own(new MeshBasicMaterial({ color: warm.clone() }));
  const bulb = new Mesh(geo(new SphereGeometry(0.021, 20, 14)), bulbMat);
  bulb.position.set(0, -0.06, 0);
  shade.add(bulb);
  const CONE_LEN = 0.6, CONE_R = 0.4;
  const coneGeo = geo(new CylinderGeometry(0.066, CONE_R, CONE_LEN, 40, 1, true));
  coneGeo.translate(0, -CONE_LEN / 2, 0);
  const coneMat = own(new ShaderMaterial({
    vertexShader: G.coneVertex, fragmentShader: G.coneFragment, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    uniforms: { uColor: { value: warm }, uLevel: { value: 0 } },
  }));
  const cone = new Mesh(coneGeo, coneMat);
  cone.position.set(0, -0.07, 0);
  cone.renderOrder = 3;
  shade.add(cone);

  // ---------- lights ----------
  const spot = new SpotLight(warm, 0, 0, 0.9, 0.78, 2);
  world.add(spot, spot.target);
  const moon = new DirectionalLight(accent, 0.6);
  moon.position.set(-side * 2.4, 1.3, -1.3);              // from the side-back: a rim, never a glare on the lacquer
  world.add(moon, moon.target);
  const hemi = new HemisphereLight(accent.clone().multiplyScalar(0.35), navy, 0.5);
  world.add(hemi);
  const tintLight = new PointLight(tints[0], 0, 1.6, 2);
  world.add(tintLight);

  // ---------- dust in the light ----------
  const DUST = 320;
  const dPos = new Float32Array(DUST * 3), dSeed = new Float32Array(DUST * 4);
  for (let i = 0; i < DUST; i++) {
    dPos.set([(rnd(i) - 0.5) * 1.9, rnd(i + 0.3) * 0.62, -0.95 + rnd(i + 0.7) * 1.35], i * 3);
    dSeed.set([rnd(i + 1.1), rnd(i + 2.2), rnd(i + 3.3), rnd(i + 4.4)], i * 4);
  }
  const dustGeo = geo(new BufferGeometry());
  dustGeo.setAttribute('position', new BufferAttribute(dPos, 3));
  dustGeo.setAttribute('aSeed', new BufferAttribute(dSeed, 4));
  const dustMat = own(new ShaderMaterial({
    vertexShader: G.dustVertex, fragmentShader: G.dustFragment, transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: {
      uTime: { value: 0 }, uSize: { value: 30 }, uLevel: { value: 0 }, uColor: { value: warm.clone().multiplyScalar(0.9) },
      uLampPos: { value: new Vector3() }, uLampDir: { value: new Vector3(0, -1, 0) }, uCos: { value: 0.6 },
    },
  }));
  const dust = new Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  dust.renderOrder = 4;
  world.add(dust);

  // ---------- the nine stations ----------
  const stations: Station[] = [];
  const P = (i: number) => new Vector3(Math.sin(angleOf(i, side)) * ARC_R, PAD_Y, Math.cos(angleOf(i, side)) * ARC_R).add(new Vector3(LAMP.x, 0, LAMP.z));
  const dummy = new Object3D();
  const mat4 = new Matrix4();
  const tmpQ = new Quaternion(), tmpV = new Vector3(), tmpV2 = new Vector3();
  const station = (i: number, build: (g: Group) => Omit<Station, 'group'>) => {
    const g = new Group();
    g.position.copy(P(i));
    g.rotation.y = angleOf(i, side);                    // local +z points away from the lamp, toward the camera
    world.add(g);
    stations[i] = { group: g, ...build(g) };
  };
  const flat = (o: Object3D, y = 0.0006) => { o.position.y = y; o.rotation.x = -Math.PI / 2; };

  // 1 · visa consultation — two brass dishes; light bubbles rise from each (two voices) and meet in one cluster
  station(0, (g) => {
    const dish = lathe([[0, 0], [0.04, 0], [0.046, 0.004], [0.05, 0.012], [0.047, 0.013], [0.042, 0.005], [0, 0.0045]], 40);
    const dishes = new Mesh(merged([at(dish.clone(), -0.08, 0, 0), at(dish.clone(), 0.08, 0, 0)]), brassMat);
    g.add(dishes);
    const B = 28;
    const bubbles = new InstancedMesh(geo(new IcosahedronGeometry(1, 2)), glowMat(), B);
    bubbles.frustumCulled = false;
    bubbles.renderOrder = 5;
    const c = new Color();
    for (let j = 0; j < B; j++) bubbles.setColorAt(j, c);
    g.add(bubbles);
    const rest = Array.from({ length: B }, (_, j) => {
      const d = j < B / 2 ? -1 : 1, k = j % (B / 2), a = k * 2.399, r = 0.008 + 0.026 * Math.sqrt(k / (B / 2));
      return new Vector3(d * 0.08 + Math.cos(a) * r, 0.014 + (k % 3) * 0.005, Math.sin(a) * r);
    });
    const meet = Array.from({ length: B }, (_, j) => {
      const y = 1 - (j / (B - 1)) * 2, r = Math.sqrt(1 - y * y), a = j * 2.399;
      return new Vector3(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(0.036);
    });
    const size = Array.from({ length: B }, (_, j) => 0.0065 + rnd(j + 9) * 0.0055);
    const voiceA = warm.clone().multiplyScalar(1.0), voiceB = accent.clone().multiplyScalar(1.3), one = warm.clone().lerp(accent, 0.5).multiplyScalar(1.25);
    const C = new Vector3(0, 0.17, 0.02), Cs = new Vector3(0, 0.04, 0.0);
    const anchor = new Object3D(); g.add(anchor);
    const spin = new Quaternion(), vT = new Vector3(), vM = new Vector3(), vO = new Vector3(), vP = new Vector3(), vS = new Vector3();
    return {
      casters: [{ obj: anchor, size: 0.3 }],
      update(p, t) {
        const { tf, settle } = phases(p);
        spin.setFromAxisAngle(UP, t * 0.25 + tf * 2);
        for (let j = 0; j < B; j++) {
          const d = j < B / 2 ? -1 : 1, k = j % (B / 2);
          const s = ramp(tf, 0.02 + k * 0.022, 0.52 + k * 0.022), q = 1 - s, arc = Math.sin(Math.PI * s);
          // rise from the dish, curl like smoke, meet
          vT.copy(meet[j]).applyQuaternion(spin).add(C);
          vM.copy(rest[j]).add(vO.set(d * -0.02, 0.11, 0.02));
          vP.copy(rest[j]).multiplyScalar(q * q).addScaledVector(vM, 2 * q * s).addScaledVector(vT, s * s);
          vP.x += Math.sin(s * 9 + j) * 0.012 * arc;
          vP.z += Math.cos(s * 7 + j) * 0.012 * arc;
          vS.copy(meet[j]).multiplyScalar(0.8).applyQuaternion(spin).add(Cs);
          vP.lerp(vS, settle);
          vP.y += Math.sin(t * 1.3 + j) * 0.002;
          dummy.position.copy(vP);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(size[j] * (1 + 0.25 * arc));
          dummy.updateMatrix();
          bubbles.setMatrixAt(j, dummy.matrix);
          const glow = mix(0.45, 2.6, Math.sin(Math.PI * clamp(s * 1.15))) * (1 - settle) + settle * 1.2;
          c.copy(d < 0 ? voiceA : voiceB).lerp(one, ramp(s, 0.7, 1)).multiplyScalar(glow);
          bubbles.setColorAt(j, c);
        }
        bubbles.instanceMatrix.needsUpdate = true;
        bubbles.instanceColor!.needsUpdate = true;
        anchor.position.copy(Cs).lerp(C, Math.sin(Math.PI * tf) * (1 - settle));
      },
    };
  });

  // 2 · document readiness — scattered sheets fly up and stack themselves into a tabbed folder
  station(1, (g) => {
    const W = 0.128, H = 0.176, S = 7;
    const back = new Mesh(geo(new BoxGeometry(W + 0.014, 0.003, H + 0.014)), coverMat);
    back.position.set(0.02, 0.0015, 0);
    g.add(back);
    const hinge = new Group();
    hinge.position.set(0.02 - (W + 0.014) / 2, 0.003, 0);
    g.add(hinge);
    const front = new Mesh(back.geometry, coverMat);
    front.position.set((W + 0.014) / 2, 0.0015, 0);
    hinge.add(front);
    const tabs = new InstancedMesh(geo(new BoxGeometry(0.014, 0.0016, 0.026)), own(new MeshStandardMaterial({ roughness: 0.5 })), 3);
    [tints[1], tints[0], tints[4]].forEach((c, k) => tabs.setColorAt(k, c));
    g.add(tabs);
    const sheetGeo = geo(new PlaneGeometry(W, H, 1, 10));
    const seeds = new Float32Array(S), bends = new Float32Array(S);
    for (let k = 0; k < S; k++) seeds[k] = k;
    sheetGeo.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 1));
    const bendAttr = new InstancedBufferAttribute(bends, 1);
    sheetGeo.setAttribute('aBend', bendAttr);
    const sheets = new InstancedMesh(sheetGeo, paper(G.PAPER.lines, W, H, { instanced: true, seed: 3 }), S);
    sheets.frustumCulled = false;
    g.add(sheets);
    const rest = Array.from({ length: S }, (_, k) => ({
      x: 0.02 + (rnd(k + 1) - 0.5) * 0.22, z: (rnd(k + 2) - 0.5) * 0.16, r: (rnd(k + 3) - 0.5) * 1.4, y: 0.0007 + k * 0.0007,
    }));
    const anchor = new Object3D(); g.add(anchor);
    return {
      casters: [{ obj: anchor, size: 0.26 }],
      update(p) {
        const { tf } = phases(p);
        let high = 0;
        for (let k = 0; k < S; k++) {
          const s = ramp(tf, 0.03 + k * 0.075, 0.38 + k * 0.075);
          const e = ease(s), arc = Math.sin(Math.PI * s);
          const r = rest[k];
          dummy.position.set(
            mix(r.x, 0.02, e) + Math.cos(s * 6.28 + k) * 0.05 * arc,
            mix(r.y, 0.0034 + k * 0.0009, e) + arc * (0.16 + k * 0.006),
            mix(r.z, 0, e) + Math.sin(s * 6.28 + k) * 0.04 * arc,
          );
          high = Math.max(high, dummy.position.y);
          dummy.rotation.set(-Math.PI / 2 + arc * 1.0, 0, mix(r.r, 0, e) + arc * 0.6 * (k % 2 ? 1 : -1));
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          sheets.setMatrixAt(k, dummy.matrix);
          bends[k] = arc * 0.32 * (k % 2 ? 1 : -1);
        }
        sheets.instanceMatrix.needsUpdate = true;
        bendAttr.needsUpdate = true;
        hinge.rotation.z = Math.PI * 0.985 * (1 - ramp(tf, 0.86, 0.97));
        const out = ramp(tf, 0.93, 1);
        for (let k = 0; k < 3; k++) {
          dummy.position.set(0.02 + (W + 0.014) / 2 - 0.004 + out * (0.008 + k * 0.001), 0.0032 + k * 0.0004, 0.055 - k * 0.055);
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          tabs.setMatrixAt(k, dummy.matrix);
        }
        tabs.instanceMatrix.needsUpdate = true;
        anchor.position.set(0.02, high * 0.5, 0);
      },
    };
  });

  // 3 · application guidance — a form rises; a fountain pen writes along it; each field lights as the pen passes
  station(2, (g) => {
    const W = 0.15, H = 0.21;
    const form = new Group();
    g.add(form);
    const sheetMat = paper(G.PAPER.form, W, H, { tint: tints[2], seed: 5 });
    const sheet = new Mesh(geo(new PlaneGeometry(W, H)), sheetMat);
    form.add(sheet);
    const pen = new Group();
    g.add(pen);
    pen.add(new Mesh(merged([
      at(new CylinderGeometry(0.0052, 0.0047, 0.095, 18), 0, 0.016 + 0.0475, 0),
      at(new CylinderGeometry(0.0059, 0.0059, 0.045, 18), 0, 0.016 + 0.095 + 0.0225 - 0.012, 0),
    ]), lacquerMat));
    pen.add(new Mesh(merged([
      at(new ConeGeometry(0.0047, 0.016, 18), 0, 0.008, 0, Math.PI),
      at(new CylinderGeometry(0.0062, 0.0062, 0.004, 18), 0, 0.112, 0),
      at(new BoxGeometry(0.0016, 0.032, 0.0024), 0.0062, 0.128, 0),
    ]), brassMat));
    const restQ = new Quaternion().setFromUnitVectors(UP, new Vector3(0.25, 0, -1).normalize());
    const restP = new Vector3(0.105, 0.0065, 0.06);
    const local = new Vector3(), axis = new Vector3(), n = new Vector3(), right = new Vector3(), top = new Vector3();
    return {
      casters: [{ obj: form, size: 0.26 }, { obj: pen, size: 0.12 }],
      update(p) {
        const { lift, tf, settle } = phases(p);
        flat(form, 0.0006 + lift * 0.11);
        form.rotation.x = -Math.PI / 2 + lift * 1.05;
        form.updateMatrix();
        const u = ramp(tf, 0.12, 0.9) * 5;
        sheetMat.u.uT.value = u;
        // the pen's tip on the form (the same layout as the shader's fields)
        const k = Math.min(Math.floor(u), 4), f = u >= 5 ? 1 : u - k;
        const mx = W * 0.13;
        local.set(mix(mx + W * 0.04, W - mx - W * 0.12, f) - W / 2, H * (0.76 - k * 0.14) - H / 2 + Math.sin(f * 40) * 0.0016, 0.0012);
        local.applyMatrix4(form.matrix);
        n.set(0, 0, 1).applyQuaternion(form.quaternion);
        right.set(1, 0, 0).applyQuaternion(form.quaternion);
        top.set(0, 1, 0).applyQuaternion(form.quaternion);
        axis.copy(n).multiplyScalar(0.8).addScaledVector(right, 0.32).addScaledVector(top, -0.28).normalize();
        const writeQ = tmpQ.setFromUnitVectors(UP, axis);
        const w = ramp(tf, 0.02, 0.13) * (1 - ramp(p, 0.8, 0.93));
        const hover = (1 - ramp(tf, 0.1, 0.14)) * 0.03 + (Math.abs(Math.sin(u * Math.PI)) < 0.12 ? 0.004 : 0);
        tmpV.copy(local).addScaledVector(n, hover);
        pen.position.copy(restP).lerp(tmpV, w);
        pen.position.y += Math.sin(Math.PI * w) * 0.06 * (1 - settle);
        pen.quaternion.copy(restQ).slerp(writeQ, w);
      },
    };
  });

  // 4 · appointment & interview preparation — a desk microphone turns to you, rings of sound; the question card flips
  station(3, (g) => {
    const mic = new Group();
    mic.position.set(-0.055, 0, -0.01);
    g.add(mic);
    mic.add(new Mesh(merged([
      lathe([[0, 0], [0.032, 0], [0.034, 0.004], [0.03, 0.01], [0.006, 0.013], [0, 0.013]], 36),
      at(new CylinderGeometry(0.0035, 0.0035, 0.07, 12), 0, 0.048, 0),
    ]), chromeMat));
    const capsule = new Group();
    capsule.position.set(0, 0.093, 0);
    mic.add(capsule);
    const core = new Mesh(geo(new SphereGeometry(0.0165, 24, 16)), own(new MeshStandardMaterial({ color: brand.clone().multiplyScalar(0.5), roughness: 0.55 })));
    core.scale.set(1, 1.3, 1);
    capsule.add(core);
    const grille = new Mesh(geo(new IcosahedronGeometry(0.0182, 2)), own(new MeshStandardMaterial({ color: brass, metalness: 1, roughness: 0.3, wireframe: true })));
    grille.scale.set(1, 1.3, 1);
    capsule.add(grille);
    const rings = new InstancedMesh(geo(new TorusGeometry(1, 0.035, 6, 56)), glowMat(), 3);
    rings.frustumCulled = false;
    rings.renderOrder = 5;
    const c = new Color();
    for (let k = 0; k < 3; k++) rings.setColorAt(k, c);
    capsule.add(rings);
    const card = new Group();
    card.position.set(0.065, 0, 0.01);
    g.add(card);
    const flip = new Group();
    card.add(flip);
    const cardMat = paper(G.PAPER.card, 0.086, 0.122, { tint: tints[3], seed: 2 });
    flip.add(new Mesh(geo(new PlaneGeometry(0.086, 0.122)), cardMat));
    return {
      casters: [{ obj: mic, size: 0.12 }, { obj: card, size: 0.16 }],
      update(p) {
        const { lift, tf } = phases(p);
        mic.position.y = lift * 0.075;
        mic.rotation.set(lift * 0.12, lift * 0.35, 0);
        capsule.rotation.x = lift * 0.3;
        const on = ramp(tf, 0.05, 0.15) * (1 - ramp(tf, 0.82, 0.95));
        for (let k = 0; k < 3; k++) {
          const ph = (tf * 3.2 + k / 3) % 1;
          dummy.position.set(0, 0, 0.012 + ph * 0.035);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(0.022 + ph * 0.07);
          dummy.updateMatrix();
          rings.setMatrixAt(k, dummy.matrix);
          rings.setColorAt(k, c.copy(tints[3]).multiplyScalar(Math.sin(Math.PI * ph) * on * 1.6));
        }
        rings.instanceMatrix.needsUpdate = true;
        rings.instanceColor!.needsUpdate = true;
        flat(card, 0.0006 + lift * 0.1);
        card.rotation.x = -Math.PI / 2 + lift * 1.1;
        flip.rotation.y = Math.PI * ease(ramp(tf, 0.45, 0.75));
        cardMat.u.uAux.value = ramp(tf, 0.72, 0.9);
      },
    };
  });

  // 5 · refusal review — the reasons get marked; the letter breaks into flakes and re-forms as a clean new letter
  station(4, (g) => {
    const W = 0.15, H = 0.21;
    const base = new PlaneGeometry(W, H, 12, 17).toNonIndexed();
    const pos = base.getAttribute('position');
    const center = new Float32Array(pos.count * 3), rand = new Float32Array(pos.count * 3);
    for (let tIdx = 0; tIdx < pos.count / 3; tIdx++) {
      const cx = (pos.getX(tIdx * 3) + pos.getX(tIdx * 3 + 1) + pos.getX(tIdx * 3 + 2)) / 3;
      const cy = (pos.getY(tIdx * 3) + pos.getY(tIdx * 3 + 1) + pos.getY(tIdx * 3 + 2)) / 3;
      const r = [rnd(tIdx + 0.1) * 2 - 1, rnd(tIdx + 0.2) * 2 - 1, rnd(tIdx + 0.3)];
      for (let v = 0; v < 3; v++) { center.set([cx, cy, 0], (tIdx * 3 + v) * 3); rand.set(r, (tIdx * 3 + v) * 3); }
    }
    base.setAttribute('aCenter', new BufferAttribute(center, 3));
    base.setAttribute('aRand', new BufferAttribute(rand, 3));
    const letterMat = paper(G.PAPER.letter, W, H, { tint: tints[4], seed: 7, shatter: true });
    const letter = new Mesh(geo(base), letterMat);
    const holder = new Group();
    holder.add(letter);
    g.add(holder);
    return {
      casters: [{ obj: holder, size: 0.26 }],
      update(p) {
        const { lift, tf } = phases(p);
        flat(holder, 0.0006 + lift * 0.12);
        holder.rotation.x = -Math.PI / 2 + lift * 1.05;
        letterMat.u.uT.value = ramp(tf, 0.0, 0.4);
        letterMat.u.uShatter.value = Math.min(ramp(tf, 0.42, 0.6), 1 - ramp(tf, 0.64, 0.86));
        letterMat.u.uSwap.value = tf > 0.62 ? 1 : 0;
        letterMat.u.uAux.value = ramp(tf, 0.84, 0.98);
      },
    };
  });

  // 6 · appointment booking — a desk calendar flips its pages, fast then slow, and stops on a lit day
  station(5, (g) => {
    const cal = new Group();
    g.add(cal);
    const BW = 0.13, BH = 0.1, LEAN = 0.34, TOP = BH * Math.cos(LEAN);
    const board = (sign: number) => {
      const o = new BoxGeometry(BW, BH, 0.004);
      o.translate(0, -BH / 2, 0);
      return at(o, 0, TOP, 0, sign * LEAN);
    };
    cal.add(new Mesh(merged([board(-1), board(1)]), coverMat));
    const PW = 0.118, PH = 0.088;
    const pageFace = new Group();                 // the front board's surface, hinged at the top
    pageFace.position.set(0, TOP, 0.0025);
    pageFace.rotation.x = -LEAN;
    cal.add(pageFace);
    const pageGeo = geo(new PlaneGeometry(PW, PH, 1, 8));
    pageGeo.translate(0, -PH / 2 - 0.004, 0);
    const still = paper(G.PAPER.calendar, PW, PH, { seed: 4 });
    const turning = paper(G.PAPER.calendar, PW, PH, { seed: 4 });
    const under = new Mesh(pageGeo, still);
    pageFace.add(under);
    const flipper = new Group();
    pageFace.add(flipper);
    const page = new Mesh(pageGeo, turning);
    page.position.z = 0.0008;
    flipper.add(page);
    const rings = new InstancedMesh(geo(new TorusGeometry(0.0055, 0.0011, 6, 16)), brassMat, 5);
    for (let k = 0; k < 5; k++) {
      dummy.position.set(-0.04 + k * 0.02, TOP + 0.001, 0);
      dummy.rotation.set(0, Math.PI / 2, 0);
      dummy.updateMatrix();
      rings.setMatrixAt(k, dummy.matrix);
    }
    cal.add(rings);
    const FLIPS = 6;
    return {
      casters: [{ obj: cal, size: 0.2 }],
      update(p) {
        const { lift, tf } = phases(p);
        cal.position.y = lift * 0.075;
        cal.rotation.x = lift * 0.1;
        const e = 1 - Math.pow(1 - ramp(tf, 0.06, 0.84), 2.2);
        const n = FLIPS * e, idx = Math.floor(n);
        const f = idx >= FLIPS ? 1 : n - idx;
        const ang = Math.PI * 2 - 2 * LEAN;           // up, over the top and down onto the back board (a tent calendar)
        flipper.rotation.x = -ease(f) * ang;
        still.u.uBend.value = 0;
        turning.u.uBend.value = Math.sin(Math.PI * f) * 0.35;
        turning.u.uT.value = Math.min(idx, FLIPS - 1);
        still.u.uT.value = Math.min(idx + 1, FLIPS);
        still.u.uAux.value = idx >= FLIPS ? ramp(tf, 0.86, 0.98) : 0;
        turning.u.uAux.value = 0;
      },
    };
  });

  // 7 · travel bookings — a ticket and a brass world clock lift and turn in the air; the hands sweep to a new zone
  station(6, (g) => {
    const ticket = new Group();
    ticket.position.set(-0.05, 0, 0.04);
    g.add(ticket);
    const spin = new Group();
    ticket.add(spin);
    spin.add(new Mesh(geo(new PlaneGeometry(0.16, 0.066)), paper(G.PAPER.ticket, 0.16, 0.066, { seed: 6 })));
    const clock = new Group();
    clock.position.set(0.085, 0, -0.035);
    g.add(clock);
    const face = new Group();
    clock.add(face);
    face.add(new Mesh(geo(new TorusGeometry(0.041, 0.0048, 14, 56)), brassMat));
    const dial = new Mesh(geo(new PlaneGeometry(0.084, 0.084)), paper(G.PAPER.clock, 0.084, 0.084, { seed: 8 }));
    dial.position.z = -0.001;
    face.add(dial);
    const handGeo = geo(new BoxGeometry(1, 1, 1));
    handGeo.translate(0, 0.5, 0);
    const hands = new InstancedMesh(handGeo, brassMat, 2);
    face.add(hands);
    return {
      casters: [{ obj: ticket, size: 0.18 }, { obj: clock, size: 0.12 }],
      update(p) {
        const { lift, tf } = phases(p);
        flat(ticket, 0.0006 + lift * 0.13);
        ticket.rotation.x = -Math.PI / 2 + lift * 1.0;
        spin.rotation.y = ease(ramp(tf, 0.1, 0.75)) * Math.PI * 2;
        spin.rotation.z = Math.sin(Math.PI * tf) * 0.18;
        flat(clock, 0.0055 + lift * 0.12);
        clock.rotation.x = -Math.PI / 2 + lift * 1.35;
        face.rotation.y = ease(ramp(tf, 0.15, 0.85)) * Math.PI * 2;
        const sweep = ease(ramp(tf, 0.2, 0.9));
        const set = (k: number, len: number, w: number, a: number) => {
          dummy.position.set(0, 0, 0.0012 + k * 0.0006);
          dummy.rotation.set(0, 0, a);
          dummy.scale.set(w, len, 0.0012);
          dummy.updateMatrix();
          hands.setMatrixAt(k, dummy.matrix);
        };
        set(0, 0.022, 0.0032, -(2.1 + sweep * Math.PI * 0.75));
        set(1, 0.033, 0.0022, -(0.4 + sweep * Math.PI * 6));
        hands.instanceMatrix.needsUpdate = true;
      },
    };
  });

  // 8 · certified translation — a beam crosses from the first sheet to the second; its lines morph Arabic → English
  station(7, (g) => {
    const W = 0.118, H = 0.163;
    const a = new Group(), b = new Group();
    a.position.set(-0.072, 0, 0); b.position.set(0.072, 0, 0);
    g.add(a, b);
    a.add(new Mesh(geo(new PlaneGeometry(W, H)), paper(G.PAPER.translate, W, H, { seed: 11, tint: tints[7] })));
    const bMat = paper(G.PAPER.translate, W, H, { seed: 11, tint: tints[7] });
    b.add(new Mesh(geo(new PlaneGeometry(W, H)), bMat));
    const K = 34;
    const bp = new Float32Array(K * 3), bc = new Float32Array(K * 3), bs = new Float32Array(K);
    const beamGeo = geo(new BufferGeometry());
    beamGeo.setAttribute('position', new BufferAttribute(bp, 3));
    beamGeo.setAttribute('aColor', new BufferAttribute(bc, 3));
    beamGeo.setAttribute('aSize', new BufferAttribute(bs, 1));
    const bm = sparkMat(); sparks.push(bm);
    const beam = new Points(beamGeo, bm);
    beam.frustumCulled = false;
    beam.renderOrder = 6;
    g.add(beam);
    const A = new Vector3(), Bv = new Vector3(), M = new Vector3();
    return {
      casters: [{ obj: a, size: 0.2 }, { obj: b, size: 0.2 }],
      update(p) {
        const { lift, tf } = phases(p);
        for (const [o, s] of [[a, -1], [b, 1]] as [Group, number][]) {
          flat(o, 0.0006 + lift * 0.1);
          o.rotation.x = -Math.PI / 2 + lift * 1.0;
          o.rotation.z = -s * lift * 0.22;
        }
        bMat.u.uT.value = ramp(tf, 0.16, 0.86);
        a.updateMatrix(); b.updateMatrix();
        A.set(0.02, 0.02, 0.01).applyMatrix4(a.matrix);
        Bv.set(-0.02, 0.02, 0.01).applyMatrix4(b.matrix);
        M.copy(A).add(Bv).multiplyScalar(0.5).add(tmpV2.set(0, 0.07, 0.02));
        const on = ramp(tf, 0.06, 0.16) * (1 - ramp(tf, 0.82, 0.92));
        for (let k = 0; k < K; k++) {
          const s = (tf * 2.4 + k / K) % 1, q = 1 - s;
          bp[k * 3] = A.x * q * q + M.x * 2 * q * s + Bv.x * s * s + Math.sin(k * 3.1 + s * 9) * 0.004;
          bp[k * 3 + 1] = A.y * q * q + M.y * 2 * q * s + Bv.y * s * s + Math.cos(k * 1.7 + s * 7) * 0.004;
          bp[k * 3 + 2] = A.z * q * q + M.z * 2 * q * s + Bv.z * s * s;
          const v = Math.sin(Math.PI * s) * on * (0.6 + rnd(k) * 0.9);
          bc[k * 3] = tints[7].r * v * 2.2; bc[k * 3 + 1] = tints[7].g * v * 2.2; bc[k * 3 + 2] = tints[7].b * v * 2.2;
          bs[k] = 1.2 + rnd(k + 3) * 1.6;
        }
        beamGeo.attributes.position.needsUpdate = true;
        beamGeo.attributes.aColor.needsUpdate = true;
      },
    };
  });

  // 9 · corporate & delegation visas — a pile of badges rises, fans out and lines up side by side like a team
  station(8, (g) => {
    const BWd = 0.052, BHd = 0.078, K = 5;
    const badgeGeo = geo(new PlaneGeometry(BWd, BHd));
    const seeds = new Float32Array(K).map((_, k) => k);
    badgeGeo.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 1));
    badgeGeo.setAttribute('aBend', new InstancedBufferAttribute(new Float32Array(K), 1));
    const badges = new InstancedMesh(badgeGeo, paper(G.PAPER.badge, BWd, BHd, { instanced: true, seed: 9 }), K);
    badges.frustumCulled = false;
    g.add(badges);
    const clipGeo = geo(new BoxGeometry(0.017, 0.007, 0.004));
    const clips = new InstancedMesh(clipGeo, chromeMat, K);
    clips.frustumCulled = false;
    g.add(clips);
    const anchor = new Object3D(); g.add(anchor);
    const offset = new Matrix4().makeTranslation(0, BHd / 2 + 0.0015, 0.0015);
    return {
      casters: [{ obj: anchor, size: 0.3 }],
      update(p, t) {
        const { lift, tf, settle } = phases(p);
        let high = 0;
        for (let k = 0; k < K; k++) {
          const s = ramp(tf, 0.04 + k * 0.09, 0.42 + k * 0.09), e = ease(s);
          const row = (k - (K - 1) / 2) * 0.062;
          const pile = { x: (k - 2) * 0.004, y: 0.0007 + k * 0.0008, z: -k * 0.003, r: (k - 2) * 0.14 };
          const up = 0.1 + Math.sin(t * 1.6 + k * 1.3) * 0.003 * lift;
          const x = mix(pile.x, row, e), z = mix(pile.z, 0.02, e);
          const y = mix(pile.y, up, e) + Math.sin(Math.PI * s) * 0.04;
          dummy.position.set(x, mix(y, 0.0007, settle), z);
          dummy.rotation.set(-Math.PI / 2 + mix(0, 1.32, e) * (1 - settle), 0, mix(pile.r, 0, e));
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          high = Math.max(high, dummy.position.y);
          badges.setMatrixAt(k, dummy.matrix);
          clips.setMatrixAt(k, mat4.multiplyMatrices(dummy.matrix, offset));
        }
        badges.instanceMatrix.needsUpdate = true;
        clips.instanceMatrix.needsUpdate = true;
        anchor.position.set(0, high * 0.6, 0.01);
      },
    };
  });

  // ---------- the compass beside «لست متأكدًا…» ----------
  const COMPASS = new Vector3(side * 0.96, PAD_Y, 0.4);
  const compass = new Group();
  compass.position.copy(COMPASS);
  world.add(compass);
  compass.add(new Mesh(lathe([[0, 0], [0.055, 0], [0.058, 0.004], [0.056, 0.011], [0.05, 0.012], [0.049, 0.006], [0, 0.006]], 48), brassMat));
  const rose = new Mesh(geo(new CircleGeometry(0.049, 48)), paper(G.PAPER.compass, 0.098, 0.098, { seed: 12 }));
  rose.position.y = 0.0068;
  rose.rotation.x = -Math.PI / 2;
  compass.add(rose);
  const needle = new Mesh(merged([
    at(new ConeGeometry(0.0045, 0.04, 4), 0, 0, -0.02, -Math.PI / 2),
    at(new ConeGeometry(0.0045, 0.04, 4), 0, 0, 0.02, Math.PI / 2),
  ]), own(new MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.25, metalness: 0.3, roughness: 0.35 })));
  needle.position.y = 0.0105;
  needle.scale.set(1, 0.35, 1);
  compass.add(needle);

  // ---------- soft blob shadows ----------
  const casters: Caster[] = [{ obj: lampBase, size: 0.28 }, { obj: compass, size: 0.16 }];
  stations.forEach((s) => casters.push(...s.casters));
  const blobGeo = geo(new PlaneGeometry(1, 1));
  blobGeo.rotateX(-Math.PI / 2);
  const blobs = new InstancedMesh(blobGeo, own(new ShaderMaterial({
    vertexShader: G.blobVertex, fragmentShader: G.blobFragment, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  })), casters.length);
  blobs.frustumCulled = false;
  blobs.renderOrder = 1;
  const bc = new Color();
  for (let k = 0; k < casters.length; k++) blobs.setColorAt(k, bc.setRGB(0, 0.6, 0));
  world.add(blobs);

  // =====================================================================================
  // the finish pass
  // =====================================================================================
  let target: WebGLRenderTarget | null = null;
  const scene = new Scene();
  const flatCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const finish = own(new ShaderMaterial({
    vertexShader: G.finishVertex, fragmentShader: G.finishFragment, depthTest: false, depthWrite: false,
    uniforms: {
      tScene: { value: null as Texture | null }, uRes: { value: new Vector2(1, 1) }, uFocus: { value: new Vector2(0.5, 0.5) },
      uTime: { value: 0 }, uExposure: { value: 1.35 }, uBlur: { value: 0.6 }, uVig: { value: 0.55 }, uGrain: { value: 0.03 },
      uBloom: { value: 0.55 }, uFade: { value: 1 }, uNavy: { value: navyD }, uScale: { value: new Vector2(1, 1) },
    },
  }));
  const screen = new Mesh(geo(new PlaneGeometry(2, 2)), finish);
  screen.frustumCulled = false;
  scene.add(screen);

  // =====================================================================================
  // camera poses (a crane: the goal is eased, never cut)
  // =====================================================================================
  interface Pose { pos: Vector3; look: Vector3; fov: number; shift: number; rise: number; aim: Vector3; cone: number; blur: number }
  const pose = (): Pose => ({ pos: new Vector3(), look: new Vector3(), fov: 32, shift: 0, rise: 0, aim: new Vector3(), cone: 0.4, blur: 0.6 });
  const lerpPose = (o: Pose, a: Pose, b: Pose, f: number) => {
    o.pos.copy(a.pos).lerp(b.pos, f); o.look.copy(a.look).lerp(b.look, f); o.aim.copy(a.aim).lerp(b.aim, f);
    o.fov = mix(a.fov, b.fov, f); o.shift = mix(a.shift, b.shift, f); o.rise = mix(a.rise, b.rise, f);
    o.cone = mix(a.cone, b.cone, f); o.blur = mix(a.blur, b.blur, f);
    return o;
  };
  let tall = false, aspect = 1, width = 2, height = 2;
  const centred = () => !!desk.poster;            // stills: the subject in the middle (the layout places them)
  const heroPose = (o: Pose, push: number) => {
    if (tall) {
      o.pos.set(0, mix(1.9, 1.5, push), mix(1.5, 1.2, push)); o.look.set(0, 0, -0.14); o.fov = 50; o.shift = 0; o.rise = 0.16;
    } else {
      o.pos.set(side * 0.1, mix(1.05, 0.78, push), mix(1.62, 1.25, push)); o.look.set(0, 0.12, -0.3); o.fov = 34; o.shift = centred() ? 0 : 0.17; o.rise = 0;
    }
    o.aim.set(0, 0, -0.1); o.cone = 0.98; o.blur = 0.45;
    return o;
  };
  const stationPose = (o: Pose, a: number, crane = 0) => {
    const dir = tmpV.set(Math.sin(a), 0, Math.cos(a));
    const Pt = tmpV2.copy(dir).multiplyScalar(ARC_R).add(LAMP);
    const d = tall ? 0.78 : 0.6, h = (tall ? 0.44 : 0.34) + crane;
    o.pos.copy(Pt).addScaledVector(dir, d).addScaledVector(UP, h);
    o.look.copy(Pt).addScaledVector(UP, tall ? 0.05 : 0.07);
    o.aim.copy(Pt).addScaledVector(UP, 0.04);
    o.fov = tall ? 44 : 32; o.shift = tall || centred() ? 0 : 0.2; o.rise = tall ? 0.14 : 0;
    o.cone = 0.36; o.blur = 1;
    return o;
  };
  const unsurePose = (o: Pose) => {
    o.look.copy(COMPASS).add(tmpV.set(0, 0, -0.04));
    o.pos.copy(COMPASS).add(tmpV.set(-side * 0.12, tall ? 0.9 : 0.58, tall ? 0.6 : 0.46));
    o.aim.copy(COMPASS); o.fov = tall ? 44 : 34; o.shift = tall ? 0 : 0.2; o.rise = tall ? 0.14 : 0; o.cone = 0.3; o.blur = 0.85;
    return o;
  };
  const ctaPose = (o: Pose, f: number) => {
    o.pos.set(0, tall ? 1.85 : 1.18, tall ? 0.42 : 0.62); o.look.set(0, 0, -0.16);
    o.aim.set(0, PAD_Y, -0.1); o.fov = tall ? 50 : 38; o.shift = 0; o.rise = 0; o.cone = mix(0.5, tall ? 0.3 : 0.26, f); o.blur = 0.55;
    return o;
  };
  const A = pose(), B = pose(), goal = pose(), cur = pose();
  let first = true;

  /** the progress of every station (0 before its section · 1 after it) and the goal pose, from bridge.desk */
  const prog = new Float32Array(N);
  const last = new Float32Array(N).fill(-1);
  let activeStation = -1, activeAmt = 0;
  const read = () => {
    const shots = desk.shots;
    activeStation = -1; activeAmt = 0;
    const poster = desk.poster;
    if (poster) {
      const m = /^svc-(\d)$/.exec(poster);
      const s = m ? Number(m[1]) : -1;
      for (let i = 0; i < N; i++) prog[i] = poster === 'cta' ? 1 : s < 0 ? 0 : i < s ? 1 : i > s ? 0 : STILL_P[s];
      if (s >= 0) { stationPose(goal, angleOf(s, side)); activeStation = s; activeAmt = 1; }
      else if (poster === 'cta') ctaPose(goal, 1);
      else heroPose(goal, 0);
      return;
    }
    const shot = clamp(desk.shot, 0, Math.max(shots.length - 0.001, 0));
    const idx = Math.floor(shot), f = shot - idx, name = shots[idx] ?? 'hero';
    let k = 0, svcIdx = -1;                        // which station this section is
    for (let i = 0; i < shots.length; i++) if (shots[i] === 'svc') {
      prog[k] = i < idx ? 1 : i > idx ? 0 : f;
      if (i <= idx) svcIdx = k;
      k++;
    }
    if (name === 'hero') heroPose(goal, desk.push);
    else if (name === 'intro') lerpPose(goal, heroPose(A, 1), stationPose(B, angleOf(0, side)), ease(f));
    else if (name === 'svc') {
      const i = svcIdx;
      const arrive = i === 0 ? 1 : ease(clamp(f / 0.22));
      const a = mix(angleOf(Math.max(i - 1, 0), side), angleOf(i, side), arrive);
      stationPose(goal, a, Math.sin(Math.PI * arrive) * 0.07);
      goal.pos.addScaledVector(tmpV.set(Math.sin(a), 0, Math.cos(a)), -0.05 * f);    // a slow push-in while it works
      activeStation = i; activeAmt = clamp(Math.min(f / 0.15, (1 - f) / 0.12));
    } else if (name === 'unsure') lerpPose(goal, stationPose(A, angleOf(N - 1, side)), unsurePose(B), ease(clamp(f / 0.45)));
    else lerpPose(goal, unsurePose(A), ctaPose(B, desk.final), ease(clamp(f / 0.55)));
  };

  // =====================================================================================
  // state
  // =====================================================================================
  let ready = false, litAt = -1, level = 0;
  // the target only grows: when the render scale steps down the world is drawn into a corner of it (its viewport) and the
  // finish pass samples that corner — reallocating a 4× MSAA target on every step made a long frame each time
  const fit = () => {
    if (!target) return;
    if (width > target.width || height > target.height) target.setSize(Math.max(width, target.width), Math.max(height, target.height));
    target.viewport.set(0, 0, width, height);
    finish.uniforms.uScale.value.set(width / target.width, height / target.height);
  };
  let needleA = 0.8, needleV = 0;
  const pointer = { x: 0, y: 0 };
  const ndc = new Vector3(), right = new Vector3(), bulbW = new Vector3(), aimL = new Vector3();
  const downAxis = new Vector3(0, -1, 0);
  const focusV = new Vector2();
  let drawn = 0;
  const lampLevel = (t: number) => {
    if (desk.poster) return desk.poster === 'hero' ? 0 : 1;
    if (!desk.lit) return 0;
    if (litAt < 0) litAt = drawn === 0 ? -100 : t;    // already lit when the canvas arrives: no second click
    const s = t - litAt;
    if (s > 0.62) return 1;
    // the click: a short flicker, then the bulb settles
    return s < 0.05 ? s / 0.05 * 0.7 : s < 0.11 ? 0.12 : s < 0.2 ? 0.85 : s < 0.27 ? 0.35 : 0.35 + ramp(s, 0.27, 0.62) * 0.65;
  };

  const aimShade = (targetW: Vector3) => {
    // the head turns toward the target (yaw), the shade points its mouth at it (exact: a quaternion from −y)
    head.rotation.y = Math.atan2(targetW.x - head.position.x, targetW.z - head.position.z);
    head.updateMatrixWorld(true);
    aimL.copy(targetW);
    shade.parent!.worldToLocal(aimL).sub(shade.position).normalize();
    shade.quaternion.setFromUnitVectors(downAxis, aimL);
    shade.updateMatrixWorld(true);
  };

  return {
    host,
    scene,
    camera: flatCam,
    ready: () => ready,

    async prepare(renderer: WebGLRenderer) {
      // the four textures (fetched as blobs, decoded off the main thread)
      const load = async (url: string, tex: Texture) => {
        const blob = await (await fetch(url)).blob();
        tex.image = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
        tex.minFilter = LinearMipmapLinearFilter;
        tex.needsUpdate = true;
      };
      await Promise.all([
        load('/media/img/desk-wood.webp', woodTex), load('/media/img/desk-wood-n.webp', woodN),
        load('/media/img/desk-leather.webp', leatherTex), load('/media/img/desk-leather-n.webp', leatherN),
      ]);
      for (const t of [woodTex, woodN, leatherTex, leatherN]) renderer.initTexture(t);

      // the environment: a small dark room with a warm panel where the lamp is and the blue window behind the desk
      const room = new Scene();
      room.background = navy.clone().multiplyScalar(0.3);
      const box = new Mesh(new BoxGeometry(8, 5, 8), new MeshBasicMaterial({ color: navy.clone().multiplyScalar(0.35), side: BackSide }));
      const lampPanel = new Mesh(new PlaneGeometry(0.8, 0.8), new MeshBasicMaterial({ color: warm.clone().multiplyScalar(4), side: DoubleSide }));
      lampPanel.position.set(0, 1.3, -0.4); lampPanel.rotation.x = Math.PI / 2;
      const winPanel = new Mesh(new PlaneGeometry(3.4, 1.6), new MeshBasicMaterial({ color: accent.clone().multiplyScalar(0.55), side: DoubleSide }));
      winPanel.position.set(0, 1.1, -3.5);
      const fill = new Mesh(new PlaneGeometry(2, 1), new MeshBasicMaterial({ color: paperC.clone().multiplyScalar(0.25), side: DoubleSide }));
      fill.position.set(0, 1.2, 3.5);
      room.add(box, lampPanel, winPanel, fill);
      const pmrem = new PMREMGenerator(renderer);
      const env = own(pmrem.fromScene(room, 0.04));
      pmrem.dispose();
      room.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as Material).dispose(); } });
      world.environment = env.texture;
      world.environmentIntensity = 0.55;

      const float = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
      target = own(new WebGLRenderTarget(Math.max(width, 2), Math.max(height, 2), {
        type: float ? HalfFloatType : UnsignedByteType, depthBuffer: true, stencilBuffer: false, samples: 4,
        minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true,
      }));
      finish.uniforms.tScene.value = target.texture;
      fit();

      // compile with the target bound (the programs then match the real draw: linear output, no tone mapping) …
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      const compiling = renderer.compileAsync(world, camera);
      renderer.setRenderTarget(before);
      await compiling;
      // … then one full draw with culling off: every buffer, texture and mip reaches the GPU now, not mid-scroll
      for (let i = 0; i < N; i++) stations[i].update(0.55, 0);
      const culled: Object3D[] = [];
      world.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
      renderer.setRenderTarget(target);
      renderer.render(world, camera);
      renderer.setRenderTarget(before);
      culled.forEach((o) => { o.frustumCulled = true; });
      last.fill(-1);                                // the upload draw posed every object mid-air: pose them all again
      ready = true;
    },

    update(t, deltaMs) {
      const dt = Math.min(deltaMs, 50) / 1000;
      const still = !!desk.poster;
      const now = still ? 12.4 : t;
      tall = desk.compact || aspect < 0.85;
      if (desk.poster.startsWith('svc')) tall = false;

      // pointer (a breath of the camera and the light; touch never writes it)
      const pk = 1 - Math.exp(-dt / 0.7);
      pointer.x += ((still ? 0 : desk.pointer.x) - pointer.x) * pk;
      pointer.y += ((still ? 0 : desk.pointer.y) - pointer.y) * pk;

      read();
      const k = first || still ? 1 : 1 - Math.exp(-dt / 0.32);
      first = false;
      lerpPose(cur, cur, goal, k);

      // the stations: only those whose progress moved, and the one at work (and its neighbours: their idle motion)
      for (let i = 0; i < N; i++) {
        if (prog[i] === last[i] && Math.abs(i - activeStation) > 1 && !still) continue;
        last[i] = prog[i];
        stations[i].update(prog[i], now);
      }

      // the camera
      camera.fov = cur.fov;
      camera.aspect = aspect;
      camera.position.copy(cur.pos);
      camera.lookAt(cur.look);
      right.set(1, 0, 0).applyQuaternion(camera.quaternion);
      camera.position.addScaledVector(right, pointer.x * 0.035).addScaledVector(UP, pointer.y * 0.02);
      camera.position.x += Math.sin(now * 0.21) * 0.006; camera.position.y += Math.sin(now * 0.17 + 1) * 0.004;
      camera.lookAt(cur.look);
      camera.setViewOffset(width, height, -cur.shift * side * width, cur.rise * height, width, height);
      camera.updateMatrixWorld();

      // the lamp: aim, level, cone
      level = lampLevel(now);
      tmpV.copy(cur.aim).addScaledVector(right, pointer.x * 0.04);
      aimShade(tmpV);
      bulb.getWorldPosition(bulbW);
      spot.position.copy(bulbW);
      spot.target.position.copy(tmpV);
      spot.target.updateMatrixWorld();
      const spread = desk.poster ? 1 : ramp(now - litAt, 0.1, 1.5);
      spot.angle = mix(0.22, cur.cone, desk.lit || still ? spread : 0);
      spot.penumbra = 0.82;
      spot.intensity = level * 3.2 * mix(1, 0.98 / Math.max(spot.angle, 0.3), clamp((0.98 - spot.angle) / 0.7) * 0.6);
      bulbMat.color.copy(warm).multiplyScalar(0.06 + level * 9);
      innerMat.color.copy(warm).multiplyScalar(0.04 + level * 1.4);
      const dist = bulbW.distanceTo(tmpV);
      const rBottom = Math.tan(spot.angle) * dist * 0.92;
      cone.scale.set(rBottom / CONE_R, dist / CONE_LEN, rBottom / CONE_R);
      coneMat.uniforms.uLevel.value = level;
      dustMat.uniforms.uLevel.value = level;
      dustMat.uniforms.uTime.value = now;
      dustMat.uniforms.uLampPos.value.copy(bulbW);
      dustMat.uniforms.uLampDir.value.copy(tmpV).sub(bulbW).normalize();
      dustMat.uniforms.uCos.value = Math.cos(spot.angle);
      windowMat.uniforms.uTime.value = now;

      // the bounce: the lamp's light thrown back from the pad onto the faces the camera sees — warm, tinted with the
      // active service's emblem colour while it works (the lamp itself stands behind the objects, it gives the rim)
      const ai = activeStation;
      if (ai >= 0) {
        const { tf } = phases(prog[ai]);
        const a = angleOf(ai, side), work = still ? 0.8 : Math.sin(Math.PI * tf);
        tintLight.color.copy(warm).lerp(tints[ai], 0.1 + 0.25 * work);
        tintLight.intensity = level * activeAmt * (0.3 + 0.12 * work);
        tintLight.position.copy(stations[ai].group.position)
          .addScaledVector(tmpV.set(Math.sin(a), 0, Math.cos(a)), 0.42)
          .addScaledVector(tmpV2.set(Math.cos(a), 0, -Math.sin(a)), -0.16 * side)
          .add(tmpV.set(0, 0.38, 0));
      } else tintLight.intensity *= 0.9;

      // the compass needle: a damped swing toward north when «لست متأكدًا…» arrives
      const unsure = desk.shots[Math.floor(desk.shot)] === 'unsure' || desk.shots[Math.floor(desk.shot)] === 'cta';
      const goalA = unsure ? -0.35 * side : 0.9 * side;
      needleV += (-(needleA - goalA) * 26 - needleV * 2.6) * dt;
      needleA += needleV * dt;
      needle.rotation.y = still ? 0 : needleA;

      // soft shadows under everything that can lift
      world.updateMatrixWorld();
      casters.forEach((c, i) => {
        c.obj.getWorldPosition(tmpV);
        const h = clamp((tmpV.y - PAD_Y) / 0.18);
        dummy.position.set(tmpV.x, PAD_Y + 0.0008, tmpV.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(c.size * (1 + h * 1.6));
        dummy.updateMatrix();
        blobs.setMatrixAt(i, dummy.matrix);
        blobs.setColorAt(i, bc.setRGB(h, 0.62 * (1 - h * 0.7), 0));
      });
      blobs.instanceMatrix.needsUpdate = true;
      blobs.instanceColor!.needsUpdate = true;

      // the finish: the focus band follows the active object
      const focusTarget = ai >= 0 ? stations[ai].casters[0].obj : null;
      if (focusTarget) focusTarget.getWorldPosition(ndc); else ndc.copy(cur.aim);
      ndc.project(camera);
      const fu = finish.uniforms;
      fu.uFocus.value.lerp(focusV.set(ndc.x * 0.5 + 0.5, ndc.y * 0.5 + 0.5), still ? 1 : 0.12);
      fu.uBlur.value = cur.blur;
      fu.uTime.value = now;
      sparks.forEach((m) => { m.uniforms.uScale.value = height * 0.0035; });
      dustMat.uniforms.uSize.value = height * 0.004;
    },

    prerender(renderer: WebGLRenderer) {
      if (!target) return;
      drawn++;
      renderer.setRenderTarget(target);
      renderer.render(world, camera);
      renderer.setRenderTarget(null);
    },

    resize(w, h) {
      width = Math.max(w, 2); height = Math.max(h, 2); aspect = width / height;
      fit();
      finish.uniforms.uRes.value.set(width, height);
    },

    dispose() {
      keep.forEach((d) => d.dispose());
      world.environment = null;
    },
  };
}
