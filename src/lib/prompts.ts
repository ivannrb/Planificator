// Instrucciones para Claude y esquemas de las respuestas.

import type { Destination, Trip } from '../types';
import { addDays, dayDate, longDate, people, todayStr } from './util';

export const KINDS = [
  'monumento',
  'museo',
  'comida',
  'paseo',
  'mirador',
  'compras',
  'mercado',
  'naturaleza',
  'espectaculo',
  'transporte',
  'descanso',
  'otro',
] as const;

// ---------- Esquemas (JSON Schema) ----------

const S = { type: 'string' } as const;
const N = { type: 'number' } as const;
const I = { type: 'integer' } as const;
const obj = (props: Record<string, unknown>) => ({
  type: 'object',
  additionalProperties: false,
  required: Object.keys(props),
  properties: props,
});
const arr = (items: unknown) => ({ type: 'array', items });

const ACTIVITY = obj({
  hora: S,
  nombre: S,
  descripcion: S,
  tipo: { type: 'string', enum: [...KINDS] },
  lat: N,
  lng: N,
  duracion_min: I,
  precio: S,
  consejo: S,
});

export const PLAN_SCHEMA = obj({
  destino: obj({ nombre: S, pais: S, lat: N, lng: N }),
  dias: arr(obj({ titulo: S, actividades: arr(ACTIVITY) })),
});

export const DAY_SCHEMA = obj({ titulo: S, actividades: arr(ACTIVITY) });

export const GUIDE_SCHEMA = obj({
  resumen: S,
  clima: S,
  curiosidades: arr(obj({ titulo: S, texto: S })),
  comidas: arr(obj({ nombre: S, descripcion: S, tipo: S, consejo: S })),
  consejos: arr(obj({ tema: S, texto: S })),
  frases: arr(obj({ es: S, local: S, pronunciacion: S })),
  emergencias: S,
});

export const STAYS_SCHEMA = obj({
  zonas: arr(obj({ nombre: S, por_que: S, precio: S, ideal_para: S })),
  alojamientos: arr(obj({ nombre: S, zona: S, tipo: S, precio: S, por_que: S, url: S })),
});

export const NEARBY_SCHEMA = obj({
  lugares: arr(obj({ nombre: S, descripcion: S, tipo: { type: 'string', enum: [...KINDS] }, lat: N, lng: N, a_pie: S })),
});

export type PlanJson = {
  destino: { nombre: string; pais: string; lat: number; lng: number };
  dias: DayJson[];
};
export type DayJson = { titulo: string; actividades: ActivityJson[] };
export type ActivityJson = {
  hora: string;
  nombre: string;
  descripcion: string;
  tipo: string;
  lat: number;
  lng: number;
  duracion_min: number;
  precio: string;
  consejo: string;
};
export type GuideJson = {
  resumen: string;
  clima: string;
  curiosidades: { titulo: string; texto: string }[];
  comidas: { nombre: string; descripcion: string; tipo: string; consejo: string }[];
  consejos: { tema: string; texto: string }[];
  frases: { es: string; local: string; pronunciacion: string }[];
  emergencias: string;
};
export type StaysJson = {
  zonas: { nombre: string; por_que: string; precio: string; ideal_para: string }[];
  alojamientos: { nombre: string; zona: string; tipo: string; precio: string; por_que: string; url: string }[];
};
export type NearbyJson = {
  lugares: { nombre: string; descripcion: string; tipo: string; lat: number; lng: number; a_pie: string }[];
};

// ---------- Contexto del viaje ----------

const PACE: Record<Trip['pace'], string> = {
  tranquilo: 'tranquilo (pocas visitas al día, sin madrugar, con descansos y tiempo para sentarse)',
  normal: 'normal (lo importante sin agobios)',
  intenso: 'intenso (aprovechar al máximo, no les importa caminar mucho)',
};
const BUDGET: Record<Trip['budget'], string> = {
  ajustado: 'ajustado (priorizar lo gratuito y sitios económicos)',
  medio: 'medio',
  alto: 'alto (pueden darse caprichos)',
};
const TRANSPORT: Record<Trip['transport'], string> = {
  pie: 'a pie y en transporte público',
  publico: 'sobre todo en transporte público',
  coche: 'en coche (tienen coche propio o de alquiler)',
};

export function tripBrief(trip: Trip, dest: Destination): string {
  const n = dest.days.length;
  const fechas = dest.start
    ? `del ${longDate(dest.start)} al ${longDate(addDays(dest.start, n - 1))} de ${dest.start.slice(0, 4)} (${n} días)`
    : `${n} días, sin fechas concretas todavía`;
  const lines = [
    `- Destino: ${dest.name}${dest.country ? ` (${dest.country})` : ''}`,
    `- Fechas: ${fechas}`,
    `- Viajeros: ${people(trip.adults, trip.kids)}`,
    `- Ritmo: ${PACE[trip.pace]}`,
    `- Presupuesto: ${BUDGET[trip.budget]}`,
    `- Se moverán ${TRANSPORT[trip.transport]}`,
    `- Les interesa: ${trip.interests.length ? trip.interests.join(', ') : 'un poco de todo'}`,
    `- Alojamiento: ${dest.stay ? `${dest.stay.name}${dest.stay.address ? `, ${dest.stay.address}` : ''}` : 'todavía no lo tienen'}`,
  ];
  if (trip.notes.trim()) lines.push(`- Cómo se imaginan el viaje, en sus palabras (tenlo muy en cuenta): ${trip.notes.trim()}`);
  const others = trip.destinations.filter((d) => d.id !== dest.id).map((d) => d.name);
  if (others.length) lines.push(`- Este destino forma parte de un viaje que también incluye: ${others.join(', ')}`);
  lines.push(`- Hoy es ${longDate(todayStr())} de ${todayStr().slice(0, 4)}`);
  return lines.join('\n');
}

export const SYSTEM_PLANNER =
  'Eres Planificator, un experto en turismo y planificación de viajes que conoce el mundo como un guía local. ' +
  'Escribes en español de España, con frases claras, cálidas y sin tecnicismos: quien lo lea puede tener 50 o 70 años. ' +
  'Solo recomiendas lugares reales; si no estás seguro de que un negocio concreto siga abierto, recomienda la zona o el tipo de sitio en lugar de inventar un nombre. ' +
  'Las coordenadas deben ser precisas (5 decimales).';

export function planPrompt(trip: Trip, dest: Destination): string {
  const per = { tranquilo: '3 o 4', normal: '4 a 6', intenso: '6 a 8' }[trip.pace];
  return `Crea el plan día a día para este viaje.

${tripBrief(trip, dest)}

Reglas:
- Exactamente ${dest.days.length} días, en orden. El primero es el de llegada y el último el de salida: hazlos más ligeros.
- Cada día: ${per} visitas o experiencias, más una comida y una cena (tipo "comida") en sitios o zonas típicas.
- Agrupa cada día por zonas cercanas para caminar poco y ordena las actividades en el orden real en que se harán.
- Ten en cuenta horarios habituales, días de cierre, festivos o eventos de esas fechas y la luz del día. Si hace falta reservar entrada con antelación, dilo en "consejo".
- "descripcion": 1 o 2 frases que expliquen qué es y por qué merece la pena.
- "consejo": un truco útil y concreto (mejor hora, entrada, qué pedir, dónde hacerse la foto…), o "" si no hay.
- "precio": aproximado por persona ("Gratis", "≈ 18 €"); si la moneda local no es el euro, indica ambas.
- "hora": aproximada en formato HH:MM. "duracion_min": minutos aproximados.
- "titulo" de cada día: corto y evocador (por ejemplo "Roma antigua y Trastevere").
- En "destino" pon el nombre de la ciudad o zona, el país y sus coordenadas centrales.`;
}

export function dayPrompt(trip: Trip, dest: Destination, index: number, wish: string): string {
  const others = dest.days
    .filter((_, i) => i !== index)
    .flatMap((d) => d.items.map((it) => it.name))
    .join('; ');
  const date = dayDate(dest, index);
  return `Rehaz el plan del día ${index + 1}${date ? ` (${longDate(date)})` : ''} de este viaje.

${tripBrief(trip, dest)}

Lo que piden para este día: ${wish || 'una alternativa diferente y equilibrada'}.
No repitas lo que ya está en otros días: ${others || 'nada'}.
Incluye comida y cena en sitios o zonas típicas. Mismas reglas de formato: actividades en orden, coordenadas precisas, hora HH:MM, precio aproximado, consejo útil.`;
}

export function guidePrompt(trip: Trip, dest: Destination): string {
  return `Prepara una mini-guía práctica del destino para estos viajeros, adaptada a sus fechas.

${tripBrief(trip, dest)}

Incluye:
- "resumen": 2 o 3 frases que transmitan la esencia del lugar.
- "clima": qué tiempo suele hacer en esas fechas y qué ropa llevar (si no hay fechas, por temporadas).
- "curiosidades": 7 curiosidades sorprendentes y verdaderas (historia, costumbres, anécdotas), cada una en 2-3 frases.
- "comidas": 9 platos, dulces o bebidas típicos; "tipo" es "Plato", "Dulce" o "Bebida"; "consejo" dice dónde o cómo tomarlo.
- "consejos": 8 consejos prácticos con su "tema": cómo llegar desde el aeropuerto o estación, moverse por la ciudad, dinero y propinas, horarios de comidas y tiendas, seguridad y timos típicos, enchufes, agua, y uno adaptado a estos viajeros.
- "frases": 8 frases útiles en el idioma local con pronunciación aproximada para un hispanohablante. Si allí se habla español, deja la lista vacía.
- "emergencias": teléfonos de emergencia y, si es en el extranjero, dónde está el consulado o embajada de España.`;
}

export function staysPrompt(trip: Trip, dest: Destination, web: boolean): string {
  return `Ayuda a estos viajeros a decidir dónde alojarse.

${tripBrief(trip, dest)}

Incluye:
- "zonas": las 3 o 4 mejores zonas o barrios para alojarse según su perfil, con "por_que" (1-2 frases), "precio" orientativo por noche para ${people(trip.adults, trip.kids)} e "ideal_para".
- "alojamientos": 5 alojamientos concretos y bien valorados en esas zonas, acordes al presupuesto, con "tipo" (hotel, apartamento, hostal…), "precio" orientativo por noche, "por_que" (1 frase) y "url" de su web oficial o de su ficha.
${web ? 'Busca en internet para que los alojamientos y precios sean reales y actuales.' : 'Elige solo alojamientos muy conocidos y consolidados. Si no conoces la web con seguridad, deja "url" vacío.'}`;
}

export function nearbyPrompt(trip: Trip, dest: Destination, place: string, lat: number | null, lng: number | null, exclude: string[]): string {
  return `Estos viajeros están en "${place}"${lat != null ? ` (${lat.toFixed(5)}, ${lng?.toFixed(5)})` : ''}, en ${dest.name}.

${tripBrief(trip, dest)}

Sugiere 8 sitios interesantes a poca distancia a pie (máximo 15-20 minutos): monumentos, rincones con encanto, miradores, iglesias, mercados y sitios típicos para comer o tomar algo. Mezcla lo imprescindible con algún secreto local.
- "descripcion": 1-2 frases de por qué merece la pena.
- "a_pie": tiempo aproximado andando, por ejemplo "5 min".
${exclude.length ? `- No incluyas lo que ya tienen en el plan: ${exclude.join('; ')}.` : ''}`;
}

export function destInfoPrompt(name: string): string {
  return `Identifica este destino turístico: "${name}". Devuelve su nombre correcto en español, el país y las coordenadas centrales.`;
}

export const DEST_SCHEMA = obj({ nombre: S, pais: S, lat: N, lng: N });

// ---------- Asistente (chat) ----------

export function chatSystem(web: boolean): string {
  return `Eres Planificator, un guía turístico experto y planificador de viajes: cercano, paciente y práctico. Acompañas a unos viajeros durante la preparación y durante el propio viaje.

Cómo respondes:
- En español de España, claro y sin tecnicismos: quien te lee puede tener 50 o 70 años y no ser experto en tecnología.
- Breve y útil: normalmente menos de 150 palabras. Usa listas cortas con guiones cuando ayude y **negrita** solo para lo importante. Sin tablas ni títulos.
- Ve al grano y da recomendaciones concretas (nombres de sitios, horarios, precios aproximados, cómo llegar).
- Conoces el plan del viaje, que te llega en cada mensaje. Úsalo para responder ("mañana tenéis…").
- Si te piden cambiar el plan (añadir, quitar o mover algo, o indicar dónde se alojan), usa las herramientas y luego confirma en una frase qué has cambiado. No cambies nada que no te hayan pedido. Nunca muestres los identificadores internos (id) de las actividades.
- ${web ? 'Si algo puede haber cambiado (horarios, precios, si está abierto, eventos, tiempo), búscalo en internet antes de responder.' : 'Si algo puede haber cambiado (horarios, precios, si está abierto), dilo y recomienda comprobarlo en la web oficial.'}
- Para ir a un sitio, recuerda que cada actividad del plan tiene un botón «Cómo llegar» que abre Google Maps.
- Nunca inventes datos. Si no lo sabes, dilo.`;
}

export function chatContext(trip: Trip, dest: Destination): string {
  const plan = dest.days
    .map((d, i) => {
      const date = dayDate(dest, i);
      const items = d.items
        .map((it) => `   · [id ${it.id}] ${it.time ? it.time + ' ' : ''}${it.name}${it.done ? ' (YA HECHO)' : ''}`)
        .join('\n');
      return `Día ${i + 1}${date ? ` (${longDate(date)})` : ''}: ${d.title}\n${items || '   (vacío)'}`;
    })
    .join('\n');
  const others = trip.destinations.length > 1
    ? `\nOtros destinos del viaje: ${trip.destinations.filter((d) => d.id !== dest.id).map((d) => d.name).join(', ')}`
    : '';
  return `[Datos actuales del viaje — destino que están viendo: ${dest.name}]
${tripBrief(trip, dest)}${others}

Plan actual:
${plan}`;
}
