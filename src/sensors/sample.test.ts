import { expect, it } from 'vitest';
import { analyseTrend, HOUR } from '../domain/rules';
import { SampleSource, WATER_RAMP } from './sample';

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const start = 1_800_000_000_000;

it('pradžioje vienas augalas drėgnas, kitas sausas', async () => {
  const s = new SampleSource(memory(), () => start);
  expect((await s.latest('demo-1'))!.moisture).toBeCloseTo(68, 0);
  expect((await s.latest('demo-2'))!.moisture).toBeCloseTo(19, 0);
});

it('dirva džiūsta, o palaisčius drėgmė pakyla ir išlieka po perkrovimo', async () => {
  let now = start;
  const store = memory();
  const s = new SampleSource(store, () => now);
  now += 10 * HOUR;
  const before = (await s.latest('demo-2'))!.moisture;
  expect(before).toBeLessThan(19);
  s.water('demo-2');
  expect((await s.latest('demo-2'))!.moisture).toBeCloseTo(before, 0);
  now += WATER_RAMP;
  expect((await new SampleSource(store, () => now).latest('demo-2'))!.moisture).toBeGreaterThan(65);
});

it('pavyzdinė istorija tinka prognozei', async () => {
  const s = new SampleSource(memory(), () => start);
  const h = await s.history('demo-1', start - 14 * 24 * HOUR, start, HOUR);
  const t = analyseTrend(h, 35);
  expect((start - t.lastWatering!) / HOUR).toBeCloseTo(30, -0.5);
  expect(t.hoursToDry).toBeGreaterThan(55);
  expect(t.hoursToDry).toBeLessThan(85);
});
