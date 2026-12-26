import { type FormEvent, useState } from 'react';
import type { PageProps } from './App';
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
  const [removing, setRemoving] = useState(false);
  const plant = kapi.plants.find((p) => p.id === plantId);
  const form = adding || !plant;

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const name = String(data.get('name')).trim();
    if (!name) return;
    const id = kapi.add({ name, place: String(data.get('place')).trim(), sensorId: String(data.get('sensor')) });
    setAdding(false);
    go('plants', id);
  };

  return (
    <section className="paper plants">
      <div className="pills">
        {kapi.plants.map((p) => <button key={p.id} aria-pressed={!form && p.id === plantId} onClick={() => { setAdding(false); setRemoving(false); go('plants', p.id); }}>{p.name}</button>)}
        <button aria-pressed={form} onClick={() => setAdding(true)}>+ Pridėti augalą</button>
      </div>
      {form ? (kapi.freeSensors.length ? (
        <form className="add" onSubmit={submit}>
          <h2>Naujas augalas</h2>
          <label>Pavadinimas<input name="name" required maxLength={24} placeholder="Pvz., Monstera" autoComplete="off" /></label>
          <label>Vieta<input name="place" maxLength={40} placeholder="Pvz., svetainė, prie lango" autoComplete="off" /></label>
          <label>Jutiklis<select name="sensor">{kapi.freeSensors.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
          <div className="buttons"><button className="primary">Pridėti</button>{plant && <button type="button" className="outline" onClick={() => setAdding(false)}>Atšaukti</button>}</div>
        </form>
      ) : <div className="empty"><h2>Laisvų jutiklių nėra</h2><p>Kiekvienam augalui reikia savo jutiklio. Pašalink augalą, kurio nebestebi, ir jo jutiklis atsilaisvins.</p></div>
      ) : (
        <div className="detail">
          <div className={`portrait ${plant.status}`}>
            <img src="./img/plant.webp" alt="" />
            <div><b>{plant.reading ? percent(plant.reading.moisture) : '–'}</b><p>{STATUS_TEXT[plant.status].title}</p></div>
          </div>
          <div className="facts">
            <h2>{plant.name}</h2>
            <p>{plant.place}</p>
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
