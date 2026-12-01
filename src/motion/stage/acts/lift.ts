/**
 * Act "lift" — «تأشيرات العمل», «المصعد الزجاجي» / "The Glass Lift" (docs/work-creative-treatment.md).
 * A glass lift rising through an endless atrium at night, built in code: floors of warm offices around the shaft (ONE
 * instanced quad per bay, an interior-mapping shader draws the office behind it), steel, glass and polished stone, the
 * Visa blue as the night's rim light. The camera rides inside the car. On the way: the work-visa floor (a job offer letter
 * signs itself with a stroke of light and folds into a generic work-permit card; skill tokens orbit it), a pause between
 * floors (the chooser), the job-seeker floor (the doors open on a gallery corridor whose doors open one after another,
 * each on a city glow; a compass chooses), the real cities behind a wall of glass (the destinations: one photo per
 * country on a backdrop behind the curtain wall, crossfading as the names light up), the climb into the clouds, and the
 * rooftop at sunrise (the call).
 *
 * ONE host for the whole page (`.lift__stage`, CSS sticky). The scenes write bridge.lift; this act only draws. The car's
 * height comes from liftFloor() in bridge.ts — the same function the DOM floor counter reads.
 * Solid 3D: the world goes into the act's own render target (depth, 4× MSAA, half float, mipmaps) in `prerender`; the act's
 * `scene` is ONE finish pass (ACES, bloom from the mips, the mist of the clouds, vignette, grain).
 * Lights never change in number (nothing recompiles): the car's ceiling light (point), the night rim / the sun
 * (directional), a hemisphere fill. Steel and stone reflect an environment built in code (PMREM, two rooms: the night
 * atrium and the dawn above the clouds — swapped under the mist). No shadow maps. The only downloads are the city photos
 * (LIFT_PHOTOS in bridge.ts): fetched when the visitor nears the destinations, one or two countries ahead, decoded off the
 * main thread (createImageBitmap) and uploaded in idle time, a few at a time (the far ones are released). Until the
 * first one is ready the procedural skylines stand in.
 * BUDGET ≤ 60 draw calls (≈ 30 in view); every program, texture and buffer reaches the GPU in `prepare`.
 * RTL: the whole world is mirrored (root.scale.x = side): the doors open on the reading side, the camera turns with it.
 */
import {
  AdditiveBlending, BackSide, BoxGeometry, BufferGeometry, CircleGeometry, Color, CylinderGeometry, DataTexture,
  DirectionalLight, DoubleSide, Float32BufferAttribute, Group, HalfFloatType, HemisphereLight, InstancedBufferAttribute,
  InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D,
  OrthographicCamera, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Points, RepeatWrapping,
  RGBAFormat, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace, Texture as Tex, TorusGeometry, UnsignedByteType, Vector2,
  Vector3, WebGLRenderTarget,
  type Material, type Texture, type WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Act } from '../stage';
import { lift, LIFT, liftFloor, liftPhoto, type LiftShot } from '../bridge';
import * as G from '../shaders/lift.glsl';
import { token } from './util';

const clamp = (v: number, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const ramp = (v: number, a: number, b: number) => smooth(clamp((v - a) / (b - a)));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const hashStr = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973; return h / 9973; };
const UP = new Vector3(0, 1, 0);

// ---------- the building (metres, unmirrored: the car's doors face +x) ----------
const FH = LIFT.floorH;
const SLAB = 0.42;
const AX = 10.5;                 // atrium half width (glazing of the side offices)
const ZF = -21;                  // far glazing
const ZN = 2.8;                  // the near wall (behind the car)
const GZ = 0.2;                  // front edge of the near galleries
const WALK = 1.2;                // walkway between each balustrade and its office glazing
const CZ = 1.5;                  // the car's centre (z)
const J = LIFT.seekerFloor;
const GLASS = LIFT.glassFrom;
const TOP = LIFT.top;
const ROOF_Y = LIFT.roof * FH;
const CLOUD_Y = 330;
const BAY_W = 3.5, BAY_H = FH - SLAB, BAY_D = 7;
const CORR = AX + 12.4;          // end of the job seeker floor's corridor
const ALL: LiftShot[] = ['hero', 'work', 'choose', 'seeker', 'dest', 'unsure', 'cta'];
/** stills (css tier): the progress at which each section is rendered */
const STILL: Record<string, number> = { hero: 0, work: 0.87, choose: 0.5, seeker: 0.82, dest: 0.5, cta: 0.92 };
/** skyline character per destination (no landmark: only how tall, how dense, how wide the blocks are) */
const TALL = ['US', 'CA', 'AU', 'MY', 'GB'];
const LOW = ['AT', 'PT'];

export function createLiftAct(host: HTMLElement): Act {
  const keep: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(x: T) => { keep.push(x); return x; };
  const side = lift.side;

  // ---------- colours (tokens → linear light) ----------
  const lin = (c: Color) => c.clone().convertSRGBToLinear();
  const navyD = token('--color-bg', host);
  const navy = lin(navyD);
  const deep = lin(token('--color-bg-alt', host));
  const brand = lin(token('--color-brand', host));
  const accent = lin(token('--color-accent', host));
  const ink = lin(token('--color-ink', host));
  const amber = lin(token('--color-emblem-work', host));
  const warmWhite = lin(token('--color-ink', host, ['--color-emblem-work', 74]));
  const rose = lin(token('--color-emblem-services', host));
  const brass = lin(token('--color-area-legal', host));
  const emblems = (['visit', 'residence', 'study', 'services', 'translation'] as const).map((k) => lin(token(`--color-emblem-${k}`, host)));
  const paperC = lin(token('--color-ink', host, ['--color-emblem-work', 94]));

  // ---------- the noise texture (value noise, made in code) ----------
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

  // ---------- the world ----------
  const world = new Scene();
  const root = new Group();            // everything that mirrors in RTL
  root.scale.x = side;
  world.add(root);
  root.updateMatrixWorld();
  const camera = new PerspectiveCamera(42, 1, 0.03, 2600);

  // shared uniforms
  const U = {
    uWarm: { value: amber }, uCool: { value: accent }, uNavy: { value: navy }, uWhite: { value: warmWhite },
    uRing: { value: warmWhite.clone().multiplyScalar(1.2) }, uRingAmt: { value: 0.7 }, uFloorH: { value: FH },
    uTime: { value: 0 },
  };

  // standard materials (they reflect the code-built environment)
  const std = (o: ConstructorParameters<typeof MeshStandardMaterial>[0]) => own(new MeshStandardMaterial(o));
  const concrete = std({ color: navy.clone().lerp(ink, 0.13), roughness: 0.8, metalness: 0 });
  const steel = std({ color: navy.clone().lerp(ink, 0.62), roughness: 0.28, metalness: 1 });
  const dark = std({ color: brand.clone().lerp(ink, 0.08).multiplyScalar(0.75), roughness: 0.24, metalness: 1 });
  const stone = std({ color: brand.clone().multiplyScalar(0.5).lerp(ink, 0.03), roughness: 0.16, metalness: 0 });
  const plaster = std({ color: navy.clone().lerp(ink, 0.16), roughness: 0.9, metalness: 0 });
  const lacquer = std({ color: brand.clone().lerp(ink, 0.05), roughness: 0.32, metalness: 0.1 });
  const bronze = std({ color: brass.clone().multiplyScalar(0.7), roughness: 0.42, metalness: 1 });
  const deckMat = std({ color: brand.clone().multiplyScalar(0.55).lerp(ink, 0.05), roughness: 0.32, metalness: 0 });
  const lightMat = own(new MeshBasicMaterial({ color: warmWhite.clone().multiplyScalar(3.2) }));
  const coveMat = own(new MeshBasicMaterial({ color: amber.clone().lerp(warmWhite, 0.5).multiplyScalar(1.7) }));
  const glass = (refl: number, edge: number, tint: number) => own(new ShaderMaterial({
    vertexShader: G.glassVertex, fragmentShader: G.glassFragment, transparent: true, depthWrite: false,
    blending: AdditiveBlending, side: DoubleSide,
    uniforms: { ...U, uRefl: { value: refl }, uEdge: { value: edge }, uTint: { value: tint } },
  }));

  // geometry helpers (all indexed with position · normal · uv, so they merge)
  const B = (w: number, h: number, d: number, x: number, y: number, z: number) => new BoxGeometry(w, h, d).translate(x, y, z);
  const P = (w: number, h: number, x: number, y: number, z: number, ry = 0) => { const g = new PlaneGeometry(w, h); if (ry) g.rotateY(ry); return g.translate(x, y, z); };
  const merge = (parts: BufferGeometry[]) => { const g = own(mergeGeometries(parts, false)!); parts.forEach((p) => p.dispose()); return g; };
  const mesh = (g: BufferGeometry, m: Material, parent: Object3D = root) => { const o = new Mesh(g, m); parent.add(o); return o; };
  /** glass panels along a straight line (x fixed or z fixed), one quad per panel so every panel has polished edges */
  const panels = (out: BufferGeometry[], a: [number, number], b: [number, number], y: number, h: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      const x0 = mix(a[0], b[0], t0), x1 = mix(a[0], b[0], t1), z0 = mix(a[1], b[1], t0), z1 = mix(a[1], b[1], t1);
      const len = Math.hypot(x1 - x0, z1 - z0) - 0.02;
      out.push(P(len, h, (x0 + x1) / 2, y + h / 2, (z0 + z1) / 2, a[1] === b[1] ? 0 : Math.PI / 2));
    }
  };

  // ======================================================================================================
  // the atrium: slabs, columns, the near wall, balustrades, the curtain wall, coves of light, the lobby floor
  // ======================================================================================================
  const conc: BufferGeometry[] = [], stl: BufferGeometry[] = [], cove: BufferGeometry[] = [], gl: BufferGeometry[] = [];
  for (let k = 1; k <= TOP + 1; k++) {
    const y = k * FH, yc = y - SLAB / 2, far = k <= GLASS;
    if (far) {
      conc.push(B(2 * AX, SLAB, WALK + 0.4, 0, yc, ZF + (WALK - 0.4) / 2));
      cove.push(B(2 * AX - 2 * WALK, 0.025, 0.03, 0, y - SLAB + 0.02, ZF + WALK - 0.03));
      panels(gl, [-AX + WALK, ZF + WALK], [AX - WALK, ZF + WALK], y, 1.05, 12);
      stl.push(B(2 * AX - 2 * WALK, 0.05, 0.06, 0, y + 1.08, ZF + WALK));
    }
    for (const sx of [-1, 1]) {
      const zs0 = ZF + WALK, len = GZ - zs0;
      conc.push(B(WALK + 0.4, SLAB, len, sx * (AX - WALK / 2 + 0.2), yc, zs0 + len / 2));
      cove.push(B(0.03, 0.025, len, sx * (AX - WALK + 0.03), y - SLAB + 0.02, zs0 + len / 2));
      panels(gl, [sx * (AX - WALK), zs0], [sx * (AX - WALK), GZ], y, 1.05, 13);
      stl.push(B(0.06, 0.05, len, sx * (AX - WALK), y + 1.08, zs0 + len / 2));
      // the near galleries beside the shaft (on the door side of floor J the gallery runs on into the corridor)
      const gx1 = sx > 0 && k === J ? CORR : AX + 0.4, gw = gx1 - 1.35;
      conc.push(B(gw, SLAB, ZN - GZ, sx * (1.35 + gw / 2), yc, (GZ + ZN) / 2));
      cove.push(B(AX - WALK - 1.35, 0.025, 0.03, sx * (1.35 + (AX - WALK - 1.35) / 2), y - SLAB + 0.02, GZ + 0.03));
      panels(gl, [sx * 1.35, GZ], [sx * (AX - WALK), GZ], y, 1.05, 5);
      stl.push(B(AX - WALK - 1.35, 0.05, 0.06, sx * (1.35 + (AX - WALK - 1.35) / 2), y + 1.08, GZ));
    }
  }
  // columns on the glazing lines
  for (let j = 0; j <= 6; j++) conc.push(B(0.4, GLASS * FH, 0.4, -AX + j * BAY_W, (GLASS * FH) / 2, ZF + 0.2));
  for (const sx of [-1, 1]) for (let j = 0; j <= 6; j++) {
    conc.push(B(0.4, (TOP + 1) * FH, 0.4, sx * (AX - 0.2), ((TOP + 1) * FH) / 2, ZF + WALK + (j * (GZ - ZF - WALK)) / 6));
  }
  // the near wall (with the door openings of floor J on the door side)
  const NWT = 0.3, nwz = ZN + NWT / 2, hTop = (TOP + 1) * FH, yJ = J * FH, DOOR_H = 2.3;
  conc.push(B(2 * AX + 0.8, yJ, NWT, 0, yJ / 2, nwz));
  conc.push(B(2 * AX + 0.8, hTop - yJ - 3, NWT, 0, yJ + 3 + (hTop - yJ - 3) / 2, nwz));
  interface Door { x: number; wall: 1 | -1 }    // wall 1 = the near wall (rooms toward +z) · −1 = the atrium side wall
  const doors: Door[] = [];
  for (const x of [2.6, 5.0, 7.4, 9.8]) doors.push({ x, wall: 1 });
  for (const x of [12.0, 14.6, 17.2, 19.8]) { doors.push({ x, wall: 1 }); doors.push({ x: x + 0.35, wall: -1 }); }
  doors.sort((a, b) => a.x - b.x);
  /** a wall band (y from yJ to yJ + 3) along x with openings */
  const wallBand = (out: BufferGeometry[], x0: number, x1: number, z: number, openings: number[]) => {
    let at = x0;
    const add = (a: number, b: number, y0 = 0, y1 = 3) => { if (b - a > 0.01) out.push(B(b - a, y1 - y0, NWT, (a + b) / 2, yJ + (y0 + y1) / 2, z)); };
    for (const x of openings.sort((a, b) => a - b)) { add(at, x - 0.5); add(x - 0.5, x + 0.5, DOOR_H, 3); at = x + 0.5; }
    add(at, x1);
  };
  conc.push(B(AX + 0.4 + 1.35, 3, NWT, (-AX - 0.4 + 1.35) / 2, yJ + 1.5, nwz));
  const corr: BufferGeometry[] = [];
  wallBand(corr, 1.35, CORR, nwz, doors.filter((d) => d.wall === 1).map((d) => d.x));
  wallBand(corr, AX, CORR, GZ - NWT / 2, doors.filter((d) => d.wall === -1).map((d) => d.x));
  corr.push(B(CORR - AX, 0.1, ZN - GZ, (AX + CORR) / 2, yJ + 3.05, (GZ + ZN) / 2));
  // the shaft's rails behind the car
  for (const sx of [-0.85, 0.85]) stl.push(B(0.1, hTop, 0.12, sx, hTop / 2, ZN - 0.08));
  // the curtain wall above the offices on the far side
  const cw0 = GLASS * FH, cwH = hTop - cw0, CWZ = ZF + 0.55, cols = 12, rows = 22;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const w = (2 * AX) / cols, h = cwH / rows;
      gl.push(P(w - 0.04, h - 0.04, -AX + w * (c + 0.5), cw0 + h * (r + 0.5), CWZ));
    }
  }
  for (let c = 0; c <= cols; c++) stl.push(B(0.09, cwH, 0.16, -AX + ((2 * AX) / cols) * c, cw0 + cwH / 2, CWZ));
  for (let r = 0; r <= rows; r++) stl.push(B(2 * AX, 0.07, 0.14, 0, cw0 + (cwH / rows) * r, CWZ));

  mesh(merge(conc), concrete);
  mesh(merge(stl), steel);
  mesh(merge(cove), coveMat);
  const glassStatic = glass(0.85, 0.16, 0.01);
  mesh(merge(gl), glassStatic).renderOrder = 2;
  const lobby = mesh(own(new PlaneGeometry(2 * AX, ZN - ZF).rotateX(-Math.PI / 2).translate(0, -0.003, (ZN + ZF) / 2)), stone);
  lobby.renderOrder = 0;

  // ======================================================================================================
  // office bays: ONE instanced quad per bay, the office drawn behind it by the shader
  // ======================================================================================================
  const bayMat = own(new ShaderMaterial({
    vertexShader: G.bayVertex, fragmentShader: G.bayFragment,
    uniforms: {
      ...U, uSize: { value: new Vector2(BAY_W, BAY_H) }, uDepth: { value: BAY_D }, uLit: { value: 0.42 }, uWave: { value: 0 },
      uFog: { value: 1 }, uWall: { value: ink.clone().lerp(amber, 0.3).multiplyScalar(0.16) }, uCarpet: { value: brand.clone().lerp(amber, 0.12).multiplyScalar(0.8) },
    },
  }));
  const bayList: { x: number; y: number; z: number; ry: number; k: number }[] = [];
  for (let k = 0; k <= TOP; k++) {
    for (let j = 0; j < 6; j++) {
      const zc = ZF + WALK + ((j + 0.5) * (GZ - ZF - WALK)) / 6;
      bayList.push({ x: AX, y: k * FH, z: zc, ry: -Math.PI / 2, k });
      bayList.push({ x: -AX, y: k * FH, z: zc, ry: Math.PI / 2, k });
      if (k < GLASS) bayList.push({ x: -AX + BAY_W * (j + 0.5), y: k * FH, z: ZF, ry: 0, k });
    }
  }
  const bays = new InstancedMesh(own(new PlaneGeometry(1, 1)), bayMat, bayList.length);
  const bayAttr = new Float32Array(bayList.length * 4);
  const dummy = new Object3D();
  bayList.forEach((b, i) => {
    dummy.position.set(b.x, b.y, b.z); dummy.rotation.set(0, b.ry, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
    bays.setMatrixAt(i, dummy.matrix);
    const s = rnd(i * 3.1 + 0.7);
    const th = s < 0.08 ? 2 : s < 0.32 ? rnd(i) * 0.3 : 0.3 + rnd(i * 5.3) * 0.68;   // some stay dark, some are already on
    bayAttr.set([rnd(i * 7.7), b.k, th, rnd(i * 1.9 + 4)], i * 4);
  });
  bays.geometry.setAttribute('aBay', new InstancedBufferAttribute(bayAttr, 4));
  bays.frustumCulled = false;
  root.add(bays);

  // ======================================================================================================
  // the job seeker floor: the gallery corridor, twelve doors, the rooms' city glows and their light on the floor
  // ======================================================================================================
  const corridor = new Group();
  root.add(corridor);
  mesh(merge(corr), plaster, corridor);
  const frames: BufferGeometry[] = [], downs: BufferGeometry[] = [];
  for (const d of doors) {
    const z = d.wall === 1 ? ZN - 0.01 : GZ + 0.01;     // slim architraves, nearly flush with the wall
    frames.push(B(0.05, DOOR_H + 0.05, 0.06, d.x - 0.525, yJ + DOOR_H / 2, z), B(0.05, DOOR_H + 0.05, 0.06, d.x + 0.525, yJ + DOOR_H / 2, z));
    frames.push(B(1.1, 0.05, 0.06, d.x, yJ + DOOR_H + 0.025, z));
  }
  for (let x = 2.4; x < CORR; x += 2.4) downs.push(new CircleGeometry(0.11, 20).rotateX(Math.PI / 2).translate(x, (x > AX ? yJ + 3 : (J + 1) * FH - SLAB) - 0.012, (GZ + ZN) / 2));
  mesh(merge(frames), bronze, corridor);
  mesh(merge(downs), lightMat, corridor);
  const ND = doors.length;
  const doorCols = doors.map((_, i) => (i === ND - 1 ? amber.clone().lerp(warmWhite, 0.15) : emblems[i % emblems.length].clone()));
  const leafGeo = own(new BoxGeometry(0.95, DOOR_H - 0.02, 0.045).translate(0.475, (DOOR_H - 0.02) / 2, 0));
  const leaves = new InstancedMesh(leafGeo, lacquer, ND);
  leaves.frustumCulled = false;
  corridor.add(leaves);
  const roomCol = new Float32Array(ND * 3 + 3);
  doorCols.forEach((c, i) => roomCol.set([c.r * 1.2, c.g * 1.2, c.b * 1.2], i * 3));
  roomCol.set([amber.r * 1.3, amber.g * 1.3, amber.b * 1.3], ND * 3);       // the window at the end of the corridor
  const roomGeo = own(new PlaneGeometry(1, 1));
  roomGeo.setAttribute('aCol', new InstancedBufferAttribute(roomCol, 3));
  const rooms = new InstancedMesh(roomGeo, own(new ShaderMaterial({ vertexShader: G.roomVertex, fragmentShader: G.roomFragment, uniforms: { uNavy: U.uNavy } })), ND + 1);
  doors.forEach((d, i) => {
    // the room's window faces back down the corridor: seen face-on through the opening as the door swings in
    dummy.position.set(d.x + 0.56, yJ + 1.25, d.wall === 1 ? ZN + 1.05 : GZ - 1.05);
    dummy.rotation.set(0, -Math.PI / 2, 0); dummy.scale.set(1.9, 2.5, 1); dummy.updateMatrix();
    rooms.setMatrixAt(i, dummy.matrix);
  });
  dummy.position.set(CORR + 0.1, yJ + 1.5, (GZ + ZN) / 2); dummy.rotation.set(0, -Math.PI / 2, 0); dummy.scale.set(ZN - GZ, 3, 1); dummy.updateMatrix();
  rooms.setMatrixAt(ND, dummy.matrix);
  rooms.frustumCulled = false;
  corridor.add(rooms);
  const spillOpen = new Float32Array(ND);
  const spillGeo = own(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  const spillCol = new Float32Array(ND * 3);
  doorCols.forEach((c, i) => { const m = c.clone().lerp(warmWhite, 0.45); spillCol.set([m.r, m.g, m.b], i * 3); });
  spillGeo.setAttribute('aCol', new InstancedBufferAttribute(spillCol, 3));
  const spillAttr = new InstancedBufferAttribute(spillOpen, 1);
  spillGeo.setAttribute('aOpen', spillAttr);
  const spills = new InstancedMesh(spillGeo, own(new ShaderMaterial({
    vertexShader: G.spillVertex, fragmentShader: G.spillFragment, transparent: true, depthWrite: false, blending: AdditiveBlending,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  })), ND);
  doors.forEach((d, i) => {
    // the quad's v runs from the door (0) across the corridor (1)
    dummy.position.set(d.x, yJ + 0.006, d.wall === 1 ? ZN - 0.85 : GZ + 0.85);
    dummy.rotation.set(0, d.wall === 1 ? 0 : Math.PI, 0); dummy.scale.set(2.0, 1, 1.7); dummy.updateMatrix();
    spills.setMatrixAt(i, dummy.matrix);
  });
  spills.frustumCulled = false;
  spills.renderOrder = 3;
  corridor.add(spills);
  const beamGeo = own(new PlaneGeometry(1, 1).translate(0.5, 0.5, 0));
  beamGeo.setAttribute('aCol', spillGeo.getAttribute('aCol'));
  beamGeo.setAttribute('aOpen', spillAttr);
  const beams = new InstancedMesh(beamGeo, own(new ShaderMaterial({
    vertexShader: G.spillVertex, fragmentShader: G.beamFragment, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
  })), ND);
  doors.forEach((d, i) => {
    // perpendicular to the wall, from the doorway into the corridor (u = 0 at the doorway)
    dummy.position.set(d.x, yJ, d.wall === 1 ? ZN : GZ);
    dummy.rotation.set(0, d.wall === 1 ? Math.PI / 2 : -Math.PI / 2, 0); dummy.scale.set(1.5, DOOR_H + 0.1, 1); dummy.updateMatrix();
    beams.setMatrixAt(i, dummy.matrix);
  });
  beams.frustumCulled = false;
  beams.renderOrder = 3;
  corridor.add(beams);

  // ======================================================================================================
  // the rooftop above the clouds (only drawn at the call)
  // ======================================================================================================
  const roof = new Group();
  roof.visible = false;
  root.add(roof);
  {
    const deck: BufferGeometry[] = [], rail: BufferGeometry[] = [], rg: BufferGeometry[] = [], rl: BufferGeometry[] = [];
    const y = ROOF_Y - 0.25, x0 = -6, x1 = 7.5, z0 = -6, z1 = 9, cx0 = -1.2, cx1 = 1.2, cz0 = CZ - 1.15, cz1 = CZ + 1.15;
    deck.push(B(cx0 - x0, 0.5, z1 - z0, (x0 + cx0) / 2, y, (z0 + z1) / 2), B(x1 - cx1, 0.5, z1 - z0, (cx1 + x1) / 2, y, (z0 + z1) / 2));
    deck.push(B(cx1 - cx0, 0.5, cz0 - z0, 0, y, (z0 + cz0) / 2), B(cx1 - cx0, 0.5, z1 - cz1, 0, y, (cz1 + z1) / 2));
    panels(rg, [x1, z0], [x1, z1], ROOF_Y, 1.1, 10);
    panels(rg, [x0, z0], [x1, z0], ROOF_Y, 1.1, 9);
    panels(rg, [x0, z1], [x1, z1], ROOF_Y, 1.1, 9);
    rail.push(B(0.06, 0.05, z1 - z0, x1, ROOF_Y + 1.13, (z0 + z1) / 2), B(x1 - x0, 0.05, 0.06, (x0 + x1) / 2, ROOF_Y + 1.13, z0), B(x1 - x0, 0.05, 0.06, (x0 + x1) / 2, ROOF_Y + 1.13, z1));
    rl.push(B(0.04, 0.03, z1 - z0, x1 - 0.1, ROOF_Y + 0.02, (z0 + z1) / 2));
    mesh(merge(deck), deckMat, roof);
    mesh(merge(rail), steel, roof);
    mesh(merge(rl), coveMat, roof);
    mesh(merge(rg), glass(0.9, 0.35, 0.01), roof).renderOrder = 2;
  }

  // ======================================================================================================
  // the car: stone floor, steel frame, handrail, ring light, three glass sides, two sliding doors
  // ======================================================================================================
  const car = new Group();
  car.position.set(0, 0, CZ);
  root.add(car);
  {
    const fr: BufferGeometry[] = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) fr.push(B(0.07, 2.64, 0.07, sx * 1.15, 1.32, sz * 1.1));
    for (const y of [0.06, 2.6]) {
      const h = y < 1 ? 0.12 : 0.08;
      fr.push(B(2.37, h, 0.07, 0, y, -1.1), B(2.37, h, 0.07, 0, y, 1.1), B(0.07, h, 2.27, -1.15, y, 0));
      fr.push(B(0.07, h, 0.5, 1.15, y, -0.86), B(0.07, h, 0.5, 1.15, y, 0.86));
    }
    fr.push(B(2.3, 0.04, 2.2, 0, 2.63, 0));
    fr.push(B(0.07, 0.3, 1.26, 1.15, 2.45, 0));
    fr.push(B(0.12, 0.02, 1.26, 1.17, 0.005, 0));
    for (const sx of [-0.85, 0.85]) fr.push(B(0.12, 2.2, 0.08, sx, 1.3, 1.18));
    const rail = (len: number, x: number, z: number, alongX: boolean) => {
      const g = new CylinderGeometry(0.018, 0.018, len, 12).rotateZ(Math.PI / 2);
      if (!alongX) g.rotateY(Math.PI / 2);
      fr.push(g.translate(x, 0.95, z));
    };
    rail(2.05, 0, -1.03, true); rail(2.05, 0, 1.03, true); rail(1.95, -1.08, 0, false);
    for (const [x, z] of [[-0.8, -1.06], [0.8, -1.06], [-0.8, 1.06], [0.8, 1.06], [-1.11, -0.7], [-1.11, 0.7]]) fr.push(B(0.025, 0.025, 0.06, x, 0.95, z));
    mesh(merge(fr), steel, car);
    mesh(own(new BoxGeometry(2.3, 0.12, 2.2).translate(0, -0.06, 0)), stone, car);
    mesh(own(new TorusGeometry(0.62, 0.016, 8, 72).rotateX(Math.PI / 2).translate(0, 2.595, 0)), lightMat, car);
    const g: BufferGeometry[] = [];
    g.push(P(2.26, 2.48, 0, 1.32, -1.1), P(2.26, 2.48, 0, 1.32, 1.1), P(2.16, 2.48, -1.15, 1.32, 0, Math.PI / 2));
    g.push(P(0.46, 2.26, 1.15, 1.25, -0.86, Math.PI / 2), P(0.46, 2.26, 1.15, 1.25, 0.86, Math.PI / 2));
    mesh(merge(g), glass(1.0, 0.4, 0.008), car).renderOrder = 4;
  }
  const leafGlass = glass(1.0, 0.45, 0.01);
  const carDoors = [-1, 1].map((sz) => {
    const leaf = new Group();
    const f: BufferGeometry[] = [B(0.035, 2.28, 0.035, 0, 1.16, -0.29), B(0.035, 2.28, 0.035, 0, 1.16, 0.29), B(0.035, 0.035, 0.6, 0, 0.03, 0), B(0.035, 0.035, 0.6, 0, 2.29, 0)];
    mesh(merge(f), dark, leaf);
    mesh(own(P(0.55, 2.22, 0, 1.16, 0, Math.PI / 2)), leafGlass, leaf).renderOrder = 4;
    leaf.position.set(1.1, 0, sz * 0.3);
    car.add(leaf);
    return leaf;
  });
  const carLight = new PointLight(warmWhite, 6, 8, 2);
  carLight.position.set(0, 2.42, 0);
  car.add(carLight);

  // the chooser's two auras on the front glass
  const auraMat = own(new ShaderMaterial({
    vertexShader: G.auraVertex, fragmentShader: G.auraFragment, transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uCol: { value: accent.clone().lerp(warmWhite, 0.25) }, uAmt: { value: 0 } },
  }));
  const aura = new InstancedMesh(own(new PlaneGeometry(0.86, 1.2)), auraMat, 2);
  [-0.5, 0.5].forEach((x, i) => { dummy.position.set(x, 1.55, -1.07); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); aura.setMatrixAt(i, dummy.matrix); });
  aura.frustumCulled = false;
  aura.renderOrder = 5;
  car.add(aura);

  // ======================================================================================================
  // the letter → the work permit card, the skill tokens, the compass (all in the car)
  // ======================================================================================================
  const SHEET = new Vector2(0.26, 0.368), CARD = new Vector2(0.205, 0.13);
  const sheetMat = own(new ShaderMaterial({
    vertexShader: G.sheetVertex, fragmentShader: G.sheetFragment, side: DoubleSide,
    uniforms: {
      uSheet: { value: SHEET }, uCard: { value: CARD }, uFold1: { value: 0 }, uFold2: { value: 0 }, uMorph: { value: 0 },
      uTime: U.uTime, uFlutter: { value: 1 }, uSign: { value: 0 }, uSheen: { value: 0 }, uGlowSign: { value: 1 },
      uPaper: { value: paperC.clone().multiplyScalar(0.78) }, uInk: { value: brand.clone().multiplyScalar(0.6) }, uBrand: { value: brand }, uAccent: { value: accent },
      uWarm: { value: amber }, uWhite: { value: warmWhite }, uLightPos: { value: new Vector3() }, uLightCol: { value: warmWhite.clone().multiplyScalar(0.55) },
      uAmb: { value: accent.clone().multiplyScalar(0.12).add(navy) },
    },
  }));
  const sheet = new Mesh(own(new PlaneGeometry(1, 1, 8, 36)), sheetMat);
  sheet.frustumCulled = false;
  car.add(sheet);
  const tokGeo = own(new PlaneGeometry(1, 1));
  tokGeo.setAttribute('aTok', new InstancedBufferAttribute(new Float32Array([0, 0, 1, 1, 2, 0, 3, 1, 4, 0]), 2));
  const tokMat = own(new ShaderMaterial({
    vertexShader: G.tokenVertex, fragmentShader: G.tokenFragment, transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uWarm: U.uWarm, uCool: U.uCool, uNavy: U.uNavy, uShow: { value: 1 } },
  }));
  const tokens = new InstancedMesh(tokGeo, tokMat, 5);
  tokens.frustumCulled = false;
  tokens.renderOrder = 6;
  car.add(tokens);

  const compass = new Group();
  car.add(compass);
  mesh(own(new TorusGeometry(0.076, 0.0065, 10, 64)), bronze, compass);
  mesh(own(new CircleGeometry(0.072, 56)), own(new ShaderMaterial({
    vertexShader: G.dialVertex, fragmentShader: G.dialFragment,
    uniforms: { uNavy: U.uNavy, uCool: U.uCool, uWarm: U.uWarm, uWhite: U.uWhite, uR: { value: 0.072 } },
  })), compass);
  const needleGeo = new BufferGeometry();
  needleGeo.setAttribute('position', new Float32BufferAttribute([0.062, 0, 0.004, 0, 0.009, 0.004, 0, -0.009, 0.004, -0.05, 0, 0.004, 0, -0.009, 0.004, 0, 0.009, 0.004], 3));
  const hot = amber.clone().multiplyScalar(2.4), cold = ink.clone().multiplyScalar(0.7);
  needleGeo.setAttribute('color', new Float32BufferAttribute([hot.r, hot.g, hot.b, hot.r, hot.g, hot.b, hot.r, hot.g, hot.b, cold.r, cold.g, cold.b, cold.r, cold.g, cold.b, cold.r, cold.g, cold.b], 3));
  const needle = new Mesh(own(needleGeo), own(new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })));
  compass.add(needle);
  mesh(own(new CircleGeometry(0.008, 16).translate(0, 0, 0.006)), bronze, compass);

  // ======================================================================================================
  // the sky, the skylines, the dust
  // ======================================================================================================
  const skyMat = own(new ShaderMaterial({
    vertexShader: G.skyVertex, fragmentShader: G.skyFragment, side: BackSide, depthWrite: false, depthTest: false,
    uniforms: {
      tNoise: { value: noise }, uCamY: { value: 0 }, uCloudY: { value: CLOUD_Y }, uDawn: { value: 0 }, uTime: U.uTime,
      uSun: { value: new Vector3(0, 0, -1) }, uNavy: U.uNavy, uDeep: { value: deep.clone().multiplyScalar(0.9) }, uWarm: U.uWarm,
      uRose: { value: rose }, uCool: U.uCool, uGlow: { value: amber.clone().lerp(rose, 0.25).multiplyScalar(0.55) }, uWhite: U.uWhite,
    },
  }));
  const sky = new Mesh(own(new SphereGeometry(1500, 48, 24)), skyMat);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  world.add(sky);

  const cityParts: BufferGeometry[] = [];
  [260, 420, 650].forEach((R, L) => {
    const g = new CylinderGeometry(R, R, 260, 128, 1, true, Math.PI - 1.4, 2.8).translate(0, 130, -9);
    const n = g.getAttribute('position').count;
    g.setAttribute('aLayer', new Float32BufferAttribute(new Float32Array(n).fill(L), 1));
    g.setAttribute('aR', new Float32BufferAttribute(new Float32Array(n).fill(R), 1));
    cityParts.push(g);
  });
  const cityParams = (code: string) => {
    const h = hashStr(code || 'XX');
    return {
      // seed · height · lit density · block width (a vec4 uniform)
      v: [h * 10, TALL.includes(code) ? 1 : LOW.includes(code) ? 0.3 : 0.55, 0.36 + 0.26 * rnd(h * 50), 17 + 12 * rnd(h * 80)],
      tint: warmWhite.clone().lerp(emblems[Math.floor(h * 997) % emblems.length], 0.45),
    };
  };
  const cityMat = own(new ShaderMaterial({
    vertexShader: G.cityVertex, fragmentShader: G.cityFragment, side: DoubleSide,
    uniforms: {
      uA: { value: [0, 0.5, 0.4, 22] }, uB: { value: [0, 0.5, 0.4, 22] }, uTintA: { value: warmWhite.clone() }, uTintB: { value: warmWhite.clone() },
      uNavy: U.uNavy, uGlow: { value: amber.clone().lerp(rose, 0.25).multiplyScalar(0.55) }, uWhite: U.uWhite, uMix: { value: 0 }, uTime: U.uTime,
    },
  }));
  const city = mesh(merge(cityParts), cityMat);
  city.frustumCulled = false;

  // the real city behind the glass: ONE screen quad in the world (not mirrored: photos never flip), drawn right after the sky
  const blank = own(new DataTexture(new Uint8Array([8, 14, 30, 255]), 1, 1, RGBAFormat, UnsignedByteType));
  blank.needsUpdate = true;
  const photoMat = own(new ShaderMaterial({
    vertexShader: G.photoVertex, fragmentShader: G.photoFragment, depthTest: false, depthWrite: false,
    uniforms: {
      tA: { value: blank as Texture }, tB: { value: blank as Texture }, uAspA: { value: 16 / 9 }, uAspB: { value: 16 / 9 },
      uPanA: { value: new Vector2() }, uPanB: { value: new Vector2() }, uView: { value: 16 / 9 }, uZoom: { value: 1.1 },
      uMix: { value: 0 }, uAmt: { value: 0 }, uLift: { value: 0 }, uNavy: U.uNavy,
    },
  }));
  const photo = new Mesh(own(new PlaneGeometry(2, 2)), photoMat);
  photo.renderOrder = -9;
  photo.frustumCulled = false;
  photo.visible = false;
  world.add(photo);

  const DUST = 700, SPAN = 18;
  const dustPos = new Float32Array(DUST * 3), dustSeed = new Float32Array(DUST);
  for (let i = 0; i < DUST; i++) {
    dustPos.set([(rnd(i) * 2 - 1) * 8, rnd(i * 3.3) * SPAN, -14 + rnd(i * 7.1) * 14], i * 3);
    dustSeed[i] = rnd(i * 9.7);
  }
  const dustGeo = new BufferGeometry();
  dustGeo.setAttribute('position', new Float32BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('aSeed', new Float32BufferAttribute(dustSeed, 1));
  const dustMat = own(new ShaderMaterial({
    vertexShader: G.dustVertex, fragmentShader: G.dustFragment, transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uCamY: { value: 0 }, uTime: U.uTime, uSize: { value: 40 }, uSpan: { value: SPAN }, uWarm: U.uWarm, uCool: U.uCool, uAmt: { value: 1 } },
  }));
  const dust = new Points(own(dustGeo), dustMat);
  dust.frustumCulled = false;
  dust.renderOrder = 7;
  root.add(dust);

  // ---------- lights (constant count) ----------
  const hemi = new HemisphereLight(accent.clone().multiplyScalar(0.3).add(navy), amber.clone().multiplyScalar(0.25), 0.8);
  world.add(hemi);
  const sun = new DirectionalLight(accent, 1.1);
  world.add(sun, sun.target);

  // =====================================================================================
  // the finish pass
  // =====================================================================================
  let target: WebGLRenderTarget | null = null;
  const scene = new Scene();
  const flatCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const finish = own(new ShaderMaterial({
    vertexShader: G.finishVertex, fragmentShader: G.finishFragment, depthTest: false, depthWrite: false,
    uniforms: {
      tScene: { value: null as Texture | null }, tNoise: { value: noise }, uRes: { value: new Vector2(1, 1) }, uScale: { value: new Vector2(1, 1) },
      uTime: U.uTime, uExposure: { value: 1.2 }, uVig: { value: 0.5 }, uGrain: { value: 0.028 }, uBloom: { value: 0.6 }, uFade: { value: 1 },
      uMist: { value: 0 }, uRise: { value: 0 }, uNavy: { value: navyD }, uMistCol: { value: new Color() },
    },
  }));
  const screen = new Mesh(own(new PlaneGeometry(2, 2)), finish);
  screen.frustumCulled = false;
  scene.add(screen);

  // =====================================================================================
  // the camera's path (car-local, unmirrored: −z = the atrium, +x = the doors)
  // =====================================================================================
  interface Pose { face: number; pitch: number; fov: number; shift: number; rise: number; dolly: number; turn: number }
  const pose = (): Pose => ({ face: 0, pitch: 0, fov: 42, shift: 0, rise: 0, dolly: 0, turn: 0 });
  const lerpPose = (o: Pose, a: Pose, b: Pose, f: number) => {
    o.face = mix(a.face, b.face, f); o.pitch = mix(a.pitch, b.pitch, f); o.fov = mix(a.fov, b.fov, f);
    o.shift = mix(a.shift, b.shift, f); o.rise = mix(a.rise, b.rise, f); o.dolly = mix(a.dolly, b.dolly, f); o.turn = mix(a.turn, b.turn, f);
    return o;
  };
  let tall = false, aspect = 1, width = 2, height = 2;
  const poseOf = (o: Pose, name: LiftShot, f: number) => {
    const sh = tall || lift.poster ? 0 : 0.15;
    o.rise = tall ? 0.13 : 0; o.dolly = 0; o.turn = 0;
    switch (name) {
      case 'hero': o.face = mix(0.36, 0, ramp(f, 0.22, 0.85)); o.pitch = mix(0.13, 0.17, f); o.fov = tall ? 60 : 42; o.shift = sh; break;
      case 'work': o.face = 0; o.pitch = 0.15 - 0.07 * Math.sin(Math.PI * Math.min(f / 0.9, 1)); o.fov = tall ? 60 : 42; o.shift = sh; break;
      case 'choose': o.face = 0; o.pitch = 0.01; o.fov = tall ? 62 : 46; o.shift = 0; o.dolly = -0.2; break;
      case 'seeker': o.face = ramp(f, 0.03, 0.26); o.turn = -0.36 * ramp(f, 0.2, 0.42); o.pitch = -0.02; o.fov = tall ? 60 : 42; o.shift = sh; o.dolly = ramp(f, 0.4, 0.9) * 0.3; break;
      case 'dest': o.face = 1 - ramp(f, 0, 0.1); o.pitch = 0.05; o.fov = tall ? 60 : 42; o.shift = sh; break;
      case 'unsure': o.face = 0; o.pitch = mix(0.05, 0.26, ramp(f, 0.1, 1)); o.fov = tall ? 62 : 46; o.shift = sh * 0.6; break;
      default: o.face = 1; o.pitch = 0.13; o.fov = tall ? 62 : 46; o.shift = 0; o.dolly = ramp(f, 0.45, 1) * 0.5;
    }
    // portrait: the subject holds the upper part of the screen, above the card at the bottom
    if (tall) o.rise = ({ hero: 0.08, work: 0.24, choose: 0.08, seeker: 0.2, dest: 0.22, unsure: 0.1, cta: 0.05 } as Record<LiftShot, number>)[name];
    if (lift.poster) o.shift = 0;
    return o;
  };
  const goal = pose(), cur = pose(), A = pose();
  const EYE_A = new Vector3(-0.1, 1.58, 0.55), EYE_D = new Vector3(-0.55, 1.58, 0.02);
  const eyeL = new Vector3(), dirL = new Vector3(), rightL = new Vector3(), lookL = new Vector3();
  const tmp = new Vector3(), tmp2 = new Vector3(), m4 = new Matrix4();
  /** orient an object of the car so that its +z faces a car-local point (no lookAt through the mirrored root) */
  const faceTo = (o: Object3D, at: Vector3) => { m4.lookAt(at, o.position, UP); o.quaternion.setFromRotationMatrix(m4); };

  // =====================================================================================
  // state
  // =====================================================================================
  let envs: Texture[] = [];
  let ready = false, first = true, drawn = 0, shownAt = -1, closedAt = -1;
  let carY = 0, risen = 0, needleA = 1.2, needleV = 0;
  const pointer = { x: 0, y: 0 };
  const lastDoor = new Float32Array(ND).fill(-1);
  let lastCity = -2, lastMix = -1;

  // ---------- the city photos: fetched one or two countries ahead, decoded off the main thread, uploaded in idle time ----------
  interface Photo { tex: Tex | null; asp: number; state: 'wait' | 'loading' | 'ready' | 'failed' }
  const photos = new Map<string, Photo>();                    // by url (the portrait crop on tall views)
  const queue: string[] = [];
  let gpu: WebGLRenderer | null = null, inFlight = 0, gone = false, wantKey = '';
  let showA: Photo | null = null, showB: Photo | null = null, stopA = 0, stopB = 0, fade = 0, appear = 0;
  const whenIdle = (fn: () => void) => { if ('requestIdleCallback' in window) requestIdleCallback(fn, { timeout: 2000 }); else setTimeout(fn, 50); };
  const pump = () => {
    while (inFlight < 2 && queue.length) {
      const url = queue.shift()!, p = photos.get(url);
      if (!p || p.state !== 'wait') continue;
      p.state = 'loading';
      inFlight++;
      fetch(url)
        .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); })
        .then((b) => createImageBitmap(b))                  // decoded off the main thread
        .then((bmp) => new Promise<void>((done) => whenIdle(() => {
          if (gone || photos.get(url) !== p) { bmp.close(); done(); return; }
          const tex = new Tex(bmp);
          tex.colorSpace = SRGBColorSpace;
          tex.flipY = false;                                  // ImageBitmap: the shader reads the rows top-down
          tex.minFilter = LinearMipmapLinearFilter; tex.magFilter = LinearFilter; tex.generateMipmaps = true;
          tex.needsUpdate = true;
          gpu?.initTexture(tex);                               // the upload happens here, in idle time — never mid-frame
          p.tex = tex; p.asp = bmp.width / bmp.height; p.state = 'ready';
          done();
        })))
        .catch(() => { p.state = 'failed'; })
        .finally(() => { inFlight--; pump(); });
    }
  };
  const release = (p: Photo) => { if (p.tex) { (p.tex.image as ImageBitmap).close?.(); p.tex.dispose(); p.tex = null; } };
  /** keep the photos of stops k−1…k+2 (and the one in view): request the missing ones, release the far ones */
  const want = (k: number, n: number) => {
    const urls = [k, k + 1, k + 2, k - 1].map((i) => liftPhoto(lift.cities[clamp(i, 0, n - 1)] ?? '', tall)).filter(Boolean);
    const key = urls.join();
    if (key === wantKey) return;
    wantKey = key;
    urls.forEach((url) => { if (!photos.has(url)) { photos.set(url, { tex: null, asp: 16 / 9, state: 'wait' }); queue.push(url); } });
    photos.forEach((p, url) => {
      if (urls.includes(url) || p === showA || p === showB || p.state === 'loading') return;
      release(p);
      photos.delete(url);
    });
    queue.sort((a, b) => urls.indexOf(a) - urls.indexOf(b));
    pump();
  };
  const nightMist = deep.clone().multiplyScalar(0.7).add(accent.clone().multiplyScalar(0.06));
  const dawnMist = rose.clone().multiplyScalar(0.3).add(amber.clone().multiplyScalar(0.32));
  const sunL = new Vector3();
  const fit = () => {
    if (!target) return;
    if (width > target.width || height > target.height) target.setSize(Math.max(width, target.width), Math.max(height, target.height));
    target.viewport.set(0, 0, width, height);
    finish.uniforms.uScale.value.set(width / target.width, height / target.height);
  };
  /** where in the page we are: the section's name, its progress, and how far every named section has got (0 before, 1 after) */
  const at = { name: 'hero' as LiftShot, f: 0, shots: ALL as readonly LiftShot[], shot: 0 };
  const progressOf = (n: LiftShot) => {
    const i = at.shots.indexOf(n), cur = at.shots.indexOf(at.name);
    return i < 0 ? 0 : i < cur ? 1 : i > cur ? 0 : at.f;
  };
  const readAt = () => {
    if (lift.poster) {
      at.shots = ALL; at.name = lift.poster; at.f = STILL[lift.poster] ?? 0; at.shot = ALL.indexOf(at.name) + at.f;
      return;
    }
    at.shots = lift.shots.length ? lift.shots : ALL;
    at.shot = clamp(lift.shot, 0, at.shots.length - 0.001);
    const i = Math.floor(at.shot);
    at.name = at.shots[i]; at.f = at.shot - i;
    if (at.name === 'cta') { at.f = clamp(Math.max(lift.final, at.f)); at.shot = i + Math.min(at.f, 0.999); }   // the call's own trigger always reaches 1
  };

  return {
    host,
    scene,
    camera: flatCam,
    ready: () => ready,

    async prepare(renderer: WebGLRenderer) {
      renderer.initTexture(noise);
      // the environments: the night atrium (warm floor bands, the blue night above, the car's ring) and the dawn
      const room = (dawn: boolean) => {
        const r = new Scene();
        const add = (g: BufferGeometry, c: Color) => r.add(new Mesh(g, new MeshBasicMaterial({ color: c, side: DoubleSide })));
        add(new BoxGeometry(40, 40, 40), dawn ? rose.clone().multiplyScalar(0.25).add(accent.clone().multiplyScalar(0.12)) : navy.clone().multiplyScalar(0.6));
        if (dawn) {
          add(new PlaneGeometry(40, 10).rotateY(-Math.PI / 2).translate(19.5, 1, 0), amber.clone().multiplyScalar(1.3));
          add(new PlaneGeometry(40, 40).rotateX(Math.PI / 2).translate(0, 19.5, 0), accent.clone().multiplyScalar(0.5));
          add(new PlaneGeometry(40, 40).rotateX(-Math.PI / 2).translate(0, -19.5, 0), rose.clone().lerp(amber, 0.5).multiplyScalar(0.3));
        } else {
          for (let i = 0; i < 6; i++) {
            const y = -12 + i * 5;
            add(new PlaneGeometry(40, 0.9).translate(0, y, -19.5), amber.clone().multiplyScalar(0.9));
            add(new PlaneGeometry(40, 0.9).rotateY(Math.PI / 2).translate(-19.5, y, 0), amber.clone().multiplyScalar(0.7));
            add(new PlaneGeometry(40, 0.9).rotateY(-Math.PI / 2).translate(19.5, y, 0), amber.clone().multiplyScalar(0.7));
          }
          add(new PlaneGeometry(40, 40).rotateX(Math.PI / 2).translate(0, 19.5, 0), accent.clone().multiplyScalar(0.35));
          add(new CircleGeometry(3, 32).rotateX(Math.PI / 2).translate(0, 18, 0), warmWhite.clone().multiplyScalar(3));
        }
        return r;
      };
      const pmrem = new PMREMGenerator(renderer);
      const rooms2 = [room(false), room(true)];
      const [envNight, envDawn] = rooms2.map((r) => own(pmrem.fromScene(r, 0.04)));
      pmrem.dispose();
      rooms2.forEach((r) => r.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as Material).dispose(); } }));
      envs = [envNight.texture, envDawn.texture];
      world.environment = envs[0];
      world.environmentIntensity = 0.7;

      const float = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
      const opts = {
        type: float ? HalfFloatType : UnsignedByteType, depthBuffer: true, stencilBuffer: false, samples: 4,
        minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true,
      } as const;
      target = own(new WebGLRenderTarget(Math.max(width, 2), Math.max(height, 2), opts));
      finish.uniforms.tScene.value = target.texture;
      fit();
      renderer.initRenderTarget(target);

      // compile with a target bound (the programs then match the real draw: linear output, no tone mapping) …
      const everything = [corridor, roof, sheet, tokens, compass, aura, city, dust, photo];
      everything.forEach((o) => { o.visible = true; });
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      const compiling = renderer.compileAsync(world, camera);
      renderer.setRenderTarget(before);
      await compiling;
      // … then one draw of the whole world, culling off, into a 1×1 target: every buffer and texture reaches the GPU now
      const warm = new WebGLRenderTarget(1, 1, opts);
      const culled: Object3D[] = [];
      world.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
      world.environment = envs[1]; renderer.setRenderTarget(warm); renderer.render(world, camera);
      world.environment = envs[0]; renderer.render(world, camera);
      renderer.setRenderTarget(before);
      warm.dispose();
      culled.forEach((o) => { o.frustumCulled = true; });
      roof.visible = false;
      photo.visible = false;
      gpu = renderer;
      renderer.initTexture(blank);
      ready = true;
    },

    update(t, deltaMs) {
      const dt = Math.min(deltaMs, 50) / 1000;
      const still = !!lift.poster;
      const now = still ? 8.3 : t;
      U.uTime.value = now;
      tall = lift.compact || aspect < 0.85;
      readAt();
      const { name, f } = at;
      const n = Math.max(lift.cities.length, 1);
      const stop = still ? (name === 'dest' ? Math.min(2, n - 1) : 0) : name === 'dest' ? clamp(lift.stop, 0, n - 1) : name === 'unsure' || name === 'cta' ? n - 1 : 0;

      // pointer: the head shifts behind the glass (touch never writes it)
      const pk = 1 - Math.exp(-dt / 0.6);
      pointer.x += ((still ? 0 : lift.pointer.x) - pointer.x) * pk;
      pointer.y += ((still ? 0 : lift.pointer.y) - pointer.y) * pk;

      // the car's height (the same path as the floor counter)
      const goalY = liftFloor(at.shots, at.shot, stop, n) * FH;
      const ck = first || still || Math.abs(goalY - carY) > 30 ? 1 : 1 - Math.exp(-dt / 0.24);
      const prevY = carY;
      carY += (goalY - carY) * ck;
      risen += Math.abs(carY - prevY) < 30 ? carY - prevY : 0;
      car.position.y = carY;
      const floorNow = carY / FH;
      const atRoof = name === 'cta';

      // the camera pose: the section's pose, blended in from the previous section's end
      poseOf(goal, name, name === 'hero' && !still ? Math.max(lift.push, f) : f);
      const i = at.shots.indexOf(name);
      if (i > 0 && f < 0.24 && name !== 'cta') lerpPose(goal, poseOf(A, at.shots[i - 1], 1), goal, ease(f / 0.24));
      const pkk = first || still ? 1 : 1 - Math.exp(-dt / 0.3);
      first = false;
      lerpPose(cur, cur, goal, atRoof && f < 0.05 ? 1 : pkk);
      const yaw = -cur.face * Math.PI / 2 + cur.turn;
      dirL.set(Math.sin(-yaw), 0, -Math.cos(yaw)).normalize();
      rightL.crossVectors(dirL, UP).normalize();
      eyeL.copy(EYE_A).lerp(EYE_D, cur.face).addScaledVector(dirL, cur.dolly);
      eyeL.addScaledVector(rightL, pointer.x * 0.14).addScaledVector(UP, pointer.y * 0.06);
      eyeL.x += Math.sin(now * 0.23) * 0.01; eyeL.y += Math.sin(now * 0.31 + 1) * 0.006;
      lookL.copy(eyeL).addScaledVector(dirL, 4).addScaledVector(UP, Math.tan(cur.pitch) * 4);
      tmp.copy(eyeL).add(car.position);
      root.localToWorld(camera.position.copy(tmp));
      tmp2.copy(lookL).add(car.position);
      root.localToWorld(tmp2);
      camera.fov = cur.fov;
      camera.aspect = aspect;
      camera.lookAt(tmp2);
      camera.setViewOffset(width, height, -cur.shift * side * width, cur.rise * height, width, height);
      camera.updateMatrixWorld();

      // the car's doors
      let open = 0;
      if (name === 'hero') {
        if (lift.closed && ready && closedAt < 0 && drawn > 0) closedAt = now + (now - shownAt < 0.9 ? 0.9 - (now - shownAt) : 0);
        const shut = still ? 0 : Math.max(closedAt < 0 ? 0 : ease(clamp((now - closedAt) / 1.15)), ramp(lift.push, 0.08, 0.26));
        open = 1 - shut;
      } else if (name === 'seeker') open = ramp(f, 0.24, 0.38) * (1 - ramp(f, 0.9, 1));
      else if (atRoof) open = ramp(f, 0.32, 0.62);
      carDoors[0].position.z = -0.3 - 0.52 * open;
      carDoors[1].position.z = 0.3 + 0.52 * open;

      // the offices light up around the shaft (the work floor), floors near the car first
      const wF = progressOf('work');
      bayMat.uniforms.uLit.value = 0.42 + 0.58 * ramp(wF, 0.04, 0.62);
      bayMat.uniforms.uWave.value = floorNow;

      // the letter → the card, the tokens
      const showSheet = wF > 0.06 && wF < 0.995;
      sheet.visible = showSheet; tokens.visible = showSheet;
      if (showSheet) {
        const inn = ease(ramp(wF, 0.08, 0.26)), out = ease(ramp(wF, 0.9, 1)), turn = ease(ramp(wF, 0.66, 0.84));
        const su = sheetMat.uniforms;
        su.uSign.value = ramp(wF, 0.26, 0.44);
        su.uGlowSign.value = 1 - ramp(wF, 0.46, 0.6) * 0.85;
        su.uFold1.value = ease(ramp(wF, 0.44, 0.55));
        su.uFold2.value = ease(ramp(wF, 0.53, 0.64));
        su.uMorph.value = ramp(wF, 0.62, 0.7);
        su.uSheen.value = ramp(wF, 0.7, 0.88);
        su.uFlutter.value = 1 - su.uFold1.value;
        const base = tmp.copy(EYE_A).addScaledVector(tmp2.set(0, 0, -1), 1.05);
        base.y -= 0.06;
        sheet.position.copy(base)
          .add(tmp2.set(0.16, -0.62, 0.12).multiplyScalar(1 - inn))
          .add(tmp2.set(0.05, 0.32, -0.35).multiplyScalar(out));
        sheet.position.y += Math.sin(now * 0.9) * 0.008 * (1 - out);
        faceTo(sheet, tmp2.copy(EYE_A));
        sheet.rotateY((1 - inn) * 0.9 + turn * Math.PI * 2 + Math.sin(now * 0.5) * 0.04);
        sheet.rotateX((1 - inn) * -0.7 + Math.sin(now * 0.7) * 0.03);
        sheet.scale.setScalar(1 - 0.55 * out);
        sheetMat.uniforms.uLightPos.value.copy(carLight.position).add(car.position);
        root.localToWorld(sheetMat.uniforms.uLightPos.value);
        // tokens orbit the card
        const show = ramp(wF, 0.62, 0.76) * (1 - out);
        tokMat.uniforms.uShow.value = show;
        for (let k = 0; k < 5; k++) {
          const a = now * 0.45 + (k * Math.PI * 2) / 5;
          dummy.position.copy(sheet.position).add(tmp2.set(Math.cos(a) * 0.22, Math.sin(a * 1.0) * 0.05 + 0.01, -Math.sin(a) * 0.13));
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(0.064 * clamp(show * 1.6 - k * 0.12));
          dummy.updateMatrix();
          tokens.setMatrixAt(k, dummy.matrix);
        }
        tokens.instanceMatrix.needsUpdate = true;
      }

      // the job seeker floor: the corridor's doors open one after another, the compass chooses
      const sF = progressOf('seeker');
      corridor.visible = Math.abs(floorNow - J) < 3 && !atRoof;
      if (corridor.visible) {
        let changed = false;
        doors.forEach((d, k) => {
          const a0 = 0.34 + k * 0.04;
          const o = ease(ramp(sF, a0, a0 + 0.12)) * (k === ND - 1 ? 1.75 : 1.2);
          if (o === lastDoor[k]) return;
          lastDoor[k] = o; changed = true;
          dummy.position.set(d.x - 0.475, yJ + 0.01, d.wall === 1 ? ZN + 0.06 : GZ - 0.06);
          dummy.rotation.set(0, d.wall === 1 ? -o : o, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          leaves.setMatrixAt(k, dummy.matrix);
          spillOpen[k] = clamp(o / 1.2);
        });
        if (changed) { leaves.instanceMatrix.needsUpdate = true; spillAttr.needsUpdate = true; }
      }
      const showC = name === 'seeker' ? ramp(f, 0.3, 0.4) * (1 - ramp(f, 0.86, 0.95)) : 0;
      compass.visible = showC > 0.001;
      if (compass.visible) {
        compass.position.copy(EYE_D).addScaledVector(dirL, (tall ? 0.7 : 0.55) + cur.dolly);
        compass.position.y -= tall ? 0.02 : 0.17;
        faceTo(compass, tmp2.copy(EYE_D).setY(EYE_D.y + 0.25));
        compass.rotateX(-0.55);
        compass.scale.setScalar(showC);
        // the needle: searches while the doors open, then settles on the last door (straight down the corridor = up on the dial)
        const goalA = Math.PI / 2 + (f < 0.72 ? 1.25 * Math.sin(f * 24) * (1 - ramp(f, 0.55, 0.72)) : 0);
        if (still) { needleA = Math.PI / 2; needleV = 0; } else {
          needleV += (-(needleA - goalA) * 30 - needleV * 3.2) * dt;
          needleA += needleV * dt;
        }
        needle.rotation.z = needleA;
      }

      // the chooser: the car light dims, two auras bloom on the glass
      const auraAmt = name === 'choose' ? ramp(f, 0.1, 0.36) * (1 - ramp(f, 0.86, 1)) : 0;
      auraMat.uniforms.uAmt.value = auraAmt;
      aura.visible = auraAmt > 0.001;

      // the real city behind the curtain wall: the lit country's photo, crossfading (~0.8 s) when another one lights up
      const behind = floorNow > GLASS - 2 && !atRoof;
      const nearDest = name === 'dest' || name === 'unsure' || (name === 'seeker' && f > 0.3);
      if (ready && !still && nearDest) {
        const k = clamp(Math.round(name === 'dest' && lift.view >= 0 ? lift.view : stop), 0, n - 1);
        want(k, n);
        const p = photos.get(liftPhoto(lift.cities[k] ?? '', tall));
        if (p && p.state === 'ready' && p !== showA && p !== showB) {
          if (!showA) { showA = p; stopA = k; }
          else if (!showB) { showB = p; stopB = k; fade = 0; }
        } else if (p === showA && !showB) stopA = k;
      }
      if (showB) {
        fade = Math.min(fade + dt / 0.8, 1);
        if (fade >= 1) { showA = showB; stopA = stopB; showB = null; fade = 0; }
      }
      photo.visible = behind && !!showA?.tex && !still;
      if (photo.visible && showA?.tex) {
        appear = Math.min(appear + dt / 0.8, 1);
        const pu = photoMat.uniforms;
        pu.tA.value = showA.tex; pu.uAspA.value = showA.asp;
        pu.tB.value = showB?.tex ?? showA.tex; pu.uAspB.value = showB?.asp ?? showA.asp;
        pu.uMix.value = showB ? smooth(fade) : 0;
        pu.uAmt.value = appear * ramp(floorNow, GLASS - 2, GLASS + 0.4);
        pu.uView.value = aspect;
        pu.uZoom.value = tall ? 1.18 : 1.1;
        pu.uLift.value = tall ? 0.06 : 0;
        // parallax: a backdrop far behind the glass — it sinks a little as the car rises, and shifts with the head (pointer)
        const px = pointer.x * side * 0.008, py = pointer.y * 0.005;
        (pu.uPanA.value as Vector2).set(px, py + clamp(stop - stopA, -1, 1) * 0.02);
        (pu.uPanB.value as Vector2).set(px, py + clamp(stop - stopB, -1, 1) * 0.02);
      }
      city.visible = behind && !photo.visible;
      if (city.visible) {
        const a = Math.floor(stop), b = Math.min(a + 1, n - 1), mx = stop - a;
        if (a !== lastCity) {
          lastCity = a;
          const A2 = cityParams(lift.cities[a] ?? ''), B2 = cityParams(lift.cities[b] ?? '');
          cityMat.uniforms.uA.value = A2.v; cityMat.uniforms.uB.value = B2.v;
          (cityMat.uniforms.uTintA.value as Color).copy(A2.tint); (cityMat.uniforms.uTintB.value as Color).copy(B2.tint);
        }
        if (mx !== lastMix) { lastMix = mx; cityMat.uniforms.uMix.value = mx; }
      }

      // the climb into the clouds, the rooftop at sunrise
      roof.visible = atRoof;
      dust.visible = !atRoof;
      const mist = name === 'unsure' ? ramp(f, 0.42, 1) : atRoof ? 1 - ramp(f, 0.02, 0.38) : 0;
      const dawn = atRoof ? ramp(f, 0.08, 1) : 0;
      const fu = finish.uniforms;
      fu.uMist.value = still && name === 'cta' ? 0 : mist;
      fu.uRise.value = risen * 0.08;
      (fu.uMistCol.value as Color).copy(nightMist).lerp(dawnMist, atRoof ? 1 : name === 'unsure' ? ramp(f, 0.8, 1) : 0);
      fu.uExposure.value = atRoof ? mix(0.9, 0.78, dawn) : 1.0;
      skyMat.uniforms.uCamY.value = camera.position.y;
      skyMat.uniforms.uDawn.value = atRoof ? mix(0.25, 1, dawn) : 0;
      const el = mix(-0.03, 0.085, dawn);
      sunL.set(0.83 * Math.cos(el), Math.sin(el), 0.56 * Math.cos(el)).normalize();
      (skyMat.uniforms.uSun.value as Vector3).set(sunL.x * side, sunL.y, sunL.z);
      sky.position.copy(camera.position);
      if (envs.length) world.environment = envs[atRoof ? 1 : 0];

      // lights
      tmp.copy(car.position); root.localToWorld(tmp);
      if (atRoof) {
        sun.color.copy(amber).lerp(warmWhite, 0.35);
        sun.intensity = mix(0.3, 2.8, dawn);
        sun.position.copy(tmp).add(tmp2.set(sunL.x * side, Math.max(sunL.y, 0.05), sunL.z).multiplyScalar(60));
        hemi.color.copy(accent).lerp(rose, 0.4).multiplyScalar(0.5);
        hemi.groundColor.copy(amber).multiplyScalar(0.5);
        hemi.intensity = 0.5 + 0.7 * dawn;
        carLight.intensity = 6 * (1 - 0.65 * dawn);
      } else {
        sun.color.copy(accent);
        sun.intensity = 1.1;
        sun.position.copy(tmp).add(tmp2.set(-6 * side, 40, -24));
        hemi.color.copy(accent).multiplyScalar(0.3).add(navy);
        hemi.groundColor.copy(amber).multiplyScalar(0.25);
        hemi.intensity = 0.8;
        carLight.intensity = 6 * (1 - 0.4 * auraAmt);
      }
      sun.target.position.copy(tmp);
      sun.target.updateMatrixWorld();
      U.uRingAmt.value = 0.7 * (carLight.intensity / 6);

      dustMat.uniforms.uCamY.value = carY + 1.58;
      dustMat.uniforms.uSize.value = height * 0.022;
      fu.uRes.value.set(width, height);
    },

    prerender(renderer: WebGLRenderer) {
      if (!target) return;
      if (drawn === 0) shownAt = U.uTime.value;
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
      gone = true;
      photos.forEach(release);
      photos.clear();
      keep.forEach((d) => d.dispose());
      world.environment = null;
    },
  };
}

