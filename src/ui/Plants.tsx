import { useState } from 'react';
import type { PageProps } from './App';
import { PlantForm, PlantPhoto } from './PlantForm';
import { ago, degrees, nextWatering, percent, STATUS_TEXT } from './text';

function Stepper({ label, hint, value, unit, step, min, max, onChange }: { label: string; hint: string; value: number; unit: string; step: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="line">
      <div><strong>{label}</strong><p>{hint}</p></div>
      <div className="stepper">
        <button aria-label={`${label}: mažinti`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>−</button>
        <output>{value} {unit}</output>
        <button aria-label={`${label}: didinti`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>+</button>
      </div>
    </div>
  );
}

export function Plants({ kapi, go, plantId }: PageProps) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const plant = kapi.plants.find((p) => p.id === plantId);
  const form = adding || !plant;

  return (
    <section className="paper plants">
      <div className="pills">
        {kapi.plants.map((p) => <button key={p.id} aria-pressed={!form && p.id === plantId} onClick={() => { setAdding(false); setEditing(false); setRemoving(false); go('plants', p.id); }}>{p.name}</button>)}
        <button aria-pressed={form} onClick={() => { setEditing(false); setAdding(true); }}>+ Pridėti augalą</button>
      </div>
      {form ? (kapi.freeSensors.length ? (
        <PlantForm title="Naujas augalas" submitLabel="Pridėti" sensors={kapi.freeSensors}
          onSubmit={(draft) => { setAdding(false); go('plants', kapi.add(draft)); }} onCancel={plant && (() => setAdding(false))} />
      ) : <div className="empty"><h2>Laisvų jutiklių nėra</h2><p>Kiekvienam augalui reikia savo jutiklio. Pašalink augalą, kurio nebestebi, ir jo jutiklis atsilaisvins.</p></div>
      ) : editing ? (
        <PlantForm key={plant.id} title="Keisti augalą" submitLabel="Išsaugoti" plant={plant} sensors={kapi.sensors.filter((s) => s.id === plant.sensorId || kapi.freeSensors.includes(s))}
          onSubmit={(draft) => { kapi.change(plant.id, draft); setEditing(false); }} onCancel={() => setEditing(false)} />
      ) : (
        <div className="detail">
          <div className={`portrait ${plant.status}`}>
            <PlantPhoto photo={plant.photo} />
            <div><b>{plant.reading ? percent(plant.reading.moisture) : '–'}</b><p>{STATUS_TEXT[plant.status].title}</p></div>
          </div>
          <div className="facts">
            <div className="title"><div><h2>{plant.name}</h2><p>{plant.place}</p></div><button className="outline" onClick={() => { setRemoving(false); setEditing(true); }}>Redaguoti</button></div>
            <Stepper label="Įspėti, kai drėgmė mažesnė nei" hint="Kapi primins palaistyti." value={plant.minMoisture} unit="%" step={5} min={10} max={75} onChange={(minMoisture) => kapi.change(plant.id, { minMoisture })} />
            <Stepper label="Įspėti, kai šilčiau nei" hint="Kapi pasiūlys vėsesnę vietą." value={plant.maxTemperature} unit="°C" step={1} min={20} max={40} onChange={(maxTemperature) => kapi.change(plant.id, { maxTemperature })} />
            <dl>
              <div><dt>Paskutinis laistymas</dt><dd>{ago(plant.lastWatering, kapi.now)}</dd></div>
              <div><dt>Kitas laistymas</dt><dd>{nextWatering(plant.hoursToDry)}</dd></div>
              <div><dt>Paskutinis matavimas</dt><dd>{ago(plant.reading?.at ?? null, kapi.now)}</dd></div>
              <div><dt>Temperatūra</dt><dd>{plant.reading ? degrees(plant.reading.temperature) : '–'}</dd></div>
              <div><dt>Jutiklio baterija</dt><dd>{plant.sensor?.battery === undefined ? '–' : percent(plant.sensor.battery)}</dd></div>
            </dl>
            <div className="buttons">
              {removing
                ? <><button className="danger" onClick={() => { setRemoving(false); kapi.remove(plant.id); }}>Taip, pašalinti</button><button className="outline" onClick={() => setRemoving(false)}>Palikti</button></>
                : <button className="outline" onClick={() => setRemoving(true)}>Pašalinti augalą</button>}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
