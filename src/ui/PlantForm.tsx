import { type ChangeEvent, type FormEvent, useState } from 'react';
import type { Plant } from '../domain/types';
import { readPhoto } from '../platform/photo';
import type { SensorInfo } from '../sensors/source';
import type { PlantDraft } from '../useKapi';

export const PlantPhoto = ({ photo }: { photo?: string }) => <img className={photo ? 'photo' : ''} src={photo ?? './img/plant.webp'} alt="" />;

interface Props {
  title: string;
  submitLabel: string;
  plant?: Plant;
  sensors: SensorInfo[];
  onSubmit: (draft: PlantDraft) => void;
  onCancel?: () => void;
}

export function PlantForm({ title, submitLabel, plant, sensors, onSubmit, onCancel }: Props) {
  const [photo, setPhoto] = useState(plant?.photo);
  const [failed, setFailed] = useState(false);

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      setPhoto(await readPhoto(file));
      setFailed(false);
    } catch {
      setFailed(true);
    }
    input.value = '';
  };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const name = String(data.get('name')).trim();
    if (name) onSubmit({ name, place: String(data.get('place')).trim(), sensorId: String(data.get('sensor')), photo });
  };

  return (
    <form className="plant-form" onSubmit={submit}>
      <div className="photo-pick">
        <PlantPhoto photo={photo} />
        <label className="primary file">{photo ? 'Keisti nuotrauką' : 'Pridėti nuotrauką'}<input type="file" accept="image/*" onChange={pick} /></label>
        {photo && <button type="button" className="outline" onClick={() => setPhoto(undefined)}>Pašalinti</button>}
        {failed && <p role="alert">Šios nuotraukos atidaryti nepavyko. Tinka JPG arba PNG.</p>}
      </div>
      <div className="fields">
        <h2>{title}</h2>
        <label>Pavadinimas<input name="name" required maxLength={24} defaultValue={plant?.name} placeholder="Pvz., Monstera" autoComplete="off" /></label>
        <label>Vieta<input name="place" maxLength={40} defaultValue={plant?.place} placeholder="Pvz., svetainė, prie lango" autoComplete="off" /></label>
        <label>Jutiklis<select name="sensor" defaultValue={plant?.sensorId}>{sensors.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
        <div className="buttons"><button className="primary">{submitLabel}</button>{onCancel && <button type="button" className="outline" onClick={onCancel}>Atšaukti</button>}</div>
      </div>
    </form>
  );
}
