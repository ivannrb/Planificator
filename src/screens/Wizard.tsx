import { useEffect, useState, type ReactNode } from 'react';
import { Icon } from '../components/Icons';
import { Stepper } from '../components/ui';
import { getAI } from '../lib/ai';
import { startGeneration } from '../lib/jobs';
import { go, tripHash } from '../lib/nav';
import { draftDays, tripFromDraft } from '../lib/planner';
import { ls } from '../lib/runtime';
import { addTrip } from '../lib/store';
import { addDays, longDate, todayStr } from '../lib/util';
import type { Budget, Pace, Transport, TripDraft } from '../types';

const DRAFT_KEY = 'planificator.draft';

const EMPTY: TripDraft = {
  destination: '',
  start: '',
  end: '',
  daysCount: 4,
  adults: 2,
  kids: 0,
  pace: 'normal',
  budget: 'medio',
  transport: 'pie',
  interests: [],
  hasStay: false,
  stayName: '',
  notes: '',
};

export const INTERESTS = [
  'Historia y monumentos',
  'Museos y arte',
  'Gastronomía',
  'Naturaleza y paseos',
  'Mercados y compras',
  'Vistas y fotografía',
  'Iglesias y patrimonio',
  'Playa',
  'Planes con niños',
  'Música y espectáculos',
  'Vida nocturna',
  'Lugares poco turísticos',
];

const POPULAR = ['Roma', 'París', 'Lisboa', 'Londres', 'Oporto', 'Ámsterdam', 'Nueva York', 'Tenerife', 'Praga', 'Granada'];

export const PACES: { v: Pace; t: string; d: string }[] = [
  { v: 'tranquilo', t: 'Tranquilo', d: 'Pocas cosas al día, sin prisas y con descansos.' },
  { v: 'normal', t: 'Normal', d: 'Lo importante, sin agobios.' },
  { v: 'intenso', t: 'A tope', d: 'Queremos verlo todo y no nos importa andar.' },
];
export const TRANSPORTS: { v: Transport; t: string; d: string }[] = [
  { v: 'pie', t: 'Andando', d: 'A pie y en metro o autobús cuando haga falta.' },
  { v: 'publico', t: 'Transporte público', d: 'Preferimos metro, tren o autobús.' },
  { v: 'coche', t: 'En coche', d: 'Llevamos coche o lo alquilaremos.' },
];
export const BUDGETS: { v: Budget; t: string; d: string }[] = [
  { v: 'ajustado', t: 'Ajustado', d: 'Lo gratuito y lo económico primero.' },
  { v: 'medio', t: 'Normal', d: 'Ni muy caro ni muy barato.' },
  { v: 'alto', t: 'Capricho', d: 'Podemos darnos algún lujo.' },
];

export function Wizard() {
  const [d, setD] = useState<TripDraft>(() => {
    try {
      return { ...EMPTY, ...JSON.parse(ls.get(DRAFT_KEY) || '{}') };
    } catch {
      return EMPTY;
    }
  });
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const up = (p: Partial<TripDraft>) => setD((x) => ({ ...x, ...p }));

  useEffect(() => ls.set(DRAFT_KEY, JSON.stringify(d)), [d]);

  const nDays = draftDays(d);
  const datesOk = !d.start || (d.end && d.end >= d.start);

  const steps: { title: string; help?: string; ok: boolean; body: ReactNode }[] = [
    {
      title: '¿A dónde vais?',
      help: 'Si vais a varios sitios, empieza por el primero. Los demás se añaden luego.',
      ok: d.destination.trim().length > 1,
      body: (
        <>
          <input
            className="big-input"
            value={d.destination}
            onChange={(e) => up({ destination: e.target.value })}
            placeholder="Por ejemplo: Roma"
            autoFocus
            enterKeyHint="next"
            onKeyDown={(e) => e.key === 'Enter' && d.destination.trim().length > 1 && setStep(1)}
            aria-label="Destino"
          />
          <div className="chips">
            {POPULAR.map((p) => (
              <button key={p} className={`chip-btn${d.destination === p ? ' on' : ''}`} onClick={() => up({ destination: p })}>
                {p}
              </button>
            ))}
          </div>
        </>
      ),
    },
    {
      title: '¿Qué días?',
      help: 'El día que llegáis y el día que os vais.',
      ok: !!datesOk && (!!d.start || d.daysCount > 0),
      body: (
        <>
          {(
            <div className="date-row">
              <label>
                <span>Llegada</span>
                <input
                  type="date"
                  value={d.start}
                  min={todayStr()}
                  onChange={(e) => {
                    const s = e.target.value;
                    up({ start: s, end: d.end && d.end >= s ? d.end : addDays(s, Math.max(d.daysCount - 1, 1)) });
                  }}
                />
              </label>
              <label>
                <span>Salida</span>
                <input type="date" value={d.end} min={d.start || todayStr()} onChange={(e) => up({ end: e.target.value })} />
              </label>
            </div>
          )}
          {d.start && d.end && datesOk && (
            <p className="hint-ok">
              <Icon name="calendar" /> {nDays} {nDays === 1 ? 'día' : 'días'}: del {longDate(d.start)} al {longDate(d.end)}
            </p>
          )}
          {!datesOk && <p className="hint-bad">La salida tiene que ser después de la llegada.</p>}
          {!d.start && (
            <div className="field">
              <span>¿Aún sin fechas? Dime cuántos días:</span>
              <Stepper value={d.daysCount} min={1} max={21} onChange={(n) => up({ daysCount: n })} label="días" />
            </div>
          )}
          {d.start && (
            <button className="link-btn" onClick={() => up({ start: '', end: '' })}>
              Todavía no sé las fechas
            </button>
          )}
        </>
      ),
    },
    {
      title: '¿Cuántos sois?',
      ok: d.adults > 0,
      body: (
        <>
          <div className="people-grid">
            <div className="field">
              <span>Adultos</span>
              <Stepper value={d.adults} min={1} max={20} onChange={(n) => up({ adults: n })} label="adultos" />
            </div>
            <div className="field">
              <span>Niños (hasta 12 años)</span>
              <Stepper value={d.kids} min={0} max={10} onChange={(n) => up({ kids: n })} label="niños" />
            </div>
          </div>
          <label className="field idea-field">
            <span>
              ¿Cómo te imaginas el viaje? <small>Opcional</small>
            </span>
            <textarea
              className="big-input"
              rows={3}
              maxLength={600}
              value={d.notes}
              onChange={(e) => up({ notes: e.target.value })}
              placeholder="Por ejemplo: vamos con mis padres, nos gusta comer bien y andar poco. Queremos ver los mercados de Navidad."
            />
          </label>
        </>
      ),
    },
  ];

  const cur = steps[step];
  const isLast = step === steps.length - 1;

  async function create() {
    setBusy(true);
    const trip = tripFromDraft(d);
    addTrip(trip);
    ls.del(DRAFT_KEY);
    const ai = await getAI();
    if (ai) startGeneration(ai, trip.id, trip.destinations[0].id);
    go(tripHash(trip.id));
  }

  return (
    <div className="page wizard">
      <header className="topbar">
        <button className="icon-btn" onClick={() => (step > 0 ? setStep(step - 1) : go(''))} aria-label="Atrás">
          <Icon name="back" />
        </button>
        <ol className="wiz-dots" aria-label={`Pregunta ${step + 1} de ${steps.length}`}>
          {steps.map((_, i) => (
            <li key={i} className={i < step ? 'done' : i === step ? 'on' : ''} />
          ))}
        </ol>
        <button className="icon-btn" onClick={() => go('')} aria-label="Salir">
          <Icon name="close" />
        </button>
      </header>

      <section className="wiz-step" key={step}>
        <h1>{cur.title}</h1>
        {cur.help && <p className="lead muted">{cur.help}</p>}
        <div className="wiz-body">{cur.body}</div>
      </section>

      <footer className="wiz-foot">
        {!isLast ? (
          <button className="btn primary xl" disabled={!cur.ok} onClick={() => setStep(step + 1)}>
            <span>Siguiente</span>
            <Icon name="next" />
          </button>
        ) : (
          <button className="btn accent xl" disabled={busy || !cur.ok} onClick={create}>
            <Icon name="sparkle" />
            <span>Crear mi plan</span>
          </button>
        )}
        {isLast && <p className="wiz-after muted">Tardo un minuto. Luego podrás cambiar lo que quieras.</p>}
      </footer>
    </div>
  );
}

export function Options<T extends string>({ list, value, onPick }: { list: { v: T; t: string; d: string }[]; value: T; onPick: (v: T) => void }) {
  return (
    <div className="options">
      {list.map((o) => (
        <button key={o.v} className={`option${value === o.v ? ' on' : ''}`} aria-pressed={value === o.v} onClick={() => onPick(o.v)}>
          <b>{o.t}</b>
          <span>{o.d}</span>
          {value === o.v && (
            <i className="opt-check">
              <Icon name="check" size={18} />
            </i>
          )}
        </button>
      ))}
    </div>
  );
}
