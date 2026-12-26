import { type ReactNode, type Ref, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { SRGBColorSpace, TextureLoader } from 'three';
import { Brain, type GardenPlant } from './brain';
import background from './img/bg.jpg?inline';
import { createKapi3D } from './kapi3d';
import { MAX_PLANTS, Room } from './room';
import './garden.css';

export type { GardenPlant } from './brain';

export interface GardenHandle { perform: Brain['perform'] }

interface Props {
  plants: GardenPlant[];
  /** Tamsesnė scena ir snaudžianti Kapi. */
  night?: boolean;
  onPlantTap?: (id: string) => void;
  /** Leidžia paprašyti Kapi konkretaus darbo. */
  ref?: Ref<GardenHandle>;
  /** Rodoma, jei įrenginys negali piešti 3D scenos. */
  fallback?: ReactNode;
}

const limit = (v: number, from: number, to: number) => Math.min(Math.max(v, from), Math.max(from, to));

export function Garden({ plants, night = false, onPlantTap, fallback = null, ref }: Props) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), bubble = useRef<HTMLParagraphElement>(null);
  const tags = useRef(new Map<string, HTMLButtonElement>());
  const live = useRef<{ refresh: () => void; visit: (id: string) => void; light: (id: string | null) => void; perform: Brain['perform'] } | null>(null);
  const latest = useRef({ plants, night });
  latest.current = { plants, night };
  const dim = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Pirštu palietus nėra „užvedimo“, todėl paryškinimas trumpam lieka ir pats užgęsta. */
  const light = (id: string | null, brief = false) => {
    clearTimeout(dim.current);
    live.current?.light(id);
    if (brief) dim.current = setTimeout(() => live.current?.light(null), 1200);
  };
  const [failed, setFailed] = useState(false);
  const [speech, setSpeech] = useState('');

  useEffect(() => {
    let frame = 0, last = 0, gone = false, room: Room | undefined, watcher: ResizeObserver | undefined;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const brain = new Brain(calm);
    let said = '';

    const draw = (dt: number) => {
      room!.draw(brain, dt);
      const { clientWidth: w } = box.current!;
      for (const [id, el] of tags.current) {
        const at = room!.area(id);
        el.hidden = !at || at.x + at.w < 0 || at.x > w;
        if (at) { el.style.transform = `translate(${at.x}px, ${at.y}px)`; el.style.width = `${at.w}px`; el.style.height = `${at.h}px`; }
      }
      if (brain.speech !== said) setSpeech(said = brain.speech);
      const b = bubble.current!, head = room!.aboveKapi(), x = limit(head.x - b.offsetWidth / 2, 8, w - b.offsetWidth - 8);
      b.style.transform = `translate(${x}px, ${Math.max(x < 150 ? 60 : 8, head.y - b.offsetHeight)}px)`;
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

    new TextureLoader().loadAsync(background).then((image) => {
      if (gone) return;
      image.colorSpace = SRGBColorSpace;
      room = new Room(canvas.current!, image, createKapi3D(), () => { if (calm) draw(0); });
      live.current = {
        refresh,
        visit: (id) => { brain.visit(id); if (calm) draw(0); },
        light: (id) => { room!.highlighted = id; if (calm) draw(0); },
        perform: (job) => brain.perform(job),
      };
      const fit = () => { room!.resize(box.current!.clientWidth, box.current!.clientHeight); draw(0); };
      refresh();
      void document.fonts.load('800 40px Nunito', 'Aąčęėįšųūž').then(() => { if (!gone) { room!.redrawLabels(); if (calm) draw(0); } }).catch(() => {});
      watcher = new ResizeObserver(fit);
      watcher.observe(box.current!);
      if (!calm) frame = requestAnimationFrame((now) => { last = now; loop(now); });
    }).catch((error) => { console.error(error); if (!gone) setFailed(true); });

    return () => { gone = true; cancelAnimationFrame(frame); watcher?.disconnect(); room?.dispose(); live.current = null; };
  }, []);

  // Rodmenys ateina kas sekundę, o scenai svarbu tik tai, kas matoma.
  const signature = plants.map((p) => [p.id, p.name, p.status, Math.round(p.moisture ?? -1), p.photo?.length].join()).join('|');
  useEffect(() => live.current?.refresh(), [signature, night]);

  useImperativeHandle(ref, () => ({ perform: (job) => live.current?.perform(job) }), []);

  if (failed) return <>{fallback}</>;
  return (
    <div className="garden" ref={box}>
      <canvas ref={canvas} aria-hidden="true" />
      {plants.slice(0, MAX_PLANTS).map((p) => (
        <button
          key={p.id} className="garden-plant"
          aria-label={`${p.name}, ${p.moisture === null ? 'drėgmė nežinoma' : `drėgmė ${Math.round(p.moisture)} %`}`}
          ref={(el) => { if (el) tags.current.set(p.id, el); else tags.current.delete(p.id); }}
          onPointerEnter={(e) => { if (e.pointerType === 'mouse') light(p.id); }}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') light(null); }}
          onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) light(p.id); }}
          onBlur={() => light(null)}
          onClick={(e) => { light(p.id, (e.nativeEvent as PointerEvent).pointerType !== 'mouse'); live.current?.visit(p.id); onPlantTap?.(p.id); }}
        />
      ))}
      <p className={`garden-speech ${speech ? 'on' : ''}`} ref={bubble} aria-live="polite">{speech}</p>
    </div>
  );
}
