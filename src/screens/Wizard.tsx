import { useEffect, useState, type ReactNode } from 'react';
import { Icon } from '../components/Icons';
import { Stepper } from '../components/ui';
import { getAI } from '../lib/ai';
import { startGeneration } from '../lib/jobs';
import { go, tripHash } from '../lib/nav';
import { draftDays, tripFromDraft } from '../lib/planner';
import { ls } from '../lib/runtime';
import { addTrip } from '../lib/store';
import { addDays, longDate, people, todayStr } from '../lib/util';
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

const NOTES_IDEAS = [
  'Alguien camina con dificultad',
  'Vamos con un bebé',
  'Somos vegetarianos',
  'Celebramos un aniversario',
  'Es la primera vez que vamos',
  'Nos gusta madrugar',
];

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

  const steps: { title: string; help?: string; ok: boolean; body: ReactNode; auto?: boolean }[] = [
    {
      title: '¿A dónde vais?',
      help: 'Una ciudad, una isla o una zona. Si vais a varias, empieza por la primera: luego podrás añadir las demás.',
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
      ),
    },
    {
      title: '¿A qué ritmo os gusta viajar?',
      ok: true,
      auto: true,
      body: <Options list={PACES} value={d.pace} onPick={(v) => up({ pace: v })} />,
    },
    {
      title: '¿Cómo os moveréis por allí?',
      ok: true,
      auto: true,
      body: <Options list={TRANSPORTS} value={d.transport} onPick={(v) => up({ transport: v })} />,
    },
    {
      title: '¿Qué os gusta?',
      help: 'Elige todo lo que quieras.',
      ok: true,
      body: (
        <div className="chips big">
          {INTERESTS.map((i) => {
            const on = d.interests.includes(i);
            return (
              <button
                key={i}
                className={`chip-btn${on ? ' on' : ''}`}
                aria-pressed={on}
                onClick={() => up({ interests: on ? d.interests.filter((x) => x !== i) : [...d.interests, i] })}
              >
                {on && <Icon name="check" size={18} />}
                {i}
              </button>
            );
          })}
        </div>
      ),
    },
    {
      title: '¿Qué presupuesto tenéis?',
      ok: true,
      auto: true,
      body: <Options list={BUDGETS} value={d.budget} onPick={(v) => up({ budget: v })} />,
    },
    {
      title: '¿Tenéis ya dónde dormir?',
      ok: !d.hasStay || d.stayName.trim().length > 1,
      body: (
        <>
          <div className="options two">
            <button className={`option${!d.hasStay ? ' on' : ''}`} onClick={() => up({ hasStay: false })}>
              <b>Todavía no</b>
              <span>Te sugeriré las mejores zonas y alojamientos.</span>
            </button>
            <button className={`option${d.hasStay ? ' on' : ''}`} onClick={() => up({ hasStay: true })}>
              <b>Sí, ya lo tenemos</b>
              <span>Así las rutas saldrán desde allí.</span>
            </button>
          </div>
          {d.hasStay && (
            <input
              className="big-input"
              value={d.stayName}
              onChange={(e) => up({ stayName: e.target.value })}
              placeholder="Nombre o dirección del alojamiento"
              aria-label="Alojamiento"
              autoFocus
            />
          )}
        </>
      ),
    },
    {
      title: '¿Algo más que deba saber?',
      help: 'Es opcional. Cualquier detalle ayuda a afinar el plan.',
      ok: true,
      body: (
        <>
          <textarea
            className="big-input"
            rows={3}
            value={d.notes}
            onChange={(e) => up({ notes: e.target.value })}
            placeholder="Por ejemplo: mi madre camina despacio, queremos ver un partido…"
            aria-label="Notas"
          />
          <div className="chips">
            {NOTES_IDEAS.map((n) => (
              <button key={n} className="chip-btn" onClick={() => up({ notes: d.notes ? `${d.notes.replace(/[.\s]+$/, '')}. ${n}` : n })}>
                <Icon name="plus" size={16} /> {n}
              </button>
            ))}
          </div>
        </>
      ),
    },
  ];

  const last = step === steps.length;
  const cur = steps[step];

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
        <span className="wiz-count">{last ? 'Resumen' : `Pregunta ${step + 1} de ${steps.length}`}</span>
        <button className="icon-btn" onClick={() => go('')} aria-label="Salir">
          <Icon name="close" />
        </button>
      </header>
      <div className="wiz-bar" aria-hidden="true">
        <span style={{ width: `${(Math.min(step, steps.length) / steps.length) * 100}%` }} />
      </div>

      {!last ? (
        <section className="wiz-step" key={step}>
          <h1>{cur.title}</h1>
          {cur.help && <p className="lead">{cur.help}</p>}
          <div
            className="wiz-body"
            onClick={(e) => {
              // En preguntas de una sola opción, avanzamos solos al elegir
              if (cur.auto && (e.target as HTMLElement).closest('.option')) setTimeout(() => setStep((s) => s + 1), 260);
            }}
          >
            {cur.body}
          </div>
        </section>
      ) : (
        <section className="wiz-step">
          <h1>¡Todo listo!</h1>
          <p className="lead">Revisa que esté bien y prepararé tu plan. Tardaré un minuto aproximadamente.</p>
          <dl className="summary">
            <Row k="Destino" v={d.destination} go={() => setStep(0)} />
            <Row k="Días" v={d.start ? `${nDays} días, del ${longDate(d.start)} al ${longDate(d.end)}` : `${nDays} días (sin fechas)`} go={() => setStep(1)} />
            <Row k="Viajeros" v={people(d.adults, d.kids)} go={() => setStep(2)} />
            <Row k="Ritmo" v={PACES.find((p) => p.v === d.pace)!.t} go={() => setStep(3)} />
            <Row k="Transporte" v={TRANSPORTS.find((p) => p.v === d.transport)!.t} go={() => setStep(4)} />
            <Row k="Intereses" v={d.interests.join(', ') || 'Un poco de todo'} go={() => setStep(5)} />
            <Row k="Presupuesto" v={BUDGETS.find((p) => p.v === d.budget)!.t} go={() => setStep(6)} />
            <Row k="Alojamiento" v={d.hasStay ? d.stayName : 'Buscar ideas'} go={() => setStep(7)} />
            {d.notes && <Row k="Notas" v={d.notes} go={() => setStep(8)} />}
          </dl>
        </section>
      )}

      <footer className="wiz-foot">
        {!last ? (
          <button className="btn primary xl" disabled={!cur.ok} onClick={() => setStep(step + 1)}>
            <span>{step === steps.length - 1 ? 'Ver resumen' : 'Siguiente'}</span>
            <Icon name="next" />
          </button>
        ) : (
          <button className="btn accent xl" disabled={busy} onClick={create}>
            <Icon name="sparkle" />
            <span>Crear mi plan</span>
          </button>
        )}
      </footer>
    </div>
  );
}

function Row({ k, v, go: onGo }: { k: string; v: string; go: () => void }) {
  return (
    <div className="sum-row">
      <dt>{k}</dt>
      <dd>{v}</dd>
      <button className="link-btn" onClick={onGo} aria-label={`Cambiar ${k}`}>
        Cambiar
      </button>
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
