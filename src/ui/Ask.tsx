import { useState } from 'react';
import type { PlantView } from '../useKapi';
import type { PageProps } from './App';
import { degrees, nextWatering, percent } from './text';

const QUESTIONS: [string, (plants: PlantView[]) => string][] = [
  ['Ką palaistyti šiandien?', (plants) => {
    const dry = plants.filter((p) => p.status === 'dry');
    const soon = plants.filter((p) => p.status !== 'dry' && p.hoursToDry !== null && p.hoursToDry < 24);
    if (dry.length) return `${dry.map((p) => `${p.name} laukia vandens: drėgmė tik ${percent(p.reading!.moisture)}.`).join(' ')} Laistyk po truputį, kol vanduo pasirodys lėkštutėje.`;
    if (soon.length) return `Dabar dar nieko, bet per parą vandens prireiks: ${soon.map((p) => p.name).join(', ')}.`;
    return plants.some((p) => p.status === 'offline') ? 'Ne visus jutiklius girdžiu, todėl tiksliai pasakyti negaliu.' : 'Šiandien laistyti nereikia. Dirva pakankamai drėgna.';
  }],
  ['Kada laistysime kitą kartą?', (plants) => plants.map((p) => `${p.name}: ${nextWatering(p.hoursToDry).toLowerCase()}.`).join(' ')],
  ['Ar jiems ne per karšta?', (plants) => {
    const known = plants.filter((p) => p.reading);
    const hot = known.filter((p) => p.reading!.temperature > p.maxTemperature);
    const list = (hot.length ? hot : known).map((p) => `${p.name}: ${degrees(p.reading!.temperature)}`).join(', ');
    if (!known.length) return 'Negirdžiu jutiklių, todėl temperatūros nežinau.';
    return hot.length ? `Taip, per karšta. ${list}. Perkelk į vėsesnę vietą.` : `Ne, temperatūra tinkama. ${list}.`;
  }],
];

export function Ask({ kapi, go }: PageProps) {
  const [picked, setPicked] = useState(0);
  return (
    <section className="paper ask">
      <h2>Ko nori paklausti?</h2>
      <div className="pills">{QUESTIONS.map(([text], i) => <button key={text} aria-pressed={i === picked} onClick={() => setPicked(i)}>{text}</button>)}</div>
      <div className="answer" aria-live="polite"><p>{kapi.plants.length ? QUESTIONS[picked][1](kapi.plants) : 'Dar neturiu nė vieno augalo. Pridėk pirmą!'}</p><small>Atsakymas pagal jutiklių duomenis, be interneto</small></div>
      <div className="buttons"><button className="outline" onClick={() => go('home')}>Grįžti</button></div>
    </section>
  );
}
