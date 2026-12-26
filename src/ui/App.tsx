import { useState } from 'react';
import { type Kapi, useKapi } from '../useKapi';
import { Ask } from './Ask';
import { History } from './History';
import { Home } from './Home';
import { Leaf, NAV_ICONS, NavIcon } from './icons';
import { Plants } from './Plants';
import { Settings } from './Settings';

export type Screen = 'home' | 'history' | 'plants' | 'settings' | 'ask';
export interface PageProps { kapi: Kapi; go: (screen: Screen, plantId?: string) => void; plantId: string | undefined; night: boolean }

const NAV = [['home', 'Pagrindinis'], ['history', 'Istorija'], ['plants', 'Augalai'], ['settings', 'Nustatymai']] as const;
const PAGES = { home: Home, history: History, plants: Plants, settings: Settings, ask: Ask };
const HINTS: Record<Exclude<Screen, 'home'>, string> = {
  history: 'Paliesk grafiką ir pamatysi tikslią reikšmę.',
  plants: 'Čia gali pasakyti, kada man tave įspėti.',
  settings: 'Viską skaičiuoju čia pat, be interneto.',
  ask: 'Klausk drąsiai, aš čia tam ir esu!',
};

export function App() {
  const kapi = useKapi();
  const [screen, setScreen] = useState<Screen>('home');
  const [plantId, setPlantId] = useState<string>();
  const go: PageProps['go'] = (next, id) => {
    setScreen(next);
    if (id) setPlantId(id);
    window.scrollTo(0, 0);
  };
  const Page = PAGES[screen];
  const date = new Date(kapi.now);
  const asleep = date.getHours() >= 22 || date.getHours() < 7;
  const night = kapi.settings.night && asleep;
  const current = kapi.plants.find((p) => p.id === plantId)?.id ?? kapi.plants[0]?.id;

  return (
    <div className={`app ${screen === 'home' ? 'at-home' : ''} ${night ? 'night' : ''}`}>
      <header>
        <div className="brand"><Leaf /><div><h1>Kapi</h1><p>Tavo išmanioji agronomė</p></div></div>
        <div className="clock">
          <time>{date.toLocaleTimeString('lt-LT', { hour: '2-digit', minute: '2-digit' })}</time>
          <p>{date.toLocaleDateString('lt-LT', { month: 'long', day: 'numeric', weekday: 'short' })}</p>
        </div>
      </header>
      <main>
        {screen !== 'home' && (
          <aside>
            <div className="bubble">{HINTS[screen]}</div>
            <img src="./img/kapi.webp" alt="" />
          </aside>
        )}
        {kapi.loaded && <Page kapi={kapi} go={go} plantId={current} night={asleep} />}
      </main>
      <nav aria-label="Pagrindinis meniu">
        {NAV.map(([id, label]) => (
          <button key={id} aria-current={screen === id ? 'page' : undefined} onClick={() => go(id)}><NavIcon d={NAV_ICONS[id]} /><span>{label}</span></button>
        ))}
      </nav>
    </div>
  );
}
