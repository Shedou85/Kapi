import type { Status } from '../domain/types';

/** Kapi elgsena. Nieko nežino apie piešimą, todėl tinka ir 2D, ir būsimam 3D modeliui. */
export interface GardenPlant {
  id: string;
  name: string;
  photo?: string;
  moisture: number | null;
  status: Status;
}
export interface Spot { x: number; y: number; z: number }

/** Viskas, ko reikia Kapi nupiešti viename kadre. Kampai radianais, atstumai scenos vienetais. */
export interface Pose {
  x: number;
  z: number;
  /** Pasisukimas aplink vertikalią ašį: 0 – į žiūrovą, π/2 – į dešinę. */
  yaw: number;
  /** Ėjimo stiprumas 0–1 ir žingsnio fazė. */
  walk: number;
  phase: number;
  jump: number;
  nod: number;
  tiltHead: number;
  lean: number;
  pour: number;
  sit: number;
  happy: number;
  sleep: number;
  mouth: number;
  worried: number;
}
type Goal = Omit<Pose, 'x' | 'z' | 'yaw' | 'walk' | 'phase'>;
type Act = Generator<void, void, number>;

const SPEED = 0.82;
const FRONT = 0.5;
const rest = (): Goal => ({ jump: 0, nod: 0, tiltHead: 0, lean: 0, pour: 0, sit: 0, happy: 0, sleep: 0, mouth: 0.12, worried: 0 });
const damp = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Augalai, kuriems reikia žmogaus, svarbiausi pirmi. */
const URGENT: Status[] = ['dry', 'hot', 'offline'];

export class Brain {
  readonly pose: Pose = { x: -0.35, z: FRONT, yaw: 1, walk: 0, phase: 0, ...rest() };
  /** Augalas, ant kurio dabar pilamas vanduo. */
  pouringOn: string | null = null;
  night = false;
  speech = '';
  private speechLeft = 0;
  private speechAge = 9;
  private plants: GardenPlant[] = [];
  private spots = new Map<string, Spot>();
  private goal = rest();
  private yaw = 1;
  private walking = 0;
  private act: Act | null = null;
  private target: string | null = null;
  private turn = 0;
  private time = 0;

  constructor(private calm = false) {}

  setPlants(plants: GardenPlant[], spots: Map<string, Spot>) {
    const before = new Map(this.plants.map((p) => [p.id, p.status]));
    this.plants = plants;
    this.spots = spots;
    if (this.target && !spots.has(this.target)) this.stop();
    for (const p of plants) {
      const old = before.get(p.id);
      if (!old || old === p.status || !spots.has(p.id)) continue;
      if (p.status === 'settling') this.begin(this.water(p.id), p.id);
      else if (old === 'settling' && p.status === 'ok') this.begin(this.recovered(p.id), p.id);
      else if (URGENT.includes(p.status)) this.begin(this.warn(p.id), p.id);
    }
    if (this.calm) this.still();
  }

  /** Žmogus paspaudė augalą. */
  visit(id: string) {
    if (!this.spots.has(id)) return;
    this.begin(this.inspect(id), id);
    if (this.calm) this.still(id);
  }

  update(dt: number) {
    this.time += dt;
    this.goal = rest();
    this.walking = Math.max(0, this.walking - dt);
    if (!this.act) this.next();
    if (this.act?.next(dt).done) { this.act = null; this.target = null; }

    const p = this.pose;
    if (this.speechLeft > 0) {
      this.speechLeft -= dt;
      this.speechAge += dt;
      if (this.speechLeft <= 0) this.speech = '';
      else if (this.speechAge < 1.7 && p.sleep < 0.3) this.goal.mouth = Math.max(this.goal.mouth, 0.14 + 0.5 * Math.abs(Math.sin(this.time * 9)));
    }
    for (const key of Object.keys(this.goal) as (keyof Goal)[]) p[key] = damp(p[key], this.goal[key], key === 'jump' ? 30 : key === 'mouth' ? 14 : 8, dt);
    p.walk = damp(p.walk, this.walking > 0 ? 1 : 0, 10, dt);
    p.phase += dt * 9.5 * p.walk;
    p.yaw += angle(this.yaw - p.yaw) * (1 - Math.exp(-8 * dt));
  }

  private stop() { this.act = null; this.target = null; this.pouringOn = null; }
  private begin(act: Act, id: string | null = null) { this.stop(); this.act = act; this.target = id; }
  private find(id: string) { return this.plants.find((p) => p.id === id); }
  private say(text: string, seconds = 5) { this.speech = text; this.speechLeft = seconds; this.speechAge = 0; }

  private next() {
    const urgent = this.plants.filter((p) => URGENT.includes(p.status) && this.spots.has(p.id)).sort((a, b) => URGENT.indexOf(a.status) - URGENT.indexOf(b.status));
    const n = this.turn++;
    if (urgent.length && n % 3 === 0) {
      const p = urgent[(n / 3) % urgent.length];
      this.begin(this.warn(p.id), p.id);
    } else if (this.night) this.begin(this.nap());
    else {
      const calm = this.plants.filter((p) => !URGENT.includes(p.status) && this.spots.has(p.id));
      if (n % 3 === 1 && calm.length) {
        const p = calm[Math.floor(n / 3) % calm.length];
        this.begin(this.inspect(p.id), p.id);
      } else this.begin(n % 6 === 5 ? this.greet() : this.stroll());
    }
  }

  /** Kai žmogus įrenginyje išjungęs judesius: Kapi stovi prie svarbiausio augalo ir tik pasako, kas vyksta. */
  private still(id?: string) {
    this.stop();
    const p = (id && this.find(id)) || URGENT.map((s) => this.plants.find((q) => q.status === s)).find(Boolean) || this.plants.find((q) => q.status === 'settling');
    const spot = p && this.spots.get(p.id);
    if (spot) [this.pose.x, this.pose.z, this.pose.yaw] = [spot.x + this.side(spot) * 0.72, 0.12, -this.side(spot) * Math.PI / 2];
    this.speech = p ? this.describe(p) : this.plants.length ? 'Visi augalai jaučiasi puikiai.' : 'Labas! Pridėk pirmą augalą, ir aš jį prižiūrėsiu.';
    Object.assign(this.pose, rest(), p && URGENT.includes(p.status) ? { worried: 1 } : { happy: 1, mouth: 0.6 });
  }

  private describe(p: GardenPlant) {
    switch (p.status) {
      case 'dry': return `${p.name}: dirva per sausa. Gal laikas palaistyti?`;
      case 'hot': return `${p.name}: čia per karšta! Rask vėsesnę vietą.`;
      case 'offline': return `${p.name}: negirdžiu jutiklio. Patikrink jo bateriją.`;
      case 'settling': return `${p.name}: žiūriu, kaip kyla drėgmė.`;
      default: return `${p.name}: ${p.moisture === null ? 'v' : `drėgmė ${Math.round(p.moisture)} %. V`}iskas gerai!`;
    }
  }

  private side(spot: Spot) { return spot.x > 0 ? -1 : 1; }
  private facing(x: number, z: number) { return Math.atan2(x - this.pose.x, z - this.pose.z); }

  private *hold(seconds: number, frame?: (s: number) => void): Act {
    for (let s = 0; s < seconds;) { frame?.(s); s += yield; }
  }
  private *walkTo(x: number, z: number): Act {
    const p = this.pose;
    if (Math.hypot(x - p.x, z - p.z) > 0.15) { this.yaw = this.facing(x, z); yield* this.hold(0.28); }
    for (;;) {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      if (d < 0.015) return;
      this.yaw = Math.atan2(dx, dz);
      const dt = yield;
      const step = Math.min(d, Math.min(SPEED, 0.12 + d * 3) * dt);
      p.x += dx / d * step;
      p.z += dz / d * step;
      this.walking = 0.09;
    }
  }
  private *goTo(id: string, distance = 0.72): Act {
    const spot = this.spots.get(id)!;
    const x = spot.x + this.side(spot) * distance;
    if (Math.abs(this.pose.x - x) > 0.3) yield* this.walkTo(x, FRONT);
    yield* this.walkTo(x, 0.12);
    this.yaw = -this.side(spot) * Math.PI / 2;
    yield* this.hold(0.35);
  }

  private *warn(id: string): Act {
    yield* this.goTo(id);
    const p = this.find(id);
    if (!p) return;
    this.say(this.describe(p), 7);
    yield* this.hold(6.5, (s) => Object.assign(this.goal, { worried: 1, lean: s < 1.4 ? 0.16 : 0, tiltHead: Math.sin(s * 2) * 0.09 }));
  }
  private *water(id: string): Act {
    this.say('Ačiū! Tuoj ir aš padėsiu.', 3);
    yield* this.goTo(id, 0.86);
    yield* this.hold(3.4, (s) => {
      const on = s < 3;
      this.pouringOn = on && s > 0.45 ? id : null;
      Object.assign(this.goal, { pour: on ? 1 : 0, lean: 0.12, happy: 1, mouth: 0.6 });
    });
    this.pouringOn = null;
    const p = this.find(id);
    if (p?.status === 'settling') this.say(this.describe(p));
    yield* this.hold(2, (s) => { this.goal.nod = Math.sin(s * 2) * 0.08; });
  }
  private *recovered(id: string): Act {
    const p = this.find(id);
    if (p) this.say(`${p.name} atsigavo!`);
    yield* this.hold(1.7, (s) => Object.assign(this.goal, { jump: Math.abs(Math.sin(s * 5.6)) * 0.11, tiltHead: Math.sin(s * 5.6) * 0.1, happy: 1, mouth: 0.9 }));
  }
  private *inspect(id: string): Act {
    yield* this.goTo(id, 0.6);
    yield* this.hold(2.4, (s) => Object.assign(this.goal, { lean: 0.2 + Math.sin(s * 2) * 0.05, nod: 0.1 + Math.sin(s * 2) * 0.08, tiltHead: Math.sin(s * 1.3) * 0.16 }));
    const p = this.find(id);
    if (!p) return;
    this.say(this.describe(p), 4);
    yield* this.hold(4, (s) => {
      if (URGENT.includes(p.status)) this.goal.worried = 1;
      else if (s < 1.8) Object.assign(this.goal, { nod: Math.sin(s * 9) * 0.13, happy: 1, mouth: 0.5 });
    });
  }
  private *stroll(): Act {
    yield* this.walkTo(this.pose.x > 0.1 ? -0.75 : 0.7, 0.62);
    yield* this.hold(3, (s) => { this.goal.tiltHead = Math.sin(s * 1.4) * 0.1; });
  }
  private *greet(): Act {
    yield* this.walkTo(Math.min(0.8, Math.max(-0.8, this.pose.x)), 0.75);
    this.say(this.plants.length ? 'Labas! Aš viską stebiu.' : 'Labas! Pridėk pirmą augalą, ir aš jį prižiūrėsiu.', 4);
    yield* this.hold(3, (s) => Object.assign(this.goal, { jump: Math.abs(Math.sin(s * 5.5)) * 0.09, tiltHead: Math.sin(s * 5.5) * 0.12, happy: s > 1.2 ? 1 : 0, mouth: 0.75 }));
  }
  private *nap(): Act {
    yield* this.walkTo(0.12, 0.35);
    this.say('Zzz…', 3);
    yield* this.hold(20, (s) => Object.assign(this.goal, { sit: 1, sleep: 1, mouth: 0, nod: 0.3 + Math.sin(s * 1.6) * 0.05, tiltHead: 0.1 }));
  }
}
