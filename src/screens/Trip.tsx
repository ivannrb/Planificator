import { useEffect, useState } from 'react';
import { Icon } from '../components/Icons';
import { Postcard } from '../components/Postcard';
import { Confirm, Sheet, Spinner, Stepper, toast } from '../components/ui';
import { getAI, useAI } from '../lib/ai';
import { startGeneration, useJob } from '../lib/jobs';
import { go } from '../lib/nav';
import { newDestination } from '../lib/planner';
import type { Progress } from '../lib/planner';
import { mutate, removeTrip } from '../lib/store';
import { uid, addDays, destEnd, diffDays, longDate, people, shortDate, todayStr, tripStatus } from '../lib/util';
import type { Destination, Trip } from '../types';
import { BUDGETS, INTERESTS, Options, PACES, TRANSPORTS } from './Wizard';
import { PlanTab } from './PlanTab';
import { GuideTab } from './GuideTab';
import { StayTab } from './StayTab';
import { ChatTab } from './ChatTab';

type Tab = 'plan' | 'guia' | 'dormir' | 'chat';
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'plan', label: 'Plan', icon: 'list' },
  { id: 'guia', label: 'Guía', icon: 'book' },
  { id: 'dormir', label: 'Dormir', icon: 'bed' },
  { id: 'chat', label: 'Preguntar', icon: 'chat' },
];

const tabMem = new Map<string, Tab>();
const destMem = new Map<string, string>();

/** Destino que toca ver: el que está en curso hoy, o el próximo. */
function defaultDest(trip: Trip): string {
  const t = todayStr();
  const now = trip.destinations.find((d) => d.start && d.start <= t && t <= destEnd(d));
  const next = trip.destinations.find((d) => d.start && d.start > t);
  return (now || next || trip.destinations[0]).id;
}

export function TripScreen({ trip }: { trip: Trip }) {
  const [tab, setTabS] = useState<Tab>(() => tabMem.get(trip.id) || 'plan');
  const [destId, setDestS] = useState<string>(() => destMem.get(trip.id) || defaultDest(trip));
  const [sheet, setSheet] = useState<'' | 'menu' | 'edit' | 'add' | 'delete' | 'dest'>('');
  const setTab = (t: Tab) => {
    tabMem.set(trip.id, t);
    setTabS(t);
    window.scrollTo({ top: 0 });
  };
  const setDest = (id: string) => {
    destMem.set(trip.id, id);
    setDestS(id);
  };
  const dest = trip.destinations.find((d) => d.id === destId) || trip.destinations[0];
  const job = useJob(dest.id);
  const { ai, loading } = useAI();
  const st = tripStatus(trip);
  const end = destEnd(dest);

  return (
    <div className="page trip">
      <header className="topbar sticky">
        <button className="icon-btn" onClick={() => go('')} aria-label="Volver a mis viajes">
          <Icon name="back" />
        </button>
        <h1 className="tb-title">{trip.name}</h1>
        <button className="icon-btn" onClick={() => setSheet('menu')} aria-label="Opciones del viaje">
          <Icon name="more" />
        </button>
      </header>

      {(trip.destinations.length > 1 || tab === 'plan') && (
        <nav className="dest-tabs scroll" aria-label="Destinos del viaje">
          {trip.destinations.map((d, i) => (
            <button key={d.id} className={`dest-tab${d.id === dest.id ? ' on' : ''}`} onClick={() => setDest(d.id)} aria-current={d.id === dest.id}>
              <span className="dt-n">{i + 1}</span>
              {d.name}
              {d.start && <small>{shortDate(d.start)}</small>}
            </button>
          ))}
          <button className="dest-tab add" onClick={() => setSheet('add')}>
            <Icon name="plus" size={18} /> Añadir destino
          </button>
        </nav>
      )}

      <Postcard name={dest.name} country={dest.country}>
        <div className="hero-txt">
          <span className={`chip tone-${st.tone}`}>{st.label}</span>
          <h2>{dest.name}</h2>
          <p>
            {dest.start ? `${longDate(dest.start)} – ${longDate(end)}` : `${dest.days.length} días`}
            {' · '}
            {people(trip.adults, trip.kids)}
          </p>
        </div>
      </Postcard>

      {job ? (
        <Generating p={job} dest={dest} />
      ) : dest.status === 'error' && !dest.days.some((d) => d.items.length) ? (
        <div className="panel center">
          <p className="lead">{dest.error || 'No se pudo preparar el plan.'}</p>
          <button className="btn primary" disabled={!ai} onClick={() => ai && startGeneration(ai, trip.id, dest.id)}>
            <Icon name="refresh" /> <span>Reintentar</span>
          </button>
        </div>
      ) : dest.status === 'draft' && !dest.days.some((d) => d.items.length) ? (
        <NeedsAI trip={trip} dest={dest} ready={!!ai} loading={loading} />
      ) : null}

      {!job && (
        <main className="tab-body">
          {tab === 'plan' && <PlanTab key={dest.id} trip={trip} dest={dest} />}
          {tab === 'guia' && <GuideTab key={dest.id} trip={trip} dest={dest} />}
          {tab === 'dormir' && <StayTab key={dest.id} trip={trip} dest={dest} />}
          {tab === 'chat' && <ChatTab key={dest.id} trip={trip} dest={dest} />}
        </main>
      )}

      <nav className="tabbar" aria-label="Secciones">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)} aria-current={tab === t.id}>
            <Icon name={t.icon} size={26} />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      {sheet === 'menu' && (
        <Sheet title="Opciones" onClose={() => setSheet('')}>
          <div className="menu-list">
            <button onClick={() => setSheet('edit')}>
              <Icon name="edit" /> Cambiar datos del viaje
            </button>
            <button onClick={() => setSheet('dest')}>
              <Icon name="calendar" /> Cambiar fechas o días de {dest.name}
            </button>
            <button onClick={() => setSheet('add')}>
              <Icon name="plus" /> Añadir otro destino
            </button>
            <button
              onClick={async () => {
                const txt = tripText(trip);
                try {
                  await navigator.clipboard.writeText(txt);
                  toast('Plan copiado. Puedes pegarlo en WhatsApp o en un correo.');
                } catch {
                  toast('No se pudo copiar.');
                }
                setSheet('');
              }}
            >
              <Icon name="copy" /> Copiar el plan para compartirlo
            </button>
            <button className="danger" onClick={() => setSheet('delete')}>
              <Icon name="trash" /> Borrar este viaje
            </button>
          </div>
        </Sheet>
      )}
      {sheet === 'edit' && <EditTrip trip={trip} onClose={() => setSheet('')} />}
      {sheet === 'add' && (
        <AddDestination
          trip={trip}
          onClose={() => setSheet('')}
          onAdded={(id) => {
            setDest(id);
            setTab('plan');
          }}
        />
      )}
      {sheet === 'dest' && <EditDest trip={trip} dest={dest} onClose={() => setSheet('')} />}
      {sheet === 'delete' && (
        <Confirm
          title="¿Borrar el viaje?"
          text={`Se borrará «${trip.name}» con todo su plan. No se puede deshacer.`}
          yes="Sí, borrar"
          danger
          onYes={() => {
            removeTrip(trip.id);
            go('');
          }}
          onClose={() => setSheet('')}
        />
      )}
    </div>
  );
}

const STEP_LABEL: { k: keyof Progress & ('plan' | 'guide' | 'stays'); t: string }[] = [
  { k: 'plan', t: 'Plan día a día con rutas' },
  { k: 'guide', t: 'Guía: curiosidades, comida típica y consejos' },
  { k: 'stays', t: 'Ideas de alojamiento' },
];

const FACTS = [
  'Agrupo las visitas por barrios para que andéis lo menos posible.',
  'Tengo en cuenta los días de cierre y los festivos de vuestras fechas.',
  'Cada actividad tendrá su botón «Cómo llegar» con Google Maps.',
  'Podrás marcar lo que vais haciendo y cambiar el plan cuando queráis.',
  'En «Preguntar» tendrás a tu guía personal para cualquier duda.',
];

function Generating({ p, dest }: { p: Progress; dest: Destination }) {
  const [fact, setFact] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setFact((f) => (f + 1) % FACTS.length), 4500);
    return () => clearInterval(t);
  }, []);
  return (
    <section className="panel generating" aria-live="polite">
      <h2>Preparando tu viaje a {dest.name}…</h2>
      <ul className="gen-steps">
        {STEP_LABEL.map(({ k, t }) => (
          <li key={k} className={`gs-${p[k]}`}>
            <span className="gs-ic">{p[k] === 'ok' ? <Icon name="check" size={18} /> : p[k] === 'fail' ? '!' : <span className="spinner sm" />}</span>
            {t}
            {k === 'stays' && p.status && p[k] === 'run' ? <small> · {p.status}</small> : null}
          </li>
        ))}
      </ul>
      <p className="gen-fact">{FACTS[fact]}</p>
      <p className="small muted">Puedes salir de esta pantalla: seguiré trabajando.</p>
    </section>
  );
}

function NeedsAI({ trip, dest, ready, loading }: { trip: Trip; dest: Destination; ready: boolean; loading: boolean }) {
  if (loading) return <div className="panel center"><Spinner label="Conectando con el asistente…" /></div>;
  return (
    <section className="panel">
      <h2>Tu plan está vacío</h2>
      {ready ? (
        <>
          <p>Puedo prepararte el plan completo de {dest.name} ahora mismo.</p>
          <button
            className="btn accent"
            onClick={async () => {
              const ai = await getAI();
              if (ai) startGeneration(ai, trip.id, dest.id);
            }}
          >
            <Icon name="sparkle" /> <span>Preparar el plan</span>
          </button>
        </>
      ) : (
        <>
          <p>Activa el asistente y te prepararé el plan, la guía y las ideas de alojamiento automáticamente. También puedes ir añadiendo cosas tú mismo.</p>
          <button className="btn primary" onClick={() => go('ajustes')}>
            <Icon name="key" /> <span>Activar el asistente</span>
          </button>
        </>
      )}
    </section>
  );
}

function tripText(trip: Trip): string {
  const out: string[] = [`✈️ ${trip.name} · ${people(trip.adults, trip.kids)}`];
  for (const d of trip.destinations) {
    out.push('', `📍 ${d.name.toUpperCase()}`);
    if (d.stay) out.push(`🛏️ ${d.stay.name}${d.stay.address ? `, ${d.stay.address}` : ''}`);
    d.days.forEach((day, i) => {
      const date = d.start ? ` · ${longDate(addDays(d.start, i))}` : '';
      out.push('', `Día ${i + 1}${date} — ${day.title}`);
      for (const it of day.items) out.push(`${it.done ? '✅' : '•'} ${it.time ? it.time + ' ' : ''}${it.name}`);
    });
  }
  out.push('', 'Hecho con Planificator');
  return out.join('\n');
}

// ---------- Hojas de edición ----------

function EditTrip({ trip, onClose }: { trip: Trip; onClose: () => void }) {
  const [t, setT] = useState({ ...trip });
  const save = () => {
    mutate(trip.id, (x) => {
      x.name = t.name.trim() || x.name;
      x.adults = t.adults;
      x.kids = t.kids;
      x.pace = t.pace;
      x.transport = t.transport;
      x.budget = t.budget;
      x.interests = t.interests;
      x.notes = t.notes;
    });
    toast('Cambios guardados');
    onClose();
  };
  return (
    <Sheet title="Datos del viaje" onClose={onClose} wide>
      <label className="field">
        <span>Nombre del viaje</span>
        <input className="big-input" value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} />
      </label>
      <div className="people-grid">
        <div className="field">
          <span>Adultos</span>
          <Stepper value={t.adults} min={1} max={20} onChange={(n) => setT({ ...t, adults: n })} label="adultos" />
        </div>
        <div className="field">
          <span>Niños</span>
          <Stepper value={t.kids} min={0} max={10} onChange={(n) => setT({ ...t, kids: n })} label="niños" />
        </div>
      </div>
      <h3>Ritmo</h3>
      <Options list={PACES} value={t.pace} onPick={(v) => setT({ ...t, pace: v })} />
      <h3>Transporte</h3>
      <Options list={TRANSPORTS} value={t.transport} onPick={(v) => setT({ ...t, transport: v })} />
      <h3>Presupuesto</h3>
      <Options list={BUDGETS} value={t.budget} onPick={(v) => setT({ ...t, budget: v })} />
      <h3>Intereses</h3>
      <div className="chips">
        {INTERESTS.map((i) => {
          const on = t.interests.includes(i);
          return (
            <button key={i} className={`chip-btn${on ? ' on' : ''}`} aria-pressed={on} onClick={() => setT({ ...t, interests: on ? t.interests.filter((x) => x !== i) : [...t.interests, i] })}>
              {i}
            </button>
          );
        })}
      </div>
      <label className="field">
        <span>Notas</span>
        <textarea className="big-input" rows={3} value={t.notes} onChange={(e) => setT({ ...t, notes: e.target.value })} />
      </label>
      <p className="small muted">El plan ya creado no cambia. Si quieres, rehaz un día desde el plan o pídeselo al asistente.</p>
      <button className="btn primary xl" onClick={save}>
        Guardar
      </button>
    </Sheet>
  );
}

function AddDestination({ trip, onClose, onAdded }: { trip: Trip; onClose: () => void; onAdded: (id: string) => void }) {
  const last = trip.destinations[trip.destinations.length - 1];
  const lastEnd = last ? destEnd(last) : '';
  const [name, setName] = useState('');
  const [start, setStart] = useState(lastEnd || '');
  const [n, setN] = useState(3);
  const [stay, setStay] = useState('');
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    const d = newDestination(name, start, n, stay);
    mutate(trip.id, (t) => {
      t.destinations.push(d);
      if (t.destinations.length === 2 && !/·|→/.test(t.name)) t.name = `${t.destinations[0].name} y ${d.name}`;
      else if (t.destinations.length > 2 && t.name.includes(' y ')) t.name = t.destinations.map((x) => x.name).join(' · ');
    });
    const ai = await getAI();
    if (ai) startGeneration(ai, trip.id, d.id);
    onAdded(d.id);
    onClose();
  };
  return (
    <Sheet title="Añadir destino" onClose={onClose}>
      <p className="lead">¿Seguís viaje? Añade la siguiente ciudad y prepararé su plan con vuestras mismas preferencias.</p>
      <label className="field">
        <span>¿A dónde?</span>
        <input className="big-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Por ejemplo: Florencia" autoFocus />
      </label>
      <label className="field">
        <span>Día de llegada (opcional)</span>
        <input type="date" className="big-input" value={start} onChange={(e) => setStart(e.target.value)} />
      </label>
      <div className="field">
        <span>¿Cuántos días?</span>
        <Stepper value={n} min={1} max={21} onChange={setN} label="días" />
      </div>
      <label className="field">
        <span>Alojamiento (si ya lo tenéis)</span>
        <input className="big-input" value={stay} onChange={(e) => setStay(e.target.value)} placeholder="Nombre o dirección" />
      </label>
      <button className="btn accent xl" disabled={name.trim().length < 2 || busy} onClick={add}>
        <Icon name="sparkle" /> <span>Añadir y preparar plan</span>
      </button>
    </Sheet>
  );
}

function EditDest({ trip, dest, onClose }: { trip: Trip; dest: Destination; onClose: () => void }) {
  const [start, setStart] = useState(dest.start);
  const [n, setN] = useState(dest.days.length);
  const [del, setDel] = useState(false);
  const save = () => {
    mutate(trip.id, (t) => {
      const d = t.destinations.find((x) => x.id === dest.id);
      if (!d) return;
      d.start = start;
      if (n > d.days.length)
        for (let i = d.days.length; i < n; i++) d.days.push({ id: uid(), title: `Día ${i + 1}`, items: [], note: '' });
      else if (n < d.days.length) {
        // Lo de los días que sobran pasa al último día que queda
        const extra = d.days.splice(n);
        d.days[n - 1].items.push(...extra.flatMap((x) => x.items));
      }
    });
    toast('Fechas actualizadas');
    onClose();
  };
  if (del)
    return (
      <Confirm
        title={`¿Quitar ${dest.name}?`}
        text="Se borrará este destino con su plan."
        yes="Sí, quitar"
        danger
        onYes={() => mutate(trip.id, (t) => (t.destinations = t.destinations.filter((x) => x.id !== dest.id)))}
        onClose={onClose}
      />
    );
  const shrinking = n < dest.days.length;
  return (
    <Sheet title={`Fechas de ${dest.name}`} onClose={onClose}>
      <label className="field">
        <span>Día de llegada</span>
        <input type="date" className="big-input" value={start} onChange={(e) => setStart(e.target.value)} />
      </label>
      <div className="field">
        <span>Número de días</span>
        <Stepper value={n} min={1} max={30} onChange={setN} label="días" />
      </div>
      {start && <p className="hint-ok">Del {longDate(start)} al {longDate(addDays(start, n - 1))}</p>}
      {shrinking && <p className="small muted">Las actividades de los días que quites pasarán al último día.</p>}
      {start && dest.start && diffDays(dest.start, start) !== 0 && <p className="small muted">El plan se mantiene: solo cambian las fechas.</p>}
      <button className="btn primary xl" onClick={save}>
        Guardar
      </button>
      {trip.destinations.length > 1 && (
        <button className="btn ghost danger-txt" onClick={() => setDel(true)}>
          <Icon name="trash" /> <span>Quitar este destino</span>
        </button>
      )}
    </Sheet>
  );
}
