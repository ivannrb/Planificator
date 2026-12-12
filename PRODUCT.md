# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
La persona que creó la app y su familia (pareja, hijos, padres), en escapadas de unos días a una ciudad (Roma, Lisboa, París…). Sobre todo la usan **durante el viaje**, con el móvil en la mano y por la calle: ver qué toca ahora, cómo llegar, marcar lo hecho y preguntar dudas. Antes del viaje la preparan en pocos minutos. Tiene que poder usarla cualquiera de la familia, incluidas personas de 50 años o más, sin explicaciones.

## Product Purpose
Organizar un viaje lo mejor posible con el menor esfuerzo: de 3 preguntas (a dónde, qué días, cuántos sois) sale un plan día a día con rutas en Google Maps, una guía del destino (curiosidades, comida típica, consejos, frases, emergencias) e ideas de alojamiento. Durante el viaje se va marcando lo hecho y un asistente experto en turismo resuelve dudas y cambia el plan. Sirve para viajes futuros (varios viajes) y para viajes con varios destinos encadenados. Éxito: abrir la app en la calle y saber en un segundo qué toca y cómo llegar.

## Positioning
Un plan personal que se adapta mientras viajas: el asistente conoce el plan concreto de la familia y puede añadir, quitar o mover visitas, y todo se abre en Google Maps con un toque. No es una guía genérica ni un buscador.

## Operating Context
Se abre desde Claude (claude.ai, app del móvil o de escritorio) como un artefacto. El asistente usa la cuenta de Claude de quien la abre: sin claves ni configuración. Los viajes se guardan en la cuenta de Claude y se sincronizan entre móvil y ordenador. Uso típico: de pie en la calle, a pleno sol o de noche, con una mano, a veces con prisa; reservas en Booking/Airbnb y navegación en Google Maps fuera de la app.

## Capabilities and Constraints
- Cuestionario de solo 3 preguntas; lo demás (ritmo, presupuesto, intereses) se cambia después o pidiéndoselo al asistente.
- Pestañas: Plan, Guía, Dormir, Preguntar. Pocas opciones y pocos apartados: es un requisito del usuario.
- Dentro de Claude no se pueden cargar imágenes, mapas ni datos de otras webs: el mapa es un croquis dibujado y las rutas se abren en Google Maps.
- Sin claves de API ni tokens: si algo necesitara que el usuario metiera claves, se quita.
- Dictado por voz para el chat; sin cámara ni ubicación.
- Idioma: español de España.

## Brand Commitments
Nombre: Planificator. Tono cercano y claro, tuteando, sin tecnicismos.

## Evidence on Hand
No hay testimonios, cifras ni fotos propias. No inventarlos.

## Product Principles
1. Lo de ahora primero: durante el viaje, lo siguiente que toca y «Cómo llegar» a un toque.
2. Mínimo esfuerzo: pocas preguntas, pocas opciones, valores por defecto sensatos.
3. Legible para todos: letra grande, botones grandes, textos sin jerga.
4. El plan es de la familia y cambia con ellos: marcar, apuntar y pedir cambios es fácil.

## Accessibility & Inclusion
Usuarios de 50 años o más: texto base de 18 px o más, objetivos táctiles de 44 px o más, contraste alto (uso al sol), modo oscuro, sin depender del color para entender el estado, respeto a «reducir movimiento».
