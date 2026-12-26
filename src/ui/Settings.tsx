import { useState } from 'react';
import { askPermission, chime } from '../platform/notify';
import type { PageProps } from './App';

function Toggle({ label, hint, on, onFlip }: { label: string; hint: string; on: boolean; onFlip: () => void }) {
  return <div className="line"><div><strong>{label}</strong><p>{hint}</p></div><button className="switch" role="switch" aria-checked={on} aria-label={label} onClick={onFlip} /></div>;
}

export function Settings({ kapi, go }: PageProps) {
  const { settings: s, setSettings } = kapi;
  const [denied, setDenied] = useState(false);
  const flipNotifications = async () => {
    if (s.notifications) return setSettings({ notifications: false });
    const allowed = await askPermission();
    setDenied(!allowed);
    if (allowed) setSettings({ notifications: true });
  };
  return (
    <section className="paper settings">
      <Toggle label="Pranešimai" hint={denied ? 'Įrenginys pranešimų neleidžia. Įjunk juos įrenginio nustatymuose.' : 'Kai programa veikia, bet jos nematai.'} on={s.notifications} onFlip={flipNotifications} />
      <Toggle label="Garsas" hint="Trumpas garsas, kai augalui reikia tavęs." on={s.sound} onFlip={() => { if (!s.sound) chime(); setSettings({ sound: !s.sound }); }} />
      <Toggle label="Naktinis režimas" hint="Nuo 22:00 iki 7:00 ekranas pritemsta." on={s.night} onFlip={() => setSettings({ night: !s.night })} />
      <div className="line demo">
        <div><strong>Demonstracija</strong><p>Duomenys pavyzdiniai, tikri jutikliai dar neprijungti.</p></div>
        <div className="buttons">
          <button className="primary" onClick={() => { kapi.demoDry(); go('home'); }}>Išdžiovinti augalą</button>
          <button className="outline" onClick={() => { kapi.demoReset(); go('home'); }}>Pradėti iš naujo</button>
        </div>
      </div>
    </section>
  );
}
