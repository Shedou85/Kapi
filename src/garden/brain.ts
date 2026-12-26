import type { Status } from '../domain/types';

/** Kapi elgsena. Nieko nežino apie piešimą. */
export interface GardenPlant {
  id: string;
  name: string;
  photo?: string;
  moisture: number | null;
  status: Status;
}
export interface Spot { x: number; y: number; z: number }
export type Tool = 'can' | 'broom' | 'cloth';
/** Ranka siekia taško savo kūno arba viso kambario koordinatėmis. */
export interface Hand { x: number; y: number; z: number; room?: boolean }

/** Ko Kapi siekia šiame kadre. Kampai radianais, atstumai scenos vienetais. */
export interface Goal {
  right: Hand;
  left: Hand;
  look: number;
  nod: number;
  tiltHead: number;
  lean: number;
  crouch: number;
  jump: number;
  sit: number;
  mouth: number;
  happy: number;
  worried: number;
  sleep: number;
  /** 0 – laistytuvas ant grindų, 1 – rankose. */
  grip: number;
  reach: number;
  pour: number;
  canDrop: number;
  /** Šlavimo laikas sekundėmis arba null, kai šluota tik nešama vienoje rankoje. */
  sweep: number | null;
}
type Act = Generator<void, void, number>;

const { sin, cos, abs, max, min, hypot, atan2, exp } = Math;
const SPEED = 0.82, FRONT = 0.5;
export const BROOM = { x: 2.28, z: -0.12 };
/** Už kurios vietos Kapi paima atremtą šluotą. */
const HANDLE: Hand = { x: 2.17, y: 0.62, z: -0.19, room: true };
const rest = (): Goal => ({
  right: { x: -0.33, y: 0.41, z: 0.12 }, left: { x: 0.33, y: 0.41, z: 0.12 }, look: 0, nod: 0, tiltHead: 0, lean: 0, crouch: 0, jump: 0, sit: 0,
  mouth: 0.12, happy: 0, worried: 0, sleep: 0, grip: 0, reach: 0, pour: 0, canDrop: 0, sweep: null,
});
const damp = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - exp(-rate * dt));

/** Augalai, kuriems reikia žmogaus, svarbiausi pirmi. */
const URGENT: Status[] = ['dry', 'hot', 'offline'];

export class Brain {
  /** Kur stovi: yaw 0 – veidu į žiūrovą, π/2 – į dešinę; walk – ėjimo stiprumas 0–1. */
  readonly body = { x: -0.35, z: FRONT, yaw: 0.3, walk: 0, phase: 0 };
  goal = rest();
  held: Tool | null = null;
  readonly canAt = { x: -0.05, z: 0.12, yaw: 0.9 };
  /** Augalas, ant kurio dabar pilamas vanduo. */
  pouringOn: string | null = null;
  night = false;
  napping = false;
  speech = '';
  private speechLeft = 0;
  private speechAge = 9;
  private plants: GardenPlant[] = [];
  private spots = new Map<string, Spot>();
  private yaw = 0.3;
  private speed = 0;
  private walking = 0;
  private act: Act | null = null;
  private target: string | null = null;
  private turns = 0;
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
  /** Žmogus paprašė konkretaus darbo. */
  perform(job: 'sweep' | 'wipe' | 'greet' | 'nap') {
    if (this.calm) return;
    const first = this.plants.find((p) => this.spots.has(p.id));
    if (job !== 'wipe') this.begin(this[job]());
    else if (first) this.begin(this.wipe(first.id), first.id);
  }

  update(dt: number) {
    this.time += dt;
    this.goal = rest();
    this.walking = max(0, this.walking - dt);
    if (!this.act) this.next();
    if (this.act?.next(dt).done) { this.act = null; this.target = null; }
    if (this.speechLeft > 0) {
      this.speechLeft -= dt;
      this.speechAge += dt;
      if (this.speechLeft <= 0) this.speech = '';
      else if (this.speechAge < 1.7 && !this.goal.sleep) this.goal.mouth = max(this.goal.mouth, 0.14 + 0.5 * abs(sin(this.time * 9)));
    }
    const b = this.body, moving = this.walking > 0;
    b.walk = damp(b.walk, moving ? 1 : 0, 10, dt);
    b.phase += dt * (4 + this.speed * 7) * b.walk;
    if (!moving) this.speed = 0;
    const turn = this.yaw - b.yaw;
    b.yaw += atan2(sin(turn), cos(turn)) * (1 - exp(-8 * dt));
  }

  private stop() {
    this.act = null; this.target = null; this.pouringOn = null; this.napping = false;
    if (this.held !== 'can') this.held = null;
  }
  private begin(act: Act, id: string | null = null) { this.stop(); this.act = act; this.target = id; }
  private find(id: string) { return this.plants.find((p) => p.id === id); }
  private say(text: string, seconds = 5) { this.speech = text; this.speechLeft = seconds; this.speechAge = 0; }

  private next() {
    const here = this.plants.filter((p) => this.spots.has(p.id));
    const urgent = here.filter((p) => URGENT.includes(p.status)).sort((a, b) => URGENT.indexOf(a.status) - URGENT.indexOf(b.status));
    const well = here.filter((p) => !URGENT.includes(p.status));
    const n = this.turns++, round = Math.floor(n / 3);
    if (urgent.length && n % 3 === 0) {
      const p = urgent[round % urgent.length];
      this.begin(this.warn(p.id), p.id);
    } else if (this.night) this.begin(this.nap());
    else if (n % 3 === 1 && well.length) {
      const p = well[round % well.length];
      this.begin(round % 2 ? this.wipe(p.id) : this.inspect(p.id), p.id);
    } else this.begin([this.sweep, this.greet, this.stroll, this.nap][round % 4].call(this));
  }

  /** Kai įrenginyje judesiai išjungti: Kapi stovi prie svarbiausio augalo ir tik pasako, kas vyksta. */
  private still(id?: string) {
    this.stop();
    const p = (id && this.find(id)) || URGENT.map((s) => this.plants.find((q) => q.status === s)).find(Boolean) || this.plants.find((q) => q.status === 'settling');
    const spot = p && this.spots.get(p.id);
    if (spot) Object.assign(this.body, { x: spot.x + this.side(spot) * 0.72, z: 0.3, yaw: -this.side(spot) * 0.9 });
    this.speech = p ? this.describe(p) : this.plants.length ? 'Visi augalai jaučiasi puikiai.' : 'Labas! Pridėk pirmą augalą, ir aš jį prižiūrėsiu.';
    this.goal = { ...rest(), ...(p && URGENT.includes(p.status) ? { worried: 1, mouth: 0.2 } : { happy: 1, mouth: 0.6 }) };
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
  private facing(x: number, z: number) { return atan2(x - this.body.x, z - this.body.z); }
  private carry = () => { if (this.held === 'can') this.goal.grip = 1; };

  private *hold(seconds: number, frame?: (s: number) => void): Act {
    for (let s = 0; s < seconds;) { frame?.(s); s += yield; }
  }
  private *face(yaw: number, seconds = 0.35): Act { this.yaw = yaw; yield* this.hold(seconds, this.carry); }
  private *walkTo(x: number, z: number): Act {
    const b = this.body;
    if (hypot(x - b.x, z - b.z) > 0.15) yield* this.face(this.facing(x, z), 0.28);
    for (;;) {
      const dx = x - b.x, dz = z - b.z, d = hypot(dx, dz);
      if (d < 0.015) return;
      this.carry();
      this.yaw = atan2(dx, dz);
      this.goal.look = -Math.sign(sin(b.yaw)) * 0.45;
      this.goal.mouth = max(this.goal.mouth, 0.2);
      const dt = yield;
      const speed = min(SPEED, 0.12 + d * 3), step = min(d, speed * dt);
      this.speed = damp(this.speed, speed, 9, dt);
      b.x += dx / d * step;
      b.z += dz / d * step;
      this.walking = 0.09;
    }
  }
  private *goTo(id: string, distance: number): Act {
    const spot = this.spots.get(id)!, x = spot.x + this.side(spot) * distance;
    if (abs(this.body.x - x) > 0.3) yield* this.walkTo(x, FRONT);
    yield* this.walkTo(x, 0.12);
    yield* this.face(this.facing(spot.x, spot.z) * 0.82);
  }
  /** Ranka prie augalo: up – aukštis virš lentynos. */
  private touch(id: string, up: number, dz = 0): Hand {
    const s = this.spots.get(id)!;
    return { x: s.x + this.side(s) * 0.17, y: s.y + min(up, 1.05 - s.y), z: s.z + 0.14 + dz, room: true };
  }

  private *takeCan(): Act {
    if (this.held === 'can') return;
    const c = this.canAt, s = c.x > this.body.x ? -1 : 1;
    yield* this.walkTo(c.x + s * 0.36, c.z + 0.1);
    yield* this.face(this.facing(c.x, c.z));
    yield* this.hold(0.55, () => Object.assign(this.goal, { crouch: 0.13, lean: 0.75, reach: 1 }));
    this.held = 'can';
    yield* this.hold(0.5, this.carry);
  }
  private *putCan(): Act {
    if (this.held !== 'can') return;
    yield* this.hold(0.5, () => Object.assign(this.goal, { crouch: 0.13, lean: 0.7, grip: 1, canDrop: 1 }));
    const { x, z, yaw } = this.body;
    this.held = null;
    Object.assign(this.canAt, { x: x + sin(yaw) * 0.4, z: max(z + cos(yaw) * 0.4, 0.02), yaw });
    yield* this.hold(0.4, (s) => { this.goal.reach = 1 - s / 0.4; });
  }

  private *warn(id: string): Act {
    yield* this.putCan();
    yield* this.goTo(id, 0.7);
    const p = this.find(id), spot = this.spots.get(id)!, side = this.side(spot);
    if (!p) return;
    this.say(this.describe(p), 7);
    yield* this.hold(1.4, () => Object.assign(this.goal, { worried: 1, mouth: 0.3, lean: 0.16, right: this.touch(id, 0.42), left: { x: 0.12, y: 0.72, z: 0.3 } }));
    this.yaw = this.facing(spot.x, spot.z) * 0.35;
    yield* this.hold(5, (s) => {
      const point = this.touch(id, 0.62);
      Object.assign(this.goal, { worried: 1, mouth: 0.14, tiltHead: sin(s * 2) * 0.09, look: -this.body.yaw * 0.5 });
      if (side < 0) Object.assign(this.goal, { left: point, right: { x: -0.2, y: 0.55, z: 0.27 } });
      else this.goal.right = point;
    });
  }
  private *water(id: string): Act {
    this.say('Ačiū! Tuoj ir aš padėsiu.', 3);
    yield* this.takeCan();
    yield* this.goTo(id, 0.8);
    yield* this.hold(3.4, (s) => {
      const on = s < 3;
      this.pouringOn = on && s > 0.45 ? id : null;
      Object.assign(this.goal, { grip: 1, pour: on ? 1 : 0, lean: 0.12, happy: 1, mouth: 0.45 });
    });
    this.pouringOn = null;
    yield* this.hold(0.4, this.carry);
    yield* this.putCan();
    const p = this.find(id);
    if (p?.status === 'settling') this.say(this.describe(p));
    yield* this.face(this.yaw * 0.4);
    yield* this.hold(2, (s) => Object.assign(this.goal, { nod: sin(s * 6) * 0.08, happy: 1, mouth: 0.4 }));
  }
  private *recovered(id: string): Act {
    yield* this.putCan();
    const p = this.find(id);
    if (p) this.say(`${p.name} atsigavo!`);
    yield* this.face(0, 0.45);
    yield* this.hold(1.7, (s) => Object.assign(this.goal, { jump: abs(sin(s * 5.6)) * 0.11, happy: 1, mouth: 0.9, right: { x: -0.4, y: 0.98, z: 0.1 }, left: { x: 0.4, y: 0.98, z: 0.1 }, tiltHead: sin(s * 5.6) * 0.1 }));
  }
  private *inspect(id: string): Act {
    yield* this.putCan();
    yield* this.goTo(id, 0.6);
    yield* this.hold(2.8, (s) => Object.assign(this.goal, { right: this.touch(id, 0.5 + sin(s * 2.2) * 0.06), lean: 0.2 + sin(s * 2) * 0.05, nod: 0.1 + sin(s * 2) * 0.08, tiltHead: sin(s * 1.3) * 0.16 }));
    const p = this.find(id);
    if (!p) return;
    this.say(this.describe(p), 4);
    yield* this.face(0.15);
    yield* this.hold(3, (s) => {
      if (URGENT.includes(p.status)) this.goal.worried = 1;
      else if (s < 1.8) Object.assign(this.goal, { nod: sin(s * 9) * 0.13, happy: 1, mouth: 0.5 });
    });
  }
  private *wipe(id: string): Act {
    yield* this.putCan();
    yield* this.goTo(id, 0.6);
    this.held = 'cloth';
    this.say('Švarūs lapai geriau kvėpuoja.', 4);
    yield* this.hold(4.2, (s) => Object.assign(this.goal, { right: this.touch(id, 0.5 + sin(s * 6) * 0.07, cos(s * 6) * 0.06), lean: 0.18, tiltHead: sin(s * 3) * 0.1, mouth: 0.25 }));
    this.held = null;
    yield* this.face(0.2);
    yield* this.hold(1, () => Object.assign(this.goal, { happy: 1, mouth: 0.5 }));
  }
  private *sweep(): Act {
    yield* this.putCan();
    yield* this.toBroom();
    this.held = 'broom';
    yield* this.hold(0.5);
    this.say('Truputį pašluosiu žemes.', 4);
    yield* this.walkTo(0.75, 0.72);
    for (let i = 0; i < 3; i++) {
      yield* this.readyToSweep(this.face(-0.75, 0.3));
      yield* this.hold(1.9, (s) => Object.assign(this.goal, { sweep: s, lean: 0.24, nod: -0.05, tiltHead: sin(s * 5) * 0.06 }));
      if (i < 2) yield* this.readyToSweep(this.walkTo(this.body.x - 0.42, 0.72));
    }
    yield* this.face(0.1);
    yield* this.hold(1.2, () => Object.assign(this.goal, { happy: 1, mouth: 0.5 }));
    yield* this.toBroom();
    this.held = null;
    yield* this.hold(0.4, this.reachBroom);
  }
  private *toBroom(): Act {
    yield* this.walkTo(1.98, 0.26);
    yield* this.face(this.facing(HANDLE.x, HANDLE.z));
    yield* this.hold(0.45, this.reachBroom);
  }
  private reachBroom = () => { Object.assign(this.goal, { right: HANDLE, lean: 0.24 }); };
  /** Tarp mostų šluota lieka abiejose rankose, šerių nepakeliant. */
  private *readyToSweep(act: Act): Act {
    for (let step = act.next(0); !step.done;) { Object.assign(this.goal, { sweep: 0, lean: 0.24 }); step = act.next(yield); }
  }
  private *stroll(): Act {
    yield* this.walkTo(this.body.x > 0.1 ? -0.75 : 0.7, 0.62);
    yield* this.face(0.1);
    yield* this.hold(2.5, (s) => { this.carry(); Object.assign(this.goal, { look: sin(s * 1.4) * 0.4, nod: -0.08, mouth: 0.3 }); });
  }
  private *greet(): Act {
    yield* this.putCan();
    yield* this.walkTo(min(0.8, max(-0.8, this.body.x)), 0.75);
    yield* this.face(0, 0.5);
    this.say(this.plants.length ? 'Labas! Aš Kapi, tavo sodininkė.' : 'Labas! Pridėk pirmą augalą, ir aš jį prižiūrėsiu.', 4);
    yield* this.hold(3, (s) => Object.assign(this.goal, { right: { x: -0.43 + sin(s * 10) * 0.09, y: 1, z: 0.14 }, tiltHead: sin(s * 5) * 0.1, mouth: 0.75, happy: s > 1.2 ? 1 : 0, jump: abs(sin(s * 5)) * 0.02 }));
  }
  private *nap(): Act {
    yield* this.putCan();
    yield* this.walkTo(0.12, 0.35);
    yield* this.face(0.45, 0.5);
    this.say('Trumpam prisėsiu…', 2.5);
    this.napping = true;
    const length = this.night ? 30 : 8;
    yield* this.hold(length, (s) => {
      Object.assign(this.goal, { sit: 1, right: { x: -0.17, y: 0.42, z: 0.31 }, left: { x: 0.17, y: 0.42, z: 0.31 } });
      if (s > 1.2) Object.assign(this.goal, { sleep: 1, nod: 0.3 + sin(s * 1.6) * 0.05, tiltHead: 0.16, mouth: 0.03 + 0.12 * max(0, sin(s * 1.6)) });
      if (s > 2.8 && s < length - 1) { this.speech = 'Zzz…'; this.speechLeft = 0.3; }
      if (s > length - 0.8) this.napping = false;
    });
    this.napping = false;
    if (!this.night) yield* this.hold(0.8, () => Object.assign(this.goal, { mouth: 0.8, right: { x: -0.42, y: 0.98, z: 0.08 }, left: { x: 0.42, y: 0.98, z: 0.08 } }));
  }
}
