import { describe, expect, it } from 'vitest';
import { analyseTrend, dueAlerts, HOUR, REPEAT_AFTER, statusOf } from './rules';
import type { Plant, Reading } from './types';

const now = 1_800_000_000_000;
const plant: Plant = { id: 'a', name: 'A', place: '', sensorId: 's', minMoisture: 30, maxTemperature: 28, wateredAt: null };
const reading = (moisture: number, temperature = 22, at = now): Reading => ({ at, moisture, temperature });

describe('statusOf', () => {
  it('drėgmė ties riba dar tinkama, žemiau jau sausa', () => {
    expect(statusOf(plant, reading(30), now)).toBe('ok');
    expect(statusOf(plant, reading(29.9), now)).toBe('dry');
  });
  it('sausra svarbiau už karštį', () => {
    expect(statusOf(plant, reading(50, 29), now)).toBe('hot');
    expect(statusOf(plant, reading(10, 29), now)).toBe('dry');
  });
  it('be šviežių duomenų nesako, kad viskas gerai', () => {
    expect(statusOf(plant, null, now)).toBe('offline');
    expect(statusOf(plant, reading(60, 22, now - 4 * HOUR), now)).toBe('offline');
  });
  it('po laistymo palaukia jutiklio, bet ne ilgiau kaip pusvalandį', () => {
    expect(statusOf({ ...plant, wateredAt: now - 60_000 }, reading(10), now)).toBe('settling');
    expect(statusOf({ ...plant, wateredAt: now - HOUR }, reading(10), now)).toBe('dry');
  });
});

describe('analyseTrend', () => {
  const drying = (from: number, rate: number, hours: number, start: number) =>
    Array.from({ length: hours + 1 }, (_, h) => reading(from - rate * h, 22, start + h * HOUR));

  it('randa paskutinį laistymą ir numato kitą', () => {
    const start = now - 60 * HOUR;
    const history = [...drying(50, 1, 20, start), ...drying(80, 1, 39, start + 21 * HOUR)];
    const t = analyseTrend(history, 30);
    expect(t.lastWatering).toBe(start + 21 * HOUR);
    expect(t.hoursToDry).toBeCloseTo(11, 1); // 80 - 39 = 41 %, iki 30 % liko 11 val.
  });
  it('nespėlioja, kai duomenų mažai arba dirva nedžiūsta', () => {
    expect(analyseTrend([], 30).hoursToDry).toBeNull();
    expect(analyseTrend(drying(60, 1, 2, now), 30).hoursToDry).toBeNull();
    expect(analyseTrend(drying(60, 0, 40, now), 30).hoursToDry).toBeNull();
  });
  it('jau sausam augalui rodo nulį', () => {
    expect(analyseTrend(drying(40, 1, 20, now), 30).hoursToDry).toBe(0);
  });
});

describe('dueAlerts', () => {
  it('įspėja vieną kartą, primena vėliau ir pamiršta, kai augalas palaistytas', () => {
    const first = dueAlerts({ a: 'dry' }, {}, now);
    expect(first.fire).toEqual([{ id: 'a', status: 'dry' }]);
    const soon = dueAlerts({ a: 'dry' }, first.log, now + HOUR);
    expect(soon.fire).toEqual([]);
    expect(dueAlerts({ a: 'dry' }, soon.log, now + REPEAT_AFTER).fire).toHaveLength(1);
    const ok = dueAlerts({ a: 'ok' }, soon.log, now + 2 * HOUR);
    expect(ok.log).toEqual({});
    expect(dueAlerts({ a: 'dry' }, ok.log, now + 3 * HOUR).fire).toHaveLength(1);
  });
  it('kol jutiklis laukia vandens, neįspėja iš naujo', () => {
    const { log } = dueAlerts({ a: 'dry' }, {}, now);
    const wait = dueAlerts({ a: 'settling' }, log, now + 1000);
    expect(wait.fire).toEqual([]);
    expect(dueAlerts({ a: 'dry' }, wait.log, now + 2000).fire).toEqual([]);
  });
  it('praneša, kai pasikeičia problema', () => {
    const { log } = dueAlerts({ a: 'hot' }, {}, now);
    expect(dueAlerts({ a: 'dry' }, log, now + 1000).fire).toEqual([{ id: 'a', status: 'dry' }]);
  });
});
