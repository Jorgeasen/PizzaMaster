# Handoff: PizzaMaster

Estado a 7 de diciembre de 2026. Para quien retome el proyecto (persona o agente).

- **Web:** https://jorgeasen.github.io/PizzaMaster/
- **Repo:** https://github.com/Jorgeasen/PizzaMaster (rama `main`, GitHub Pages desde la raíz)
- **Idea original:** `especificacion_app_pizza_github.md`
- **Qué hace y cómo calcula:** `README.md` (lista de funciones, método de la levadura y arquitectura)

## Estado

Funcionalmente completa y publicada. 45 tests del motor en verde. Probada en Chrome de escritorio (headless) en tema claro y a 504 px de ancho. **No probada en un móvil real ni con masas reales siguiendo la app.**

Hecho, en orden (ver `git log`):

1. Calculadora base: 4 estilos, levadura por tabla + fórmula ajustada, fermentación ambiente/mixta, horario inverso, guía, recetas, `.ics`, modo oscuro, offline.
2. Prefermentos (poolish, biga), modo «dime cuándo empezar», masa en marcha con «Algo ha cambiado» (recálculo).
3. Salsas elegibles en el formulario: tomate, vodka, pesto, barbacoa, carbonara. Cada una con ficha en la guía y su paso en el horario.
4. Dos estilos de reparto («letras rojas» y «parchís»), tomate de reparto y 9 pizzas clásicas (solo con esos estilos).
5. Corrección: con un horario imposible ya no se muestra la levadura de relleno (0,5 %), sale «—».
6. Modo cocina: paso actual en grande, Wake Lock, temporizador de horno pizza a pizza.

## Decisiones que hay que respetar

- **Pública y sin marcas.** La app se comparte con otra gente: valores por defecto genéricos, sin nombres de marcas comerciales en textos visibles. Los estilos de cadenas de reparto se llaman a propósito **«Estilo letras rojas»** y **«Estilo parchís»** (decisión del dueño), y se presentan como imitaciones caseras, no como las recetas de nadie.
- **Seguridad alimentaria explícita.** La carbonara se cuaja al baño maría a ~65 °C y avisa para niños, embarazadas y mayores. Mantener ese tipo de avisos en recetas con huevo crudo o similares.
- **Sin paso de compilación.** HTML/CSS/JS planos, sin npm. CSS propio (no Tailwind). Lucide 0.460.0 y Google Fonts por CDN.
- **Identidad visual:** azulejo de mayólica. Cobalto `#2340A8`, azafrán `#E8A317`, tomate para alertas. Bricolage Grotesque + Atkinson Hyperlegible.
- **Textos en español de España**, tono directo, frases cortas. Los nombres de botones dicen lo que hacen.

## Mapa del código

| Archivo | Qué hay |
|---|---|
| `calc.js` | Motor puro, sin DOM (`window.PM` / `module.exports`). Estilos, levadura, `calculate`, horario (`buildSchedule`, `tailSteps`, `ballStep`), prefermentos, `replan`, `toppings` (salsas) y `classics` (pizzas de reparto). |
| `app.js` | Estado del formulario, render, avisos, calendario, recetas, masa en marcha, diálogo de cambio y modo cocina (bloque «Modo cocina», objeto `K`). |
| `index.html` | Marcado y todo el CSS. |
| `sw.js` | Service worker: red primero para lo propio, caché primero para CDN. |
| `tests/calc.test.js` | Tests del motor (`node --test tests/calc.test.js`). |

`localStorage`: `pm.settings.v1` (formulario), `pm.recipes.v1`, `pm.alarms.v2` (claves `plan:<paso>` / `active:<paso>`), `pm.active.v1` (masa en marcha, con su `res` congelado), `pm.theme`. Si cambias la forma de lo que se guarda, sube la versión de la clave o migra (hay un ejemplo de migración v1 → v2 de alarmas en `init`).

El enlace para compartir lleva la receta en el `#hash` (`SHARE_MAP` en `app.js`). Un campo nuevo del formulario que deba compartirse se añade ahí, en `DEFAULTS` y se valida en `applyHash`.

### Cómo añadir cosas habituales

- **Una salsa:** id en `sauceId` (en `calculate`), ficha en `toppings()`, rama en `tailSteps` si su paso no es el genérico de 75 min, botón en el grupo `sauce` de `index.html`, y el id en la validación de `applyHash`.
- **Un estilo:** entrada en `STYLES` (y `BAKE.home`/`BAKE.high`), duración en `recommendedHours`, casos especiales en `ballStep`/`tailSteps` si hace falta. Propiedades opcionales: `ballChips`, `homeOnly` (sin horno pizzero), `chain` (activa tomate de reparto y pizzas clásicas), `milk`, `oilName`.
- **Una pizza clásica:** objeto en `classics()`; cantidades en gramos para 30 cm, se escalan solas con `g()`.

## Rutina de publicación

1. `node --test tests/calc.test.js`
2. Subir `CACHE` en `sw.js` (`pizzamaster-vN`, ahora v11) en cada publicación con cambios en archivos propios.
3. `git fetch` antes de `push`: el dueño también sube commits desde GitHub (p. ej. al README). Rebase si hace falta.
4. Commit en español, push a `main`. Pages tarda ~40 s; comprobar con `curl` que el archivo publicado lleva el cambio.

Aviso: el working copy es Windows y git avisa de LF → CRLF. Es inofensivo.

## Cómo se ha probado la interfaz

Chrome headless sobre `file://` (no se pudo dejar un servidor local en segundo plano):

```
chrome --headless=new --allow-file-access-from-files --virtual-time-budget=6000 --dump-dom "file:///D:/source/repos/PizzaMaster/index.html#s=letras&n=3"
chrome --headless=new --allow-file-access-from-files --hide-scrollbars --window-size=504,1600 --screenshot=out.png "file:///…/index.html"
```

- El ancho mínimo real de la ventana headless es 504 px.
- Para interactuar (rellenar horas, pulsar botones, leer resultados) se usa una página de prueba con la app en un `<iframe>` y un script que accede a `contentDocument`.
- `--virtual-time-budget` adelanta también `Date.now()`, útil para probar el temporizador del horno.
- Las horas de inicio y comida no se guardan entre recargas (se recalculan con `defaultTimes()`); para probar un horario concreto hay que escribir en `#start` / `#eat` y disparar `input`.

## Lo que es estimación (calibrar con masas reales)

- Levadura de los prefermentos: poolish ×0,45 y biga ×1,6 respecto a una masa directa de las mismas horas; ×2 en nevera. Con biga en nevera sale algo alta.
- Masas de reparto: porcentajes de azúcar, aceite y leche en polvo (letras rojas 3,5 / 5 / 3 %; parchís 3 / 4 / 0 %).
- Recálculo de «Algo ha cambiado»: usa la misma velocidad que la fórmula (`exp(0,1232·(T−20))`, nevera 0,15). Coherente, no medido.
- Proporciones de las salsas y de las pizzas clásicas: recetas habituales, no probadas.
- Los datos de la especificación a 19,5 °C y 23 °C son algo contradictorios entre sí; la tabla los suaviza.

## Pendiente y siguientes pasos

**Primero:** probar en un móvil (Android y iPhone): avisos y sonido, Wake Lock del modo cocina, importar el `.ics`, instalación y modo sin conexión en https. En iPhone no hay vibración.

Ideas propuestas y no hechas, en el orden recomendado:

1. **Calibración personal:** al terminar una masa, preguntar cómo salió (le faltó / bien / se pasó) y aplicar un factor de corrección a la levadura. Es lo que más mejora el resto.
2. Pizzas clásicas para todos los estilos (marinara, diavola, capricciosa; pizza blanca NY; red top de Detroit; patata y romero en bandeja…).
3. Lista de la compra conjunta (masa + salsa + queso + pizzas elegidas), para WhatsApp.
4. Mezcla de harinas para llegar a una fuerza (W) y opción integral.
5. Masa congelada: cómo congelar las bolas y horario de descongelación.
6. Versión en inglés.

## Limitaciones conocidas

- Los avisos y el temporizador solo suenan con la página abierta; para no fallar, el calendario `.ics`.
- Con la pestaña en segundo plano los navegadores retrasan los temporizadores; el modo cocina mantiene la pantalla encendida precisamente para evitarlo.
- Una masa en marcha guarda su resultado congelado: si cambia el motor, las masas ya empezadas siguen con los números con los que se empezaron.
