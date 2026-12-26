import { HOUR } from '../domain/rules';
import type { Reading } from '../domain/types';
import type { SensorInfo, SensorSource } from './source';

interface Level { at: number; moisture: number }
type Store = Pick<Storage, 'getItem' | 'setItem'>;

const KEY = 'kapi.sample';
export const WATER_RAMP = 10_000;

const MODELS = [
  { id: 'demo-1', battery: 86, rate: 0.47, now: 68, since: 30, cycle: 96, temperature: 22.4 },
  { id: 'demo-2', battery: 71, rate: 0.5, now: 19, since: 118, cycle: 118, temperature: 24.1 },
  { id: 'demo-3', battery: 93, rate: 0.35, now: 57, since: 60, cycle: 130, temperature: 21.6 },
  { id: 'demo-4', battery: 64, rate: 0.6, now: 44, since: 55, cycle: 90, temperature: 23.2 },
];

/** Pavyzdiniai jutikliai: dirva pamažu džiūsta, kol kas nors palaisto. */
export class SampleSource implements SensorSource {
  private levels: Record<string, Level[]>;

  constructor(private store: Store, private clock: () => number = Date.now) {
    const saved = store.getItem(KEY);
    this.levels = saved ? JSON.parse(saved) : this.seed();
  }

  async sensors(): Promise<SensorInfo[]> {
    return MODELS.map((m, i) => ({ id: m.id, label: `Pavyzdinis jutiklis ${i + 1}`, battery: m.battery }));
  }

  async latest(id: string) {
    return this.at(id, this.clock());
  }

  async history(id: string, from: number, to: number, step: number) {
    const out: Reading[] = [];
    for (let t = from; t <= to; t += step) {
      const r = this.at(id, t);
      if (r) out.push(r);
    }
    return out;
  }

  water(id: string) { this.setLevel(id, 72); }
  dryOut(id: string, moisture: number) { this.setLevel(id, moisture); }
  reset() { this.levels = this.seed(); }

  private setLevel(id: string, moisture: number) {
    this.levels[id]?.push({ at: this.clock(), moisture });
    this.save();
  }

  private at(id: string, t: number): Reading | null {
    const model = MODELS.find((m) => m.id === id);
    if (!model) return null;
    const list = this.levels[id];
    let i = list.length - 1;
    while (i > 0 && list[i].at > t) i--;
    const dried = (l: Level) => Math.max(3, l.moisture - (model.rate * (t - l.at)) / HOUR);
    let moisture = dried(list[i]);
    const ramp = (t - list[i].at) / WATER_RAMP;
    if (i > 0 && ramp < 1) moisture = dried(list[i - 1]) + (moisture - dried(list[i - 1])) * Math.max(0, ramp) ** 3;
    const d = new Date(t);
    const hour = d.getHours() + d.getMinutes() / 60;
    const temperature = model.temperature + 1.4 * Math.sin(((hour - 9) * Math.PI) / 12) + 0.4 * Math.sin(t / HOUR / 31);
    return { at: t, moisture, temperature };
  }

  private seed() {
    const now = this.clock();
    const levels: Record<string, Level[]> = {};
    for (const m of MODELS) {
      const top = m.now + m.rate * m.since;
      levels[m.id] = [];
      for (let ago = m.since + 8 * m.cycle; ago >= m.since; ago -= m.cycle) levels[m.id].push({ at: now - ago * HOUR, moisture: top });
    }
    this.levels = levels;
    this.save();
    return levels;
  }

  private save() { this.store.setItem(KEY, JSON.stringify(this.levels)); }
}
