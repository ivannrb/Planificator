// Orquesta la creación del plan con el asistente y convierte sus respuestas en datos de la app.

import type { Day, Destination, Item, ItemKind, Trip, TripDraft } from '../types';
import type { AI, PageTool } from './ai';
import {
  DAY_SCHEMA,
  DEST_SCHEMA,
  GUIDE_SCHEMA,
  KINDS,
  NEARBY_SCHEMA,
  PLAN_SCHEMA,
  STAYS_SCHEMA,
  SYSTEM_PLANNER,
  dayPrompt,
  destInfoPrompt,
  guidePrompt,
  nearbyPrompt,
  planPrompt,
  staysPrompt,
  type ActivityJson,
  type DayJson,
  type GuideJson,
  type NearbyJson,
  type PlanJson,
  type StaysJson,
} from './prompts';
import { getTrip, mutate } from './store';
import { diffDays, num, safeUrl, str, uid } from './util';

// ---------- Crear viaje desde el cuestionario ----------

export function emptyDays(n: number): Day[] {
  return Array.from({ length: Math.max(1, Math.min(n, 30)) }, (_, i) => ({
    id: uid(),
    title: `Día ${i + 1}`,
    items: [],
    note: '',
  }));
}

export function newDestination(name: string, start: string, nDays: number, stayName = ''): Destination {
  return {
    id: uid(),
    name: name.trim(),
    country: '',
    lat: null,
    lng: null,
    start,
    days: emptyDays(nDays),
    stay: stayName.trim() ? { name: stayName.trim(), address: '', lat: null, lng: null } : null,
    stayIdeas: null,
    guide: null,
    status: 'draft',
    error: '',
  };
}

export function draftDays(d: TripDraft): number {
  if (d.start && d.end) return Math.max(1, Math.min(30, diffDays(d.start, d.end) + 1));
  return d.daysCount;
}

export function tripFromDraft(d: TripDraft): Trip {
  const now = Date.now();
  return {
    id: uid(),
    v: 1,
    createdAt: now,
    updatedAt: now,
    name: d.destination.trim(),
    adults: d.adults,
    kids: d.kids,
    pace: d.pace,
    budget: d.budget,
    transport: d.transport,
    interests: d.interests,
    notes: d.notes,
    destinations: [newDestination(d.destination, d.start, draftDays(d), d.hasStay ? d.stayName : '')],
    chat: [],
  };
}

// ---------- Conversión de respuestas ----------

const kindOf = (k: unknown): ItemKind =>
  (KINDS as readonly string[]).includes(str(k)) ? (str(k) as ItemKind) : 'otro';

const coord = (v: unknown, max: number) => {
  const n = num(v);
  return n !== null && Math.abs(n) <= max && n !== 0 ? n : null;
};

export function toItem(a: Partial<ActivityJson>): Item {
  const time = str(a.hora);
  return {
    id: uid(),
    time: /^\d{1,2}:\d{2}$/.test(time) ? time.padStart(5, '0') : '',
    name: str(a.nombre) || 'Actividad',
    desc: str(a.descripcion),
    kind: kindOf(a.tipo),
    lat: coord(a.lat, 90),
    lng: coord(a.lng, 180),
    mins: num(a.duracion_min),
    price: str(a.precio),
    tip: str(a.consejo),
    done: false,
    doneAt: null,
    note: '',
  };
}

function toDay(d: DayJson | undefined, i: number, keep?: Day): Day {
  return {
    id: keep?.id || uid(),
    title: str(d?.titulo) || `Día ${i + 1}`,
    items: Array.isArray(d?.actividades) ? d!.actividades.map(toItem) : [],
    note: keep?.note || '',
  };
}

function applyGuide(dest: Destination, g: GuideJson) {
  const a = <T,>(v: T[] | undefined) => (Array.isArray(v) ? v : []);
  dest.guide = {
    summary: str(g.resumen),
    weather: str(g.clima),
    curiosities: a(g.curiosidades).map((c) => ({ title: str(c.titulo), text: str(c.texto) })),
    foods: a(g.comidas).map((f) => ({ name: str(f.nombre), desc: str(f.descripcion), kind: str(f.tipo), tip: str(f.consejo) })),
    tips: a(g.consejos).map((c) => ({ topic: str(c.tema), text: str(c.texto) })),
    phrases: a(g.frases).map((p) => ({ es: str(p.es), local: str(p.local), say: str(p.pronunciacion) })),
    emergency: str(g.emergencias),
  };
}

function applyStays(dest: Destination, s: StaysJson, web: boolean) {
  const a = <T,>(v: T[] | undefined) => (Array.isArray(v) ? v : []);
  dest.stayIdeas = {
    web,
    zones: a(s.zonas).map((z) => ({ name: str(z.nombre), why: str(z.por_que), price: str(z.precio), goodFor: str(z.ideal_para) })),
    places: a(s.alojamientos).map((p) => ({
      name: str(p.nombre),
      zone: str(p.zona),
      kind: str(p.tipo),
      price: str(p.precio),
      why: str(p.por_que),
      url: safeUrl(str(p.url)),
    })),
  };
}

// ---------- Generación ----------

export type Step = 'plan' | 'guide' | 'stays';
export type StepState = 'wait' | 'run' | 'ok' | 'fail';
export type Progress = Record<Step, StepState> & { chars: number; status: string };

const findDest = (tripId: string, destId: string) =>
  getTrip(tripId)?.destinations.find((d) => d.id === destId);

/** Prepara plan, guía y alojamientos de un destino (en paralelo). */
export async function generateDestination(
  ai: AI,
  tripId: string,
  destId: string,
  onProgress: (p: Progress) => void,
  signal?: AbortSignal,
): Promise<void> {
  const p: Progress = { plan: 'run', guide: 'run', stays: 'wait', chars: 0, status: '' };
  const emit = () => onProgress({ ...p });
  const editDest = (fn: (d: Destination) => void) =>
    mutate(tripId, (t) => {
      const d = t.destinations.find((x) => x.id === destId);
      if (d) fn(d);
    });

  const trip0 = getTrip(tripId);
  const dest0 = findDest(tripId, destId);
  if (!trip0 || !dest0) return;
  const needStays = !dest0.stay;
  p.stays = needStays ? 'run' : 'ok';
  editDest((d) => {
    d.status = 'generating';
    d.error = '';
  });
  emit();

  let planChars = 0;
  let guideChars = 0;
  const tick = () => {
    p.chars = planChars + guideChars;
    emit();
  };

  const planTask = ai
    .json<PlanJson>({
      system: SYSTEM_PLANNER,
      prompt: planPrompt(trip0, dest0),
      schema: PLAN_SCHEMA,
      effort: 'medium',
      signal,
      onProgress: (c) => {
        planChars = c;
        tick();
      },
    })
    .then((plan) => {
      mutate(tripId, (t) => {
        // Si el viaje se llama como lo que escribió el usuario, usamos el nombre bien escrito
        const nn = str(plan.destino?.nombre);
        if (nn && t.destinations.length === 1 && t.name.trim().toLowerCase() === dest0.name.trim().toLowerCase()) t.name = nn;
      });
      editDest((d) => {
        if (plan.destino) {
          d.name = str(plan.destino.nombre) || d.name;
          d.country = str(plan.destino.pais);
          d.lat = coord(plan.destino.lat, 90);
          d.lng = coord(plan.destino.lng, 180);
        }
        const days = Array.isArray(plan.dias) ? plan.dias : [];
        d.days = d.days.map((old, i) => toDay(days[i], i, old));
      });
      p.plan = 'ok';
      emit();
    });

  const guideTask = ai
    .json<GuideJson>({
      system: SYSTEM_PLANNER,
      prompt: guidePrompt(trip0, dest0),
      schema: GUIDE_SCHEMA,
      effort: 'medium',
      signal,
      onProgress: (c) => {
        guideChars = c;
        tick();
      },
    })
    .then((g) => {
      editDest((d) => applyGuide(d, g));
      p.guide = 'ok';
      emit();
    });

  const staysTask = needStays
    ? ai
        .json<StaysJson>({
          system: SYSTEM_PLANNER,
          prompt: staysPrompt(trip0, dest0, ai.web),
          schema: STAYS_SCHEMA,
          web: ai.web,
          effort: 'medium',
          signal,
          onStatus: (s) => {
            p.status = s;
            emit();
          },
        })
        .then((s) => {
          editDest((d) => applyStays(d, s, ai.web));
          p.stays = 'ok';
          emit();
        })
    : Promise.resolve();

  const results = await Promise.allSettled([planTask, guideTask, staysTask]);
  const [rp, rg, rs] = results;
  if (rg.status === 'rejected') p.guide = 'fail';
  if (rs.status === 'rejected') p.stays = 'fail';
  if (rp.status === 'rejected') p.plan = 'fail';
  emit();
  const firstErr = results.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
  editDest((d) => {
    if (rp.status === 'rejected') {
      d.status = 'error';
      d.error = (rp.reason as Error)?.message || 'No se pudo preparar el plan.';
    } else {
      d.status = 'ready';
      d.error = firstErr ? 'Alguna parte no se pudo preparar. Puedes reintentarla desde su pestaña.' : '';
    }
  });
}

export async function regenerateGuide(ai: AI, tripId: string, destId: string) {
  const t = getTrip(tripId);
  const d = findDest(tripId, destId);
  if (!t || !d) return;
  const g = await ai.json<GuideJson>({ system: SYSTEM_PLANNER, prompt: guidePrompt(t, d), schema: GUIDE_SCHEMA });
  mutate(tripId, (tt) => {
    const dd = tt.destinations.find((x) => x.id === destId);
    if (dd) applyGuide(dd, g);
  });
}

export async function regenerateStays(ai: AI, tripId: string, destId: string, onStatus?: (s: string) => void) {
  const t = getTrip(tripId);
  const d = findDest(tripId, destId);
  if (!t || !d) return;
  const s = await ai.json<StaysJson>({
    system: SYSTEM_PLANNER,
    prompt: staysPrompt(t, d, ai.web),
    schema: STAYS_SCHEMA,
    web: ai.web,
    onStatus,
  });
  mutate(tripId, (tt) => {
    const dd = tt.destinations.find((x) => x.id === destId);
    if (dd) applyStays(dd, s, ai.web);
  });
}

export async function regenerateDay(ai: AI, tripId: string, destId: string, index: number, wish: string) {
  const t = getTrip(tripId);
  const d = findDest(tripId, destId);
  if (!t || !d) return;
  const res = await ai.json<DayJson>({ system: SYSTEM_PLANNER, prompt: dayPrompt(t, d, index, wish), schema: DAY_SCHEMA });
  mutate(tripId, (tt) => {
    const dd = tt.destinations.find((x) => x.id === destId);
    if (!dd || !dd.days[index]) return;
    const old = dd.days[index];
    const kept = old.items.filter((it) => it.done); // lo ya hecho se queda
    const fresh = toDay(res, index, old);
    fresh.items = [...kept, ...fresh.items];
    dd.days[index] = fresh;
  });
}

export async function nearbyIdeas(
  ai: AI,
  trip: Trip,
  dest: Destination,
  place: string,
  lat: number | null,
  lng: number | null,
): Promise<Item[]> {
  const exclude = dest.days.flatMap((d) => d.items.map((i) => i.name)).slice(0, 60);
  const r = await ai.json<NearbyJson>({
    system: SYSTEM_PLANNER,
    prompt: nearbyPrompt(trip, dest, place, lat, lng, exclude),
    schema: NEARBY_SCHEMA,
    effort: 'low',
  });
  return (Array.isArray(r.lugares) ? r.lugares : []).map((l) => {
    const it = toItem({ nombre: l.nombre, descripcion: l.descripcion, tipo: l.tipo, lat: l.lat, lng: l.lng });
    it.tip = str(l.a_pie) ? `A ${str(l.a_pie)} andando` : '';
    return it;
  });
}

/** Corrige nombre, país y coordenadas de un destino nuevo (para el mapa). */
export async function identifyDestination(ai: AI, name: string) {
  return ai.json<{ nombre: string; pais: string; lat: number; lng: number }>({
    system: SYSTEM_PLANNER,
    prompt: destInfoPrompt(name),
    schema: DEST_SCHEMA,
    effort: 'low',
  });
}

// ---------- Herramientas del asistente (puede cambiar el plan) ----------

export function chatTools(tripId: string, destId: string, log: (s: string) => void): PageTool[] {
  const withDest = (fn: (d: Destination) => string): string => {
    let out = 'No encontrado';
    mutate(tripId, (t) => {
      const d = t.destinations.find((x) => x.id === destId);
      if (d) out = fn(d);
    });
    return out;
  };
  return [
    {
      name: 'anadir_actividad',
      description:
        'Añade una actividad (visita, comida, paseo…) a un día del plan. Las actividades se ordenan por hora automáticamente.',
      input_schema: {
        type: 'object',
        properties: {
          dia: { type: 'integer', description: 'Número de día (1 = primer día)' },
          nombre: { type: 'string', description: 'Nombre del lugar o actividad' },
          descripcion: { type: 'string', description: '1-2 frases' },
          hora: { type: 'string', description: 'HH:MM aproximada, o vacío' },
          tipo: { type: 'string', enum: [...KINDS] },
          lat: { type: 'number' },
          lng: { type: 'number' },
          precio: { type: 'string' },
          consejo: { type: 'string' },
        },
        required: ['dia', 'nombre', 'tipo'],
      },
      run(input) {
        return withDest((d) => {
          const i = (num(input.dia) ?? 0) - 1;
          const day = d.days[i];
          if (!day) return `Error: el día ${i + 1} no existe (hay ${d.days.length} días).`;
          const it = toItem(input as Partial<ActivityJson>);
          day.items.push(it);
          sortDay(day);
          log(`Añadido «${it.name}» al día ${i + 1}`);
          return `Añadido con id ${it.id}`;
        });
      },
    },
    {
      name: 'quitar_actividad',
      description: 'Quita una actividad del plan usando su id.',
      input_schema: {
        type: 'object',
        properties: { id: { type: 'string', description: 'id de la actividad' } },
        required: ['id'],
      },
      run(input) {
        return withDest((d) => {
          for (const [i, day] of d.days.entries()) {
            const it = day.items.find((x) => x.id === str(input.id));
            if (it) {
              day.items = day.items.filter((x) => x !== it);
              log(`Quitado «${it.name}» del día ${i + 1}`);
              return 'Quitado';
            }
          }
          return 'Error: no existe una actividad con ese id.';
        });
      },
    },
    {
      name: 'mover_actividad',
      description: 'Cambia una actividad de día y/o de hora.',
      input_schema: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          dia: { type: 'integer', description: 'Nuevo número de día (1 = primero)' },
          hora: { type: 'string', description: 'Nueva hora HH:MM (opcional)' },
        },
        required: ['id', 'dia'],
      },
      run(input) {
        return withDest((d) => {
          const target = d.days[(num(input.dia) ?? 0) - 1];
          if (!target) return 'Error: ese día no existe.';
          for (const day of d.days) {
            const it = day.items.find((x) => x.id === str(input.id));
            if (!it) continue;
            day.items = day.items.filter((x) => x !== it);
            const h = str(input.hora);
            if (/^\d{1,2}:\d{2}$/.test(h)) it.time = h.padStart(5, '0');
            target.items.push(it);
            sortDay(target);
            log(`Movido «${it.name}» al día ${num(input.dia)}${it.time ? ` a las ${it.time}` : ''}`);
            return 'Movido';
          }
          return 'Error: no existe una actividad con ese id.';
        });
      },
    },
    {
      name: 'guardar_alojamiento',
      description: 'Guarda dónde se alojan los viajeros en este destino (hotel, apartamento…).',
      input_schema: {
        type: 'object',
        properties: {
          nombre: { type: 'string' },
          direccion: { type: 'string' },
          lat: { type: 'number' },
          lng: { type: 'number' },
        },
        required: ['nombre'],
      },
      run(input) {
        return withDest((d) => {
          d.stay = {
            name: str(input.nombre),
            address: str(input.direccion),
            lat: coord(input.lat, 90),
            lng: coord(input.lng, 180),
          };
          log(`Alojamiento guardado: ${d.stay.name}`);
          return 'Guardado';
        });
      },
    },
  ];
}

export function sortDay(day: Day) {
  // Ordena por hora manteniendo el orden relativo de las que no tienen hora.
  const withIdx = day.items.map((it, i) => ({ it, i }));
  withIdx.sort((a, b) => {
    if (a.it.time && b.it.time) return a.it.time.localeCompare(b.it.time) || a.i - b.i;
    return a.i - b.i;
  });
  day.items = withIdx.map((x) => x.it);
}
