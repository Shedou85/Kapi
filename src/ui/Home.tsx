import type { PlantView } from '../useKapi';
import type { PageProps } from './App';
import { Badge, Drop, Thermometer } from './icons';
import { PlantPhoto } from './PlantForm';
import { degrees, nextWatering, percent, STATUS_TEXT } from './text';

function speech(plants: PlantView[]) {
  if (!plants.length) return 'Labas! Pridėk pirmą augalą, ir aš jį prižiūrėsiu.';
  if (plants.some((p) => p.status === 'settling')) return 'Oi, kaip gaivu! Žiūriu, kaip kyla drėgmė.';
  const dry = plants.filter((p) => p.status === 'dry');
  if (dry.length === 1) return `Labas! ${dry[0].name} laukia vandens. Gal laikas palaistyti?`;
  if (dry.length) return `Labas! Vandens laukia: ${dry.map((p) => p.name).join(', ')}.`;
  const hot = plants.find((p) => p.status === 'hot');
  if (hot) return `${hot.name}: čia per karšta! Rask vėsesnę vietą.`;
  const lost = plants.find((p) => p.status === 'offline');
  if (lost) return `${lost.name}: negirdžiu jutiklio. Patikrink jo bateriją.`;
  return 'Labas! Šiandien visi augalai jaučiasi puikiai.';
}

function Card({ plant: p, go, onWater }: { plant: PlantView; go: PageProps['go']; onWater: () => void }) {
  const text = STATUS_TEXT[p.status];
  return (
    <section className={`card ${p.status}`}>
      <button className="summary" onClick={() => go('plants', p.id)} aria-label={`Atidaryti: ${p.name}`}>
        <span className="summary-row">
          <PlantPhoto photo={p.photo} />
          <span className="numbers">
            <span className="name">{p.name}</span>
            <span className="moisture"><Drop />{p.reading ? percent(p.reading.moisture) : '–'}</span>
            <span className="temperature"><Thermometer />{p.reading ? degrees(p.reading.temperature) : '–'}</span>
          </span>
        </span>
        <span className="bar"><span style={{ width: `${p.reading?.moisture ?? 0}%` }} /></span>
      </button>
      <div className="state"><Badge ok={p.status === 'ok' || p.status === 'settling'} /><div>
        <strong>{text.title}</strong>
        <p>{p.status === 'ok' && p.hoursToDry !== null ? `Laistyti: ${nextWatering(p.hoursToDry).toLowerCase()}` : text.note}</p>
      </div></div>
      {p.status === 'dry' || p.status === 'settling'
        ? <button className="action" disabled={p.status === 'settling'} onClick={onWater}>{p.status === 'dry' ? 'Jau palaisčiau' : 'Matuoju drėgmę…'}</button>
        : <button className="action quiet" onClick={() => go('history', p.id)}>Žiūrėti istoriją</button>}
    </section>
  );
}

export function Home({ kapi, go }: PageProps) {
  const card = (p: PlantView) => <Card key={p.id} plant={p} go={go} onWater={() => kapi.watered(p.id)} />;
  const watering = kapi.plants.some((p) => p.status === 'settling');
  return (
    <div className="home">
      <div className="scene"><div className="stage">
        <img className="flower" src="./img/flower.webp" alt="" />
        <button className={`kapi ${watering ? 'pouring' : ''}`} onClick={() => go('ask')} aria-label="Klausti Kapi"><img src="./img/kapi.webp" alt="Kapi, kapibara sodininkė su žalia skrybėle ir laistytuvu" /></button>
        {watering && <div className="drops" aria-hidden="true"><i /><i /><i /></div>}
        <div className="bubble"><p aria-live="polite">{speech(kapi.plants)}</p><button onClick={() => go('ask')}>Klausti Kapi</button></div>
      </div></div>
      <div className="cards left">{kapi.plants.filter((_, i) => i % 2 === 0).map(card)}</div>
      <div className="cards right">{kapi.plants.filter((_, i) => i % 2 === 1).map(card)}</div>
    </div>
  );
}
