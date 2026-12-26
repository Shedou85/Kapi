import {
  ACESFilmicToneMapping, AdditiveBlending, Color, BoxGeometry, type BufferGeometry, CanvasTexture, DirectionalLight, EquirectangularReflectionMapping, HemisphereLight, InstancedMesh,
  type Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, SphereGeometry, SRGBColorSpace,
  Texture, TextureLoader, Vector3, WebGLRenderer,
} from 'three';
import type { Actor } from './actor';
import type { Brain, GardenPlant, Spot } from './brain';
import { createLabel } from './label';
import { createPlantKit, matte, paint, type PlantModel, random, solid } from './plants3d';

const { sin, PI, min, max } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const damp = (a: number, b: number, rate: number, dt: number) => a + (b - a) * (1 - Math.exp(-rate * dt));

// Lentynų aukščiai ir gyliai. Ant apatinių dviejų stovi žmogaus augalai.
const SHELVES = [{ y: 0.14, z: -0.47, depth: 0.62 }, { y: 0.74, z: -0.9, depth: 0.42 }, { y: 1.26, z: -1, depth: 0.3 }];
const PER_SHELF = 5;
export const MAX_PLANTS = PER_SHELF * 2;

/** Iki penkių augalų stovi apačioje, kiti lentyna aukščiau, tarpuose, kad apatiniai jų neuždengtų. */
export function layout(ids: string[]): Map<string, Spot> {
  const rows = [ids.slice(0, PER_SHELF), ids.slice(PER_SHELF, MAX_PLANTS)];
  return new Map(rows.flatMap((row, r) => row.map((id, i) => {
    const x = row.length === 1 ? 0.9 : mix(-1, 1, i / (row.length - 1)) * (r ? 1.2 : 1.6);
    return [id, { x: x * (row.length === 2 ? 0.92 : 1), y: SHELVES[r].y, z: SHELVES[r].z }] as const;
  })));
}

const planks = (hue: number, sat: number, light: number, rows: number) => paint(512, 512, (g) => {
  const h = 512 / rows;
  for (let i = 0; i < rows; i++) {
    g.fillStyle = `hsl(${hue + random() * 5 - 2} ${sat}% ${light + random() * 7 - 3}%)`;
    g.fillRect(0, i * h, 512, h);
    for (let k = 0; k < 26; k++) {
      g.strokeStyle = `rgba(${random() < 0.5 ? '50,22,6' : '255,205,140'},${0.05 + random() * 0.13})`;
      g.lineWidth = 1 + random() * 2;
      const y = (i + random()) * h, wave = random() * 4;
      g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + sin(x / 512 * PI * 2) * wave);
      g.stroke();
    }
    if (rows > 1) { g.fillStyle = 'rgba(25,10,3,.75)'; g.fillRect(0, i * h, 512, 4); }
  }
});

const DROPS = 70;
const GLOW = new Color('#ffd98a');

interface Placed {
  key: string;
  model: PlantModel;
  label: ReturnType<typeof createLabel>;
  halo: Mesh<PlaneGeometry, MeshBasicMaterial>;
  materials: MeshStandardMaterial[];
  dry: number;
  shown: number;
  glow: number;
  text: string;
}

export class Room {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private wall: Mesh;
  private camera = new PerspectiveCamera(30, 1, 0.1, 40);
  private sky = new HemisphereLight('#dff0d0', '#6b4526', 1.15);
  private sun = new DirectionalLight('#ffd9a0', 3.1);
  /** Švelni šviesa iš priekio, kad veidas neliktų tamsus po skrybėle. */
  private fill = new DirectionalLight('#fff0dc', 0.7);
  private rim = new DirectionalLight('#ffc06a', 2.2);
  private back: MeshBasicMaterial;
  private shadow: Mesh;
  private kit = createPlantKit();
  private decor = new Object3D();
  private models = new Map<string, Placed>();
  private haloMap: Texture;
  /** Augalas po pelyte, su klaviatūros židiniu arba ką tik paliestas. */
  highlighted: string | null = null;
  private plants: GardenPlant[] = [];
  private drops: InstancedMesh;
  private water = Array.from({ length: DROPS }, () => ({ age: 9, from: new Vector3(), speed: new Vector3() }));
  private item = new Object3D();
  private point = new Vector3();
  private pan = 0;
  private night = 0;
  private ratio = 2;
  private slow = { time: 0, frames: 0 };
  private time = 0;
  private size = { w: 1, h: 1 };
  private dead = false;
  spots = new Map<string, Spot>();

  constructor(canvas: HTMLCanvasElement, background: Texture, private actor: Actor, private onChange: () => void) {
    const r = this.renderer = new WebGLRenderer({ canvas, antialias: true });
    r.toneMapping = ACESFilmicToneMapping;
    r.toneMappingExposure = 1.12;
    r.shadowMap.enabled = true;
    r.shadowMap.type = PCFShadowMap;
    const { scene, sun, rim } = this;

    const around = background.clone();
    around.mapping = EquirectangularReflectionMapping;
    const pmrem = new PMREMGenerator(r);
    scene.environment = pmrem.fromEquirectangular(around).texture;
    scene.environmentIntensity = 0.75;
    pmrem.dispose();
    around.dispose();

    sun.position.set(-2.6, 4.2, 3.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 2.6, bottom: -2, near: 1, far: 11 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.025;
    rim.position.set(2.5, 2.6, -3);
    this.fill.position.set(0.6, 0.9, 5);
    scene.add(this.sky, sun, rim, this.fill, this.decor, actor.object);

    // Paveikslėlio apačioje nupieštos grindys, todėl imama tik viršutinė dalis.
    background.repeat.set(1, 0.77);
    background.offset.set(0, 0.23);
    this.back = new MeshBasicMaterial({ map: background, toneMapped: false });
    this.wall = new Mesh(new PlaneGeometry(9.2, 4.15), this.back);
    this.wall.position.set(0, 2.02, -2.3);
    scene.add(this.wall);

    const boards = planks(25, 38, 27, 6);
    boards.repeat.set(3, 2);
    const floor = solid(scene, new PlaneGeometry(12, 7), matte('#fff', { map: boards, roughness: 0.72 }), 0, 0, 1.1);
    floor.rotation.x = -PI / 2;
    floor.castShadow = false;

    const shelf = matte('#fff', { map: planks(28, 42, 42, 1), roughness: 0.75 }), post = matte('#7a4a26');
    for (const s of SHELVES) solid(scene, new BoxGeometry(4.3, 0.05, s.depth), shelf, 0, s.y - 0.025, s.z);
    for (const x of [-2.1, -0.7, 0.7, 2.1]) {
      solid(scene, new BoxGeometry(0.06, 1.28, 0.06), post, x, 0.63, -1.13);
      solid(scene, new BoxGeometry(0.06, 0.74, 0.05), post, x, 0.37, -0.72);
      solid(scene, new BoxGeometry(0.05, 0.14, 0.05), post, x, 0.05, -0.22);
    }

    const soft = paint(64, 64, (g) => {
      const fill = g.createRadialGradient(32, 32, 2, 32, 32, 32);
      fill.addColorStop(0, 'rgba(20,8,0,.62)'); fill.addColorStop(1, 'rgba(20,8,0,0)');
      g.fillStyle = fill; g.fillRect(0, 0, 64, 64);
    });
    this.haloMap = paint(128, 128, (g) => {
      const fill = g.createRadialGradient(64, 64, 6, 64, 64, 64);
      fill.addColorStop(0, 'rgba(255,206,110,.7)'); fill.addColorStop(0.45, 'rgba(255,190,80,.32)'); fill.addColorStop(1, 'rgba(255,180,60,0)');
      g.fillStyle = fill; g.fillRect(0, 0, 128, 128);
    });
    this.shadow = new Mesh(new PlaneGeometry(1.15, 0.5), new MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false }));
    this.shadow.rotation.x = -PI / 2;
    this.shadow.renderOrder = 1;
    scene.add(this.shadow);

    this.drops = new InstancedMesh(new SphereGeometry(0.015, 8, 6), new MeshStandardMaterial({ color: '#a9e2ff', roughness: 0.05, emissive: '#4aa3d6', emissiveIntensity: 0.35 }), DROPS);
    this.drops.frustumCulled = false;
    scene.add(this.drops);
  }

  setPlants(plants: GardenPlant[]) {
    this.plants = plants.slice(0, MAX_PLANTS);
    this.spots = layout(this.plants.map((p) => p.id));
    for (const [id, m] of this.models) if (!this.spots.has(id)) { this.drop(m); this.models.delete(id); }
    this.plants.forEach((p, i) => {
      const key = p.photo ?? `plant-${i}`, old = this.models.get(p.id);
      if (old?.key !== key) this.build(p, i, key);
      this.place(p.id);
      const m = this.models.get(p.id)!, text = [p.name, p.status, Math.round(p.moisture ?? -1)].join();
      if (m.text !== text) { m.text = text; m.label.draw(p); }
    });
    this.decorate(this.plants.length > PER_SHELF);
  }

  private build(p: GardenPlant, index: number, key: string) {
    const put = (model: PlantModel) => {
      const old = this.models.get(p.id), materials: MeshStandardMaterial[] = [];
      if (old) this.drop(old);
      // Kiekvienas augalas gauna savo medžiagas, kad šviestų tik jis vienas.
      model.group.traverse((o) => {
        if (!(o instanceof Mesh) || !(o.material instanceof MeshStandardMaterial)) return;
        o.material = o.material.clone();
        o.material.emissive = GLOW;
        o.material.emissiveIntensity = 0;
        materials.push(o.material);
      });
      const halo = new Mesh(new PlaneGeometry(1.5, 1.75), new MeshBasicMaterial({ map: this.haloMap, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
      this.models.set(p.id, { key, model, label: old?.label ?? createLabel(), halo, materials, dry: old?.dry ?? 0, shown: -1, glow: old?.glow ?? 0, text: old?.text ?? '' });
      const placed = this.models.get(p.id)!;
      this.scene.add(model.group, placed.label.group, halo);
      this.place(p.id);
    };
    if (!p.photo) return put(this.kit.plant(index, true));
    // Kol nuotrauka kraunasi arba jei ji sugadinta, stovi pieštas augalas.
    put(this.kit.plant(index, true));
    new TextureLoader().load(p.photo, (map) => {
      if (this.dead || this.models.get(p.id)?.key !== key) return map.dispose();
      map.colorSpace = SRGBColorSpace;
      put(this.kit.photo(map));
      this.onChange();
    });
  }
  private place(id: string) {
    const s = this.spots.get(id), m = this.models.get(id);
    if (!s || !m) return;
    m.model.group.position.set(s.x, s.y, s.z);
    m.label.group.position.set(s.x, s.y, s.z);
    m.halo.position.set(s.x, s.y + 0.5, s.z - 0.24);
  }
  private drop(m: Placed) {
    this.scene.remove(m.model.group, m.label.group, m.halo);
    release(m.model.group);
    m.halo.geometry.dispose();
    m.halo.material.dispose();
  }
  private decorate(secondShelfTaken: boolean) {
    const key = secondShelfTaken ? 'top' : 'both';
    if (this.decor.name === key) return;
    this.decor.name = key;
    release(this.decor);
    this.decor.clear();
    const put = (o: Object3D, shelf: number, x: number, scale: number) => { o.position.set(x, SHELVES[shelf].y, SHELVES[shelf].z); o.scale.setScalar(scale); this.decor.add(o); };
    put(this.kit.trailing(), 2, -1.05, 0.8);
    put(this.kit.plant(2).group, 2, 0.95, 0.9);
    put(this.kit.plant(3).group, 2, 1.85, 0.75);
    if (secondShelfTaken) return;
    put(this.kit.plant(2).group, 1, -1.72, 0.8);
    put(this.kit.cactus(), 1, -0.2, 0.75);
    put(this.kit.plant(2).group, 1, 0.65, 0.8);
  }

  /** Kai įsikrauna šriftas, etiketės perrašomos juo. */
  redrawLabels() { for (const p of this.plants) this.models.get(p.id)?.label.draw(p); }

  resize(w: number, h: number) {
    this.size = { w: max(1, w), h: max(1, h) };
    this.renderer.setPixelRatio(min(devicePixelRatio || 1, this.ratio));
    this.renderer.setSize(this.size.w, this.size.h, false);
    this.camera.aspect = this.size.w / this.size.h;
    this.camera.updateProjectionMatrix();
    // Labai plačiame lange fonas padidinamas, kad šonuose neliktų juodų kraštų.
    const cover = max(1, this.camera.aspect / 2.15);
    this.wall.scale.setScalar(cover);
    this.wall.position.y = 4.15 * cover / 2 - 0.055;
  }

  /** Nupiešia kadrą. dt = 0 reiškia vieną nejudantį vaizdą. */
  draw(brain: Brain, dt: number) {
    const { body } = brain, still = dt === 0;
    this.time += dt;
    this.night = damp(this.night, brain.night || brain.napping ? 1 : 0, still ? 1e9 : 2, dt || 1);
    const light = 1 - this.night;
    this.sun.intensity = mix(0.7, 3.1, light);
    this.sky.intensity = mix(0.6, 1.15, light);
    this.fill.intensity = mix(0.25, 0.7, light);
    this.rim.intensity = mix(1, 2.2, light);
    this.back.color.setScalar(mix(0.38, 0.95, light));

    for (const p of this.plants) {
      const m = this.models.get(p.id);
      if (!m) continue;
      const dry = p.status === 'dry' ? 1 : 0;
      m.dry = still ? dry : damp(m.dry, dry, 1.2, dt);
      if (Math.abs(m.dry - m.shown) > 0.004) { m.shown = m.dry; m.model.droop(m.dry); }
      m.glow = still ? +(this.highlighted === p.id) : damp(m.glow, this.highlighted === p.id ? 1 : 0, 12, dt);
      for (const material of m.materials) material.emissiveIntensity = m.glow * 0.07;
      m.halo.material.opacity = m.glow * 0.7;
      m.halo.visible = m.glow > 0.01;
      const size = this.spots.get(p.id)!.y > 0.5 ? 0.85 : 1.08;
      m.model.group.scale.setScalar(size * (1 + m.glow * 0.07));
      m.label.group.scale.copy(m.model.group.scale);
      m.model.group.rotation.z = m.label.group.rotation.z = brain.pouringOn === p.id ? sin(this.time * 13) * 0.012 : 0;
    }
    this.actor.update(brain, this.time, dt);
    this.shadow.position.set(body.x, 0.006, body.z);
    this.pour(brain.pouringOn, dt);

    // Siaurame ekrane kamera seka Kapi, plačiame matoma visa lentyna.
    const { aspect } = this.camera, narrow = aspect < 1.35;
    const pan = narrow ? min(1.3, max(-1.3, body.x + sin(body.yaw) * 0.3)) : body.x * 0.1;
    this.pan = still ? pan : damp(this.pan, pan, 2.5, dt);
    this.camera.position.set(this.pan, 1.22, narrow ? 5.5 * min(1.2, max(1, 0.75 / aspect)) : 5 * max(1, 1.72 / aspect));
    this.camera.lookAt(this.pan * 0.9, 0.9, 0);
    this.camera.updateMatrixWorld();
    this.renderer.render(this.scene, this.camera);
  }

  /** Jei įrenginys nespėja, sumažina raišką. Kviečiama su tikru kadro laiku. */
  measure(seconds: number) {
    if (seconds > 0.5 || this.time < 2) return;
    this.slow.time += seconds;
    if (++this.slow.frames < 40) return;
    if (this.slow.time / 40 > 0.03 && (this.ratio > 1 || !this.actor.simplify()) && this.ratio > 0.75) { this.ratio = this.ratio > 1 ? 1 : 0.75; this.resize(this.size.w, this.size.h); }
    this.slow = { time: 0, frames: 0 };
  }

  private pour(id: string | null, dt: number) {
    const target = id && this.spots.get(id);
    let fresh = target ? 3 : 0;
    this.water.forEach((d, i) => {
      d.age += dt;
      if (target && d.age > 0.55 && fresh-- > 0) {
        d.age = Math.random() * 0.03;
        this.actor.spout(d.from);
        d.from.x += (Math.random() - 0.5) * 0.05;
        const lift = max(0, target.y - 0.14) * 2.5;
        d.speed.set((target.x - d.from.x + (Math.random() - 0.5) * 0.1) / 0.34, 0.75 + lift, (target.z - d.from.z + (Math.random() - 0.5) * 0.1) / 0.34);
      }
      const t = d.age;
      this.item.position.set(d.from.x + d.speed.x * t, d.from.y + d.speed.y * t - 3.2 * t * t, d.from.z + d.speed.z * t);
      this.item.scale.setScalar(t < 0.5 && this.item.position.y > 0.5 ? 1 : 0);
      this.item.updateMatrix();
      this.drops.setMatrixAt(i, this.item.matrix);
    });
    this.drops.instanceMatrix.needsUpdate = true;
  }

  private project(x: number, y: number, z: number) {
    this.point.set(x, y, z).project(this.camera);
    return { x: (this.point.x * 0.5 + 0.5) * this.size.w, y: (0.5 - this.point.y * 0.5) * this.size.h };
  }
  /** Augalo su vazonu plotas ekrane, kad jį būtų galima paliesti. */
  area(id: string) {
    const s = this.spots.get(id);
    if (!s) return;
    const a = this.project(s.x - 0.36, s.y + 1, s.z), b = this.project(s.x + 0.36, s.y, s.z + 0.22);
    return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
  }
  aboveKapi() { const { x, y, z } = this.actor.above(new Vector3()); return this.project(x, y, z); }

  dispose() {
    this.dead = true;
    release(this.scene);
    this.scene.environment?.dispose();
    this.haloMap.dispose();
    this.renderer.dispose();
  }
}

function release(root: Object3D) {
  root.traverse((o) => {
    const { geometry, material } = o as { geometry?: BufferGeometry; material?: Material };
    geometry?.dispose();
    if (!material) return;
    const { map } = material as { map?: Texture };
    if (map && !(map instanceof CanvasTexture)) map.dispose();
    material.dispose();
    if (o instanceof InstancedMesh) o.dispose();
  });
}
