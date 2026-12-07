# Especificación Técnica: Calculadora Inteligente de Masa de Pizza (PizzaMaster Web App)

## 1. Objetivo y Arquitectura de Despliegue (GitHub Pages)
Desarrollar una aplicación web interactiva, rápida y *mobile-first* diseñada para ser alojada directamente en **GitHub Pages** como una página estática sin servidor (*Static Web App*).

* **Restricción de Despliegue:** Todo el proyecto debe funcionar como un **único archivo `index.html`** (con CSS y JavaScript embebidos) o una estructura plana sin pasos de compilación (*no build step* como Webpack o Vite) para poder subirlo directamente a la raíz de un repositorio de GitHub y activarlo en *Settings > Pages* al instante.
* **Librerías permitidas (vía CDN):** Tailwind CSS (vía CDN para el diseño responsive) e iconos Lucide o FontAwesome (vía CDN).
* **Almacenamiento local:** Usar `localStorage` para recordar los últimos ajustes del usuario (horno habitual, amasadora, sémola disponible) y permitir guardar recetas o temporizadores activos.

---

## 2. Parámetros de Entrada (Inputs de la Interfaz)
La interfaz debe presentar un formulario limpio dividido en bloques lógicos:

1. **Estilo de Pizza:**
   * `Napolitana` (Clásica, bordes inflados/cornicione, cocción ultrarrápida).
   * `New York Style` (Fina, crujiente por fuera, flexible por dentro, con aceite y azúcar).
   * `Romana (In Pala / Teglia)` (Alta hidratación, muy aireada, crujiente).
   * `Detroit Style` (Molde rectangular hondo, esponjosa tipo focaccia, bordes de queso caramelizado).
2. **Formato y Cantidad:**
   * Número de pizzas (`1` a `6`).
   * Tamaño / Peso por bola (con sugerencias automáticas según estilo y horno, editable por el usuario: ej. `210g` individual Ariete, `420g-450g` mediana/familiar horno casa).
3. **Hidratación (%):**
   * Slider ajustable (rango `55%` a `80%`), que se autorrellena con el valor recomendado al cambiar el estilo de pizza, pero permite ajuste manual.
4. **Equipamiento:**
   * **Horno:** `Horno Convencional de Casa (250°C - 275°C)` vs. `Horno Pizzero Alta Temperatura (tipo Ariete / Ooni, ~400°C)`.
   * **Amasado:** `Amasadora Eléctrica` vs. `A Mano`.
   * **Extras disponibles (Checkboxes):** `Sémola Rimacinata (ej. Caputo)` para estirado, `Luz del horno` como cámara de fermentación.
5. **Control de Tiempo y Temperatura:**
   * **Temperatura ambiente actual (°C):** Input numérico o slider (`15°C` a `32°C`).
   * **Hora de inicio del amasado:** Selector de hora (botón rápido "Ahora").
   * **Hora objetivo de consumo (Cena/Comida):** Selector de hora.
   * **Estrategia de fermentación:** `Automática (Recomendada por la app)`, `Todo a Temperatura Ambiente`, o `Mixta (Ambiente + Nevera)`.

---

## 3. Motor de Cálculo Matemático (Porcentaje Panadero)

Para calcular el peso exacto de cada ingrediente a partir del **Peso Total de Masa (`W_total` = `num_pizzas * peso_bola`)**:

### Fórmulas Base por Estilo (Porcentajes sobre el peso de la harina = 100%)

| Estilo | Hidratación Sugerida | Sal | Aceite Oliva (AOVE) | Azúcar / Miel | Notas de Fórmula |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Napolitana** | `65% - 70%` | `2.5%` | `0%` | `0%` | Solo harina fuerza, agua, sal y levadura. |
| **New York Style** | `60% - 63%` | `2.5%` | `2.5% - 3.0%` | `1.5%` | Aceite aporta flexibilidad; azúcar dora a 250°C. |
| **Romana** | `75% - 80%` | `2.5%` | `2.5%` | `0%` | Requiere harina de gran fuerza (W300+). |
| **Detroit Style** | `70% - 75%` | `2.5%` | `3.0%` | `1.0%` | Se hornea en molde bien aceitado. |

### Ecuación de Despeje Exacto:
$$	ext{Suma de Porcentajes } (S) = 100 + \%H + \%Sal + \%Aceite + \%Azucar$$

* **Harina de fuerza (g):** $	ext{Harina} = rac{W_{total}}{S} 	imes 100$
* **Agua (g):** $	ext{Agua} = 	ext{Harina} 	imes rac{\%H}{100}$
* **Sal (g):** $	ext{Sal} = 	ext{Harina} 	imes rac{\%Sal}{100}$
* **Aceite (g):** $	ext{Aceite} = 	ext{Harina} 	imes rac{\%Aceite}{100}$
* **Azúcar (g):** $	ext{Azucar} = 	ext{Harina} 	imes rac{\%Azucar}{100}$

---

## 4. Algoritmo de Levadura Seca y Temperatura

La aplicación debe calcular la **Levadura Seca de Panadería (ADY)** en gramos (con precisión de 2 decimales, ej. `0.15 g`, más su equivalencia visual en cucharaditas o pizcas) basándose en las horas totales disponibles ($T_{horas}$) y la temperatura ambiente ($Temp$).

### Lógica de Calibración (Reglas Empíricas):
1. **Factor Temperatura Base:**
   * A **26°C** (calor): La fermentación es muy rápida.
     * `12-13 horas` ambiente $ightarrow$ `0.04% - 0.06%` sobre harina (~`0.10 g - 0.15 g` para 240g harina).
     * `8.5 horas` ambiente $ightarrow$ `0.14%` sobre harina (~`0.35 g`).
     * `4.5 horas` ambiente $ightarrow$ `0.45%` sobre harina (~`0.60 g` para 130g harina).
   * A **22°C - 24°C** (templado / luz del horno):
     * `12-13 horas` ambiente $ightarrow$ `0.18%` sobre harina (~`0.50 g` para 266g harina).
     * `4.5 horas` ambiente $ightarrow$ `0.70%` sobre harina (~`0.90 g` - `1.10 g`).
   * A **19°C - 20°C** (fresco):
     * `12-13 horas` ambiente $ightarrow$ `0.16% - 0.26%` sobre harina (~`0.40 g` napolitana / `0.70 g` NY Style).
     * `9.5 horas` ambiente $ightarrow$ `0.41%` sobre harina (~`1.10 g` para 266g harina).
   * A **17°C** (frío):
     * `5.5 horas` (requiere luz del horno a ~24°C) $ightarrow$ `0.68%` sobre harina (~`1.80 g` para 266g harina).

2. **Fórmula Continua Sugerida para JS:**
   Implementar una curva exponencial inversa ajustada a los puntos anteriores:
   $$\%Levadura = rac{K}{(T_{horas})^{1.35} 	imes 1.12^{(Temp - 20)}}$$
   *(Calibrar $K pprox 8.5$ para levadura seca y limitar mínimo a `0.08 g` y máximo a `2.5 g`. Si se usa nevera a 4°C, multiplicar las horas de frío por un factor de ralentización de `0.15`).*

3. **Recomendación Dinámica de Temperatura del Agua:**
   * Si $Temp \ge 25^\circ	ext{C}$: Recomendar **"Agua muy fría de la nevera (4°C)"** para evitar sobrecalentamiento en amasadora.
   * Si $Temp \in [21^\circ	ext{C}, 24^\circ	ext{C}]$: Recomendar **"Agua fresca / del tiempo"**.
   * Si $Temp \le 20^\circ	ext{C}$: Recomendar **"Agua templada al tacto (28°C - 32°C)"** para activar la levadura.

---

## 5. Cronograma Inverso (Timeline Paso a Paso)

El sistema debe calcular las horas exactas del reloj trabajando hacia atrás desde la **Hora de Consumo (`H_comer`)**:

1. **Estirado y Horneado (`H_comer`):**
   * *Ariete:* 3-4 min por pizza.
   * *Horno Casa:* 8-10 min (o cocción en 2 fases: 5-6 min solo tomate abajo + 2-3 min con queso en grill arriba).
2. **Precalentado del Horno (`H_comer - 30 min`):**
   * *Ariete:* Encender al nivel `4 - 4.5` (30 min antes).
   * *Horno Casa:* Encender a `250°C - 275°C` calor arriba/abajo con **bandeja boca abajo** en la posición más baja.
   * *Alerta crítica:* Si la masa está fermentando dentro del horno con la luz encendida, mostrar aviso en rojo: **"¡SACA EL TUPPER DEL HORNO ANTES DE ENCENDERLO!"**.
3. **Boleado / Formado de Bolas (`H_boleado`):**
   * Calcular según temperatura para garantizar que el gluten se relaje y no se encoja al estirar:
     * Si $Temp \ge 25^\circ	ext{C}$: `H_comer - 3.5 a 4 horas`.
     * Si $Temp \in [20^\circ	ext{C}, 24^\circ	ext{C}]$: `H_comer - 3.5 horas`.
     * Si $Temp \le 19^\circ	ext{C}$: `H_comer - 4.5 a 5 horas`.
     * *Nota:* Si el tiempo total entre amasado y consumo es `< 5 horas`, fijar boleado exactamente a la mitad del tiempo total (mínimo 2h antes de comer).
4. **Reposo en Bloque (`H_fin_amasado` hasta `H_boleado`):**
   * Indicar duración exacta en tupper hermético ligeramente aceitado.
   * Si $Temp \le 20^\circ	ext{C}$ y el usuario marcó que tiene luz en el horno, sugerir meter el tupper en el horno apagado solo con la luz encendida (sube a ~23-24°C).
5. **Amasado (`H_inicio`):**
   * Duración estimada: 15 min.
   * *Si Amasadora + Hidratación $\ge 68\%$:* Instrucciones de amasado en tandas (*3 min marcha + 2 min reposo*) reservando un 15% del agua para añadir junto con la sal.
   * *Si NY Style / Romana / Detroit:* Indicar añadir el aceite de oliva poco a poco al final tras integrar la sal.

---

## 6. Módulo de Salsas, Quesos y Toppings (Guía Inteligente)

Incluir en la interfaz una pestaña o sección desplegable de **"Montaje, Salsas y Toppings"** que adapte sus consejos al estilo de pizza y al horno elegido:

### A. Recetas de Salsas Base (Calculadas para las pizzas seleccionadas)
1. **Salsa Napolitana Cruda (Ideal para Ariete / 400°C):**
   * *Ingredientes:* Tomate pelado triturado (San Marzano o buena calidad, ~70-80g por pizza), pizca de sal, hojas de albahaca fresca rotas a mano y un hilo de AOVE. No se cocina previamente; se cocina en los 3 min de horno.
2. **Salsa New York Style Condimentada (Ideal para Horno de Casa):**
   * *Ingredientes:* Tomate triturado espeso (~90-100g por pizza), 1/2 cdta de orégano seco, pizca de ajo en polvo, pizca de azúcar, sal, pimienta negra y un chorrito de AOVE. Mezclar en frío o reducir 10 min a fuego suave para eliminar exceso de agua.
3. **Base Blanca Cremosa BBQ (Estilo Bacon/Pepperoni Crispy):**
   * *Preparación:* Mezclar previamente en un bol **nata para cocinar (18% M.G.) + salsa barbacoa** (proporción 60/40) hasta lograr una crema espesa. Extender una **capa fina** (2-3 cdas por pizza) para no ablandar la masa.

### B. Gestión del Queso según el Horno
* **Mozzarella Rallada en Bolsa / Bloque Seco (Baja humedad):**
  * Ideal tanto para Ariete como para NY Style.
  * *Truco:* Sacar de la nevera **30 min antes** (junto con el precalentado) para que no entre fría al horno y funda al unísono con la masa. No poner capa excesiva en el Ariete para no crear un escudo térmico que deje cruda la masa debajo.
* **Mozzarella Fresca en Bola (En líquido):**
  * *Alerta de humedad:* Cortar en bastones o tiras y dejar escurriendo en un colador dentro de la nevera al menos **2-3 horas antes** de hornear para evitar que encharque la piedra del Ariete o la bandeja.

### C. Reglas de Preparación y Orden de Toppings
* **Orden de montaje (de abajo hacia arriba):**
  1. Base estirada (rebozada en **Sémola Rimacinata Caputo** por ambos lados y sacudida para quitar exceso).
  2. Salsa base (a temperatura ambiente, nunca recién salida de la nevera).
  3. Queso / Mozzarella.
  4. Vegetales (cortados muy finos).
  5. Embutidos curados (Pepperoni, bacon) **arriba del todo** para que reciban calor directo, queden crujientes y suelten su grasa sobre el queso.
* **Consejos por ingrediente:**
  * *Cebolla:* Cortar en juliana casi transparente. Si es para horno de casa (8-10 min), opcionalmente saltear 2 min antes para quitar agua y dulcificar.
  * *Champiñones / Verduras con agua:* Laminar muy finos y usar en crudo con moderación, o saltear previamente.
  * *Albahaca fresca / Rúcula / Jamón Serrano:* Añadir **post-horneado** (al salir del horno) para que no se quemen ni se resequen.

---

## 7. Guía Visual de Control de Fermentación (Troubleshooting)
Incluir un modal o tarjetas de ayuda rápida en la app con:
* **La Prueba del Dedo:** Presionar suavemente 0.5 cm la bola antes de estirar:
  * *Vuelve rápido:* Falta reposo (esperar 20-30 min).
  * *Se queda marcado suavemente:* **Punto óptimo** para estirar.
  * *Se desinfla por completo:* Sobre-fermentada (estirar con extremo cuidado sin apretar bordes y hornear ya).
* **Ajuste de emergencia:** Si el usuario indica que se le pasó la hora del boleado, recomendar un *boleado muy suave* (sin dar excesiva tensión) y usar el calor de la bombilla del horno (24°C) para relajar el gluten rápidamente.

---

## 8. Requisitos de UI/UX
* Diseño limpio, moderno, con modo oscuro/claro o estética cálida artesanal.
* **Botón "Copiar Resumen / WhatsApp":** Para exportar la lista de ingredientes y el horario en texto plano.
* **Temporizadores integrados (Opcional/Plus):** Botón junto a cada hora del cronograma para activar una alarma/notificación web en el navegador cuando toque bolear o precalentar el horno.
