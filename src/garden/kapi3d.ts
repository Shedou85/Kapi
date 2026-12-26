import {
  BufferAttribute, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, DoubleSide, Euler, Float32BufferAttribute, Group,
  InstancedBufferAttribute, InstancedBufferGeometry, LatheGeometry, type Material, MathUtils, Mesh, MeshBasicMaterial, type Object3D, PlaneGeometry,
  Quaternion, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import type { Actor } from './actor';
import { BROOM, type Goal, type Hand } from './brain';
import { createLeaf, matte, paint, random, solid } from './plants3d';

const { sin, cos, PI, abs, max, min, sqrt, hypot, exp } = Math;
const { clamp, lerp, smoothstep } = MathUtils;
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const UP = V(0, 1, 0);
const damp = (a: number, b: number, rate: number, dt: number) => (dt ? a + (b - a) * (1 - exp(-rate * dt)) : b);
const ball = (r = 1, a = 28, b = 20) => new SphereGeometry(r, a, b);
const scaled = <T extends Object3D>(o: T, x: number, y: number, z: number) => { o.scale.set(x, y, z); return o; };
type Vec = [number, number, number];

// ---------- galvos forma: keli susilieję elipsoidai ----------
const HEAD = V(0, -0.02, 0.05);
const ellipsoid = (p: Vector3, x: number, y: number, z: number, a: number, b: number, c: number) => (hypot((p.x - x) / a, (p.y - y) / b, (p.z - z) / c) - 1) * min(a, b, c);
const blend = (a: number, b: number, k: number) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return lerp(b, a, h) - k * h * (1 - h); };
function headDistance(p: Vector3) {
  const snout = blend(ellipsoid(p, 0, 0.02, -0.01, 0.29, 0.275, 0.27), ellipsoid(p, 0, -0.015, 0.23, 0.185, 0.165, 0.2), 0.11);
  return blend(snout, min(ellipsoid(p, 0.15, -0.1, 0.08, 0.175, 0.165, 0.18), ellipsoid(p, -0.15, -0.1, 0.08, 0.175, 0.165, 0.18)), 0.09);
}
/** Galvos paviršiaus taškas duota kryptimi. */
function onHead(direction: Vector3, off = 0) {
  let t = 0.75;
  const p = V();
  for (let i = 0; i < 40; i++) {
    const d = headDistance(p.copy(HEAD).addScaledVector(direction, t));
    if (d < 0.0006) break;
    t -= d * 0.85;
  }
  return p.copy(HEAD).addScaledVector(direction, t + off);
}
function headNormal(p: Vector3) {
  const slope = (axis: 'x' | 'y' | 'z') => { const a = p.clone(), b = p.clone(); a[axis] += 0.004; b[axis] -= 0.004; return headDistance(a) - headDistance(b); };
  return V(slope('x'), slope('y'), slope('z')).normalize();
}
const eyeDirection = (side: number) => V(side * 0.66, 0.27, 0.66).normalize();

// ---------- kailis: tas pats paviršius keliais vis retesniais sluoksniais ----------
const LAYERS = 16;
const FUR_VERTEX = /* glsl */ `
vec3 transformed = position + (normal * layer + uComb * layer * layer) * uLength * fluff;
vLayer = fluff < .04 && layer > 0. ? 2. : layer;
vRoot = position;`;
const furFragment = (density: number) => /* glsl */ `#include <color_fragment>
vec3 cell = vRoot * ${density.toFixed(1)};
float hair = furHash(floor(cell)), away = length(fract(cell) - .5);
if (vLayer > 0. && (vLayer > 1.5 || away > .72 * (1. - vLayer * .82) || vLayer > .35 + .65 * hair)) discard;
diffuseColor.rgb *= mix(.5, 1.2, vLayer) * (.88 + .24 * furHash(floor(vRoot * 21.))) * (.86 + .28 * hair);`;

export function createKapi3D(): Actor {
  const furs: InstancedBufferGeometry[] = [];
  function fur(parent: Object3D, base: BufferGeometry, { length = 0.028, color = '#fff', painted = false, density = 95, comb = [0, -0.6, -0.35] as Vec } = {}) {
    const geometry = new InstancedBufferGeometry();
    geometry.index = base.index;
    for (const [name, attribute] of Object.entries(base.attributes)) geometry.setAttribute(name, attribute);
    if (!base.attributes.fluff) geometry.setAttribute('fluff', new BufferAttribute(new Float32Array(base.attributes.position.count).fill(1), 1));
    geometry.setAttribute('layer', new InstancedBufferAttribute(Float32Array.from({ length: LAYERS }, (_, i) => i / (LAYERS - 1)), 1));
    geometry.instanceCount = LAYERS;
    const material = matte(color, { vertexColors: painted, roughness: 1 });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uLength = { value: length };
      shader.uniforms.uComb = { value: V(...comb) };
      shader.vertexShader = `attribute float layer, fluff;\nuniform float uLength;\nuniform vec3 uComb;\nvarying float vLayer;\nvarying vec3 vRoot;\n${shader.vertexShader.replace('#include <begin_vertex>', FUR_VERTEX)}`;
      shader.fragmentShader = `varying float vLayer;\nvarying vec3 vRoot;\nfloat furHash(vec3 p) { p = fract(p * .3183 + .1) * 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }\n${shader.fragmentShader.replace('#include <color_fragment>', furFragment(density))}`;
    };
    material.customProgramCacheKey = () => `fur${density}`;
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    parent.add(mesh);
    furs.push(geometry);
    // Šešėlį meta tik pats kūnas, be plaukelių.
    const caster = new Mesh(base, new MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    caster.castShadow = true;
    parent.add(caster);
  }

  const felt = (base: string, spots: string) => paint(256, 256, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9000; i++) { g.fillStyle = random() < 0.5 ? spots : 'rgba(255,255,210,.10)'; g.fillRect(random() * 256, random() * 256, 1 + random() * 3, 1); }
  });
  const denim = matte('#fff', { map: felt('#54803f', 'rgba(16,50,16,.28)'), roughness: 0.95 });
  const hatFelt = matte('#fff', { map: felt('#7fae48', 'rgba(40,80,20,.25)'), roughness: 1, side: DoubleSide });
  const shirt = matte('#f3e4c4', { roughness: 0.95 }), stitch = matte('#d8c25a'), paw = matte('#5a3a2b', { roughness: 0.55 });
  const gold = matte('#e2ab38', { metalness: 0.7, roughness: 0.35 }), dark = matte('#24140e', { roughness: 0.4 });
  const leaf = createLeaf(), leafGreen = matte('#6fae3c', { side: DoubleSide });

  // ---------- kūnas ----------
  const object = new Group(), root = new Group(), hips = new Group(), torso = new Group();
  object.add(root);
  root.add(hips);
  hips.add(torso);
  torso.position.y = -0.3;
  scaled(solid(torso, ball(), denim, 0, 0.45), 0.305, 0.27, 0.275);
  scaled(solid(torso, ball(), shirt, 0, 0.63), 0.255, 0.23, 0.225);
  const BELLY = [[0.45, 0.305, 0.27, 0.275], [0.63, 0.255, 0.23, 0.225]];
  /** Audinio lopas, prigludęs prie pilvo. */
  function patch(x0: number, y0: number, w: number, h: number, off: number, material: Material) {
    const g = new PlaneGeometry(w, h, 14, 10), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + x0, y = p.getY(i) + y0;
      p.setXYZ(i, x, y, max(...BELLY.map(([cy, a, b, c]) => c * sqrt(max(0, 1 - (x / a) ** 2 - ((y - cy) / b) ** 2)))) + off);
    }
    g.computeVertexNormals();
    solid(torso, g, material);
  }
  patch(0, 0.635, 0.3, 0.2, 0.012, denim); patch(0, 0.725, 0.29, 0.012, 0.016, stitch);
  patch(0, 0.63, 0.15, 0.1, 0.02, denim); patch(0, 0.678, 0.15, 0.008, 0.024, stitch);
  for (const s of [-1, 1]) {
    patch(s * 0.17, 0.46, 0.13, 0.12, 0.012, denim); patch(s * 0.17, 0.517, 0.13, 0.008, 0.017, stitch);
    const strap = new CatmullRomCurve3([V(s * 0.125, 0.71, 0.2), V(s * 0.15, 0.8, 0.13), V(s * 0.15, 0.83, 0), V(s * 0.12, 0.76, -0.16), V(s * 0.07, 0.6, -0.235)]);
    solid(torso, new TubeGeometry(strap, 20, 0.024, 8), denim);
    solid(torso, ball(0.025, 14, 10), gold, s * 0.122, 0.712, 0.205);
  }
  solid(torso, new CapsuleGeometry(0.016, 0.05, 4, 8), matte('#e08a3a'), -0.2, 0.53, 0.21).rotation.z = 0.15;

  // ---------- galva ----------
  const neck = new Group(), head = new Group();
  neck.position.set(0, 0.79, 0.02);
  head.position.y = 0.25;
  torso.add(neck);
  neck.add(head);
  {
    const g = ball(1, 72, 54), p = g.attributes.position, n = g.attributes.normal, colors: number[] = [], short: number[] = [];
    const coat = new Color('#d08a48'), light = new Color('#dc9c55'), nose = new Color('#6a4433'), blush = new Color('#d9775a'), c = new Color();
    const eyes = [1, -1].map((s) => onHead(eyeDirection(s))), cheeks = [1, -1].map((s) => onHead(V(s * 0.85, -0.18, 0.5).normalize()));
    for (let i = 0; i < p.count; i++) {
      const q = onHead(V(p.getX(i), p.getY(i), p.getZ(i)).normalize()), m = headNormal(q);
      p.setXYZ(i, q.x, q.y, q.z);
      n.setXYZ(i, m.x, m.y, m.z);
      const isNose = smoothstep(q.z, 0.33, 0.4) * smoothstep(q.y, -0.07, -0.01) * (1 - smoothstep(q.y, 0.1, 0.17));
      c.copy(coat).lerp(light, (1 - smoothstep(q.y, -0.14, 0.05)) * 0.75);
      for (const k of cheeks) c.lerp(blush, 0.55 * (1 - smoothstep(q.distanceTo(k), 0.03, 0.13)));
      c.lerp(nose, isNose);
      colors.push(c.r, c.g, c.b);
      short.push(eyes.reduce((f, e) => f * smoothstep(q.distanceTo(e), 0.05, 0.1), (1 - 0.62 * smoothstep(q.z, 0.18, 0.34)) * (1 - isNose * 0.97)));
    }
    g.setAttribute('color', new Float32BufferAttribute(colors, 3));
    g.setAttribute('fluff', new Float32BufferAttribute(short, 1));
    fur(head, g, { length: 0.036, painted: true, density: 88, comb: [0, -0.45, -0.55] });
  }
  for (const s of [-1, 1]) scaled(solid(head, ball(1, 14, 10), dark, s * 0.062, 0.055, 0.408), 0.022, 0.017, 0.014).rotation.set(-0.5, s * 0.4, 0);
  const eyes = [-1, 1].map((s) => {
    const socket = new Group(), open = new Group(), iris = new Group();
    socket.position.copy(onHead(eyeDirection(s), -0.022));
    socket.rotation.set(-0.1, s * 0.62, 0);
    head.add(socket);
    socket.add(open);
    scaled(solid(open, ball(0.066), matte('#fffaf0', { roughness: 0.2 })), 0.92, 1.08, 0.75);
    open.add(iris);
    scaled(solid(iris, ball(0.05), matte('#6b3513', { roughness: 0.12 }), 0, 0, 0.026), 0.95, 1.1, 0.62);
    scaled(solid(iris, ball(0.034), matte('#0c0503', { roughness: 0.05 }), 0, 0, 0.04), 0.95, 1.12, 0.62);
    for (const [x, y, r] of [[-0.014, 0.02, 0.011], [0.014, -0.014, 0.006]]) solid(iris, ball(r, 10, 8), new MeshBasicMaterial({ color: '#fff' }), x, y, 0.061).castShadow = false;
    const closed = solid(socket, new TorusGeometry(0.055, 0.0095, 8, 20, PI * 0.86), dark, 0, -0.026, 0.048);
    closed.rotation.z = PI * 0.07;
    const at = onHead(V(s * 0.55, 0.5, 0.66).normalize(), 0.022);
    const brow = solid(head, new CapsuleGeometry(0.013, 0.055, 4, 8), matte('#5a3218'), at.x, at.y, at.z);
    return { s, open, iris, closed, brow, browY: at.y };
  });
  const lips = new PlaneGeometry(1, 1, 18, 6), tongueShape = new PlaneGeometry(1, 1, 12, 5);
  const lip = (a: number) => -0.29 + 0.62 * a * a;
  const facing = (a: number, e: number) => V(sin(a) * cos(e), sin(e), cos(a) * cos(e));
  solid(head, lips, matte('#5a1a1c', { roughness: 0.6, side: DoubleSide }));
  const tongue = solid(head, tongueShape, matte('#ee7f86', { side: DoubleSide, roughness: 0.45 }));
  const teeth = [-1, 1].map((s) => {
    const at = onHead(facing(s * 0.047, lip(0) - 0.055), 0.016);
    const tooth = solid(head, new CapsuleGeometry(0.0165, 0.016, 4, 10), matte('#fffbee', { roughness: 0.3 }), at.x, at.y, at.z);
    tooth.scale.z = 0.55;
    tooth.rotation.x = 0.28;
    return tooth;
  });
  let mouthNow = -1;
  function setMouth(value: number) {
    const open = clamp(value, 0.03, 1);
    if (abs(open - mouthNow) < 0.012) return;
    mouthNow = open;
    const fill = (g: BufferGeometry, nx: number, ny: number, width: number, from: number, to: number, off: number) => {
      const p = g.attributes.position;
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const u = i / nx * 2 - 1, height = 0.42 * open * sqrt(1 - u * u * 0.98) + 0.012;
        const q = onHead(facing(u * width, lip(u * width) - lerp(from, to, j / ny) * height), off);
        p.setXYZ(j * (nx + 1) + i, q.x, q.y, q.z);
      }
      p.needsUpdate = true;
      g.computeVertexNormals();
    };
    fill(lips, 18, 6, 0.5, 0, 1, 0.013);
    tongue.visible = open > 0.25;
    if (tongue.visible) fill(tongueShape, 12, 5, 0.27, 0.55, 0.93, 0.018);
    for (const t of teeth) t.visible = value > 0.1;
  }
  for (const s of [-1, 1]) {
    const ear = new Group();
    ear.position.set(s * 0.27, 0.13, -0.06);
    ear.rotation.set(0.1, s * 0.6, s * -0.5);
    head.add(ear);
    fur(ear, ball(1, 18, 14).scale(0.055, 0.065, 0.03), { length: 0.014, color: '#d08a48' });
    scaled(solid(ear, ball(1, 12, 10), matte('#d08a72'), 0, 0, 0.022), 0.032, 0.04, 0.016);
  }
  const hat = new Group();
  hat.position.set(0, 0.15, -0.03);
  hat.rotation.x = -0.27;
  head.add(hat);
  {
    const profile = [[0, 0.225], [0.1, 0.218], [0.19, 0.18], [0.25, 0.1], [0.272, 0.02], [0.3, -0.002], [0.37, -0.02], [0.43, -0.055], [0.462, -0.1], [0.47, -0.112], [0.46, -0.112], [0.42, -0.07], [0.36, -0.034], [0.28, -0.018]];
    const g = new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)).reverse(), 64), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), r = hypot(x, z);
      if (r > 0.29) p.setY(i, p.getY(i) + sin(Math.atan2(x, z) * 3 + 0.7) * (r - 0.29) * 0.12 + smoothstep(z, 0.1, 0.45) * 0.045);
    }
    g.computeVertexNormals();
    solid(hat, g, hatFelt);
    solid(hat, new TorusGeometry(0.272, 0.018, 8, 48), matte('#5b8c34'), 0, 0.032).rotation.x = PI / 2;
  }
  function daisy(parent: Object3D, x: number, y: number, z: number, size: number) {
    const g = new Group(), white = matte('#fffdf4');
    g.position.set(x, y, z);
    g.lookAt(x * 3, y * 1.3, z * 3);
    g.scale.setScalar(size);
    parent.add(g);
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; scaled(solid(g, ball(1, 10, 8), white, cos(a) * 0.055, sin(a) * 0.055, 0.006), 0.034, 0.024, 0.012).rotation.z = a; }
    solid(g, ball(0.028, 14, 10), matte('#f7b51f'), 0, 0, 0.014).scale.z = 0.65;
    for (const a of [0.5, 2.5]) scaled(solid(g, leaf, leafGreen, cos(a) * 0.05, sin(a) * 0.05, -0.005), 0.11, 0.11, 0.05).rotation.z = a - PI / 2;
  }
  daisy(hat, -0.2, 0.1, 0.2, 1.15); daisy(hat, 0.26, 0.09, 0.1, 0.85); daisy(head, -0.315, 0, 0.07, 0.82);
  const braid: Group[] = [];
  {
    let link = new Group();
    link.position.set(-0.275, -0.03, -0.06);
    head.add(link);
    const a = matte('#80451f', { roughness: 0.85 }), b = matte('#935428', { roughness: 0.85 });
    for (let i = 0; i < 7; i++) {
      const next = new Group(), k = 1 - i * 0.05;
      next.position.y = i ? -0.052 : 0;
      link.add(next);
      braid.push(next);
      for (const s of [-1, 1]) scaled(solid(next, ball(1, 14, 10), s > 0 ? a : b, s * 0.021 * k, -0.026 - (s > 0 ? 0.018 : 0), s * 0.008), 0.036 * k, 0.046 * k, 0.04 * k).rotation.z = s * 0.55;
      link = next;
    }
    solid(link, new TorusGeometry(0.03, 0.014, 8, 18), matte('#86c440'), 0, -0.072).rotation.x = PI / 2;
    for (let i = 0; i < 7; i++) solid(link, new ConeGeometry(0.018, 0.1, 8), i % 2 ? a : b, cos(i * 0.9) * 0.017, -0.12, sin(i * 0.9) * 0.017).rotation.set(PI + sin(i * 0.9) * 0.2, 0, -cos(i * 0.9) * 0.2);
  }

  // ---------- rankos ir kojos ----------
  const BONE = 0.2;
  function bone(from: number, to: number) {
    const g = new CapsuleGeometry(1, 1, 8, 20), p = g.attributes.position, group = new Group();
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), t = clamp(y + 0.5, 0, 1), r = lerp(from, to, t);
      p.setXYZ(i, p.getX(i) * r, y > 0.5 ? BONE + (y - 0.5) * r : y < -0.5 ? (y + 0.5) * r : t * BONE, p.getZ(i) * r);
    }
    g.computeVertexNormals();
    torso.add(group);
    return [group, g] as const;
  }
  const arms = [-1, 1].map((s) => {
    const [upper, sleeve] = bone(0.088, 0.082), [fore, skin] = bone(0.074, 0.058), hand = new Group();
    solid(upper, sleeve, shirt);
    solid(upper, new TorusGeometry(0.076, 0.014, 8, 20), matte('#e5d2a8'), 0, BONE * 0.86).rotation.x = PI / 2;
    fur(fore, skin, { length: 0.02, color: '#c98242', density: 110, comb: [0, 0.5, 0] });
    torso.add(hand);
    scaled(solid(hand, ball(1, 18, 14), paw), 0.055, 0.06, 0.05);
    for (let i = 0; i < 4; i++) solid(hand, new CapsuleGeometry(0.017, 0.026, 4, 8), paw, (i - 1.5) * 0.027, 0.055, 0.012).rotation.x = 0.35;
    solid(hand, new CapsuleGeometry(0.017, 0.02, 4, 8), paw, -s * 0.05, 0.012, 0.02).rotation.z = s * 0.9;
    return { s, upper, fore, hand, shoulder: V(s * 0.225, 0.69, 0.05), at: V(s * 0.33, 0.41, 0.12) };
  });
  const point = (o: Object3D, from: Vector3, to: Vector3) => { o.position.copy(from); o.quaternion.setFromUnitVectors(UP, to.clone().sub(from).normalize()); };
  function reach(arm: (typeof arms)[number], target: Vector3) {
    const way = target.clone().sub(arm.shoulder), length = clamp(way.length(), 0.09, BONE * 1.99);
    way.normalize();
    const tip = arm.shoulder.clone().addScaledVector(way, length), bend = V(arm.s * 0.75, -0.75, -0.25);
    bend.addScaledVector(way, -bend.dot(way)).normalize();
    const elbow = arm.shoulder.clone().addScaledVector(way, length / 2).addScaledVector(bend, sqrt(max(0, BONE * BONE - length * length / 4)));
    point(arm.upper, arm.shoulder, elbow);
    point(arm.fore, elbow, tip);
    arm.hand.position.copy(tip).addScaledVector(tip.clone().sub(elbow).normalize(), 0.028);
    arm.hand.quaternion.copy(arm.fore.quaternion);
  }
  const legs = [-1, 1].map((s) => {
    const leg = solid(root, new CylinderGeometry(0.135, 0.142, 1, 22), denim), cuff = solid(root, new TorusGeometry(0.138, 0.02, 8, 24), matte('#5c9a48')), foot = new Group();
    root.add(foot);
    fur(foot, ball(1, 22, 16).scale(0.105, 0.085, 0.125).translate(0, 0.075, 0.01), { length: 0.02, color: '#d08a48', density: 110 });
    for (let i = -1; i <= 1; i++) scaled(solid(foot, ball(1, 12, 10), paw, i * 0.058, 0.036, 0.118 - abs(i) * 0.014), 0.032, 0.034, 0.045);
    return { s, leg, cuff, foot };
  });

  // ---------- įrankiai ----------
  const can = new Group(), broom = new Group();
  object.add(can, broom);
  {
    const tin = matte('#c9d0d2', { metalness: 0.45, roughness: 0.38, side: DoubleSide }), green = matte('#69b52c', { side: DoubleSide });
    solid(can, new LatheGeometry([[0, 0], [0.135, 0], [0.138, 0.012], [0.105, 0.175], [0.112, 0.182], [0.1, 0.182], [0.095, 0.17], [0.06, 0.17]].map(([x, y]) => new Vector2(x, y)), 36), tin);
    solid(can, new TorusGeometry(0.085, 0.0125, 8, 28, PI), tin, 0, 0.175).rotation.y = PI / 2;
    solid(can, new CylinderGeometry(0.015, 0.028, 0.235, 14), tin, 0, 0.13, 0.195).rotation.x = 0.95;
    solid(can, new CylinderGeometry(0.046, 0.02, 0.05, 20), tin, 0, 0.207, 0.305).rotation.x = 0.95;
    for (const s of [-1, 1]) {
      const badge = new Group();
      badge.position.set(s * 0.122, 0.065, 0);
      badge.rotation.y = s * PI / 2;
      can.add(badge);
      for (const k of [-1, 1]) scaled(solid(badge, leaf, green, 0, 0, 0.006), 0.075, 0.08, 0.012).rotation.z = k * 0.75;
    }
    solid(broom, new CylinderGeometry(0.013, 0.013, 1, 10), matte('#b97a3f'), 0, 0.62);
    scaled(solid(broom, new CylinderGeometry(0.04, 0.055, 0.05, 12), matte('#5b9440'), 0, 0.17), 1.5, 1, 0.7);
    scaled(solid(broom, new CylinderGeometry(0.05, 0.11, 0.16, 18, 3), matte('#dcb45c', { flatShading: true, roughness: 1 }), 0, 0.08), 1.5, 1, 0.55);
  }
  const broomHome = V(BROOM.x, 0, BROOM.z), broomLean = new Quaternion().setFromEuler(new Euler(-0.12, 0.3, 0.14));
  const rag = new PlaneGeometry(0.15, 0.13, 8, 8);
  for (let i = 0, p = rag.attributes.position; i < p.count; i++) p.setZ(i, sin(p.getX(i) * 50) * 0.008 + cos(p.getY(i) * 44) * 0.008);
  rag.computeVertexNormals();
  const cloth = solid(arms[0].hand, rag, matte('#ffd45c', { side: DoubleSide, roughness: 1 }), 0, 0.06, 0.04);

  // ---------- judesys ----------
  type Smooth = Omit<Goal, 'right' | 'left' | 'sweep'>;
  const p: Smooth = { look: 0, nod: 0, tiltHead: 0, lean: 0, crouch: 0, jump: 0, sit: 0, mouth: 0.12, happy: 0, worried: 0, sleep: 0, grip: 0, reach: 0, pour: 0, canDrop: 0 };
  const RATE: Partial<Record<keyof Smooth, number>> = { jump: 30, mouth: 14, reach: 10 };
  const a1 = new Quaternion(), a2 = new Quaternion(), spot = V();
  let blink = 2, swing = 0, swingSpeed = 0, lastYaw = 0, lastJump = 0, broomUp = 0;
  const toBody = (h: Hand) => (h.room ? torso.worldToLocal(V(h.x, h.y, h.z)) : V(h.x, h.y, h.z));

  return {
    object,
    above(out) { neck.getWorldPosition(out); out.y += 0.72; return out; },
    spout(out) { return can.localToWorld(out.set(0, 0.215, 0.33)); },
    simplify() {
      if (furs[0].instanceCount <= 7) return false;
      for (const f of furs) f.instanceCount = max(7, f.instanceCount - 4);
      return true;
    },
    update(brain, time, dt) {
      const { body, goal, held } = brain;
      for (const key of Object.keys(p) as (keyof Smooth)[]) p[key] = damp(p[key], goal[key], RATE[key] ?? 8, dt);
      const w = body.walk, s = sin(body.phase), c = cos(body.phase), breath = sin(time * 2.3);

      root.position.set(body.x, p.jump, body.z);
      root.rotation.y = body.yaw;
      hips.position.set(0, 0.3 - p.crouch - p.sit * 0.21 + abs(c) * 0.022 * w + breath * 0.003, -p.lean * 0.05);
      hips.rotation.set(p.lean + w * 0.05, -s * 0.09 * w, c * 0.075 * w);
      torso.scale.set(1 + breath * 0.004, 1, 1 + breath * 0.008);
      for (const l of legs) {
        const stride = l.s * s * w;
        l.foot.position.set(l.s * 0.13, max(0, l.s * c) * 0.075 * w + p.sit * 0.03, stride * 0.14 + p.sit * 0.24);
        l.foot.rotation.x = -stride * 0.35 - p.sit * 0.75;
        const hip = V(l.s * 0.125, hips.position.y + 0.04, 0), ankle = V(l.s * 0.13, l.foot.position.y + 0.12, l.foot.position.z * (1 - p.sit * 0.15)), way = ankle.clone().sub(hip);
        l.leg.position.copy(hip).addScaledVector(way, 0.5);
        l.leg.scale.y = max(0.05, way.length());
        l.leg.quaternion.setFromUnitVectors(UP, way.normalize());
        l.cuff.position.copy(ankle);
        l.cuff.quaternion.copy(l.leg.quaternion);
        l.cuff.rotateX(PI / 2);
      }

      neck.rotation.set(p.nod - p.lean * 0.55 + c * c * 0.03 * w + breath * 0.008, p.look + s * 0.04 * w, p.tiltHead - c * 0.07 * w);
      if (dt) {
        const push = -(body.yaw - lastYaw) / dt * 0.1 + s * 0.16 * w - (p.jump - lastJump) / dt * 0.25;
        swingSpeed += ((push - swing) * 60 - swingSpeed * 7) * dt;
        swing = clamp(swing + swingSpeed * dt, -1, 1);
      }
      lastYaw = body.yaw;
      lastJump = p.jump;
      braid.forEach((b, i) => {
        b.rotation.z = (swing * 0.16 + (i ? 0 : -0.12)) * (1 + i * 0.05) + swing * 0.05;
        b.rotation.x = (i ? 0 : p.lean * 0.35 - p.nod * 0.5) + cos(body.phase + i * 0.4) * 0.045 * w;
      });

      blink -= dt;
      if (blink < -0.13) blink = 1.6 + Math.random() * 3.4;
      const lids = max(p.happy, p.sleep, blink < 0 ? 1 : 0), resting = p.sleep > 0.5 || (blink < 0 && p.happy < 0.5);
      for (const e of eyes) {
        const open = clamp(1 - lids, 0, 1);
        e.open.scale.y = max(0.02, open);
        e.open.visible = open > 0.12;
        e.closed.visible = open <= 0.45;
        e.closed.rotation.x = resting ? PI : 0;
        e.closed.position.y = resting ? 0.012 : -0.026;
        e.iris.position.x = clamp(-p.look * 0.02, -0.01, 0.01);
        e.brow.position.y = e.browY + p.happy * 0.012;
        e.brow.rotation.set(0.3, e.s * 0.65, PI / 2 + e.s * (-0.18 - p.worried * 0.5 + p.happy * 0.1));
      }
      setMouth(p.mouth);

      root.updateMatrixWorld(true);
      const { canAt } = brain;
      can.position.set(canAt.x, 0, canAt.z);
      can.quaternion.setFromAxisAngle(UP, canAt.yaw);
      if (held === 'can') {
        torso.localToWorld(spot.set(0, 0.4 + p.pour * 0.17 - p.canDrop * 0.17 + abs(s) * 0.006 * w, 0.4 + p.pour * 0.05));
        torso.getWorldQuaternion(a1).multiply(a2.setFromEuler(new Euler(p.pour * 0.62 - p.lean * 0.8, 0, s * 0.05 * w)));
        const up = smoothstep(p.grip, 0, 0.92);
        can.position.lerp(spot, up);
        can.quaternion.slerp(a1, up);
      }
      can.updateMatrixWorld(true);

      const wanted = [goal.right, goal.left].map(toBody);
      arms.forEach((arm, i) => { if (dt) arm.at.lerp(wanted[i], 1 - exp(-11 * dt)); else arm.at.copy(wanted[i]); });
      const hands = arms.map((arm) => arm.at.clone());
      hands[0].z -= s * 0.1 * w;
      hands[1].z += s * 0.1 * w;
      const onCan = held === 'can' ? 1 : p.reach;
      if (onCan > 0.01) {
        hands[0].lerp(torso.worldToLocal(can.localToWorld(V(0, 0.265, 0))), onCan);
        hands[1].lerp(torso.worldToLocal(can.localToWorld(V(0.125, 0.09, -0.03))), onCan);
      }

      broomUp = damp(broomUp, held === 'broom' ? 1 : 0, 9, dt);
      const stroke = goal.sweep === null ? 0 : sin(goal.sweep * 5);
      const low = root.localToWorld(V(-0.12 + stroke * 0.2, goal.sweep === null ? 0.1 : max(0, cos(goal.sweep * 5)) * 0.02, 0.4)), high = root.localToWorld(V(-0.16 + stroke * 0.03, 1.05, 0.26));
      a1.setFromUnitVectors(UP, high.sub(low).normalize()).multiply(a2.setFromAxisAngle(UP, body.yaw));
      broom.position.lerpVectors(broomHome, low, broomUp);
      broom.quaternion.slerpQuaternions(broomLean, a1, broomUp);
      broom.updateMatrixWorld(true);
      if (broomUp > 0.05) {
        hands[0].lerp(torso.worldToLocal(broom.localToWorld(V(0, 0.52, 0))), broomUp);
        hands[1].lerp(torso.worldToLocal(broom.localToWorld(V(0, 0.7, 0))), broomUp);
      }
      arms.forEach((arm, i) => reach(arm, hands[i]));
      cloth.visible = held === 'cloth';
    },
  };
}
