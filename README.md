# PizzaMaster

Calculadora de masa de pizza: ingredientes, levadura y horario paso a paso según el estilo, tu horno y la temperatura de casa.

**Úsala aquí:** https://jorgeasen.github.io/PizzaMaster/

## Qué hace

- **Seis estilos:** napolitana, New York, romana en bandeja, Detroit y dos masas de pizzería de reparto: *estilo letras rojas* (gruesa, esponjosa, con leche en polvo, que sube en bandeja redonda) y *estilo parchís* (media, con el borde untado de mantequilla de ajo). Cada uno tiene su fórmula de porcentaje panadero. Las de reparto son imitaciones caseras, no las recetas de ninguna cadena.
- **Ingredientes al gramo** a partir del número de pizzas y el peso de cada bola, o de las medidas del molde en los estilos de bandeja.
- **Levadura calculada** según las horas disponibles y la temperatura, para levadura seca de panadería, seca activa o fresca. Con cantidades diminutas propone el método de dilución.
- **Fermentación automática, a temperatura ambiente o mixta** (ambiente + nevera). La automática elige la nevera cuando hay demasiadas horas para hacerlo todo a ambiente.
- **Prefermentos: poolish y biga.** Ingredientes separados para el prefermento y la masa final. Si el prefermento tiene muchas horas o hace calor, pasa por la nevera.
- **«Dime cuándo empezar»:** eliges la hora de comer y cuántas horas quieres que fermente, y te dice cuándo empezar. También indica la última hora a la que todavía da tiempo.
- **Masa en marcha y «Algo ha cambiado»:** al empezar, la masa se guarda con su levadura. Si se mueve la cena o cambia la temperatura, recalcula el resto del horario: nevera si le sobra tiempo, luz del horno si le falta, o te avisa de cuándo estará lista.
- **Horario inverso** desde la hora de comer: amasado, pliegues, nevera, boleado, salsa, precalentado y horno. Si eliges salsa vodka, el horario la pone 2 h antes del horno para que dé tiempo a cocinarla y enfriarla. Avisa en rojo si tienes que sacar la masa del horno antes de encenderlo.
- **Temperatura del agua** recomendada para que la masa salga de amasar a unos 24 °C.
- **Pizzas clásicas de reparto** con los estilos de reparto: margarita, barbacoa, carbonara cremosa, cuatro quesos, jamón y queso, hawaiana, pepperoni, vegetal y pollo con bacon, con cantidades para el tamaño de tus pizzas y un tomate dulce y especiado de pizzería de reparto.
- **Guía de montaje:** salsas calculadas para tus pizzas (napolitana cruda, New York, salsa vodka, pesto genovés, barbacoa casera, crema carbonara y base blanca BBQ), queso según el horno, orden de los ingredientes y la prueba del dedo.
- **Modo cocina:** pantalla completa con el paso de ahora en grande y lo siguiente, la pantalla siempre encendida, y un temporizador de horno pizza a pizza que avisa con sonido y vibración para sacarla y meter la siguiente (en horno pizzero, además, un toque para girarla).
- **Para compartir:** resumen para WhatsApp, enlace con la receta, calendario `.ics` con alarmas y recetas guardadas.
- Modo claro y oscuro, funciona sin conexión y se puede instalar en el móvil.

## Cómo se calcula la levadura

1. **Tabla** (`calc.js`, `TABLE`): % de levadura seca de panadería por temperatura (17–26 °C) y horas (4–24 h). Sale de mediciones reales en cocinas caseras y se interpola entre casillas.
2. **Fórmula** ajustada por mínimos cuadrados a esas mediciones:

   `ln % = 3,036 − 1,785·ln h − 0,123·(T − 20) − 0,0347·(T − 20)·ln h`

   El último término hace que el calor pese más cuanto más larga es la fermentación. Se usa fuera del rango de la tabla, empalmada con su borde para que no haya saltos.
3. **Nevera:** a 4 °C la masa fermenta a ~15 % de la velocidad que a 20 °C. Las horas de nevera se convierten en horas equivalentes a la temperatura de casa y se suman a las de ambiente.
4. **Tipos:** seca activa ×1,25; fresca ×3.
5. **Prefermentos:** el poolish lleva un 45 % de la levadura de una masa directa de las mismas horas; la biga, un 160 %. En la nevera un prefermento cuenta el doble que una masa (tarda en enfriarse). La masa final lleva levadura extra solo si el prefermento es menos del 50 % de la harina.
6. **Recalcular:** cada tramo de fermentación suma «trabajo» (horas equivalentes a 20 °C, con la velocidad de la fórmula y 0,15 en nevera). Al cambiar algo se compara lo que lleva la masa con lo que le falta y se reparte el tiempo disponible entre nevera y ambiente.

## Publicarla en GitHub Pages

No hay paso de compilación. En el repositorio, *Settings › Pages › Deploy from a branch*, rama `main`, carpeta `/ (root)`.

## Desarrollo

```
index.html             interfaz y estilos
calc.js                motor de cálculo puro (sin DOM), también se carga desde Node
app.js                 formulario, render, avisos, calendario, recetas
sw.js                  modo sin conexión
tests/calc.test.js     tests del motor
```

Tests (Node 18 o superior):

```
node --test tests/calc.test.js
```

Para probarla en local, sirve la carpeta con cualquier servidor estático, por ejemplo `npx serve`. Abriendo `index.html` directamente también funciona, pero sin modo offline.

## Arquitectura y tecnologías

**Lenguajes:** JavaScript (~76 %) y HTML/CSS (~24 %).

| Capa | Tecnología |
|---|---|
| Interfaz | HTML + CSS propio en `index.html` (tema claro/oscuro), fuentes de Google Fonts, iconos [Lucide](https://lucide.dev) 0.460 desde unpkg |
| Lógica | JavaScript vanilla (ES2015+), sin framework ni dependencias de npm |
| Persistencia | `localStorage` del navegador: ajustes, masa en marcha, recetas guardadas, alarmas y tema (claves `pm.*`) |
| Offline / instalación | PWA: `manifest.webmanifest` + service worker `sw.js` |
| Notificaciones | Notification API (avisos de los pasos del horario) y exportación `.ics` |
| Tests | `node:test` de Node 18+ sobre el motor de cálculo |
| Despliegue | GitHub Pages, sin paso de compilación |

### Cómo encaja

```
┌──────────────── navegador ────────────────┐
│ index.html  ── interfaz y estilos          │
│     │                                      │
│ app.js  ── formulario, render, avisos,     │
│     │      horario, calendario, recetas    │
│     │      ↕ localStorage (pm.*)           │
│     ▼                                      │
│ calc.js (window.PM)  ── motor puro         │
│                                            │
│ sw.js  ── caché: red primero para lo       │
│           propio, caché primero para CDN   │
└────────────────────────────────────────────┘
        calc.js también se carga en Node (module.exports) → tests/calc.test.js
```

La aplicación separa el **cálculo** de la **interfaz**. `calc.js` es un módulo sin DOM que expone `PM` en el navegador y `module.exports` en Node: recibe los parámetros (estilo, horas, temperatura, prefermento…) y devuelve ingredientes, levadura y horario. `app.js` lee el formulario, llama al motor, pinta el resultado y guarda el estado. El enlace para compartir lleva la receta en el `#hash` de la URL, así que no hace falta servidor.
