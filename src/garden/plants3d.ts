import {
  BoxGeometry, BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DoubleSide, Group, InstancedMesh, LatheGeometry,
  type Material, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, RepeatWrapping, Shape, ShapeGeometry, SphereGeometry, SRGBColorSpace, type Texture, Vector2,
} from 'three';

const { sin, cos, PI, abs, sqrt } = Math;
/** Pastovi seka, kad augalai kaskart atrodytų vienodai. */
let seed = 7;
export const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const matte = (color: string, options = {}) => new MeshStandardMaterial({ color, roughness: 0.8, ...options });

export function paint(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d')!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}
export function solid(parent: Object3D, geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Išlenktas lapas, augantis nuo pradžios taško aukštyn. */
export function createLeaf() {
  const leaf = new PlaneGeometry(1, 1, 4, 8);
  const p = leaf.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5, x = p.getX(i), w = 0.52 * sin(PI * t ** 0.72) ** 0.85;
    p.setXYZ(i, x * w, t * cos(t * 0.75), t * t * 0.38 + abs(x) * w * 0.22);
  }
  leaf.computeVertexNormals();
  return leaf;
}

interface LeafSpec { turn: number; y: number; tilt: number; size: number; out: number }
export interface PlantModel { group: Group; /** 0 – žvalus, 1 – nuvytęs. */ droop: (amount: number) => void }

const at = new Object3D();
at.rotation.order = 'YXZ';

export function createPlantKit() {
  const pot = new LatheGeometry([[0, 0], [0.095, 0], [0.135, 0.2], [0.15, 0.2], [0.153, 0.25], [0.13, 0.25], [0.125, 0.215], [0, 0.215]].map(([x, y]) => new Vector2(x, y)), 28);
  // Žmogaus augalų vazonas didesnis, kad ant jo tilptų etiketė (žr. label.ts).
  const bigPot = new LatheGeometry([[0, 0], [0.17, 0], [0.24, 0.32], [0.262, 0.32], [0.268, 0.4], [0.238, 0.4], [0.232, 0.355], [0, 0.355]].map(([x, y]) => new Vector2(x, y)), 36);
  const clay = matte('#c0683a', { roughness: 0.9 }), soil = matte('#3a2416', { roughness: 1 }), stem = matte('#5c7a2c');
  const soilShape = new CircleGeometry(0.128, 24);
  const leaf = createLeaf();
  const veins = paint(128, 256, (g) => {
    const fill = g.createLinearGradient(0, 256, 0, 0);
    fill.addColorStop(0, '#5fae35'); fill.addColorStop(1, '#a5dc5c');
    g.fillStyle = fill; g.fillRect(0, 0, 128, 256);
    g.strokeStyle = '#d5f29a'; g.lineWidth = 5; g.beginPath(); g.moveTo(64, 256); g.lineTo(64, 0); g.stroke();
    g.lineWidth = 2; g.globalAlpha = 0.6;
    for (let y = 20; y < 256; y += 30) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(64, y + 24); g.lineTo(64 + s * 64, y - 14); g.stroke(); }
  });
  const flower = new Shape();
  for (let i = 0; i <= 40; i++) { const a = i / 40 * PI * 2, r = 0.6 + 0.4 * abs(cos(a * 2)); i ? flower.lineTo(cos(a) * r, sin(a) * r) : flower.moveTo(cos(a) * r, sin(a) * r); }
  const petal = new ShapeGeometry(flower);
  const wood = matte('#9a6334');

  const ring = (n: number, y: number, tilt: number, size: number, out = 0.01): LeafSpec[] =>
    Array.from({ length: n }, (_, i) => ({ turn: i / n * PI * 2 + y * 9, y, tilt: tilt + random() * 0.2, size: size * (0.85 + random() * 0.3), out }));

  function leaves(parent: Object3D, list: LeafSpec[], color: string) {
    const mesh = new InstancedMesh(leaf, matte(color, { map: veins, side: DoubleSide, roughness: 0.5 }), list.length);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    parent.add(mesh);
    const set = (d: number) => {
      list.forEach((l, i) => {
        at.position.set(sin(l.turn) * l.out, l.y * (1 - d * 0.12), cos(l.turn) * l.out);
        at.rotation.set(l.tilt + d * 1.05, l.turn, 0);
        at.scale.setScalar(l.size * (1 - d * 0.08));
        at.updateMatrix();
        mesh.setMatrixAt(i, at.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
    set(0);
    return set;
  }
  function blossom(parent: Object3D, x: number, y: number, z: number, r: number) {
    const n = 120, color = new Color(), group = new Group();
    group.position.set(x, y, z);
    parent.add(group);
    solid(group, new SphereGeometry(r * 0.88, 16, 12), matte('#c9527f'));
    const mesh = new InstancedMesh(petal, matte('#fff', { side: DoubleSide, roughness: 0.7 }), n);
    for (let i = 0; i < n; i++) {
      const h = 1 - 2 * (i + 0.5) / n, a = i * 2.39996, q = sqrt(1 - h * h);
      at.position.set(cos(a) * q * r, h * r * 0.86, sin(a) * q * r);
      at.lookAt(at.position.x * 2, at.position.y * 2, at.position.z * 2);
      at.rotateZ(random() * 3);
      at.scale.setScalar(r * 0.3);
      at.updateMatrix();
      mesh.setMatrixAt(i, at.matrix);
      mesh.setColorAt(i, color.setHSL(0.925 + random() * 0.03, 0.8, 0.6 + random() * 0.13));
    }
    mesh.castShadow = true;
    group.add(mesh);
  }
  /** `grow` yra tai, kas auga vazone. */
  function potted(big = false, color?: string) {
    const group = new Group(), grow = new Group();
    solid(group, big ? bigPot : pot, color ? matte(color, { roughness: 0.6 }) : clay);
    const earth = solid(group, soilShape, soil, 0, big ? 0.358 : 0.217);
    earth.rotation.x = -PI / 2;
    if (big) { earth.scale.setScalar(1.83); grow.scale.setScalar(1.2); grow.position.y = 0.095; }
    group.add(grow);
    return { group, grow };
  }

  const kinds: ((big: boolean) => PlantModel)[] = [
    (big) => {
      const { group, grow } = potted(big), trunk = solid(grow, new CylinderGeometry(0.011, 0.016, 0.42, 8), stem, 0, 0.4);
      const set = leaves(grow, [...ring(5, 0.3, 1.15, 0.24), ...ring(5, 0.42, 0.95, 0.25), ...ring(5, 0.54, 0.6, 0.22), ...ring(3, 0.6, 0.2, 0.17)], '#dff5c0');
      return { group, droop: (d) => { set(d); trunk.scale.y = 1 - d * 0.1; } };
    },
    (big) => {
      const { group, grow } = potted(big);
      const set = leaves(grow, [...ring(7, 0.22, big ? 0.9 : 1.25, 0.27, 0.03), ...ring(7, 0.32, 1, 0.25, 0.03), ...ring(5, 0.4, 0.75, 0.2)], '#b9dc98');
      const heads = [[-0.11, 0.34, 0.06, 0.135], [0.12, 0.38, 0.02, 0.145], [0, 0.31, -0.12, 0.12], [0.03, 0.27, 0.17, 0.11]].map(([x, y, z, r]) => {
        const branch = new Group();
        branch.position.y = 0.22;
        grow.add(branch);
        solid(branch, new CylinderGeometry(0.008, 0.01, 0.32, 6), stem, x * 0.5, 0.16, z * 0.5).rotation.set(z * 1.4, 0, -x * 1.4);
        blossom(branch, x, y, z, r);
        return { branch, x, z };
      });
      return { group, droop: (d) => { set(d); for (const h of heads) h.branch.rotation.set(h.z * (h.z > 0.1 ? 1 : 4.5) * d, 0, -h.x * 4.5 * d); } };
    },
    (big) => { const { group, grow } = potted(big); return { group, droop: leaves(grow, [...ring(8, 0.2, 1.1, 0.28), ...ring(7, 0.24, 0.6, 0.32), ...ring(4, 0.25, 0.2, 0.28)], '#c9ef9a') }; },
    (big) => { const { group, grow } = potted(big, '#e8dcc0'); return { group, droop: leaves(grow, ring(9, 0.2, 0.12, 0.5, 0.05), '#8fc27a') }; },
  ];

  return {
    plant: (index: number, big = false) => kinds[index % kinds.length](big),
    /** Žmogaus nuotrauka mediniame rėmelyje, įsmeigtame į vazoną. */
    photo(map: Texture): PlantModel {
      const { group } = potted(true), frame = new Group();
      const { width, height } = map.image as { width: number; height: number };
      const k = 0.56 / Math.max(width, height), w = width * k, h = height * k;
      solid(frame, new BoxGeometry(w + 0.07, h + 0.07, 0.035), wood, 0, h / 2 + 0.035);
      solid(frame, new PlaneGeometry(w, h), new MeshStandardMaterial({ map, roughness: 0.6 }), 0, h / 2 + 0.035, 0.019);
      solid(frame, new CylinderGeometry(0.014, 0.014, 0.2, 8), wood, 0, -0.02, -0.01);
      frame.position.y = 0.42;
      frame.rotation.x = -0.06;
      group.add(frame);
      return { group, droop: () => {} };
    },
    trailing() {
      const { group } = potted(false, '#dfe7d2');
      leaves(group, Array.from({ length: 30 }, (_, i) => ({ turn: random() * 2.6 - 1.3 + (i % 2) * 0.2, y: 0.25 - i / 30 * 0.75, out: 0.14 + random() * 0.06, tilt: 2.1 + random() * 0.5, size: 0.17 })), '#c5ee94');
      return group;
    },
    cactus() {
      const { group } = potted();
      solid(group, new SphereGeometry(0.14, 20, 14), matte('#5f9a4a', { flatShading: true }), 0, 0.33).scale.y = 1.25;
      const bloom = solid(group, petal, matte('#ff8bb0', { side: DoubleSide }), 0, 0.51, 0.02);
      bloom.scale.setScalar(0.06);
      bloom.rotation.x = -1;
      return group;
    },
  };
}
