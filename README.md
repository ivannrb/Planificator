# Planificator

**Tu viaje, organizado sin complicaciones.** Una app sencilla —pensada para que la use cualquiera, tenga la edad que tenga— que prepara el plan completo de un viaje y te acompaña mientras viajas.

## Qué hace

- **Solo 3 preguntas**: a dónde vais, qué días y cuántos sois. Lo demás se puede afinar después hablando con el asistente.
- **Plan día a día** con visitas, comidas típicas, horarios aproximados, precios y trucos. Agrupado por zonas para andar poco.
- **Rutas en Google Maps**: un botón abre la ruta completa del día (o solo lo que queda por ver) y cada actividad tiene su «Cómo llegar».
- **Marca lo que vais haciendo** y apunta un diario de cada día. Durante el viaje, el inicio muestra directamente **lo siguiente de hoy**.
- **¿Qué hay cerca?**: monumentos, rincones y sitios para comer alrededor de donde estés.
- **Guía del destino**: curiosidades, qué comer y beber, consejos prácticos, frases útiles y teléfonos de emergencia.
- **Dónde dormir**: mejores zonas, alojamientos recomendados y búsqueda en Booking, Airbnb y Google Maps con tus fechas y personas ya puestas.
- **Asistente experto en turismo** para preguntar cualquier duda (también hablando). Conoce tu plan y puede cambiarlo: añadir, quitar o mover visitas, o guardar tu alojamiento.
- **Varios destinos por viaje** (Roma → Florencia → Venecia…) y **tantos viajes como quieras**.
- Funciona en móvil y ordenador, con modo oscuro.

## Cómo se usa

Planificator se abre desde Claude, como una app más. El asistente funciona con tu propia cuenta de Claude: **no hay que crear claves ni configurar nada**. Los viajes se guardan en tu cuenta y los verás igual en el móvil y en el ordenador.

## Para desarrolladores

```bash
npm install
npm run dev      # servidor local
npm run build    # comprobación de tipos + compilación en dist/
```

- React + TypeScript + Vite. Sin servidor propio: todo funciona en el navegador.
- `src/lib/ai/`: el asistente, que usa la cuenta de Claude de quien abre la app (sin claves).
- `src/lib/prompts.ts`: las instrucciones y esquemas que recibe el asistente.
- `src/lib/store.ts`: almacenamiento (base de datos de Claude, con copia en `localStorage`).
- `src/lib/links.ts`: enlaces a Google Maps, Booking y Airbnb.
- `src/components/Ticket.tsx` y `src/styles.css`: el diseño (billete de viaje, tipografía Barlow).
