import { lazy, Suspense, useState } from 'react';
import type { PlantView } from '../useKapi';
import type { PageProps } from './App';
import { Badge, Drop, Thermometer } from './icons';
import { PlantPhoto } from './PlantForm';
import { degrees, nextWatering, percent, STATUS_TEXT } from './text';

const Garden = lazy(() => import('../garden/Garden').then((m) => ({ default: m.Garden })));

function Card({ plant: p, picked, go, onWater }: { plant: PlantView; picked: boolean; go: PageProps['go']; onWater: () => void }) {
  const text = STATUS_TEXT[p.status];
  return (
    <section className={`card ${p.status} ${picked ? 'picked' : ''}`}>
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

export function Home({ kapi, go, night }: PageProps) {
  const [picked, setPicked] = useState<string | null>(null);
  const still = <img className="still" src="./img/kapi.webp" alt="Kapi, kapibara sodininkė su laistytuvu" />;
  return (
    <div className="home">
      <div className="scene">
        <Suspense fallback={still}>
          <Garden
            plants={kapi.plants.map((p) => ({ id: p.id, name: p.name, photo: p.photo, moisture: p.reading?.moisture ?? null, status: p.status }))}
            night={night} onPlantTap={setPicked} fallback={still}
          />
        </Suspense>
        <button className="ask-kapi" onClick={() => go('ask')}>Klausti Kapi</button>
      </div>
      <div className="cards">
        {kapi.plants.map((p) => <Card key={p.id} plant={p} picked={p.id === picked} go={go} onWater={() => kapi.watered(p.id)} />)}
      </div>
    </div>
  );
}
