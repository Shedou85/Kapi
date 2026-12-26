import { HOUR } from '../domain/rules';
import type { Plant, Reading, Status } from '../domain/types';

export const percent = (v: number) => `${Math.round(v)} %`;
export const degrees = (v: number) => `${v.toFixed(1).replace('.', ',')} °C`;

export const STATUS_TEXT: Record<Status, { title: string; note: string }> = {
  ok: { title: 'Viskas gerai!', note: 'Drėgmės pakanka.' },
  dry: { title: 'Laikas palaistyti!', note: 'Dirva per sausa.' },
  settling: { title: 'Ačiū, kad palaistei!', note: 'Laukiu, kol vanduo pasieks jutiklį.' },
  hot: { title: 'Augalui per karšta', note: 'Perkelk į vėsesnę vietą.' },
  offline: { title: 'Jutiklis tyli', note: 'Patikrink jutiklį ir bateriją.' },
};

function span(hours: number) {
  if (hours < 1) return 'mažiau nei valandą';
  return hours < 36 ? `${Math.round(hours)}\u00a0val.` : `${Math.round(hours / 24)}\u00a0d.`;
}

export function ago(at: number | null, now: number) {
  if (at === null) return 'Dar nežinau';
  const hours = (now - at) / HOUR;
  return hours < 0.1 ? 'Ką tik' : `Prieš ${span(hours)}`;
}

export function nextWatering(hours: number | null) {
  if (hours === null) return 'Dar stebiu';
  if (hours <= 0) return 'Dabar';
  return hours < 1 ? 'Netrukus' : `Maždaug po ${span(hours)}`;
}

export function alertText(plant: Plant, status: Status, reading: Reading | null | undefined) {
  if (status === 'dry') return `Laikas palaistyti! Drėgmė tik ${percent(reading?.moisture ?? 0)}.`;
  if (status === 'hot') return `Augalui per karšta: ${degrees(reading?.temperature ?? 0)}.`;
  return `Negaunu matavimų. ${STATUS_TEXT.offline.note}`;
}
