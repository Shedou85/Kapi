import { type ReactNode, useEffect, useRef, useState } from 'react';
import { SRGBColorSpace, TextureLoader } from 'three';
import { Brain, type GardenPlant } from './brain';
import background from './img/bg.jpg?inline';
import laughing from './img/kapi-juokiasi.webp?inline';
import looking from './img/kapi-ziuri.webp?inline';
import { createKapi2D } from './kapi2d';
import { MAX_PLANTS, Room } from './room';
import './garden.css';

export type { GardenPlant } from './brain';

interface Props {
  plants: GardenPlant[];
  /** Tamsesnė scena ir snaudžianti Kapi. */
  night?: boolean;
  onPlantTap?: (id: string) => void;
  /** Rodoma, jei įrenginys negali piešti 3D scenos. */
  fallback?: ReactNode;
}

const limit = (v: number, from: number, to: number) => Math.min(Math.max(v, from), Math.max(from, to));

export function Garden({ plants, night = false, onPlantTap, fallback = null }: Props) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), bubble = useRef<HTMLParagraphElement>(null);
  const tags = useRef(new Map<string, HTMLButtonElement>());
  const live = useRef<{ refresh: () => void; visit: (id: string) => void } | null>(null);
  const latest = useRef({ plants, night });
  latest.current = { plants, night };
  const [failed, setFailed] = useState(false);
  const [speech, setSpeech] = useState('');

  useEffect(() => {
    let frame = 0, last = 0, gone = false, room: Room | undefined, watcher: ResizeObserver | undefined;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const brain = new Brain(calm);
    let said = '';

    const draw = (dt: number) => {
      room!.draw(brain, dt);
      const { clientWidth: w, clientHeight: h } = box.current!;
      for (const [id, el] of tags.current) {
        const at = room!.tag(id);
        el.style.maxWidth = `${Math.max(76, w / Math.min(tags.current.size, 5) - 6)}px`;
        el.hidden = !at || at.x < -40 || at.x > w + 40;
        if (at) el.style.transform = `translate(${limit(at.x - el.offsetWidth / 2, 6, w - el.offsetWidth - 6)}px, ${limit(at.y + 4, 6, h - el.offsetHeight - 6)}px)`;
      }
      if (brain.speech !== said) setSpeech(said = brain.speech);
      const b = bubble.current!, head = room!.mouth(brain), x = limit(head.x - b.offsetWidth / 2, 8, w - b.offsetWidth - 8);
      b.style.transform = `translate(${x}px, ${Math.max(8, head.y - b.offsetHeight)}px)`;
      b.style.setProperty('--tail', `${limit(head.x - x, 24, b.offsetWidth - 24)}px`);
    };
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const passed = (now - last) / 1000;
      last = now;
      if (passed <= 0) return;
      const dt = Math.min(passed, 0.05);
      brain.update(dt);
      draw(dt);
      room!.measure(passed);
    };
    const refresh = () => {
      brain.night = latest.current.night;
      room!.setPlants(latest.current.plants);
      brain.setPlants(latest.current.plants, room!.spots);
      if (calm) draw(0);
    };

    const loader = new TextureLoader();
    Promise.all([background, laughing, looking].map((url) => loader.loadAsync(url))).then((images) => {
      if (gone) return;
      for (const t of images) { t.colorSpace = SRGBColorSpace; t.anisotropy = 4; }
      room = new Room(canvas.current!, images[0], createKapi2D(images[1], images[2]), () => { if (calm) draw(0); });
      live.current = { refresh, visit: (id) => { brain.visit(id); if (calm) draw(0); } };
      const fit = () => { room!.resize(box.current!.clientWidth, box.current!.clientHeight); draw(0); };
      refresh();
      watcher = new ResizeObserver(fit);
      watcher.observe(box.current!);
      if (!calm) frame = requestAnimationFrame((now) => { last = now; loop(now); });
    }).catch((error) => { console.error(error); if (!gone) setFailed(true); });

    return () => { gone = true; cancelAnimationFrame(frame); watcher?.disconnect(); room?.dispose(); live.current = null; };
  }, []);

  // Rodmenys ateina kas sekundę, o scenai svarbu tik tai, kas matoma.
  const signature = plants.map((p) => [p.id, p.name, p.status, Math.round(p.moisture ?? -1), p.photo?.length].join()).join('|');
  useEffect(() => live.current?.refresh(), [signature, night]);

  if (failed) return <>{fallback}</>;
  return (
    <div className="garden" ref={box}>
      <canvas ref={canvas} aria-hidden="true" />
      {plants.slice(0, MAX_PLANTS).map((p) => (
        <button
          key={p.id} className={`garden-tag ${p.status}`}
          ref={(el) => { if (el) tags.current.set(p.id, el); else tags.current.delete(p.id); }}
          onClick={() => { live.current?.visit(p.id); onPlantTap?.(p.id); }}
        >{p.name}<b>{p.moisture === null ? '–' : `${Math.round(p.moisture)} %`}</b></button>
      ))}
      <p className={`garden-speech ${speech ? 'on' : ''}`} ref={bubble} aria-live="polite">{speech}</p>
    </div>
  );
}
