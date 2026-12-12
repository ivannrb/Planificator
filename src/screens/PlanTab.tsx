import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon, KIND_COLOR, KIND_LABEL } from '../components/Icons';
import { MapView, type MapPoint } from '../components/MapView';
import { ExtLink, Sheet, Spinner, toast } from '../components/ui';
import { useAI } from '../lib/ai';
import { mapsDayRoute, mapsDirections, mapsPlace } from '../lib/links';
import { nearbyIdeas, regenerateDay, sortDay, toItem } from '../lib/planner';
import { KINDS } from '../lib/prompts';
import { canFetchWeb } from '../lib/runtime';
import { mutate } from '../lib/store';
import { dayDate, longDate, todayIndex, weekDay, shortDate } from '../lib/util';
import { geocode, walkText, wikiNearby, type WikiPlace } from '../lib/wiki';
import type { Destination, Item, ItemKind, Trip } from '../types';

const dayMem = new Map<string, number>();

export function PlanTab({ trip, dest }: { trip: Trip; dest: Destination }) {
  const ti = todayIndex(dest);
  const [idx, setIdxS] = useState(() => dayMem.get(dest.id) ?? (ti >= 0 ? ti : 0));
  const [sheet, setSheet] = useState<'' | 'add' | 'near' | 'change'>('');
  const [itemSheet, setItemSheet] = useState<string>('');
  const [highlight, setHighlight] = useState('');
  const pillsRef = useRef<HTMLDivElement>(null);
  const setIdx = (i: number) => {
    dayMem.set(dest.id, i);
    setIdxS(i);
  };
  const i = Math.min(idx, dest.days.length - 1);
  const day = dest.days[i];

  useEffect(() => {
    pillsRef.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [i, dest.id]);

  const mapKey = JSON.stringify([day.items.map((x) => [x.id, x.lat, x.lng, x.done]), dest.stay?.lat, dest.stay?.lng]);
  const points = useMemo<MapPoint[]>(() => {
    const pts: MapPoint[] = [];
    if (dest.stay?.lat != null && dest.stay.lng != null)
      pts.push({ key: 'stay', label: '', name: dest.stay.name, lat: dest.stay.lat, lng: dest.stay.lng, home: true });
    day.items.forEach((it, n) => {
      if (it.lat != null && it.lng != null) pts.push({ key: it.id, label: String(n + 1), name: it.name, lat: it.lat, lng: it.lng, done: it.done });
    });
    return pts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapKey]);

  const pending = day.items.filter((x) => !x.done);
  const doneCount = day.items.length - pending.length;
  const routeItems = pending.length && doneCount ? pending : day.items;

  const edit = (fn: (d: Destination) => void) =>
    mutate(trip.id, (t) => {
      const d = t.destinations.find((x) => x.id === dest.id);
      if (d) fn(d);
    });

  const toggle = (id: string) => {
    let nowDone = false;
    edit((d) => {
      const it = d.days[i].items.find((x) => x.id === id);
      if (!it) return;
      it.done = !it.done;
      it.doneAt = it.done ? Date.now() : null;
      nowDone = it.done;
      if (nowDone && d.days[i].items.every((x) => x.done)) setTimeout(() => toast('¡Día completado! Buen trabajo.'), 50);
    });
    if (navigator.vibrate && nowDone) navigator.vibrate(15);
  };

  return (
    <div className="plan">
      <div className="day-pills scroll" ref={pillsRef} role="tablist" aria-label="Días">
        {dest.days.map((d, n) => {
          const date = dayDate(dest, n);
          const all = d.items.length > 0 && d.items.every((x) => x.done);
          return (
            <button key={d.id} role="tab" aria-selected={n === i} className={`day-pill${n === i ? ' on' : ''}${n === ti ? ' today' : ''}`} onClick={() => setIdx(n)}>
              <b>{n === ti ? 'Hoy' : `Día ${n + 1}`}</b>
              <span>{date ? `${weekDay(date)} ${shortDate(date).split(' ')[0]}` : ' '}</span>
              {all && <i className="pill-done"><Icon name="check" size={14} stroke={3} /></i>}
            </button>
          );
        })}
      </div>

      <section className="day-head">
        <p className="eyebrow">
          {dayDate(dest, i) ? longDate(dayDate(dest, i)) : `Día ${i + 1}`}
          {i === ti && <span className="chip tone-now">Hoy</span>}
        </p>
        <h2>{day.title}</h2>
        {day.items.length > 0 && (
          <p className="muted">
            {doneCount} de {day.items.length} hechas
          </p>
        )}
      </section>

      {points.length > 0 && (
        <MapView
          points={points}
          onPick={(k) => {
            if (k === 'stay') return;
            setHighlight(k);
            document.getElementById(`it-${k}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            setTimeout(() => setHighlight(''), 1800);
          }}
        />
      )}

      {day.items.length > 0 && (
        <ExtLink href={mapsDayRoute(routeItems, dest, trip)} className="btn primary xl route-btn" icon="route">
          {pending.length && doneCount ? 'Ruta con lo que queda en Google Maps' : 'Ver la ruta del día en Google Maps'}
        </ExtLink>
      )}

      <ol className="timeline">
        {day.items.map((it, n) => (
          <ItemCard
            key={it.id}
            n={n + 1}
            it={it}
            dest={dest}
            trip={trip}
            hl={highlight === it.id}
            onToggle={() => toggle(it.id)}
            onMore={() => setItemSheet(it.id)}
          />
        ))}
      </ol>

      {day.items.length === 0 && <p className="empty">Este día está libre. Añade algo o pide ideas cerca.</p>}

      <div className="plan-actions">
        <button className="btn" onClick={() => setSheet('add')}>
          <Icon name="plus" /> <span>Añadir algo</span>
        </button>
        <button className="btn" onClick={() => setSheet('near')}>
          <Icon name="locate" /> <span>¿Qué hay cerca?</span>
        </button>
        <button className="btn" onClick={() => setSheet('change')}>
          <Icon name="refresh" /> <span>Cambiar este día</span>
        </button>
      </div>

      <DayNote key={day.id} value={day.note} onSave={(v) => edit((d) => (d.days[i].note = v))} />

      {sheet === 'add' && (
        <AddItem
          dest={dest}
          onClose={() => setSheet('')}
          onAdd={(it) => {
            edit((d) => {
              d.days[i].items.push(it);
              sortDay(d.days[i]);
            });
            toast(`Añadido «${it.name}»`);
          }}
        />
      )}
      {sheet === 'near' && (
        <Nearby
          trip={trip}
          dest={dest}
          dayIdx={i}
          onClose={() => setSheet('')}
          onAdd={(it) => {
            edit((d) => d.days[i].items.push(it));
            toast(`Añadido «${it.name}» al día ${i + 1}`);
          }}
        />
      )}
      {sheet === 'change' && <ChangeDay trip={trip} dest={dest} index={i} onClose={() => setSheet('')} />}
      {itemSheet && (
        <ItemSheet
          trip={trip}
          dest={dest}
          dayIdx={i}
          itemId={itemSheet}
          onClose={() => setItemSheet('')}
        />
      )}
    </div>
  );
}

function ItemCard({ it, n, dest, trip, hl, onToggle, onMore }: { it: Item; n: number; dest: Destination; trip: Trip; hl: boolean; onToggle: () => void; onMore: () => void }) {
  const color = KIND_COLOR[it.kind];
  return (
    <li id={`it-${it.id}`} className={`item${it.done ? ' done' : ''}${hl ? ' hl' : ''}`} style={{ '--k': color } as React.CSSProperties}>
      <button className="check" onClick={onToggle} aria-pressed={it.done} aria-label={it.done ? `Desmarcar ${it.name}` : `Marcar ${it.name} como hecho`}>
        {it.done ? <Icon name="check" size={24} stroke={3} /> : <span>{n}</span>}
      </button>
      <div className="it-main">
        <p className="it-meta">
          {it.time && (
            <span className="it-time">
              <Icon name="clock" size={16} /> {it.time}
            </span>
          )}
          <span className="it-kind">
            <Icon name={it.kind} size={16} /> {KIND_LABEL[it.kind]}
          </span>
          {it.mins ? <span>{it.mins >= 60 ? `${Math.round((it.mins / 60) * 2) / 2} h` : `${it.mins} min`}</span> : null}
          {it.price && <span>{it.price}</span>}
        </p>
        <h3>{it.name}</h3>
        {it.desc && <p className="it-desc">{it.desc}</p>}
        {it.tip && (
          <p className="it-tip">
            <Icon name="bulb" size={18} /> {it.tip}
          </p>
        )}
        {it.note && (
          <p className="it-note">
            <Icon name="note" size={18} /> {it.note}
          </p>
        )}
        <div className="it-actions">
          <ExtLink href={mapsDirections(it, dest, trip)} className="btn sm" icon="nav">
            Cómo llegar
          </ExtLink>
          <ExtLink href={mapsPlace(it, dest)} className="btn sm ghost" icon="pin">
            Ver en el mapa
          </ExtLink>
          <button className="btn sm ghost" onClick={onMore} aria-label={`Más opciones de ${it.name}`}>
            <Icon name="more" />
          </button>
        </div>
      </div>
    </li>
  );
}

function DayNote({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  return (
    <label className="day-note">
      <span>
        <Icon name="note" /> Diario del día
      </span>
      <textarea
        rows={3}
        value={v}
        placeholder="¿Qué tal ha ido? Apunta lo que no quieras olvidar…"
        onChange={(e) => {
          setV(e.target.value);
          clearTimeout(t.current);
          const nv = e.target.value;
          t.current = setTimeout(() => onSave(nv), 800);
        }}
        onBlur={() => {
          clearTimeout(t.current);
          if (v !== value) onSave(v);
        }}
      />
    </label>
  );
}

// ---------- Añadir a mano ----------

const ADD_KINDS: ItemKind[] = ['monumento', 'museo', 'comida', 'paseo', 'mirador', 'compras', 'espectaculo', 'otro'];

function AddItem({ dest, onClose, onAdd }: { dest: Destination; onClose: () => void; onAdd: (it: Item) => void }) {
  const [name, setName] = useState('');
  const [time, setTime] = useState('');
  const [kind, setKind] = useState<ItemKind>('otro');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const it = toItem({ nombre: name.trim(), hora: time, tipo: kind });
    const g = await geocode(`${name}, ${dest.name}`);
    if (g) {
      it.lat = g.lat;
      it.lng = g.lng;
    }
    onAdd(it);
    onClose();
  };
  return (
    <Sheet title="Añadir algo a este día" onClose={onClose}>
      <label className="field">
        <span>¿Qué queréis hacer o visitar?</span>
        <input className="big-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Por ejemplo: Fontana di Trevi" autoFocus />
      </label>
      <label className="field">
        <span>Hora (opcional)</span>
        <input type="time" className="big-input" value={time} onChange={(e) => setTime(e.target.value)} />
      </label>
      <div className="chips">
        {ADD_KINDS.map((k) => (
          <button key={k} className={`chip-btn${kind === k ? ' on' : ''}`} aria-pressed={kind === k} onClick={() => setKind(k)}>
            <Icon name={k} size={18} /> {KIND_LABEL[k]}
          </button>
        ))}
      </div>
      <button className="btn primary xl" disabled={name.trim().length < 2 || busy} onClick={save}>
        {busy ? <Spinner /> : <Icon name="plus" />} <span>Añadir</span>
      </button>
    </Sheet>
  );
}

// ---------- Qué hay cerca ----------

function Nearby({ trip, dest, dayIdx, onClose, onAdd }: { trip: Trip; dest: Destination; dayIdx: number; onClose: () => void; onAdd: (it: Item) => void }) {
  const { ai } = useAI();
  const day = dest.days[dayIdx];
  // Puntos de partida posibles: lo siguiente por hacer, el alojamiento, o el centro
  const anchors = useMemo(() => {
    const a: { key: string; name: string; lat: number | null; lng: number | null }[] = [];
    const next = day.items.find((x) => !x.done && x.lat != null);
    if (next) a.push({ key: next.id, name: next.name, lat: next.lat, lng: next.lng });
    if (dest.stay) a.push({ key: 'stay', name: dest.stay.name, lat: dest.stay.lat, lng: dest.stay.lng });
    for (const it of day.items) if (it.lat != null && !a.some((x) => x.key === it.id)) a.push({ key: it.id, name: it.name, lat: it.lat, lng: it.lng });
    a.push({ key: 'center', name: `Centro de ${dest.name}`, lat: dest.lat, lng: dest.lng });
    return a.slice(0, 6);
  }, [day, dest]);
  const [anchor, setAnchor] = useState(anchors[0]);
  const [ideas, setIdeas] = useState<Item[] | null>(null);
  const [wiki, setWiki] = useState<WikiPlace[] | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [added, setAdded] = useState<Set<string>>(new Set());

  const search = async (a: typeof anchor) => {
    setAnchor(a);
    setErr('');
    setIdeas(null);
    setWiki(null);
    setLoading(true);
    const tasks: Promise<unknown>[] = [];
    if (canFetchWeb() && a.lat != null && a.lng != null)
      tasks.push(wikiNearby(a.lat, a.lng).then(setWiki).catch(() => setWiki([])));
    if (ai)
      tasks.push(
        nearbyIdeas(ai, trip, dest, a.name, a.lat, a.lng)
          .then(setIdeas)
          .catch((e) => setErr(e.message)),
      );
    await Promise.all(tasks);
    setLoading(false);
  };

  const myLocation = () => {
    if (!navigator.geolocation) return;
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => search({ key: 'me', name: 'Mi ubicación actual', lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => {
        setLoading(false);
        setErr('No se pudo saber tu ubicación. Revisa los permisos del navegador.');
      },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  };

  const addIdea = (it: Item) => {
    onAdd({ ...it, id: Math.random().toString(36).slice(2, 10) + Date.now().toString(36) });
    setAdded((s) => new Set(s).add(it.name));
  };

  return (
    <Sheet title="¿Qué hay cerca?" onClose={onClose} wide>
      <p className="lead">Elige desde dónde buscar:</p>
      <div className="chips">
        {anchors.map((a) => (
          <button key={a.key} className={`chip-btn${anchor.key === a.key && (ideas || wiki) ? ' on' : ''}`} onClick={() => search(a)} disabled={loading}>
            <Icon name={a.key === 'stay' ? 'bed' : 'pin'} size={18} /> {a.name}
          </button>
        ))}
        {canFetchWeb() && 'geolocation' in navigator && (
          <button className="chip-btn" onClick={myLocation} disabled={loading}>
            <Icon name="locate" size={18} /> Donde estoy ahora
          </button>
        )}
      </div>
      {!ai && !canFetchWeb() && <p className="muted">El asistente no está disponible ahora mismo.</p>}
      {loading && <Spinner label="Buscando sitios interesantes…" />}
      {err && <p className="banner warn">{err}</p>}

      {ideas && ideas.length > 0 && (
        <>
          <h3>Recomendaciones de tu guía</h3>
          <ul className="near-list">
            {ideas.map((it) => (
              <li key={it.name} className="near">
                <div>
                  <p className="it-meta">
                    <span className="it-kind" style={{ color: KIND_COLOR[it.kind] }}>
                      <Icon name={it.kind} size={16} /> {KIND_LABEL[it.kind]}
                    </span>
                    {it.tip && <span>{it.tip}</span>}
                  </p>
                  <h4>{it.name}</h4>
                  <p>{it.desc}</p>
                  <div className="it-actions">
                    <button className="btn sm primary" disabled={added.has(it.name)} onClick={() => addIdea(it)}>
                      <Icon name={added.has(it.name) ? 'check' : 'plus'} /> <span>{added.has(it.name) ? 'Añadido' : 'Añadir al día'}</span>
                    </button>
                    <ExtLink href={mapsDirections(it, dest, trip)} className="btn sm ghost" icon="nav">
                      Cómo llegar
                    </ExtLink>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {wiki && wiki.length > 0 && (
        <>
          <h3>Lugares de la Wikipedia a tu alrededor</h3>
          <ul className="near-list">
            {wiki.map((w) => (
              <li key={w.title} className="near wiki">
                {w.thumb && <img src={w.thumb} alt="" loading="lazy" />}
                <div>
                  <p className="it-meta">
                    <span>{walkText(w.dist)}</span>
                  </p>
                  <h4>{w.title}</h4>
                  <p>{w.extract}</p>
                  <div className="it-actions">
                    <button
                      className="btn sm primary"
                      disabled={added.has(w.title)}
                      onClick={() => addIdea(toItem({ nombre: w.title, descripcion: w.extract, tipo: 'monumento', lat: w.lat, lng: w.lng }))}
                    >
                      <Icon name={added.has(w.title) ? 'check' : 'plus'} /> <span>{added.has(w.title) ? 'Añadido' : 'Añadir al día'}</span>
                    </button>
                    <ExtLink href={w.url} className="btn sm ghost" icon="book">
                      Leer más
                    </ExtLink>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {!loading && !ideas && !wiki && !err && <p className="muted">Pulsa uno de los lugares de arriba para empezar.</p>}
    </Sheet>
  );
}

// ---------- Cambiar el día con el asistente ----------

const WISHES = ['Algo más tranquilo', 'Si llueve: planes bajo techo', 'Más gastronomía', 'Más naturaleza y paseos', 'Más pensado para niños', 'Sitios menos turísticos'];

function ChangeDay({ trip, dest, index, onClose }: { trip: Trip; dest: Destination; index: number; onClose: () => void }) {
  const { ai } = useAI();
  const [wish, setWish] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const run = async () => {
    if (!ai) return;
    setBusy(true);
    setErr('');
    try {
      await regenerateDay(ai, trip.id, dest.id, index, wish);
      toast(`Día ${index + 1} actualizado`);
      onClose();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <Sheet title={`Cambiar el día ${index + 1}`} onClose={onClose}>
      {!ai ? (
        <p className="lead">Activa el asistente en Ajustes para rehacer días automáticamente.</p>
      ) : (
        <>
          <p className="lead">¿Cómo lo quieres? Lo que ya hayáis marcado como hecho se mantiene.</p>
          <div className="chips">
            {WISHES.map((w) => (
              <button key={w} className={`chip-btn${wish === w ? ' on' : ''}`} onClick={() => setWish(w)}>
                {w}
              </button>
            ))}
          </div>
          <textarea className="big-input" rows={2} value={wish} onChange={(e) => setWish(e.target.value)} placeholder="O escríbelo con tus palabras…" />
          {err && <p className="banner warn">{err}</p>}
          <button className="btn accent xl" disabled={busy} onClick={run}>
            {busy ? <Spinner label="Rehaciendo el día…" /> : (<><Icon name="sparkle" /> <span>Rehacer el día</span></>)}
          </button>
        </>
      )}
    </Sheet>
  );
}

// ---------- Opciones de una actividad ----------

function ItemSheet({ trip, dest, dayIdx, itemId, onClose }: { trip: Trip; dest: Destination; dayIdx: number; itemId: string; onClose: () => void }) {
  const it = dest.days[dayIdx]?.items.find((x) => x.id === itemId);
  const [note, setNote] = useState(it?.note || '');
  const [time, setTime] = useState(it?.time || '');
  const [kind, setKind] = useState<ItemKind>(it?.kind || 'otro');
  if (!it) return null;
  const edit = (fn: (items: Item[], d: Destination) => void) =>
    mutate(trip.id, (t) => {
      const d = t.destinations.find((x) => x.id === dest.id);
      if (d) fn(d.days[dayIdx].items, d);
    });
  const save = () => {
    edit((items, d) => {
      const x = items.find((y) => y.id === itemId);
      if (!x) return;
      x.note = note.trim();
      x.time = time;
      x.kind = kind;
      sortDay(d.days[dayIdx]);
    });
    onClose();
  };
  const move = (to: number) => {
    edit((items, d) => {
      const x = items.find((y) => y.id === itemId);
      if (!x) return;
      d.days[dayIdx].items = items.filter((y) => y.id !== itemId);
      d.days[to].items.push(x);
      sortDay(d.days[to]);
    });
    toast(`Movido al día ${to + 1}`);
    onClose();
  };
  const del = () => {
    edit((items, d) => (d.days[dayIdx].items = items.filter((y) => y.id !== itemId)));
    toast(`Quitado «${it.name}»`);
    onClose();
  };
  return (
    <Sheet title={it.name} onClose={onClose}>
      <label className="field">
        <span>Tu nota</span>
        <textarea className="big-input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reserva hecha a las 13:00, nº de entrada…" />
      </label>
      <label className="field">
        <span>Hora</span>
        <input type="time" className="big-input" value={time} onChange={(e) => setTime(e.target.value)} />
      </label>
      <div className="chips">
        {KINDS.map((k) => (
          <button key={k} className={`chip-btn${kind === k ? ' on' : ''}`} onClick={() => setKind(k)}>
            <Icon name={k} size={16} /> {KIND_LABEL[k]}
          </button>
        ))}
      </div>
      <button className="btn primary xl" onClick={save}>
        Guardar
      </button>
      {dest.days.length > 1 && (
        <>
          <h3>Pasar a otro día</h3>
          <div className="chips">
            {dest.days.map((_, n) =>
              n === dayIdx ? null : (
                <button key={n} className="chip-btn" onClick={() => move(n)}>
                  Día {n + 1}
                </button>
              ),
            )}
          </div>
        </>
      )}
      <button className="btn ghost danger-txt" onClick={del}>
        <Icon name="trash" /> <span>Quitar del plan</span>
      </button>
    </Sheet>
  );
}
