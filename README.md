# Planificator

**Tu viaje, organizado sin complicaciones.** Una app sencilla —pensada para que la use cualquiera, tenga la edad que tenga— que prepara el plan completo de un viaje y te acompaña mientras viajas.

## Qué hace

- **Cuestionario corto** (una pregunta por pantalla): destino, fechas, cuántos sois, ritmo, cómo os moveréis, qué os gusta, presupuesto y alojamiento.
- **Plan día a día** con visitas, comidas típicas, horarios aproximados, precios y trucos. Agrupado por zonas para andar poco.
- **Rutas en Google Maps**: un botón abre la ruta completa del día (o solo lo que queda por ver) y cada actividad tiene su «Cómo llegar».
- **Marca lo que vais haciendo** y apunta un diario de cada día. Durante el viaje, el inicio muestra directamente **lo siguiente de hoy**.
- **¿Qué hay cerca?**: monumentos, rincones y sitios para comer alrededor de donde estés.
- **Guía del destino**: curiosidades, qué comer y beber, consejos prácticos, frases útiles y teléfonos de emergencia.
- **Dónde dormir**: mejores zonas, alojamientos recomendados y búsqueda en Booking, Airbnb y Google Maps con tus fechas y personas ya puestas.
- **Asistente experto en turismo** para preguntar cualquier duda (también hablando). Conoce tu plan y puede cambiarlo: añadir, quitar o mover visitas, o guardar tu alojamiento.
- **Varios destinos por viaje** (Roma → Florencia → Venecia…) y **tantos viajes como quieras**.
- Funciona en móvil y ordenador, con modo oscuro, y se puede **instalar como app** en la pantalla de inicio.

## Dos formas de usarla

| | Dentro de Claude | En la web (GitHub Pages) |
|---|---|---|
| Asistente | Sin configurar nada | Con tu clave de la API de Claude |
| Dónde se guardan los viajes | En tu cuenta de Claude (sincronizado entre dispositivos) | En el propio móvil u ordenador (con copia de seguridad) |
| Mapa | Croquis del recorrido + Google Maps | Mapa real (OpenStreetMap) + Google Maps |
| Búsqueda en internet del asistente | No | Sí (alojamientos y datos actualizados) |
| Fotos del destino y lugares cercanos de la Wikipedia | No | Sí |

### Activar el asistente en la web

1. Entra en [console.anthropic.com](https://console.anthropic.com/settings/keys) y crea una cuenta.
2. Añade algo de saldo (preparar un viaje cuesta unos céntimos).
3. Crea una clave («Create key») y pégala en **Ajustes** dentro de la app.

La clave se guarda solo en ese dispositivo y únicamente se envía a `api.anthropic.com`.

## Publicarla en GitHub Pages

1. Sube este repositorio a GitHub.
2. En el repositorio: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Cada vez que se suba algo a `main`, se publica sola en `https://TU-USUARIO.github.io/planificator/`.

## Para desarrolladores

```bash
npm install
npm run dev      # servidor local
npm run build    # comprobación de tipos + compilación en dist/
```

- React + TypeScript + Vite. Sin servidor propio: todo funciona en el navegador.
- `src/lib/ai/`: el asistente. `claude.ts` usa la capacidad de Claude dentro de un artefacto; `api.ts` usa el SDK oficial `@anthropic-ai/sdk` con el modelo `claude-opus-5-5`, respuestas en streaming, salida estructurada (JSON Schema) para los planes, búsqueda web y herramientas para que el asistente modifique el plan.
- `src/lib/prompts.ts`: las instrucciones y esquemas que recibe el asistente.
- `src/lib/store.ts`: almacenamiento (base de datos de Claude o `localStorage`).
- `src/lib/links.ts`: enlaces a Google Maps, Booking y Airbnb.
