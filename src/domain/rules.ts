import type { Plant, Reading, Status } from './types';

export const HOUR = 3_600_000;
/** Po tiek laiko be naujų matavimų jutiklį laikome dingusiu. */
export const STALE_AFTER = 3 * HOUR;
/** Tiek laukiame, kol vanduo pasieks jutiklį po „Jau palaisčiau“. */
export const SETTLE_TIME = HOUR / 2;
export const REPEAT_AFTER = 12 * HOUR;
/** Staigesnis drėgmės šuolis tarp dviejų matavimų reiškia laistymą. */
const WATERING_JUMP = 8;

export function statusOf(plant: Plant, reading: Reading | null | undefined, now: number): Status {
  if (!reading || now - reading.at > STALE_AFTER) return 'offline';
  if (reading.moisture < plant.minMoisture) {
    return plant.wateredAt !== null && now - plant.wateredAt < SETTLE_TIME ? 'settling' : 'dry';
  }
  return reading.temperature > plant.maxTemperature ? 'hot' : 'ok';
}

export interface Trend {
  lastWatering: number | null;
  /** Po kiek valandų drėgmė nukris iki ribos; null, kai dar neaišku. */
  hoursToDry: number | null;
}

export function analyseTrend(history: Reading[], minMoisture: number): Trend {
  let start = 0;
  for (let i = 1; i < history.length; i++) {
    if (history[i].moisture - history[i - 1].moisture > WATERING_JUMP) start = i;
  }
  const lastWatering = start > 0 ? history[start].at : null;
  const last = history.at(-1);
  if (!last) return { lastWatering, hoursToDry: null };
  if (last.moisture < minMoisture) return { lastWatering, hoursToDry: 0 };

  const points = history.slice(start);
  if (points.length < 6) return { lastWatering, hoursToDry: null };
  const x = points.map((p) => (p.at - points[0].at) / HOUR);
  const meanX = x.reduce((a, b) => a + b, 0) / x.length;
  const meanY = points.reduce((a, p) => a + p.moisture, 0) / x.length;
  let top = 0;
  let bottom = 0;
  points.forEach((p, i) => {
    top += (x[i] - meanX) * (p.moisture - meanY);
    bottom += (x[i] - meanX) ** 2;
  });
  const lossPerHour = -top / bottom;
  return { lastWatering, hoursToDry: lossPerHour > 0.02 ? (last.moisture - minMoisture) / lossPerHour : null };
}

export type AlertLog = Record<string, { status: Status; at: number }>;

export function dueAlerts(statuses: Record<string, Status>, log: AlertLog, now: number) {
  const next: AlertLog = {};
  const fire: { id: string; status: Status }[] = [];
  for (const [id, status] of Object.entries(statuses)) {
    const before = log[id];
    if (status === 'ok') continue;
    if (status === 'settling') {
      if (before) next[id] = before;
    } else if (!before || before.status !== status || now - before.at >= REPEAT_AFTER) {
      fire.push({ id, status });
      next[id] = { status, at: now };
    } else {
      next[id] = before;
    }
  }
  return { fire, log: next };
}
