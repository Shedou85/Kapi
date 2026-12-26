import {
  BufferGeometry, CapsuleGeometry, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, DoubleSide, Euler, Float32BufferAttribute, Group,
  LatheGeometry, Matrix4, type Material, MathUtils, MeshBasicMaterial, type Object3D, PlaneGeometry,
  Quaternion, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import type { Actor } from './actor';
import { BROOM, type Goal, type Hand } from './brain';
import { createFabrics } from './fabrics';
import { createFur } from './fur';
import { createLeaf, matte, paint, solid } from './plants3d';

const { sin, cos, PI, abs, max, min, sqrt, hypot, exp } = Math;
const { clamp, lerp, smoothstep } = MathUtils;
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const UP = V(0, 1, 0);
const damp = (a: number, b: number, rate: number, dt: number) => (dt ? a + (b - a) * (1 - exp(-rate * dt)) : b);
const ball = (r = 1, a = 28, b = 20) => new SphereGeometry(r, a, b);
const scaled = <T extends Object3D>(o: T, x: number, y: number, z: number) => { o.scale.set(x, y, z); return o; };

// ---------- galvos forma: keli susilieję elipsoidai ----------
const HEAD = V(0, -0.02, 0.05);
const ellipsoid = (p: Vector3, x: number, y: number, z: number, a: number, b: number, c: number) => (hypot((p.x - x) / a, (p.y - y) / b, (p.z - z) / c) - 1) * min(a, b, c);
const blend = (a: number, b: number, k: number) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return lerp(b, a, h) - k * h * (1 - h); };
function headDistance(p: Vector3) {
  const x = abs(p.x), side = V(x, p.y, p.z);
  let d = blend(ellipsoid(p, 0, 0.02, -0.01, 0.29, 0.275, 0.27), ellipsoid(p, 0, 0.012, 0.225, 0.19, 0.165, 0.195), 0.1);
  d = blend(d, ellipsoid(side, 0.155, -0.1, 0.075, 0.18, 0.165, 0.18), 0.09);
  d = blend(d, ellipsoid(p, 0, -0.15, 0.17, 0.2, 0.125, 0.19), 0.08);
  // akiduobės iškilumas ir dvi viršutinės lūpos pagalvėlės
  d = blend(d, ellipsoid(side, 0.19, 0.075, 0.225, 0.08, 0.085, 0.08), 0.05);
  return blend(d, ellipsoid(side, 0.058, -0.045, 0.345, 0.09, 0.085, 0.085), 0.035);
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
const facing = (a: number, e: number) => V(sin(a) * cos(e), sin(e), cos(a) * cos(e));
/** Lūpos linija: per vidurį žemiau, kampučiai pakyla į šypseną. */
const lip = (a: number) => -0.33 + 0.72 * a * a;
const eyeDirection = (side: number) => V(side * 0.66, 0.27, 0.66).normalize();

export function createKapi3D(): Actor {
  const fur = createFur(), { denim, sewn, hat: hatFelt, linen: shirt, hair, tin } = createFabrics();
  const paw = matte('#7a5a4c', { roughness: 0.6 });
  const gold = matte('#e2ab38', { metalness: 0.7, roughness: 0.35 }), dark = matte('#24140e', { roughness: 0.4 });
  const leaf = createLeaf(), leafGreen = matte('#6fae3c', { side: DoubleSide });

  // ---------- kūnas ----------
  const object = new Group(), root = new Group(), hips = new Group(), torso = new Group();
  object.add(root);
  root.add(hips);
  hips.add(torso);
  torso.position.y = -0.3;
  scaled(solid(torso, ball(), denim, 0, 0.45), 0.315, 0.275, 0.285);
  scaled(solid(torso, ball(), shirt, 0, 0.63), 0.255, 0.23, 0.225);
  const BELLY = [[0.45, 0.315, 0.275, 0.285], [0.63, 0.255, 0.23, 0.225]];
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
  patch(0, 0.645, 0.31, 0.21, 0.014, sewn(0.31, 0.21, { round: 0.12 }));
  patch(0, 0.63, 0.15, 0.11, 0.024, sewn(0.15, 0.11));
  for (const s of [-1, 1]) {
    patch(s * 0.18, 0.46, 0.17, 0.15, 0.014, sewn(0.17, 0.15));
    const strap = new CatmullRomCurve3([V(s * 0.125, 0.71, 0.2), V(s * 0.15, 0.8, 0.13), V(s * 0.15, 0.83, 0), V(s * 0.12, 0.76, -0.16), V(s * 0.07, 0.6, -0.235)]);
    scaled(solid(torso, new TubeGeometry(strap, 24, 0.028, 10), denim), 1, 1, 1);
    // sagtis: žiedas ir saga
    const buckle = solid(torso, new TorusGeometry(0.031, 0.0065, 8, 22), gold, s * 0.128, 0.742, 0.206);
    buckle.rotation.x = -0.75;
    scaled(solid(torso, ball(0.024, 16, 12), gold, s * 0.122, 0.708, 0.222), 1, 1, 0.55);
  }
  // klostė per vidurį ir sodo kastuvėlis kišenėje
  solid(torso, new CapsuleGeometry(0.02, 0.06, 6, 12), matte('#d9823a', { roughness: 0.45 }), -0.2, 0.55, 0.225).rotation.set(-0.15, 0, 0.12);
  solid(torso, new CylinderGeometry(0.02, 0.02, 0.012, 12), tin, -0.196, 0.507, 0.235);
  // kaklas
  fur.cover(torso, ball(1, 24, 16).scale(0.17, 0.11, 0.16).translate(0, 0.79, 0.02), { length: 0.024, color: '#c67a3c', repeat: [6, 3] });

  // ---------- galva ----------
  const neck = new Group(), head = new Group();
  neck.position.set(0, 0.79, 0.02);
  head.position.y = 0.25;
  torso.add(neck);
  neck.add(head);
  neck.scale.setScalar(1.08);
  {
    const g = ball(1, 72, 54), p = g.attributes.position, n = g.attributes.normal, colors: number[] = [], short: number[] = [];
    const coat = new Color('#c67a3c'), light = new Color('#dfa05c'), nose = new Color('#8d6b60'), blush = new Color('#dd7a5c'), lid = new Color('#d1935a'), c = new Color();
    const eyes = [1, -1].map((s) => onHead(eyeDirection(s))), cheeks = [1, -1].map((s) => onHead(V(s * 0.85, -0.18, 0.5).normalize()));
    for (let i = 0; i < p.count; i++) {
      const q = onHead(V(p.getX(i), p.getY(i), p.getZ(i)).normalize()), m = headNormal(q);
      p.setXYZ(i, q.x, q.y, q.z);
      n.setXYZ(i, m.x, m.y, m.z);
      const isNose = smoothstep(q.z - max(0, q.y - 0.04) * 0.55 - abs(q.x) * 0.3, 0.27, 0.325) * smoothstep(q.y, -0.135, -0.09);
      c.copy(coat).lerp(light, (1 - smoothstep(q.y, -0.14, 0.05)) * 0.75);
      for (const k of cheeks) c.lerp(blush, 0.55 * (1 - smoothstep(q.distanceTo(k), 0.03, 0.13)));
      // Aplink burną kailis trumpas, kad nelįstų pro lūpas.
      const turn = Math.atan2(q.x, q.z - HEAD.z), rise = Math.asin(clamp((q.y - HEAD.y) / q.distanceTo(HEAD), -1, 1));
      const nearMouth = q.z > HEAD.z ? (1 - smoothstep(abs(turn), 0.46, 0.62)) * smoothstep(rise, -0.95, -0.8) * (1 - smoothstep(rise - lip(turn), 0, 0.08)) : 0;
      const nearEye = 1 - smoothstep(min(q.distanceTo(eyes[0]), q.distanceTo(eyes[1])), 0.055, 0.105);
      c.lerp(lid, nearEye * 0.8).lerp(nose, isNose);
      colors.push(c.r, c.g, c.b);
      short.push((1 - 0.45 * smoothstep(q.z, 0.2, 0.36)) * (1 - isNose * 0.8) * (1 - nearEye * 0.9) * (1 - 0.9 * nearMouth));
    }
    g.setAttribute('color', new Float32BufferAttribute(colors, 3));
    g.setAttribute('fluff', new Float32BufferAttribute(short, 1));
    fur.cover(head, g, { length: 0.046, painted: true, repeat: [11, 6], comb: [0, -0.8, -0.8] });
  }
  for (const s of [-1, 1]) {
    const at = onHead(V(s * 0.19, 0.24, 1).normalize(), -0.004), nostril = new Group();
    nostril.position.copy(at);
    nostril.lookAt(at.clone().add(headNormal(at)));
    head.add(nostril);
    scaled(solid(nostril, ball(1, 16, 12), dark), 0.021, 0.016, 0.009).castShadow = false;
    scaled(solid(nostril, new TorusGeometry(0.023, 0.007, 8, 22), matte('#8b675b', { roughness: 0.7 })), 1.05, 0.85, 0.8).castShadow = false;
  }
  // vagelė nuo nosies iki lūpos
  solid(head, new TubeGeometry(new CatmullRomCurve3([0.12, 0.02, -0.08, -0.18, -0.27].map((e) => onHead(facing(0, e), 0.002))), 20, 0.0045, 6), dark).castShadow = false;
  const lash = matte('#1c0f0a', { roughness: 0.35 }), skin = matte('#c9803f', { roughness: 0.9 });
  const EYE = 0.074, LID = 1.3;
  /** Akies obuolys: rudas vyzdys su šviesesniu žiedu, nupieštas ties rutulio priekiu. */
  const gaze = paint(1024, 512, (g) => {
    g.fillStyle = '#fff6e8'; g.fillRect(0, 0, 1024, 512);
    const x = 256, y = 256, R = 142;
    const ring = g.createRadialGradient(x, y + 34, 20, x, y, R);
    ring.addColorStop(0, '#b9702f'); ring.addColorStop(0.6, '#7c4119'); ring.addColorStop(0.9, '#4a220c'); ring.addColorStop(1, '#241006');
    g.fillStyle = ring; g.beginPath(); g.arc(x, y, R, 0, PI * 2); g.fill();
    g.strokeStyle = 'rgba(236,170,96,.22)'; g.lineWidth = 3;
    for (let i = 0; i < 56; i++) { const a = i / 56 * PI * 2; g.beginPath(); g.moveTo(x + cos(a) * 92, y + sin(a) * 92); g.lineTo(x + cos(a) * 124, y + sin(a) * 124); g.stroke(); }
    g.fillStyle = '#0b0403'; g.beginPath(); g.arc(x, y, 88, 0, PI * 2); g.fill();
  });
  /** Lankas suplonėjančiais galais; ilgis – pusapskritimio dalimis. */
  const taperedArc = (radius: number, tube: number, part: number) => {
    const g = new TorusGeometry(radius, tube, 10, 28, PI * part), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getY(i), p.getX(i)), thick = 0.3 + 0.7 * sin(clamp(a / (PI * part), 0, 1) * PI), x = cos(a) * radius, y = sin(a) * radius;
      p.setXYZ(i, x + (p.getX(i) - x) * thick, y + (p.getY(i) - y) * thick, p.getZ(i) * thick);
    }
    return g.rotateZ(PI * (1 - part) / 2);
  };
  const eyes = [-1, 1].map((s) => {
    const socket = new Group(), open = new Group(), iris = new Group(), glint = new Group(), upper = new Group(), closed = new Group();
    socket.position.copy(onHead(eyeDirection(s), -0.042));
    socket.rotation.set(-0.06, s * 0.66, 0);
    head.add(socket);
    socket.add(open, closed);
    open.scale.set(0.95, 1.08, 0.82);
    open.add(iris, glint);
    solid(iris, ball(EYE, 36, 28), matte('#fff', { map: gaze, roughness: 0.12 }));
    // Blizgesys lieka vietoje, kai akis pasisuka.
    for (const [x, y, r] of [[-0.021, 0.025, 0.0125], [0.02, -0.02, 0.006]]) scaled(solid(glint, ball(r, 14, 10), new MeshBasicMaterial({ color: '#fff' }), x, y, sqrt(EYE * EYE - x * x - y * y)), 1, 1, 0.3).castShadow = false;
    // Viršutinis vokas su blakstienomis. Mirksint jis nusileidžia.
    open.add(upper);
    solid(upper, new SphereGeometry(EYE * 1.06, 26, 12, 0, PI * 2, 0, LID), skin).castShadow = false;
    solid(upper, new TorusGeometry(EYE * 1.06 * sin(LID), 0.0065, 8, 36), lash, 0, EYE * 1.06 * cos(LID)).rotation.x = PI / 2;
    for (const k of [0, 1, 2]) {
      const a = PI / 2 - s * (0.95 + k * 0.27), r = EYE * 1.06 * sin(LID);
      const hair = solid(upper, new ConeGeometry(0.0062, 0.05 - k * 0.006, 6).translate(0, 0.022, 0), lash, cos(a) * r, EYE * 1.06 * cos(LID), sin(a) * r);
      hair.rotation.set(0.5, 0, -s * (1.05 + k * 0.22));
    }
    solid(closed, taperedArc(0.066, 0.0125, 0.84), lash, 0, -0.03, 0.052);
    for (const k of [0, 1, 2]) solid(closed, new ConeGeometry(0.0055, 0.036, 6).translate(0, 0.016, 0), lash, s * (0.062 - k * 0.006), -0.012 + k * 0.014, 0.05).rotation.set(0.2, 0, -s * (1.7 - k * 0.3));
    const at = onHead(V(s * 0.55, 0.56, 0.66).normalize(), 0.026);
    const brow = new Group();
    brow.position.copy(at);
    head.add(brow);
    solid(brow, taperedArc(0.085, 0.017, 0.46), matte('#4d2a17', { roughness: 0.9 }), 0, -0.08);
    return { s, open, iris, glint, upper, closed, brow, browY: at.y };
  });
  const lips = new PlaneGeometry(1, 1, 18, 6), tongueShape = new PlaneGeometry(1, 1, 12, 5);
  solid(head, lips, matte('#5a1a1c', { roughness: 0.6, side: DoubleSide }));
  const tongue = solid(head, tongueShape, matte('#ee7f86', { side: DoubleSide, roughness: 0.45 }));
  const teeth = [-1, 1].map((s) => {
    const at = onHead(facing(s * 0.056, lip(0) - 0.05), 0.018);
    const tooth = solid(head, new CapsuleGeometry(0.02, 0.022, 6, 12), matte('#fffbee', { roughness: 0.3 }), at.x, at.y, at.z);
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
        const u = i / nx * 2 - 1, height = 0.46 * open * sqrt(1 - u * u * 0.98) + 0.012;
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
  const hat = new Group();
  hat.position.set(0, 0.168, -0.045);
  hat.rotation.x = -0.34;
  head.add(hat);
  // Ausys išlindusios virš skrybėlės krašto.
  for (const s of [-1, 1]) {
    const ear = new Group();
    ear.position.set(s * 0.285, 0.055, -0.045);
    ear.rotation.set(0.25, s * 0.75, s * -0.75);
    hat.add(ear);
    fur.cover(ear, ball(1, 20, 16).scale(0.062, 0.075, 0.032), { length: 0.014, color: '#7a5240', repeat: [2, 1] });
    scaled(solid(ear, ball(1, 16, 12), matte('#d98674'), 0, 0.004, 0.03), 0.04, 0.052, 0.018);
  }
  {
    const profile = [[0, 0.215], [0.06, 0.214], [0.13, 0.2], [0.2, 0.165], [0.25, 0.105], [0.275, 0.03], [0.3, 0.002], [0.35, -0.02], [0.405, -0.06], [0.445, -0.115], [0.462, -0.155], [0.466, -0.17], [0.456, -0.172], [0.436, -0.125], [0.395, -0.075], [0.345, -0.037], [0.285, -0.02]];
    const g = new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)).reverse(), 64, PI), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), r = hypot(x, z);
      if (r > 0.29) p.setY(i, p.getY(i) + sin(Math.atan2(x, z) * 3 + 0.7) * (r - 0.29) * 0.12 + smoothstep(z, 0.08, 0.42) * 0.11);
    }
    g.computeVertexNormals();
    solid(hat, g, hatFelt);
    solid(hat, new TorusGeometry(0.272, 0.018, 8, 48), matte('#5f7f2c', { roughness: 0.95 }), 0, 0.032).rotation.x = PI / 2;
    // dygsniai palei kraštą
    const thread = matte('#c9cf7a', { roughness: 0.9 }), dash = new CapsuleGeometry(0.0028, 0.018, 3, 6).rotateZ(PI / 2);
    for (let i = 0; i < 64; i++) {
      const a = i / 64 * PI * 2, x = sin(a) * 0.449, z = cos(a) * 0.449;
      const mark = solid(hat, dash, thread, x, -0.118 + sin(a * 3 + 0.7) * 0.019 + smoothstep(z, 0.08, 0.42) * 0.11, z);
      mark.rotation.y = a;
      mark.castShadow = false;
    }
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
  daisy(hat, -0.2, 0.1, 0.2, 1.15); daisy(hat, 0.26, 0.09, 0.1, 0.85); daisy(head, -0.352, 0.012, 0.085, 0.86);
  const braid: Group[] = [];
  {
    let link = new Group();
    link.position.set(-0.285, -0.05, -0.05);
    head.add(link);
    scaled(solid(link, ball(1, 20, 16), hair, 0.015, 0.035, 0), 0.075, 0.075, 0.07);
    for (let i = 0; i < 6; i++) {
      const next = new Group(), k = 1 - i * 0.045;
      next.position.y = i ? -0.056 : 0;
      link.add(next);
      braid.push(next);
      for (const s of [-1, 1]) scaled(solid(next, ball(1, 18, 14), hair, s * 0.025 * k, -0.03 - (s > 0 ? 0.028 : 0), s * 0.012), 0.047 * k, 0.057 * k, 0.05 * k).rotation.z = s * 0.72;
      link = next;
    }
    const tie = matte('#86c440', { roughness: 0.5 });
    for (const y of [-0.088, -0.11]) solid(link, new TorusGeometry(0.034, 0.0135, 10, 22), tie, 0, y).rotation.x = PI / 2;
    // kuokštas gale
    solid(link, new LatheGeometry([[0.026, 0.02], [0.044, -0.02], [0.047, -0.055], [0.034, -0.095], [0.012, -0.13], [0, -0.14]].map(([x, y]) => new Vector2(x, y)).reverse(), 18), hair, 0, -0.125);
  }

  // ---------- rankos ir kojos ----------
  const BONE = 0.2;
  function bone(from: number, to: number, length = BONE) {
    const g = new CapsuleGeometry(1, 1, 8, 20), p = g.attributes.position, group = new Group();
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), t = clamp(y + 0.5, 0, 1), r = lerp(from, to, t);
      p.setXYZ(i, p.getX(i) * r, y > 0.5 ? length + (y - 0.5) * r : y < -0.5 ? (y + 0.5) * r : t * length, p.getZ(i) * r);
    }
    g.computeVertexNormals();
    torso.add(group);
    return [group, g] as const;
  }
  const arms = [-1, 1].map((s) => {
    const [upper, sleeve] = bone(0.094, 0.1, BONE * 0.5), [fore, skin] = bone(0.076, 0.062), hand = new Group();
    solid(upper, sleeve, shirt);
    solid(upper, new CylinderGeometry(0.103, 0.1, 0.05, 28, 1, true), shirt, 0, BONE * 0.62);
    solid(upper, new TorusGeometry(0.1, 0.0085, 10, 30), shirt, 0, BONE * 0.74).rotation.x = PI / 2;
    fur.cover(upper, new CapsuleGeometry(0.07, BONE * 0.7, 8, 20).translate(0, BONE * 0.62, 0), { length: 0.03, color: '#c67a3c', repeat: [4, 3], comb: [0, 0.9, 0] });
    fur.cover(fore, skin, { length: 0.03, color: '#c67a3c', repeat: [4, 3], comb: [0, 0.9, 0] });
    torso.add(hand);
    scaled(solid(hand, ball(1, 18, 14), paw), 0.06, 0.066, 0.054);
    const fingers = [-1.5, -0.5, 0.5, 1.5].map((x) => {
      const root = new Group(), tip = new Group();
      root.position.x = x * 0.027;
      hand.add(root);
      root.add(tip);
      solid(root, new CapsuleGeometry(0.0195, 0.026, 4, 8), paw, 0, 0.014);
      solid(tip, new CapsuleGeometry(0.0185, 0.022, 4, 8), paw, 0, 0.012);
      return { root, tip };
    });
    solid(hand, new CapsuleGeometry(0.017, 0.02, 4, 8), paw, -s * 0.05, 0.012, 0.02).rotation.z = s * 0.9;
    return { s, upper, fore, hand, fingers, shoulder: V(s * 0.225, 0.69, 0.05), at: V(s * 0.33, 0.41, 0.12) };
  });
  /** 0 – ištiesti pirštai, 1 – sugniaužti aplink kotą. */
  function curl({ fingers }: (typeof arms)[number], amount: number) {
    for (const { root, tip } of fingers) {
      root.position.y = 0.042;
      root.position.z = lerp(0.006, 0.026, amount);
      root.rotation.x = lerp(0.35, 1.35, amount);
      tip.position.y = lerp(0, 0.038, amount);
      tip.rotation.x = lerp(0, 1.5, amount);
    }
  }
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
    curl(arm, 0);
  }
  const across = V(), along = V(), palm = V(), basis = new Matrix4(), turned = new Quaternion();
  /** Ranka suima kotą: kotas eina skersai delno, pirštai apglėbia jį, nykštys viršuje. */
  function grasp(arm: (typeof arms)[number], target: Vector3, stick: Vector3, amount: number) {
    reach(arm, target);
    if (amount < 0.01) return;
    across.copy(stick).multiplyScalar(-arm.s);
    along.copy(UP).applyQuaternion(arm.fore.quaternion);
    along.addScaledVector(across, -along.dot(across)).normalize();
    palm.crossVectors(across, along);
    turned.setFromRotationMatrix(basis.makeBasis(across, along, palm));
    // Kotas guli delne, o ne eina kiaurai ranką.
    reach(arm, target.clone().addScaledVector(palm, -0.056 * amount).addScaledVector(along, -0.04 * amount));
    arm.hand.quaternion.slerp(turned, amount);
    curl(arm, amount);
  }
  const legs = [-1, 1].map((s) => {
    const leg = solid(root, new CylinderGeometry(0.143, 0.15, 1, 26), denim), cuff = solid(root, new LatheGeometry([[0.146, -0.026], [0.16, -0.026], [0.166, -0.018], [0.166, 0.02], [0.16, 0.028], [0.146, 0.028]].map(([x, y]) => new Vector2(x, y)), 32).rotateX(PI / 2), denim), foot = new Group();
    root.add(foot);
    fur.cover(foot, ball(1, 26, 18).scale(0.115, 0.09, 0.128).translate(0, 0.075, 0.01), { length: 0.028, color: '#c67a3c', repeat: [6, 3] });
    for (let i = -1; i <= 1; i++) scaled(solid(foot, ball(1, 16, 12), paw, i * 0.066, 0.038, 0.118 - abs(i) * 0.02), 0.037, 0.039, 0.052);
    return { s, leg, cuff, foot };
  });

  // ---------- įrankiai ----------
  const can = new Group(), broom = new Group();
  object.add(can, broom);
  {
    const green = matte('#4f9420', { side: DoubleSide });
    solid(can, new LatheGeometry([[0, 0], [0.135, 0], [0.138, 0.012], [0.105, 0.175], [0.112, 0.182], [0.1, 0.182], [0.095, 0.17], [0.06, 0.17]].map(([x, y]) => new Vector2(x, y)), 36), tin);
    for (const [r, y] of [[0.1385, 0.012], [0.1285, 0.052], [0.109, 0.158], [0.108, 0.181]]) solid(can, new TorusGeometry(r, 0.0042, 8, 40), tin, 0, y).rotation.x = PI / 2;
    solid(can, new TorusGeometry(0.085, 0.0125, 8, 28, PI), tin, 0, 0.175).rotation.y = PI / 2;
    solid(can, new CylinderGeometry(0.015, 0.028, 0.235, 14), tin, 0, 0.13, 0.195).rotation.x = 0.95;
    solid(can, new CylinderGeometry(0.046, 0.02, 0.05, 20), tin, 0, 0.207, 0.305).rotation.x = 0.95;
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.013 * sqrt(i); solid(can, ball(0.0042, 6, 5), dark, cos(a) * r, 0.2222 - sin(a) * r * 0.81, 0.3265 + sin(a) * r * 0.58).castShadow = false; }
    for (const s of [-1, 1]) {
      const badge = new Group();
      badge.position.set(s * 0.131, 0.045, 0);
      badge.rotation.set(0, s * PI / 2, 0);
      badge.rotateX(-0.2);
      can.add(badge);
      for (const k of [-1, 1]) scaled(solid(badge, leaf, green, 0, 0, 0.006), 0.085, 0.13, 0.014).rotation.z = k * 0.85;
    }
    solid(broom, new CylinderGeometry(0.017, 0.017, 0.86, 14), matte('#b97a3f'), 0, 0.57);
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
  const a1 = new Quaternion(), a2 = new Quaternion(), a3 = new Matrix4(), spot = V();
  let blink = 2, swing = 0, swingSpeed = 0, lastYaw = 0, lastJump = 0, broomUp = 0, sweeping = 0;
  const toBody = (h: Hand) => (h.room ? torso.worldToLocal(V(h.x, h.y, h.z)) : V(h.x, h.y, h.z));

  return {
    object,
    above(out) { neck.getWorldPosition(out); out.y += 0.72; return out; },
    spout(out) { return can.localToWorld(out.set(0, 0.215, 0.33)); },
    simplify: () => fur.thin(),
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
        const shut = lids > 0.88;
        e.open.visible = !shut;
        e.closed.visible = shut;
        e.glint.visible = lids < 0.25;
        e.upper.rotation.x = lerp(-0.44 + p.worried * 0.12, 1.5, clamp(lids / 0.88, 0, 1));
        e.upper.rotation.z = -e.s * 0.26;
        e.closed.rotation.x = resting ? PI : 0;
        e.closed.position.y = resting ? -0.02 : 0;
        e.closed.position.z = resting ? 0.104 : 0;
        // Akys truputį suartintos, kad žiūrėtų į priekį, ir seka galvos posūkį.
        e.iris.rotation.y = -e.s * 0.3 + clamp(-p.look * 0.35, -0.2, 0.2);
        e.brow.position.y = e.browY + p.happy * 0.012;
        e.brow.rotation.set(-0.25, e.s * 0.65, e.s * (-0.18 - p.worried * 0.5 + p.happy * 0.1));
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
      sweeping = damp(sweeping, held === 'broom' && goal.sweep !== null ? 1 : 0, 7, dt);
      // Nešama šluota stovi prie dešinio šono, šluojant ji įstriža prieš pilvą, o šeriai siekia grindis.
      const beat = (goal.sweep ?? 0) * 5, stroke = sin(beat);
      const low = V(-0.42, 0.1 + abs(c) * 0.02 * w, 0.17 - s * 0.03 * w).lerp(V(-0.3 + stroke * 0.24, max(0, cos(beat)) * 0.025, 0.64), sweeping);
      const high = V(-0.5, 1.1, 0.3).lerp(V(0.06 + stroke * 0.03, 0.75, 0.37), sweeping);
      root.localToWorld(low);
      root.localToWorld(high);
      a1.setFromUnitVectors(UP, high.sub(low).normalize()).multiply(a2.setFromAxisAngle(UP, body.yaw + PI / 2));
      broom.position.lerpVectors(broomHome, low, broomUp);
      broom.quaternion.slerpQuaternions(broomLean, a1, broomUp);
      broom.updateMatrixWorld(true);
      const both = broomUp * sweeping, stick = UP.clone().transformDirection(broom.matrixWorld).transformDirection(a3.copy(torso.matrixWorld).invert());
      if (broomUp > 0.01) {
        hands[0].lerp(torso.worldToLocal(broom.localToWorld(V(0, lerp(0.6, 0.67, sweeping), 0))), broomUp);
        hands[1].lerp(torso.worldToLocal(broom.localToWorld(V(0, 0.835, 0))), both);
      }
      grasp(arms[0], hands[0], stick, broomUp);
      grasp(arms[1], hands[1], stick, both);
      cloth.visible = held === 'cloth';
    },
  };
}
