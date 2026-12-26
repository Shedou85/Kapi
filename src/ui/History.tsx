import { type PointerEvent, useEffect, useRef, useState } from 'react';
import { HOUR } from '../domain/rules';
import type { Reading } from '../domain/types';
import { source } from '../useKapi';
import type { PageProps } from './App';
import { degrees, percent } from './text';

const RANGES = [{ label: '24 val.', hours: 24, step: 0.5 }, { label: '7 d.', hours: 168, step: 2 }, { label: '30 d.', hours: 720, step: 6 }];
const LEFT = 44;
const TOP = 14;
const BOTTOM = 32;

export function Tabs<T extends string | number>({ label, items, value, onPick }: { label: string; items: [T, string][]; value: T; onPick: (v: T) => void }) {
  return <div className="tabs" role="group" aria-label={label}>{items.map(([id, text]) => <button key={id} aria-pressed={id === value} onClick={() => onPick(id)}>{text}</button>)}</div>;
}

export function History({ kapi, go, plantId }: PageProps) {
  const plant = kapi.plants.find((p) => p.id === plantId);
  const [metric, setMetric] = useState<'moisture' | 'temperature'>('moisture');
  const [range, setRange] = useState(1);
  const [points, setPoints] = useState<Reading[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 688, h: 262 });
  const minute = Math.floor(kapi.now / 60_000);
  const { hours, step } = RANGES[range];

  useEffect(() => {
    if (!plant) return;
    let stop = false;
    const to = Date.now();
    void source.history(plant.sensorId, to - hours * HOUR, to, step * HOUR).then((r) => { if (!stop) setPoints(r); });
    return () => { stop = true; };
  }, [plant?.sensorId, hours, step, minute]);
  useEffect(() => {
    if (!box.current) return;
    const watch = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [plant !== undefined]);

  if (!plant) return <section className="paper empty"><h2>Istorijos dar nėra</h2><p>Pridėk augalą, ir pradėsiu rinkti matavimus.</p><button className="primary" onClick={() => go('plants')}>Pridėti augalą</button></section>;

  const isMoisture = metric === 'moisture';
  const show = isMoisture ? percent : degrees;
  const values = points.map((p) => p[metric]);
  const low = isMoisture ? 0 : Math.floor(Math.min(16, ...values) / 4) * 4;
  const high = isMoisture ? 100 : Math.ceil(Math.max(32, ...values) / 4) * 4;
  const { w, h } = size;
  const from = points[0]?.at ?? 0;
  const spanMs = (points.at(-1)?.at ?? 1) - from || 1;
  const X = (at: number) => LEFT + ((w - LEFT - 14) * (at - from)) / spanMs;
  const Y = (v: number) => TOP + (h - TOP - BOTTOM) * (1 - (v - low) / (high - low));
  const bandTop = Y(isMoisture ? 100 : plant.maxTemperature);
  const bandBottom = isMoisture ? Y(plant.minMoisture) : h - BOTTOM;
  const yTicks = Array.from({ length: 5 }, (_, i) => low + ((high - low) * i) / 4);
  const xCount = w < 480 ? 3 : [4, 7, 5][range];
  const tick = (at: number) => { const d = new Date(at); return hours === 24 ? d.toLocaleTimeString('lt-LT', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('lt-LT', { month: '2-digit', day: '2-digit' }); };
  const cur = points[Math.min(picked ?? Infinity, points.length - 1)];
  const scrub = (e: PointerEvent<SVGSVGElement>) => {
    if (e.type === 'pointermove' && e.pointerType === 'mouse' && !e.buttons) return;
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setPicked(Math.max(0, Math.min(points.length - 1, Math.round(((x - LEFT) / (w - LEFT - 14)) * (points.length - 1)))));
  };
  const pick = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPicked(null); };

  return (
    <section className="paper history">
      <div className="filters">
        <Tabs label="Augalas" items={kapi.plants.map((p) => [p.id, p.name])} value={plant.id} onPick={(id) => { go('history', id); setPicked(null); }} />
        <Tabs label="Matavimas" items={[['moisture', 'Drėgmė'], ['temperature', 'Temperatūra']]} value={metric} onPick={pick(setMetric)} />
        <Tabs label="Laikotarpis" items={RANGES.map((r, i) => [i, r.label])} value={range} onPick={pick(setRange)} />
      </div>
      <div className="chart" ref={box}>
        {cur && w > 100 && h > 80 && (
          <svg width={w} height={h} role="img" aria-label={`${plant.name}, ${isMoisture ? 'dirvos drėgmė' : 'temperatūra'}, ${RANGES[range].label}`} onPointerDown={scrub} onPointerMove={scrub}>
            <rect x={LEFT} y={bandTop} width={w - LEFT - 14} height={Math.max(0, bandBottom - bandTop)} fill="#D9EDC0" />
            <text x={LEFT + 10} y={bandTop + 18} fill="#38611F">Tinkama augalui</text>
            {yTicks.map((v) => <g key={v}><line x1={LEFT} x2={w - 14} y1={Y(v)} y2={Y(v)} stroke="#22301D" strokeOpacity=".14" /><text x={LEFT - 8} y={Y(v) + 5} textAnchor="end">{v}{isMoisture ? '%' : '°'}</text></g>)}
            {Array.from({ length: xCount + 1 }, (_, i) => <text key={i} x={LEFT + ((w - LEFT - 14) * i) / xCount} y={h - 8} textAnchor={i === 0 ? 'start' : i === xCount ? 'end' : 'middle'}>{i === xCount ? 'Dabar' : tick(from + (spanMs * i) / xCount)}</text>)}
            <path d={points.map((p, i) => `${i ? 'L' : 'M'}${X(p.at).toFixed(1)} ${Y(p[metric]).toFixed(1)}`).join('')} fill="none" stroke={isMoisture ? '#2F6B1E' : '#C2491D'} strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round" />
            <line x1={X(cur.at)} x2={X(cur.at)} y1={TOP} y2={h - BOTTOM} stroke="#22301D" strokeOpacity=".45" strokeDasharray="3 4" />
            <circle cx={X(cur.at)} cy={Y(cur[metric])} r="7" fill={isMoisture ? '#2F6B1E' : '#C2491D'} stroke="#FFF8E8" strokeWidth="3" />
            <g transform={`translate(${Math.max(LEFT, Math.min(w - 146, X(cur.at) - 66))} ${Y(cur[metric]) < h * 0.6 ? Y(cur[metric]) + 16 : Y(cur[metric]) - 62})`}>
              <rect width="132" height="46" rx="14" fill="#22301D" />
              <text x="66" y="19" textAnchor="middle" className="tip">{show(cur[metric])}</text>
              <text x="66" y="37" textAnchor="middle" className="tip-when">{cur === points.at(-1) ? 'Dabar' : new Date(cur.at).toLocaleString('lt-LT', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</text>
            </g>
          </svg>
        )}
      </div>
      {values.length > 0 && <dl className="stats">
        <div><dt>Mažiausia</dt><dd>{show(Math.min(...values))}</dd></div>
        <div><dt>Vidutinė</dt><dd>{show(values.reduce((a, b) => a + b, 0) / values.length)}</dd></div>
        <div><dt>Didžiausia</dt><dd>{show(Math.max(...values))}</dd></div>
      </dl>}
    </section>
  );
}
