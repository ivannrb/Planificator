// Modelo de datos de Planificator.
// Un Viaje (Trip) tiene uno o varios Destinos; cada destino tiene su guía,
// su alojamiento y sus días con actividades.

export type Pace = 'tranquilo' | 'normal' | 'intenso';
export type Budget = 'ajustado' | 'medio' | 'alto';
export type Transport = 'pie' | 'publico' | 'coche';

export type ItemKind =
  | 'monumento'
  | 'museo'
  | 'comida'
  | 'paseo'
  | 'mirador'
  | 'compras'
  | 'mercado'
  | 'naturaleza'
  | 'espectaculo'
  | 'transporte'
  | 'descanso'
  | 'otro';

export interface Item {
  id: string;
  time: string; // "10:00" o ""
  name: string;
  desc: string;
  kind: ItemKind;
  lat: number | null;
  lng: number | null;
  mins: number | null; // duración aproximada
  price: string; // "Gratis", "15 €"...
  tip: string;
  done: boolean;
  doneAt: number | null;
  note: string;
}

export interface Day {
  id: string;
  title: string;
  items: Item[];
  note: string; // diario del día
}

export interface GuideFood {
  name: string;
  desc: string;
  kind: string; // plato, bebida, dulce
  tip: string;
}

export interface Guide {
  summary: string;
  weather: string;
  curiosities: { title: string; text: string }[];
  foods: GuideFood[];
  tips: { topic: string; text: string }[];
  phrases: { es: string; local: string; say: string }[];
  emergency: string;
}

export interface StayZone {
  name: string;
  why: string;
  price: string;
  goodFor: string;
}

export interface StayPlace {
  name: string;
  zone: string;
  kind: string;
  price: string;
  why: string;
  url: string;
}

export interface Stay {
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
}

export interface Destination {
  id: string;
  name: string; // "Roma"
  country: string;
  lat: number | null;
  lng: number | null;
  start: string; // "YYYY-MM-DD" o "" si no hay fechas
  days: Day[];
  stay: Stay | null;
  stayIdeas: { zones: StayZone[]; places: StayPlace[]; web: boolean } | null;
  guide: Guide | null;
  status: 'draft' | 'generating' | 'ready' | 'error';
  error: string;
}

export interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  ts: number;
  actions?: string[]; // cambios que hizo el asistente en el plan
  undone?: boolean; // el viajero deshizo esos cambios
  sources?: { title: string; url: string }[]; // webs consultadas
}

/** Foto del álbum. La imagen vive en los archivos de Claude (`/_blob/<id>`); aquí solo los datos. */
export interface Photo {
  id: string; // id del archivo en Claude
  destId: string;
  taken: string; // "YYYY-MM-DD HH:MM", hora local del sitio (de la foto o del archivo)
  lat: number | null; // ubicación de la foto, si la trae
  lng: number | null;
  dayIdx: number | null;
  itemId: string | null; // parada a la que pertenece (por GPS o por la hora)
  w: number;
  h: number;
}

export interface Trip {
  id: string;
  v: 1;
  createdAt: number;
  updatedAt: number;
  name: string;
  adults: number;
  kids: number;
  pace: Pace;
  budget: Budget;
  transport: Transport;
  interests: string[];
  notes: string;
  destinations: Destination[];
  chat: ChatMsg[];
  photos?: Photo[];
}

export interface TripDraft {
  destination: string;
  start: string;
  end: string;
  daysCount: number;
  adults: number;
  kids: number;
  pace: Pace;
  budget: Budget;
  transport: Transport;
  interests: string[];
  hasStay: boolean;
  stayName: string;
  notes: string;
}
