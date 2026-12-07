/* PizzaMaster: motor de cálculo puro (sin DOM).
 * Funciona en el navegador (window.PM) y en Node (module.exports) para poder testearlo.
 */
(function (root) {
  'use strict';

  const H = 3600e3; // ms en una hora
  const MIN = 60e3;

  // ---------------------------------------------------------------------------
  // Estilos
  // ---------------------------------------------------------------------------
  const STYLES = {
    napolitana: {
      id: 'napolitana', name: 'Napolitana',
      blurb: 'Borde inflado, centro fino, cocción muy rápida.',
      hyd: [65, 70], hydDefault: 65, salt: 2.5, oil: 0, sugar: 0,
      shape: 'round', tf: 0.35, ball: { high: 250, home: 280 },
      flour: 'Harina de fuerza media (W 260–300), tipo 00 si la encuentras.',
    },
    ny: {
      id: 'ny', name: 'New York',
      blurb: 'Fina y grande, crujiente por fuera y flexible.',
      hyd: [60, 63], hydDefault: 62, salt: 2.5, oil: 2.75, sugar: 1.5,
      shape: 'round', tf: 0.36, ball: { high: 260, home: 450 },
      flour: 'Harina de fuerza (W 300 o más, tipo panificable o manitoba suave).',
    },
    romana: {
      id: 'romana', name: 'Romana en bandeja',
      blurb: 'Muy hidratada, alveolada y crujiente. En bandeja.',
      hyd: [75, 80], hydDefault: 78, salt: 2.5, oil: 2.5, sugar: 0,
      shape: 'pan', density: 0.55, pan: { l: 40, w: 30 },
      flour: 'Harina de gran fuerza (W 300–350). Con menos fuerza no aguanta tanta agua.',
    },
    detroit: {
      id: 'detroit', name: 'Detroit',
      blurb: 'Molde hondo, miga de focaccia y borde de queso tostado.',
      hyd: [70, 75], hydDefault: 72, salt: 2.5, oil: 3, sugar: 1,
      shape: 'pan', density: 0.5, pan: { l: 35, w: 25 },
      flour: 'Harina de fuerza (W 280–320).',
    },
  };

  const OVENS = {
    home: { id: 'home', name: 'Horno de casa', temp: '250–275 °C', preheatMin: 45 },
    high: { id: 'high', name: 'Horno pizzero', temp: '~400 °C', preheatMin: 30 },
  };

  // Minutos de horno por pizza / molde y texto de ayuda
  const BAKE = {
    home: {
      napolitana: { min: 8, text: '6–8 min. Si tu horno tiene grill: 5–6 min abajo solo con tomate y 2–3 min más con el queso bajo el grill.' },
      ny: { min: 9, text: '8–10 min, hasta que la base esté dorada por debajo.' },
      romana: { min: 17, text: '15–18 min con la bandeja en la parte baja. Si quieres, añade la mozzarella en los últimos 5 min.' },
      detroit: { min: 14, text: '12–15 min en la parte baja, hasta que el borde de queso esté bien tostado. La salsa va encima, en franjas, al final.' },
    },
    high: {
      napolitana: { min: 3.5, text: '3–4 min, girando la pizza cada 30–40 s.' },
      ny: { min: 5, text: '4–6 min con la llama algo más baja (~320–350 °C) para que la base se haga sin quemarse.' },
    },
  };

  const YEAST_TYPES = {
    instant: { id: 'instant', name: 'Seca de panadería (instantánea)', factor: 1, gPerTsp: 3.1 },
    active: { id: 'active', name: 'Seca activa (hay que hidratarla)', factor: 1.25, gPerTsp: 3.0 },
    fresh: { id: 'fresh', name: 'Fresca (prensada)', factor: 3, gPerTsp: null },
  };

  // ---------------------------------------------------------------------------
  // Levadura
  // ---------------------------------------------------------------------------
  // Fórmula ajustada por mínimos cuadrados a las mediciones reales:
  //   ln(%) = c − a·ln(h) − b·(T−20) − d·(T−20)·ln(h)
  // La interacción d hace que el calor pese más cuanto más larga es la fermentación.
  const FIT = { c: 3.0360, a: 1.7849, b: 0.1232, d: 0.0347 };

  function yeastFormula(T, h) {
    const x = T - 20, L = Math.log(h);
    return Math.exp(FIT.c - FIT.a * L - FIT.b * x - FIT.d * x * L);
  }

  // Tabla (% sobre harina, levadura seca instantánea, temperatura constante):
  // fórmula corregida localmente hacia las mediciones reales.
  const TABLE_T = [17, 20, 23, 26];
  const TABLE_H = [4, 6, 8, 10, 12, 14, 18, 24];
  const TABLE = [
    [2.93, 1.48, 0.91, 0.62, 0.45, 0.35, 0.23, 0.14],
    [1.73, 0.85, 0.5, 0.33, 0.23, 0.18, 0.12, 0.072],
    [1.01, 0.53, 0.3, 0.21, 0.15, 0.11, 0.065, 0.036],
    [0.61, 0.29, 0.16, 0.096, 0.064, 0.047, 0.03, 0.018],
  ];
  // Mediciones reales usadas para calibrar (se marcan en la tabla de la app)
  const MEASURED = [
    { T: 26, h: 12.5, pct: 0.05 }, { T: 26, h: 8.5, pct: 0.14 }, { T: 26, h: 4.5, pct: 0.45 },
    { T: 23, h: 12.5, pct: 0.18 }, { T: 23, h: 4.5, pct: 0.70 },
    { T: 19.5, h: 12.5, pct: 0.21 }, { T: 19.5, h: 9.5, pct: 0.41 },
    { T: 24, h: 5.5, pct: 0.68 },
  ];

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  function bracket(arr, v) {
    let i = 0;
    while (i < arr.length - 2 && v > arr[i + 1]) i++;
    return i;
  }

  function tableLookup(T, h) {
    const i = bracket(TABLE_T, T), j = bracket(TABLE_H, h);
    const tT = (T - TABLE_T[i]) / (TABLE_T[i + 1] - TABLE_T[i]);
    const tH = (Math.log(h) - Math.log(TABLE_H[j])) / (Math.log(TABLE_H[j + 1]) - Math.log(TABLE_H[j]));
    const ln = (a, b) => [Math.log(a), Math.log(b)];
    const [a0, a1] = ln(TABLE[i][j], TABLE[i][j + 1]);
    const [b0, b1] = ln(TABLE[i + 1][j], TABLE[i + 1][j + 1]);
    const top = a0 + (a1 - a0) * tH, bot = b0 + (b1 - b0) * tH;
    return Math.exp(top + (bot - top) * tT);
  }

  /** % de levadura seca instantánea para h horas equivalentes a T °C constantes. */
  function yeastPct(T, h) {
    const inT = T >= TABLE_T[0] && T <= TABLE_T[TABLE_T.length - 1];
    const inH = h >= TABLE_H[0] && h <= TABLE_H[TABLE_H.length - 1];
    if (inT && inH) return { pct: tableLookup(T, h), source: 'tabla' };
    // Fuera del rango medido: fórmula, empalmada con el borde de la tabla para que no haya saltos
    const cT = clamp(T, TABLE_T[0], TABLE_T[TABLE_T.length - 1]);
    const cH = clamp(h, TABLE_H[0], TABLE_H[TABLE_H.length - 1]);
    const pct = tableLookup(cT, cH) * yeastFormula(T, h) / yeastFormula(cT, cH);
    return { pct, source: 'fórmula' };
  }

  // En nevera (~4 °C) la masa fermenta a ~15 % de la velocidad que a 20 °C.
  // A otra temperatura ambiente se reescala con la sensibilidad térmica del ajuste.
  const FRIDGE_AT_20 = 0.15;
  function fridgeFactor(T) {
    return FRIDGE_AT_20 / Math.pow(Math.exp(FIT.b), T - 20);
  }

  /** Cantidades pequeñas en medidas caseras. */
  function yeastMeasure(grams, typeId) {
    const t = YEAST_TYPES[typeId];
    if (typeId === 'fresh') {
      const cube = grams / 25;
      if (grams < 1) return 'un trocito del tamaño de un garbanzo pequeño (mejor pésalo)';
      if (cube < 0.2) return 'un trozo pequeño de un cubo de 25 g (mejor pésalo)';
      if (cube < 0.4) return '≈ un cuarto de cubo de 25 g';
      if (cube < 0.65) return '≈ medio cubo de 25 g';
      if (cube < 0.9) return '≈ tres cuartos de cubo de 25 g';
      if (cube < 1.15) return '≈ un cubo de 25 g';
      return `≈ ${cube.toFixed(1).replace('.', ',')} cubos de 25 g`;
    }
    const pinch = 0.2;
    if (grams < 0.12) return 'menos de una pizca: usa el método de dilución';
    if (grams < 0.5) {
      const n = Math.max(1, Math.round(grams / pinch));
      return `≈ ${n} ${n === 1 ? 'pizca' : 'pizcas'} pequeñas`;
    }
    const tsp = grams / t.gPerTsp;
    const eighths = Math.max(1, Math.round(tsp * 8));
    const whole = Math.floor(eighths / 8), rest = eighths % 8;
    const frac = { 0: '', 1: '1/8', 2: '1/4', 3: '3/8', 4: '1/2', 5: '5/8', 6: '3/4', 7: '7/8' }[rest];
    const parts = [whole ? String(whole) : '', frac].filter(Boolean).join(' y ');
    return `≈ ${parts} cucharadita${whole > 1 || (whole === 1 && rest) ? 's' : ''} rasa${whole > 1 || (whole === 1 && rest) ? 's' : ''}`;
  }

  // ---------------------------------------------------------------------------
  // Agua
  // ---------------------------------------------------------------------------
  const TARGET_DOUGH_T = 24;
  function waterAdvice(T, kneading) {
    const friction = kneading === 'mixer' ? 12 : 4;
    const ideal = clamp(Math.round(3 * TARGET_DOUGH_T - 2 * T - friction), 4, 35);
    let text;
    if (T >= 25) text = 'Agua muy fría de la nevera (4 °C), para que la masa no se caliente al amasar.';
    else if (T >= 21) text = 'Agua fresca, del grifo o del tiempo.';
    else text = 'Agua templada al tacto (28–32 °C) para activar la levadura.';
    return { text, ideal, targetDough: TARGET_DOUGH_T };
  }

  // ---------------------------------------------------------------------------
  // Cálculo principal
  // ---------------------------------------------------------------------------
  function ambientLimit(T) {
    // Más horas que esto a temperatura ambiente → mejor usar nevera
    if (T <= 17) return 20;
    if (T <= 20) return 16;
    if (T <= 23) return 13;
    if (T <= 25) return 11;
    return 9;
  }

  function ballingOffset(T) {
    if (T >= 25) return 3.75;
    if (T >= 20) return 3.5;
    return 4.75;
  }

  // Redondea hacia abajo a múltiplos de 5 min (horas fáciles de seguir)
  function r5(ms) { const q = 5 * MIN; return Math.floor(ms / q) * q; }

  function round(v, d) { const p = Math.pow(10, d); return Math.round(v * p) / p; }

  function diameterFor(weight, tf) { return 2 * Math.sqrt(weight / (Math.PI * tf)); }

  function calculate(input) {
    const warnings = [];
    const warn = (level, text) => warnings.push({ level, text });

    const style = STYLES[input.style] || STYLES.napolitana;
    let ovenId = input.oven === 'high' ? 'high' : 'home';
    if (style.shape === 'pan' && ovenId === 'high') {
      ovenId = 'home';
      warn('info', `${style.name} se hornea en molde o bandeja, que no caben en un horno pizzero portátil. He calculado los tiempos para horno de casa.`);
    }
    const oven = OVENS[ovenId];
    const n = clamp(Math.round(input.count || 1), 1, 6);
    const kneading = input.kneading === 'hand' ? 'hand' : 'mixer';
    const yeastType = YEAST_TYPES[input.yeastType] ? input.yeastType : 'instant';
    const T = Number(input.temp);
    const hyd = Number(input.hydration);

    // ---- Formato y peso total
    let unitWeight, unitLabel, diameter = null, pan = null;
    if (style.shape === 'pan') {
      const l = Number(input.panL) || style.pan.l, w = Number(input.panW) || style.pan.w;
      pan = { l, w };
      unitWeight = Math.round(l * w * style.density);
      unitLabel = n === 1 ? 'bandeja' : 'bandejas';
    } else {
      unitWeight = Math.round(Number(input.ballWeight) || style.ball[ovenId]);
      unitLabel = n === 1 ? 'bola' : 'bolas';
      diameter = diameterFor(unitWeight, style.tf);
    }
    const total = unitWeight * n;

    // ---- Porcentajes del estilo, ajustados al horno
    let oil = style.oil, sugar = style.sugar;
    if (style.id === 'ny' && ovenId === 'high') {
      sugar = 0;
      warn('info', 'A más de 350 °C el azúcar quema la base: lo he quitado de la New York para horno pizzero.');
    }

    if (hyd < style.hyd[0] - 3 || hyd > style.hyd[1] + 3) {
      warn('info', `Para ${style.name} lo habitual es ${style.hyd[0]}–${style.hyd[1]} % de hidratación. Con ${hyd} % el resultado cambiará bastante.`);
    }
    if (kneading === 'hand' && hyd > 70) {
      warn('warn', `Con ${hyd} % de agua amasando a mano la masa estará muy pegajosa. Trabaja con las manos mojadas y haz pliegues en vez de amasar sobre la mesa.`);
    }

    // ---- Tiempos
    const kneadMin = kneading === 'mixer' ? 15 : 25;
    const start = Number(input.start), eat = Number(input.eat);
    const bakeInfo = (BAKE[ovenId][style.id]) || BAKE.home[style.id];
    const bakeStart = r5(eat - bakeInfo.min * MIN);
    const fermStart = start + kneadMin * MIN;
    const totalH = (bakeStart - fermStart) / H;

    const out = {
      style, oven, ovenId, n, unitWeight, unitLabel, total, diameter, pan, kneading, kneadMin,
      yeastTypeId: yeastType, yeastType: YEAST_TYPES[yeastType], hydration: hyd,
      pct: { flour: 100, water: hyd, salt: style.salt, oil, sugar },
      warnings, steps: [], ok: true,
    };

    if (!isFinite(start) || !isFinite(eat) || eat <= start) {
      out.ok = false;
      warn('error', 'La hora de comer tiene que ser posterior al inicio del amasado.');
      return finishWeights(out, 0.5);
    }
    if (totalH < 2.5) {
      out.ok = false;
      warn('error', `Solo hay ${fmtHours(Math.max(0, totalH))} entre el amasado y el horno. Necesitas al menos 2 h 30 min: retrasa la cena o empieza antes.`);
      return finishWeights(out, 0.5);
    }

    // Temperatura de fermentación: la luz del horno sube el ambiente a ~24 °C
    const useLight = !!input.ovenLight && T <= 21;
    const fermT = useLight ? 24 : T;
    if (!input.ovenLight && T <= 20) {
      warn('tip', 'Hace fresco. Si tu horno tiene luz, dentro con la luz encendida (y el horno apagado) se mantiene a ~23–24 °C: una cámara de fermentación casera.');
    }

    // ---- Estrategia
    const limit = ambientLimit(fermT);
    let strategy = input.strategy || 'auto';
    if (strategy === 'auto') strategy = totalH > limit ? 'mixed' : 'ambient';

    // En mixta, tiempo a ambiente antes de la nevera (más si hay pliegues cada 30 min)
    const bulkFirstH = hyd >= 72 ? 1.75 : 1;
    let ballOff = totalH < 5 ? Math.min(Math.max(totalH / 2, 2), totalH - 0.5) : ballingOffset(fermT);

    let fridgeH = 0;
    if (strategy === 'mixed') {
      const mixedBallOff = ballingOffset(fermT) + 0.5; // la masa sale fría: más margen
      fridgeH = totalH - bulkFirstH - mixedBallOff;
      if (fridgeH < 3) {
        warn('warn', `No hay tiempo suficiente para meter la masa en la nevera (harían falta al menos ${fmtHours(bulkFirstH + mixedBallOff + 3)}). La he planificado toda a temperatura ambiente.`);
        strategy = 'ambient';
        fridgeH = 0;
      } else {
        ballOff = mixedBallOff;
      }
    }
    if (strategy === 'ambient' && totalH > limit) {
      warn('warn', `Son ${fmtHours(totalH)} a ${fermT} °C: con tan poca levadura la masa es difícil de controlar y puede pasarse. Mejor usa la estrategia mixta con nevera.`);
    }

    const ambientH = strategy === 'mixed' ? bulkFirstH + ballOff : totalH;
    const fFactor = fridgeFactor(fermT);
    const hEff = ambientH + fridgeH * fFactor;
    const y = yeastPct(fermT, hEff);
    const pctTyped = y.pct * YEAST_TYPES[yeastType].factor;

    out.strategy = strategy;
    out.bulkFirstH = bulkFirstH;
    out.fermT = fermT;
    out.useLight = useLight;
    out.totalH = totalH;
    out.ambientH = ambientH;
    out.fridgeH = fridgeH;
    out.hEff = hEff;
    out.fridgeFactor = fFactor;
    out.yeastSource = y.source;
    out.yeastPctInstant = y.pct;

    if (y.pct > 3) {
      out.ok = false;
      warn('error', `Para fermentar en ${fmtHours(hEff)} a ${fermT} °C haría falta un ${y.pct.toFixed(1).replace('.', ',')} % de levadura: demasiado, la masa sabría a levadura. Empieza antes o busca un sitio más cálido.`);
    } else if (y.pct > 1.5) {
      warn('warn', 'Es una fermentación exprés: la masa será comestible, pero con menos sabor y digestibilidad. Si puedes, dale más horas.');
    }
    if (y.source === 'fórmula') {
      warn('info', 'Estas horas o esta temperatura quedan fuera de las mediciones reales: la levadura es una estimación de la fórmula. Vigila la masa con la prueba del dedo.');
    }

    finishWeights(out, pctTyped);

    // ---- Agua
    out.water = waterAdvice(T, kneading);
    if (kneading === 'mixer' && hyd >= 68) out.waterReserve = Math.round(out.weights.water * 0.15);

    // ---- Cronograma
    buildSchedule(out, input, { start, eat, fermStart, bakeStart, ballOff, bulkFirstH, bakeInfo });
    return out;
  }

  function finishWeights(out, yeastPctValue) {
    const p = out.pct;
    const S = 100 + p.water + p.salt + p.oil + p.sugar + yeastPctValue;
    const flour = out.total / S * 100;
    const yeastG = flour * yeastPctValue / 100;
    out.pct.yeast = yeastPctValue;
    out.weights = {
      flour: Math.round(flour),
      water: Math.round(flour * p.water / 100),
      salt: round(flour * p.salt / 100, 1),
      oil: round(flour * p.oil / 100, 1),
      sugar: round(flour * p.sugar / 100, 1),
      yeast: round(yeastG, 2),
    };
    out.yeastMeasure = yeastMeasure(yeastG, out.yeastTypeId);
    if (out.yeastTypeId !== 'fresh' && yeastG < 0.3) {
      out.dilution = { mix: Math.max(1, Math.round(yeastG * 100)) };
    }
    if (out.style.shape === 'pan') out.panOil = out.style.id === 'detroit' ? 15 : 10;
    return out;
  }

  function buildSchedule(out, input, t) {
    const s = out.steps;
    const add = (time, key, title, detail, opts) => s.push(Object.assign({ time, key, title, detail, alarm: true }, opts || {}));
    const style = out.style, isPan = style.shape === 'pan';
    const hiHyd = out.hydration >= 68;
    const fresh = input.cheese === 'fresh';
    const ballTime = r5(t.bakeStart - t.ballOff * H);

    // Amasado
    const knead = [];
    if (out.kneading === 'mixer') {
      if (hiHyd) {
        knead.push(`Echa la harina, la levadura y el agua menos ${out.waterReserve} g que reservas.`);
        knead.push('Amasa en tandas: 3 min en marcha y 2 min de reposo, unas 3 veces.');
        knead.push(`Añade la sal junto con el agua reservada, poco a poco, hasta que la masa la absorba.`);
      } else {
        knead.push('Echa el agua y disuelve la levadura. Añade la harina y amasa 3–4 min a velocidad baja.');
        knead.push('Añade la sal y sigue 6–8 min hasta que la masa esté lisa y se despegue del bol.');
      }
    } else {
      knead.push('Disuelve la levadura en el agua, añade la harina y mezcla hasta que no quede harina seca.');
      knead.push('Deja reposar 10 min tapada (autólisis corta: luego cuesta menos amasar).');
      knead.push('Añade la sal y amasa 10–12 min, hasta que la masa esté lisa y elástica.');
    }
    if (out.pct.oil > 0) knead.push('El aceite va al final, poco a poco, cuando la sal ya esté integrada.');
    if (out.yeastTypeId === 'active') knead.unshift('Antes de empezar, hidrata la levadura 10 min en un poco del agua templada.');
    add(t.start, 'knead', 'Amasar', knead.join(' '), { duration: out.kneadMin });

    // Reposo en bloque: hasta la nevera (mixta) o hasta bolear
    const bulkEnd = out.strategy === 'mixed' ? r5(t.fermStart + t.bulkFirstH * H + 4 * MIN) : ballTime;

    // Pliegues para masas muy hidratadas (solo los que caben antes de la nevera o de bolear)
    if (out.hydration >= 72) {
      for (let i = 1; i <= 3; i++) {
        if (t.fermStart + i * 30 * MIN > bulkEnd - 10 * MIN) break;
        add(t.fermStart + i * 30 * MIN, 'fold' + i, `Pliegues (${i} de 3)`,
          'Con las manos mojadas, estira un lado de la masa hacia arriba y dóblalo encima. Gira el recipiente y repite por los 4 lados. Tapa.',
          { minor: true });
      }
    }

    let bulk = `En un tupper hermético ligeramente aceitado, durante ${fmtHours((bulkEnd - t.fermStart) / H)}.`;
    if (out.useLight) bulk += ' Mételo en el horno apagado con solo la luz encendida: se mantiene a ~23–24 °C.';
    add(t.fermStart, 'bulk', 'Reposo en bloque', bulk, { alarm: false });

    if (out.strategy === 'mixed') {
      add(bulkEnd, 'fridge-in', 'A la nevera',
        `Mete el tupper bien cerrado en la nevera (unos 4 °C) durante ${fmtHours(out.fridgeH)}. En la parte de abajo, no en la puerta.`);
    }

    // Boleado / molde
    let ballTitle, ballText;
    if (style.id === 'detroit') {
      ballTitle = out.strategy === 'mixed' ? 'Sacar de la nevera y pasar al molde' : 'Pasar al molde';
      ballText = `Unta cada molde con ${out.panOil} ml de aceite. Pon la masa y estírala con los dedos hacia las esquinas. Si se encoge, déjala 20–30 min y vuelve a estirar. Tapa y deja fermentar ${fmtHours(t.ballOff)}.`;
    } else if (style.id === 'romana') {
      ballTitle = out.strategy === 'mixed' ? 'Sacar de la nevera y pasar a la bandeja' : 'Pasar a la bandeja';
      ballText = `Unta la bandeja con ${out.panOil} ml de aceite. Vuelca la masa con cuidado de no desgasificarla y estírala con las yemas de los dedos. Si se resiste, espera 20 min y termina de estirar. Tapa ${fmtHours(t.ballOff)}.`;
    } else {
      ballTitle = out.strategy === 'mixed' ? 'Sacar de la nevera y bolear' : 'Bolear';
      ballText = `Divide la masa en ${out.n} ${out.n === 1 ? 'pieza' : 'piezas'} de ${out.unitWeight} g y haz bolas con la superficie tensa. Déjalas tapadas en un recipiente aceitado ${fmtHours(t.ballOff)}, hasta el horno.`;
      if (out.strategy === 'mixed') ballText += ' La masa fría se bolea mejor: hazlo nada más sacarla.';
    }
    if (out.useLight) ballText += ' Pueden seguir dentro del horno con la luz encendida.';
    add(ballTime, 'ball', ballTitle, ballText);

    // Mozzarella fresca
    if (fresh) {
      add(t.bakeStart - 3 * H, 'drain', 'Escurrir la mozzarella',
        'Corta la mozzarella fresca en bastones y déjala escurriendo en un colador dentro de la nevera. Así no encharca la base.');
    }

    // Salsa
    add(t.bakeStart - 75 * MIN, 'sauce', 'Preparar la salsa',
      out.ovenId === 'home' && !isPan && style.id !== 'napolitana'
        ? 'Prepárala ahora para que esté a temperatura ambiente al montar. Si queda aguada, redúcela 10 min a fuego suave.'
        : 'Prepárala ahora para que esté a temperatura ambiente al montar: nunca recién salida de la nevera.',
      { alarm: false });

    // Precalentar
    const preheat = t.bakeStart - out.oven.preheatMin * MIN;
    let pre = out.ovenId === 'high'
      ? 'Enciéndelo al máximo (en hornos tipo Ariete, nivel 4–4,5). Necesita unos 30 min para que la piedra coja temperatura.'
      : isPan
        ? 'Enciéndelo a 250–275 °C arriba y abajo, con la rejilla en la posición más baja. Unos 45 min.'
        : 'Enciéndelo a 250–275 °C arriba y abajo, con una bandeja boca abajo en la posición más baja. Unos 45 min, para que la bandeja acumule calor.';
    pre += ' Saca también el queso de la nevera para que no entre frío al horno.';
    add(preheat, 'preheat', 'Precalentar el horno', pre,
      { alert: out.useLight ? '¡Saca el tupper del horno antes de encenderlo!' : null });

    // Hornear
    const lastOut = t.bakeStart + out.n * t.bakeInfo.min * MIN;
    let bake = (isPan ? '' : 'Estira, monta y hornea. ') + t.bakeInfo.text;
    if (out.n > 1 && !isPan) bake += ` Una detrás de otra, la última saldrá hacia las ${fmtClock(lastOut)}.`;
    add(t.bakeStart, 'bake', isPan ? 'Al horno' : 'Estirar y hornear', bake);
    add(t.eat, 'eat', 'A comer', '', { alarm: false });

    s.sort((a, b) => a.time - b.time);
  }

  // ---------------------------------------------------------------------------
  // Salsas y queso
  // ---------------------------------------------------------------------------
  function areaFactor(out) {
    // Relativo a una pizza redonda de 30 cm
    const ref = Math.PI * 15 * 15;
    if (out.style.shape === 'pan') return (out.pan.l * out.pan.w) / ref;
    return Math.pow(out.diameter / 30, 2);
  }

  function toppings(out) {
    const f = areaFactor(out) * out.n;
    const isPan = out.style.shape === 'pan';
    const sauceMult = out.style.id === 'detroit' ? 1.1 : out.style.id === 'romana' ? 1.0 : 1;
    const napTomato = Math.round(75 * f * sauceMult / 5) * 5;
    const nyTomato = Math.round(95 * f * sauceMult / 5) * 5;
    const bbq = Math.round(40 * f);
    const sauces = [
      {
        id: 'napoletana', name: 'Salsa napolitana cruda',
        best: out.ovenId === 'high',
        note: 'No se cocina antes: se hace en los minutos de horno. Ideal para hornos de 400 °C.',
        items: [
          [`${napTomato} g`, 'tomate pelado triturado (San Marzano o de buena calidad)'],
          [`${round(napTomato * 0.008, 1).toString().replace('.', ',')} g`, 'sal'],
          ['unas hojas', 'albahaca fresca, rotas a mano'],
          [`${Math.round(5 * f)} ml`, 'aceite de oliva virgen extra'],
        ],
      },
      {
        id: 'nystyle', name: 'Salsa New York condimentada',
        best: out.ovenId === 'home',
        note: 'Mezcla en frío o, si el tomate está aguado, redúcela 10 min a fuego suave.',
        items: [
          [`${nyTomato} g`, 'tomate triturado espeso'],
          [`${fmtTsp(nyTomato / 200 * 0.5)}`, 'orégano seco'],
          ['1 pizca', 'ajo en polvo'],
          [`${round(nyTomato * 0.005, 1).toString().replace('.', ',')} g`, 'azúcar'],
          [`${round(nyTomato * 0.01, 1).toString().replace('.', ',')} g`, 'sal'],
          ['al gusto', 'pimienta negra'],
          [`${Math.round(nyTomato * 0.05)} ml`, 'aceite de oliva virgen extra'],
        ],
      },
      {
        id: 'bbq', name: 'Base blanca cremosa BBQ',
        best: false,
        note: 'Para pizzas de bacon o pepperoni crujiente. Extiende una capa fina para no ablandar la masa.',
        items: [
          [`${Math.round(bbq * 0.6)} g`, 'nata para cocinar (18 % M.G.)'],
          [`${Math.round(bbq * 0.4)} g`, 'salsa barbacoa'],
        ],
      },
    ];

    const lowG = Math.round((out.style.id === 'detroit' ? 230 : out.style.id === 'ny' ? 110 : out.style.id === 'romana' ? 90 : 85) * f / 5) * 5;
    const freshG = Math.round(lowG * 1.15 / 5) * 5;
    const cheese = { low: lowG, fresh: freshG };
    return { sauces, cheese, isPan };
  }

  // ---------------------------------------------------------------------------
  // Utilidades de formato
  // ---------------------------------------------------------------------------
  function fmtHours(h) {
    const totalMin = Math.round(h * 60);
    const hh = Math.floor(totalMin / 60), mm = totalMin % 60;
    if (hh === 0) return `${mm} min`;
    return mm ? `${hh} h ${mm} min` : `${hh} h`;
  }
  function fmtClock(ms) {
    const d = new Date(ms);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  function fmtTsp(tsp) {
    if (tsp <= 0.3) return '1/4 cdta';
    if (tsp <= 0.6) return '1/2 cdta';
    if (tsp <= 0.85) return '3/4 cdta';
    return `${round(tsp, 1).toString().replace('.', ',')} cdta`;
  }

  const PM = {
    STYLES, OVENS, BAKE, YEAST_TYPES, TABLE, TABLE_T, TABLE_H, MEASURED, FIT,
    yeastFormula, yeastPct, tableLookup, fridgeFactor, yeastMeasure, waterAdvice,
    ambientLimit, calculate, toppings, diameterFor, fmtHours, fmtClock,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PM;
  else root.PM = PM;
})(typeof window !== 'undefined' ? window : globalThis);
