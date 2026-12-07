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
      ballChips: [[260, 'Individual'], [350, 'Mediana'], [450, 'Familiar'], [550, 'Grande']],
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
    letras: {
      id: 'letras', name: 'Estilo letras rojas', chain: true, homeOnly: true,
      blurb: 'Gruesa, esponjosa y algo dulce, como la de reparto. En bandeja redonda.',
      hyd: [58, 62], hydDefault: 60, salt: 2, oil: 5, sugar: 3.5, milk: 3,
      oilName: 'Aceite de girasol u oliva suave',
      shape: 'round', tf: 0.6, ball: { high: 370, home: 370 },
      ballChips: [[190, 'Individual (20 cm)'], [370, 'Mediana (28 cm)'], [610, 'Familiar (36 cm)']],
      flour: 'Harina panificable o de fuerza media (W 220–260): la de supermercado vale.',
    },
    parchis: {
      id: 'parchis', name: 'Estilo parchís', chain: true, homeOnly: true,
      blurb: 'Media, tierna y con el borde mullido untado de mantequilla de ajo.',
      hyd: [57, 61], hydDefault: 59, salt: 2, oil: 4, sugar: 3,
      oilName: 'Aceite de girasol u oliva suave',
      shape: 'round', tf: 0.45, ball: { high: 280, home: 280 },
      ballChips: [[140, 'Individual (20 cm)'], [280, 'Mediana (28 cm)'], [460, 'Familiar (36 cm)']],
      flour: 'Harina de fuerza (W 280–300) o panificable.',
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
      letras: { min: 12, text: '11–13 min a 250 °C en la bandeja redonda, en la parte media-baja, hasta que el borde esté dorado y la base frita por debajo.' },
      parchis: { min: 10, text: '9–11 min a 250 °C sobre la bandeja caliente, hasta que el borde esté dorado. Al sacarla, otra pincelada de mantequilla de ajo en el borde.' },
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

  /** Velocidad de fermentación relativa a 20 °C (1 = una hora a 20 °C por hora). */
  function rate(T) { return Math.exp(FIT.b * (T - 20)); }

  /** "Trabajo" de fermentación (horas equivalentes a 20 °C) de unos tramos, hasta un instante. */
  function work(segments, until) {
    return segments.reduce((sum, g) => {
      if (g.work != null) return g.to <= until ? sum + g.work : sum + g.work * Math.max(0, until - g.from) / Math.max(1, g.to - g.from);
      const to = Math.min(g.to, until);
      if (to <= g.from) return sum;
      return sum + (to - g.from) / H * (g.fridge ? FRIDGE_AT_20 : rate(g.T));
    }, 0);
  }

  // ---------------------------------------------------------------------------
  // Prefermentos
  // ---------------------------------------------------------------------------
  // k: cuánta levadura lleva el prefermento (sobre SU harina) respecto a una masa directa
  // de las mismas horas. El poolish (100 % agua) va rápido; la biga (45 %) va lenta.
  const PREFERMENTS = {
    poolish: {
      id: 'poolish', name: 'Poolish', the: 'el poolish', a: 'un poolish', hyd: 100, pct: [20, 50], def: 30, k: 0.45,
      hours: [8, 24], yeastMin: 0.03, yeastMax: 1,
      limit: (T) => (T <= 18 ? 18 : T <= 21 ? 16 : T <= 24 ? 12 : 10),
      ready: 'Está listo cuando ha doblado, está lleno de burbujas y el centro empieza a hundirse.',
    },
    biga: {
      id: 'biga', name: 'Biga', the: 'la biga', a: 'una biga', hyd: 45, pct: [30, 100], def: 50, k: 1.6,
      hours: [12, 48], yeastMin: 0.1, yeastMax: 1.5,
      limit: (T) => (T <= 18 ? 24 : T <= 21 ? 18 : T <= 24 ? 14 : 12),
      ready: 'Está lista cuando ha crecido, está esponjosa por dentro y huele un poco a yogur o a vino.',
    },
  };

  // Duración recomendada (de empezar a comer) para el modo "¿cuándo empiezo?"
  function recommendedHours(styleId, prefId) {
    if (prefId === 'poolish') return 18;
    if (prefId === 'biga') return 24;
    return { napolitana: 24, ny: 24, romana: 24, detroit: 8, letras: 8, parchis: 24 }[styleId] || 12;
  }

  /** Mínimo de horas a T °C para no pasar del 1,5 % de levadura (masa exprés). */
  function minHoursAt(T) {
    let lo = 1, hi = 48;
    if (yeastPct(T, lo).pct <= 1.5) return lo;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (yeastPct(T, mid).pct > 1.5) lo = mid; else hi = mid;
    }
    return Math.max(2.5, hi);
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
    } else if (style.homeOnly && ovenId === 'high') {
      ovenId = 'home';
      warn('info', `${style.name} lleva azúcar y leche, que a 400 °C se queman: se hornea a unos 250 °C. He calculado los tiempos para horno de casa.`);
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
      pct: { flour: 100, water: hyd, salt: style.salt, oil, sugar, milk: style.milk || 0 },
      warnings, steps: [], ok: true, eat, bakeStart,
      sauceId: ['vodka', 'pesto', 'bbq', 'carbonara'].includes(input.sauce) ? input.sauce : 'tomato',
    };

    // Última hora a la que todavía se puede empezar (masa exprés, 1,5 % de levadura)
    const pf = PREFERMENTS[input.preferment] || null;
    {
      const fT = !!input.ovenLight && T <= 21 ? 24 : T;
      const lead = pf
        ? (pf.hours[0] + (hyd >= 72 ? 1.75 : 1) + ballingOffset(fT)) * H + kneadMin * MIN
        : minHoursAt(fT) * H + kneadMin * MIN;
      out.latestStart = isFinite(eat) ? r5(bakeStart - lead) : null;
    }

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

    if (pf) return calcPreferment(out, input, pf, { T, fermT, useLight, start, eat, bakeStart, bakeInfo, kneadMin, hyd });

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

  function calcPreferment(out, input, pf, c) {
    const warn = (level, text) => out.warnings.push({ level, text });
    const pct = clamp(Number(input.prefPct) || pf.def, pf.pct[0], pf.pct[1]);
    const yt = out.yeastTypeId, factor = YEAST_TYPES[yt].factor;

    // Masa final: reposo corto en bloque + bolas
    const bulkFinalH = c.hyd >= 72 ? 1.75 : 1;
    const ballOff = ballingOffset(c.fermT);
    const F = bulkFinalH + ballOff;
    const finalMix = r5(c.bakeStart - F * H - c.kneadMin * MIN);
    const P = (finalMix - c.start) / H;

    if (P < pf.hours[0]) {
      out.ok = false;
      warn('error', `${cap(pf.the)} necesita al menos ${pf.hours[0]} h antes del amasado final. Para comer a esa hora tendrías que prepararlo antes de las ${fmtClock(out.latestStart)} (${dayHint(out.latestStart, c.start)}). Empieza antes o usa masa directa.`);
    }
    const Puse = Math.max(P, pf.hours[0]);
    if (Puse > pf.hours[1]) {
      warn('warn', `${fmtHours(Puse)} es mucho tiempo para ${pf.a}: aunque vaya a la nevera, pierde fuerza. Mejor prepáralo más tarde.`);
    }

    // ¿Prefermento a temperatura ambiente o con nevera?
    let prefFridgeH = 0;
    if (Puse > pf.limit(c.fermT)) prefFridgeH = Math.max(0, Puse - 2); // 1 h fuera, nevera, 1 h fuera antes de usarlo
    // Un prefermento tarda en enfriarse y sigue activo en la nevera: cuenta el doble que una masa
    const hEffPref = prefFridgeH ? 2 + prefFridgeH * 2 * fridgeFactor(c.fermT) : Puse;
    const prefPctInstant = clamp(yeastPct(c.fermT, hEffPref).pct * pf.k, pf.yeastMin, pf.yeastMax);

    // Levadura extra en la masa final: hace falta con poco prefermento, nada a partir del 50 %
    const finalPctInstant = yeastPct(c.fermT, F).pct * Math.max(0, 1 - pct / 50);

    const totalTyped = (prefPctInstant * pct / 100 + finalPctInstant) * factor;
    finishWeights(out, totalTyped);
    out.dilution = null;

    const W = out.weights;
    const pFlour = Math.round(W.flour * pct / 100);
    const pWater = Math.round(pFlour * pf.hyd / 100);
    const pYeast = pFlour * prefPctInstant * factor / 100;
    const fYeast = W.flour * finalPctInstant * factor / 100;
    const dil = (g) => (yt !== 'fresh' && g > 0 && g < 0.3 ? { mix: Math.max(1, Math.round(g * 100)) } : null);

    out.pref = {
      id: pf.id, name: pf.name, the: pf.the, pct, hyd: pf.hyd, hours: Puse, fridgeH: prefFridgeH, finalMix, start: c.start,
      flour: pFlour, water: pWater, yeast: round(pYeast, 2), yeastPct: prefPctInstant * factor,
      yeastMeasure: yeastMeasure(pYeast, yt), dilution: dil(pYeast), ready: pf.ready,
    };
    out.final = {
      flour: W.flour - pFlour, water: W.water - pWater, salt: W.salt, oil: W.oil, sugar: W.sugar, milk: W.milk,
      yeast: round(fYeast, 2), yeastMeasure: fYeast >= 0.01 ? yeastMeasure(fYeast, yt) : '', dilution: dil(fYeast),
    };

    out.strategy = 'pref';
    out.bulkFirstH = bulkFinalH;
    out.fermT = c.fermT;
    out.useLight = c.useLight;
    out.totalH = (c.bakeStart - c.start) / H;
    out.ambientH = F;
    out.fridgeH = 0;
    out.hEff = F;
    out.fridgeFactor = fridgeFactor(c.fermT);
    out.yeastSource = 'prefermento';
    out.yeastPctInstant = finalPctInstant;

    out.water = waterAdvice(c.T, out.kneading);
    if (pf.id === 'biga' && c.T > 20) out.water.prefNote = 'Para la biga, agua fría de la nevera: tiene que fermentar fresca.';
    if (out.kneading === 'mixer' && c.hyd >= 68) out.waterReserve = Math.round(out.final.water * 0.15);

    buildSchedule(out, input, {
      start: finalMix, eat: c.eat, fermStart: finalMix + c.kneadMin * MIN, bakeStart: c.bakeStart,
      ballOff, bulkFirstH: bulkFinalH, bakeInfo: c.bakeInfo,
    });
    return out;
  }

  function dayHint(ms, ref) {
    const a = new Date(ms), b = new Date(ref);
    const d = Math.round((new Date(a.getFullYear(), a.getMonth(), a.getDate()) - new Date(b.getFullYear(), b.getMonth(), b.getDate())) / (24 * H));
    if (d === 0) return 'ese mismo día';
    if (d === -1) return 'el día antes';
    if (d < -1) return `${-d} días antes`;
    return 'después';
  }

  function finishWeights(out, yeastPctValue) {
    const p = out.pct;
    const S = 100 + p.water + p.salt + p.oil + p.sugar + p.milk + yeastPctValue;
    const flour = out.total / S * 100;
    const yeastG = flour * yeastPctValue / 100;
    out.pct.yeast = yeastPctValue;
    out.weights = {
      flour: Math.round(flour),
      water: Math.round(flour * p.water / 100),
      salt: round(flour * p.salt / 100, 1),
      oil: round(flour * p.oil / 100, 1),
      sugar: round(flour * p.sugar / 100, 1),
      milk: round(flour * p.milk / 100, 1),
      yeast: round(yeastG, 2),
    };
    out.yeastMeasure = yeastMeasure(yeastG, out.yeastTypeId);
    if (out.yeastTypeId !== 'fresh' && yeastG < 0.3) {
      out.dilution = { mix: Math.max(1, Math.round(yeastG * 100)) };
    }
    if (out.style.shape === 'pan' || out.style.id === 'letras') out.panOil = out.style.id === 'detroit' ? 15 : 10;
    return out;
  }

  function buildSchedule(out, input, t) {
    const s = out.steps;
    const add = (time, key, title, detail, opts) => s.push(Object.assign({ time, key, title, detail, alarm: true }, opts || {}));
    const style = out.style;
    const hiHyd = out.hydration >= 68;
    const ballTime = r5(t.bakeStart - t.ballOff * H);
    const pref = out.pref;

    // Prefermento
    if (pref) {
      const cold = pref.fridgeH > 0;
      const y = `${fmtG(pref.yeast)} g de levadura (${pref.yeastMeasure})`;
      let txt = pref.id === 'poolish'
        ? `Mezcla ${pref.flour} g de harina, ${pref.water} g de agua y ${y} con una cuchara, hasta que no queden grumos. Tapa con film.`
        : `Disuelve ${y} en ${pref.water} g de agua${out.water && out.water.prefNote ? ' fría' : ''} y échala sobre ${pref.flour} g de harina. Mezcla solo 1–2 min: tiene que quedar grumosa, sin amasar. Tapa sin apretar.`;
      if (pref.dilution) txt += ` Para pesar tan poca levadura usa el método de dilución: 1 g en 100 g de agua y añade ${pref.dilution.mix} g de esa mezcla (réstalos del agua).`;
      if (out.yeastTypeId === 'active') txt = 'Hidrata antes la levadura 10 min en un poco del agua templada. ' + txt;
      const lo = pref.id === 'biga' ? 'Déjala' : 'Déjalo';
      txt += cold ? ` ${lo} 1 h a temperatura ambiente y luego a la nevera.` : ` ${lo} a temperatura ambiente.`;
      add(pref.start, 'pref', `Preparar ${pref.the}`, txt, { duration: 10 });
      if (cold) {
        add(r5(pref.start + H + 4 * MIN), 'pref-fridge', `${pref.name} a la nevera`, pref.id === 'biga' ? 'Bien tapada, en la parte de abajo de la nevera.' : 'Bien tapado, en la parte de abajo de la nevera.');
        add(r5(pref.finalMix - H), 'pref-out', `Sacar ${pref.the} de la nevera`, `Una hora antes de amasar, para que coja temperatura. ${pref.ready}`);
      }
    }

    // Amasado
    const knead = [];
    const fw = pref ? out.final : out.weights;
    if (pref) {
      const extra = out.final.yeast >= 0.01 ? ` con ${fmtG(out.final.yeast)} g de levadura (${out.final.yeastMeasure})` : '';
      if (pref.id === 'poolish') {
        knead.push(`Disuelve el poolish en el agua de la masa final (${fw.water} g)${extra}. Añade la harina restante (${fw.flour} g) y amasa hasta integrar.`);
      } else {
        knead.push(`Trocea la biga en el bol. Añade el agua (${fw.water} g)${extra} poco a poco mientras amasas, hasta que la biga se deshaga. Añade la harina restante (${fw.flour} g).`);
      }
      if (out.final.dilution) knead.push(`Para pesar tan poca levadura: 1 g en 100 g de agua y añade ${out.final.dilution.mix} g de esa mezcla.`);
      if (hiHyd) knead.push('Si la masa está muy hidratada, guarda un poco de agua y échala con la sal.');
      knead.push('Añade la sal y amasa hasta que la masa esté lisa y elástica.');
    } else if (out.kneading === 'mixer') {
      if (hiHyd) {
        knead.push(`Echa la harina, la levadura y el agua menos ${out.waterReserve} g que reservas.`);
        knead.push('Amasa en tandas: 3 min en marcha y 2 min de reposo, unas 3 veces.');
        knead.push('Añade la sal junto con el agua reservada, poco a poco, hasta que la masa la absorba.');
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
    if (!pref && out.yeastTypeId === 'active') knead.unshift('Antes de empezar, hidrata la levadura 10 min en un poco del agua templada.');
    add(t.start, 'knead', pref ? 'Amasado final' : 'Amasar', knead.join(' '), { duration: out.kneadMin });

    // Reposo en bloque: hasta la nevera (mixta) o hasta bolear
    const mixed = out.strategy === 'mixed';
    const bulkEnd = mixed ? r5(t.fermStart + t.bulkFirstH * H + 4 * MIN) : ballTime;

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
    add(t.fermStart, 'bulk', 'Reposo en bloque', bulk, { alarm: false, stage: 'bulk' });

    if (mixed) {
      add(bulkEnd, 'fridge-in', 'A la nevera',
        `Mete el tupper bien cerrado en la nevera (unos 4 °C) durante ${fmtHours(out.fridgeH)}. En la parte de abajo, no en la puerta.`,
        { stage: 'fridge' });
    }

    // Boleado / molde
    const b = ballStep(out, mixed, t.ballOff);
    let ballText = b.text;
    if (out.useLight) ballText += ' Pueden seguir dentro del horno con la luz encendida.';
    add(ballTime, 'ball', b.title, ballText, { stage: 'balls' });

    // Tramos de fermentación (para recalcular si algo cambia)
    const fT = out.fermT;
    out.segments = mixed
      ? [{ from: t.fermStart, to: bulkEnd, T: fT }, { from: bulkEnd, to: ballTime, fridge: true }, { from: ballTime, to: t.bakeStart, T: fT }]
      : [{ from: t.fermStart, to: t.bakeStart, T: fT }];
    out.targetWork = work(out.segments, Infinity);
    out.fermStart = t.fermStart;

    tailSteps(out, input, { bakeStart: t.bakeStart, eat: t.eat, bakeInfo: t.bakeInfo }, add, out.useLight);
    s.sort((a, b2) => a.time - b2.time);
  }

  function ballStep(out, fromFridge, ballOff) {
    const style = out.style;
    const dur = ballOff != null ? fmtHours(ballOff) : null;
    if (style.id === 'detroit') {
      return {
        title: fromFridge ? 'Sacar de la nevera y pasar al molde' : 'Pasar al molde',
        text: `Unta cada molde con ${out.panOil} ml de aceite. Pon la masa y estírala con los dedos hacia las esquinas. Si se encoge, déjala 20–30 min y vuelve a estirar. Tapa${dur ? ` y deja fermentar ${dur}` : ' hasta el horno'}.`,
      };
    }
    if (style.id === 'romana') {
      return {
        title: fromFridge ? 'Sacar de la nevera y pasar a la bandeja' : 'Pasar a la bandeja',
        text: `Unta la bandeja con ${out.panOil} ml de aceite. Vuelca la masa con cuidado de no desgasificarla y estírala con las yemas de los dedos. Si se resiste, espera 20 min y termina de estirar. Tapa${dur ? ` ${dur}` : ' hasta el horno'}.`,
      };
    }
    if (style.id === 'letras') {
      return {
        title: fromFridge ? 'Sacar de la nevera y estirar en las bandejas' : 'Estirar en las bandejas',
        text: `Divide la masa en ${out.n} ${out.n === 1 ? 'pieza' : 'piezas'} de ${out.unitWeight} g. Unta ${out.n === 1 ? 'una bandeja o molde redondo' : 'bandejas o moldes redondos'} de ~${Math.round(out.diameter)} cm con ${out.panOil} ml de aceite cada uno y estira la masa con los dedos hasta los bordes. Tapa${dur ? ` y deja que suba ${dur}` : ' hasta el horno'}: esa última subida en la bandeja da la miga esponjosa y la base frita.`,
      };
    }
    let text = `Divide la masa en ${out.n} ${out.n === 1 ? 'pieza' : 'piezas'} de ${out.unitWeight} g y haz bolas con la superficie tensa. Déjalas tapadas en un recipiente aceitado${dur ? ` ${dur}` : ''}, hasta el horno.`;
    if (fromFridge) text += ' La masa fría se bolea mejor: hazlo nada más sacarla.';
    return { title: fromFridge ? 'Sacar de la nevera y bolear' : 'Bolear', text };
  }

  /** Pasos comunes del final: mozzarella, salsa, precalentado, horno y comer. */
  function tailSteps(out, input, t, add, lightAlert) {
    const style = out.style, isPan = style.shape === 'pan';
    if (input.cheese === 'fresh') {
      add(t.bakeStart - 3 * H, 'drain', 'Escurrir la mozzarella',
        'Corta la mozzarella fresca en bastones y déjala escurriendo en un colador dentro de la nevera. Así no encharca la base.');
    }
    if (out.sauceId === 'vodka') {
      add(t.bakeStart - 2 * H, 'sauce', 'Preparar la salsa vodka',
        'Cocínala ahora (unos 30 min) y déjala enfriar destapada: al montar tiene que estar templada o fría y bien espesa. Si la haces la víspera, guárdala en la nevera y sácala 1 h antes.');
    } else if (out.sauceId === 'carbonara') {
      add(t.bakeStart - 30 * MIN, 'sauce', 'Preparar la crema carbonara',
        'Dora el guanciale a fuego suave hasta que esté crujiente y resérvalo con su grasa. Bate las yemas con el queso y la pimienta y cuájalas al baño maría, sin parar de remover, hasta que espesen como unas natillas (unos 65 °C). Tápala y úsala en la próxima hora.');
    } else if (out.sauceId === 'bbq') {
      add(t.bakeStart - 90 * MIN, 'sauce', 'Preparar la salsa barbacoa',
        'Cuécela ahora 10–15 min a fuego suave y déjala enfriar: espesa al templarse. Si la haces antes, aguanta una semana en la nevera; sácala 1 h antes de montar.'
          + (out.ovenId === 'high' ? ' En el horno pizzero el azúcar se quema: capa muy fina, o un hilo por encima al sacar la pizza.' : ''),
        { alarm: false });
    } else if (out.sauceId === 'pesto') {
      add(t.bakeStart - 75 * MIN, 'sauce', 'Preparar el pesto',
        out.ovenId === 'high'
          ? 'Prepáralo ahora y tápalo con film pegado a la superficie para que no se oscurezca. En el horno pizzero la albahaca se quema: hornea la pizza en blanco y pon el pesto al sacarla.'
          : 'Prepáralo ahora y tápalo con film pegado a la superficie para que no se oscurezca. Úsalo a temperatura ambiente.',
        { alarm: false });
    } else {
      add(t.bakeStart - 75 * MIN, 'sauce', 'Preparar la salsa',
        out.ovenId === 'home' && !isPan && style.id !== 'napolitana'
          ? 'Prepárala ahora para que esté a temperatura ambiente al montar. Si queda aguada, redúcela 10 min a fuego suave.'
          : 'Prepárala ahora para que esté a temperatura ambiente al montar: nunca recién salida de la nevera.',
        { alarm: false });
    }

    if (style.id === 'parchis') {
      add(t.bakeStart - 15 * MIN, 'butter', 'Preparar la mantequilla de ajo',
        `Derrite ${Math.round(10 * out.n)} g de mantequilla con ${out.n > 2 ? '1/2 cdta' : '1/4 cdta'} de ajo en polvo, una pizca de sal y perejil seco. Al montar, deja 2 cm de borde sin salsa y píntalo con la mitad; la otra mitad, al sacar la pizza.`,
        { alarm: false });
    }
    const preheat = t.bakeStart - out.oven.preheatMin * MIN;
    let pre = out.ovenId === 'high'
      ? 'Enciéndelo al máximo (en hornos tipo Ariete, nivel 4–4,5). Necesita unos 30 min para que la piedra coja temperatura.'
      : isPan || style.id === 'letras'
        ? `Enciéndelo a 250${isPan ? '–275' : ''} °C arriba y abajo, con la rejilla en la posición más baja. Unos 45 min.`
        : 'Enciéndelo a 250–275 °C arriba y abajo, con una bandeja boca abajo en la posición más baja. Unos 45 min, para que la bandeja acumule calor.';
    pre += ' Saca también el queso de la nevera para que no entre frío al horno.';
    add(preheat, 'preheat', 'Precalentar el horno', pre,
      { alert: lightAlert ? '¡Saca el tupper del horno antes de encenderlo!' : null });

    const lastOut = t.bakeStart + out.n * t.bakeInfo.min * MIN;
    const inTray = isPan || style.id === 'letras';
    let bake = (inTray ? (isPan ? '' : 'Monta y hornea. ') : 'Estira, monta y hornea. ') + t.bakeInfo.text;
    if (out.n > 1 && !isPan) bake += ` Una detrás de otra, la última saldrá hacia las ${fmtClock(lastOut)}.`;
    add(t.bakeStart, 'bake', inTray ? (isPan ? 'Al horno' : 'Montar y hornear') : 'Estirar y hornear', bake);
    add(t.eat, 'eat', 'A comer', '', { alarm: false });
  }

  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function fmtG(g) { return String(round(g, 2)).replace('.', ','); }

  // ---------------------------------------------------------------------------
  // Algo ha cambiado: recalcular una masa en marcha
  // ---------------------------------------------------------------------------
  /**
   * res: resultado congelado de calculate() (masa en marcha). input: su entrada.
   * ch: { now, stage: 'pref'|'bulk'|'fridge'|'balls', since, temp, ovenLight, eat }
   * Devuelve { ok, steps (historia + nuevo plan), segments, note, warnings, eat, bakeStart, mode }.
   */
  function replan(res, input, ch) {
    const warnings = [];
    const warn = (level, text) => warnings.push({ level, text });
    const now = ch.now != null ? ch.now : Date.now();
    const T0 = Math.ceil(now / (5 * MIN)) * 5 * MIN;
    const bakeInfo = BAKE[res.ovenId][res.style.id] || BAKE.home[res.style.id];
    const eat = Number(ch.eat);
    const bakeStart = r5(eat - bakeInfo.min * MIN);
    const A = (bakeStart - now) / H;
    if (!(A >= 0.75)) {
      return { ok: false, warnings: [{ level: 'error', text: 'La nueva hora de comer está demasiado cerca: hacen falta al menos 45 min para precalentar y hornear.' }] };
    }
    const history = res.steps.filter(s => s.time <= now && s.key !== 'eat');
    const steps = [];
    const add = (time, key, title, detail, opts) => steps.push(Object.assign({ time, key, title, detail, alarm: true }, opts || {}));
    const Tn = Number(ch.temp);
    const light0 = !!ch.ovenLight && Tn <= 21;

    // --- El prefermento aún no se ha usado: se mueve el amasado final
    if (res.pref && ch.stage === 'pref' && now < res.pref.finalMix) {
      const delta = bakeStart - res.bakeStart;
      let finalMix = r5(res.pref.finalMix + delta);
      if (finalMix < T0) finalMix = T0;
      const shift = finalMix - res.pref.finalMix;
      res.steps.filter(s => s.time > now && !s.key.startsWith('pref') && s.key !== 'eat').forEach(s => {
        add(s.key === 'knead' ? finalMix : s.time + delta, s.key, s.title, s.detail, { alarm: s.alarm, minor: s.minor, alert: s.alert, stage: s.stage, duration: s.duration });
      });
      add(eat, 'eat', 'A comer', '', { alarm: false });
      let note;
      if (shift >= 2 * H) {
        add(T0, 'r-pref-fridge', `${res.pref.name} a la nevera ya`, `Así aguanta ${fmtHours(shift / H)} más sin pasarse.`);
        add(r5(finalMix - H), 'r-pref-out', `Sacar ${res.pref.the} de la nevera`, 'Una hora antes de amasar.');
        note = `Retrasado ${fmtHours(shift / H)}: ${res.pref.the} espera en la nevera.`;
      } else if (shift <= -2 * H) {
        note = `Adelantado ${fmtHours(-shift / H)}: ${res.pref.the} tendrá menos horas.`;
        warn('warn', `${cap(res.pref.the)} tendrá menos tiempo. ${light0 ? 'Ponlo ya en el horno apagado con la luz encendida para acelerarlo. ' : 'Ponlo en el sitio más cálido de la casa. '}Si al amasar aún no está listo, úsalo igualmente: la masa saldrá algo menos aromática.`);
        if (light0) add(T0, 'r-light', 'Al horno con la luz', `Mete ${res.pref.the} en el horno apagado con solo la luz encendida.`);
      } else {
        note = shift === 0 ? 'Sin cambios en el horario.' : `Horario movido ${fmtHours(Math.abs(shift) / H)}.`;
      }
      if (Tn !== res.fermT) warn('info', 'El cambio de temperatura afecta al prefermento: guíate por su aspecto. ' + res.pref.ready);
      const segments = res.segments.map(g => Object.assign({}, g, { from: g.from + delta, to: g.to + delta }));
      return finish({ note, mode: 'shift', segments });
    }

    // --- Masa ya amasada
    const stage = ch.stage === 'pref' ? 'bulk' : ch.stage;
    const since = Math.min(Number(ch.since) || now, now);
    const W = res.targetWork != null ? res.targetWork : work(res.segments, Infinity);
    let Tb = light0 ? 24 : Tn;
    const fromFridge = stage === 'fridge';
    const sinceRate = fromFridge ? FRIDGE_AT_20 : rate(Tb);
    const D = work(res.segments, since) + Math.max(0, now - since) / H * sinceRate;
    const Rem = Math.max(0, W - D);
    let ra = rate(Tb);
    const rf = FRIDGE_AT_20;
    const tol = Math.max(0.75, 0.12 * A);
    let need = Rem / ra;
    let x = 0, mode = 'keep', readyAt = null;
    const minTail = 2.5;

    if (A > need + tol) {
      mode = 'slow';
      x = (ra * A - Rem) / (ra - rf);
      if (A - x < minTail) {
        x = Math.max(0, A - minTail);
        const over = (D + x * rf + (A - x) * ra - W) / W;
        if (over > 0.15) warn('warn', 'Aun con la nevera, la masa va adelantada y puede llegar algo pasada. Hornéala en cuanto pase la prueba del dedo.');
      }
      if (x < 1) { mode = 'keep'; x = 0; }
    } else if (A < need - tol) {
      if (ch.ovenLight && Tb < 24) { Tb = 24; ra = rate(24); need = Rem / ra; }
      if (A < need - tol) {
        mode = 'late';
        readyAt = now + need * H;
        warn('warn', `La masa no llegará a su punto a tiempo: calculo que estará lista hacia las ${fmtClock(readyAt)}. Puedes hornear a tu hora con una masa algo menos aireada, o retrasar la cena.`);
      } else mode = 'fast';
    }
    const light = !!ch.ovenLight && Tb === 24 && Tn < 24;
    const isPan = res.style.shape === 'pan';
    const what = stage === 'balls' ? (isPan ? (res.style.id === 'detroit' ? 'el molde' : 'la bandeja') : 'las bolas') : 'la masa';

    let ambStart = now;
    let outStep = null;
    if (x > 0) {
      if (fromFridge) add(T0, 'r-stay', 'Sigue en la nevera', `Déjala en la nevera ${fmtHours(x)} más para frenarla.`, { alarm: false });
      else add(T0, 'r-fridge-in', 'A la nevera ya', `Mete ${what} en la nevera, bien tapada, durante ${fmtHours(x)}. Así frenas la fermentación.`);
      ambStart = r5(now + x * H);
      add(ambStart, 'r-fridge-out', 'Sacar de la nevera',
        `Saca ${what} de la nevera${light ? ' y métela en el horno apagado con la luz encendida' : ''}. Necesita ${fmtHours((bakeStart - ambStart) / H)} a temperatura ambiente antes del horno.`);
      outStep = steps[steps.length - 1];
    } else if (fromFridge) {
      ambStart = T0;
      add(T0, 'r-fridge-out', 'Sacar de la nevera ya', `Saca ${what} de la nevera${light ? ' y métela en el horno apagado con la luz encendida' : ''}.`);
      outStep = steps[steps.length - 1];
    } else if (light && mode !== 'keep') {
      add(T0, 'r-light', 'Al horno con la luz', `Mete ${what} en el horno apagado con solo la luz encendida (~24 °C) para acelerar la fermentación.`);
    }

    let ballTime = null;
    if (stage !== 'balls') {
      const cold = x > 0 || fromFridge;
      const off = ballingOffset(Tb) + (cold ? 0.5 : 0);
      ballTime = Math.max(r5(bakeStart - off * H), Math.ceil(ambStart / (5 * MIN)) * 5 * MIN);
      if (ballTime < T0) ballTime = T0;
      // Si se bolea justo al sacarla de la nevera, es un único paso
      const merged = outStep && ballTime === outStep.time;
      if (merged) steps.splice(steps.indexOf(outStep), 1);
      const b = ballStep(res, merged, null);
      add(ballTime, 'r-ball', ballTime <= T0 ? `${b.title} ahora` : b.title, b.text + (light && merged ? ' Después, al horno apagado con la luz encendida.' : ''));
    }
    tailSteps(res, input, { bakeStart, eat, bakeInfo }, add, light);

    const segments = [{ from: res.fermStart, to: now, work: D }];
    if (x > 0) segments.push({ from: now, to: ambStart, fridge: true });
    segments.push({ from: ambStart, to: bakeStart, T: Tb });

    const note = {
      keep: 'Va bien: sigue el horario sin nevera extra.',
      slow: `Le sobra tiempo: ${fmtHours(x)} de nevera para frenarla.`,
      fast: 'Le falta tiempo: al horno con la luz para acelerarla.',
      late: `Le falta tiempo: estará lista hacia las ${readyAt ? fmtClock(readyAt) : ''}.`,
    }[mode];
    return finish({ note, mode, segments, x, readyAt, fermT: Tb, useLight: light });

    function finish(extra) {
      steps.sort((a, b) => a.time - b.time);
      return Object.assign({ ok: true, steps: history.concat(steps), warnings, eat, bakeStart }, extra);
    }
  }

  /** Etapa en la que debería estar la masa según el plan, y desde cuándo. */
  function stageAt(res, now) {
    if (res.pref && now < res.pref.finalMix) return { stage: 'pref', since: res.pref.start };
    let cur = { stage: 'bulk', since: res.fermStart || now };
    res.steps.forEach(s => {
      if (s.time > now) return;
      if (s.key === 'fridge-in' || s.key === 'r-fridge-in') cur = { stage: 'fridge', since: s.time };
      else if (s.key === 'r-fridge-out' || s.key === 'r-light') cur = { stage: cur.stage === 'fridge' ? 'bulk' : cur.stage, since: s.time };
      else if (s.key === 'ball' || s.key === 'r-ball') cur = { stage: 'balls', since: s.time };
    });
    return cur;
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
    const yolks = Math.max(2, Math.round(f));
    const guanciale = Math.round(35 * f / 5) * 5;
    const bbqSauce = Math.round(60 * f * sauceMult / 5) * 5;
    const bbqBatch = Math.max(bbqSauce, 200);
    const vodka = Math.round(95 * f * sauceMult / 5) * 5;
    const vodkaBatch = Math.max(vodka, 300);
    const g = (x) => `${Math.max(1, Math.round(x))} g`;
    const pesto = Math.round(45 * f * sauceMult / 5) * 5;
    const pestoBatch = Math.max(pesto, 150);
    const chain = !!out.style.chain;
    const chainTomato = Math.round(70 * f / 5) * 5;
    const sauces = [
      ...(chain ? [{
        id: 'cadena', name: 'Tomate estilo reparto',
        best: out.sauceId === 'tomato', badge: 'Recomendada para este estilo',
        note: 'Más dulce y especiada que la napolitana, como la de las pizzerías de reparto. Mezcla en frío y deja reposar 30 min para que el orégano suelte sabor; si queda aguada, redúcela 5 min.',
        items: [
          [`${chainTomato} g`, 'tomate triturado fino'],
          [`${Math.max(5, Math.round(chainTomato * 0.15 / 5) * 5)} g`, 'tomate concentrado'],
          [`${round(chainTomato * 0.03, 1).toString().replace('.', ',')} g`, 'azúcar'],
          [`${round(chainTomato * 0.01, 1).toString().replace('.', ',')} g`, 'sal'],
          [fmtTsp(chainTomato / 150), 'orégano seco'],
          [fmtTsp(chainTomato / 400), 'ajo en polvo'],
          [fmtTsp(chainTomato / 600), 'albahaca seca'],
          [`${Math.round(chainTomato * 0.04)} ml`, 'aceite de oliva suave'],
        ],
      }] : []),
      {
        id: 'napoletana', name: 'Salsa napolitana cruda',
        best: out.ovenId === 'high' && !chain,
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
        best: out.ovenId === 'home' && !chain,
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
        id: 'vodka', name: 'Salsa vodka',
        best: out.sauceId === 'vodka', badge: 'La que has elegido',
        note: (vodka < vodkaBatch
          ? `Cantidades para ${vodkaBatch} g, porque menos es difícil de cocinar: usa ${vodka} g y guarda el resto para pasta. `
          : `Salen unos ${vodka} g. `)
          + 'Pocha la chalota y el ajo en la mantequilla con la guindilla, añade el concentrado y fríelo 3–4 min hasta que oscurezca. Echa el vodka, deja que reduzca a la mitad, añade el tomate y cuece 15–20 min a fuego suave. Fuera del fuego, la nata y el parmesano. Tiene que quedar más espesa que para pasta, y se usa templada o fría. Sin alcohol: cambia el vodka por agua con unas gotas de limón.',
        items: [
          [g(vodkaBatch * 0.75), 'tomate triturado'],
          [g(vodkaBatch * 0.12), 'tomate concentrado'],
          [`${Math.round(vodkaBatch * 0.10)} ml`, 'vodka'],
          [`${Math.round(vodkaBatch * 0.15)} ml`, 'nata para cocinar'],
          [g(vodkaBatch * 0.08), 'parmesano rallado'],
          [g(vodkaBatch * 0.05), 'mantequilla'],
          [vodkaBatch <= 400 ? '1/2' : `${Math.ceil(vodkaBatch / 400)}`, vodkaBatch <= 400 ? 'chalota (o 1/4 de cebolla), picada fina' : 'chalotas (o media cebolla por cada una), picadas finas'],
          [`${Math.max(1, Math.round(vodkaBatch / 250))} ${Math.round(vodkaBatch / 250) > 1 ? 'dientes' : 'diente'}`, 'de ajo'],
          ['1 pizca', 'guindilla en copos'],
          ['al gusto', 'sal'],
        ],
      },
      {
        id: 'pesto', name: 'Pesto genovés',
        best: out.sauceId === 'pesto', badge: 'La que has elegido',
        note: (pesto < pestoBatch
          ? `Cantidades para ${pestoBatch} g, lo mínimo para que la batidora lo triture bien: usa ${pesto} g y guarda el resto en un tarro cubierto de aceite. `
          : `Salen unos ${pesto} g. `)
          + 'Tritura el ajo, los piñones y la sal; añade la albahaca seca (bien escurrida si la lavas) y tritura a golpes cortos con el aceite, para que no se caliente y ennegrezca. Al final, los quesos. '
          + (out.ovenId === 'high'
            ? 'En el horno pizzero la albahaca se quema: hornea con mozzarella (y si quieres un poco de ricotta o nata) y pon el pesto a cucharadas al sacarla.'
            : 'En el horno de casa puedes usarlo como base, en capa fina; o, para más aroma, ponerlo a cucharadas al sacar la pizza.'),
        items: [
          [`${Math.max(1, Math.round(pestoBatch * 0.25))} g`, 'albahaca fresca, solo las hojas'],
          [`${Math.round(pestoBatch * 0.45)} ml`, 'aceite de oliva virgen extra (suave)'],
          [`${Math.max(1, Math.round(pestoBatch * 0.15))} g`, 'parmesano rallado'],
          [`${Math.max(1, Math.round(pestoBatch * 0.08))} g`, 'pecorino rallado (o más parmesano)'],
          [`${Math.max(1, Math.round(pestoBatch * 0.08))} g`, 'piñones'],
          [pestoBatch <= 250 ? '1/2' : `${Math.round(pestoBatch / 250)}`, pestoBatch <= 250 ? 'diente de ajo, sin el germen' : 'dientes de ajo, sin el germen'],
          ['1 pizca', 'sal gorda'],
        ],
      },
      {
        id: 'carbonara', name: 'Crema carbonara',
        best: out.sauceId === 'carbonara', badge: 'La que has elegido',
        note: 'La de verdad no lleva nata: solo yema, queso, pimienta y guanciale. '
          + 'Hornea la pizza en blanco, con mozzarella (mejor fior di latte bien escurrida) y la mitad del guanciale. Al sacarla, pon la crema a cucharadas, el resto del guanciale crujiente y más pimienta. Si la metes en el horno, el huevo se cuaja y queda seco. '
          + 'Al baño maría la yema se pasteuriza: no la sirvas sin cuajar si comen niños, embarazadas o mayores. Si no encuentras guanciale, usa panceta curada en tiras gruesas.',
        items: [
          [`${yolks}`, 'yemas de huevo'],
          [`${yolks * 15} g`, 'pecorino romano rallado fino'],
          [`${yolks * 5} g`, 'parmesano rallado fino'],
          ['abundante', 'pimienta negra recién molida'],
          [`${Math.max(1, Math.round(yolks / 2))} cda`, 'grasa del guanciale, tibia'],
          [`${guanciale} g`, 'guanciale en tiras'],
        ],
      },
      {
        id: 'barbacoa', name: 'Salsa barbacoa casera',
        best: out.sauceId === 'bbq', badge: 'La que has elegido',
        note: (bbqSauce < bbqBatch
          ? `Cantidades para ${bbqBatch} g, porque menos se pega en el cazo: usa ${bbqSauce} g y guarda el resto en un tarro (dura una semana en la nevera). `
          : `Salen unos ${bbqSauce} g. `)
          + 'Mezcla todo en un cazo y cuece 10–15 min a fuego suave, removiendo, hasta que nape la cuchara; al enfriar espesa más. Va muy bien con pollo, bacon, cebolla morada y mozzarella con algo de queso ahumado. '
          + (out.ovenId === 'high'
            ? 'En el horno pizzero el azúcar se quema enseguida: extiéndela en capa muy fina, o pon solo mozzarella y un hilo de barbacoa al sacarla.'
            : 'Extiéndela en capa fina: es más dulce e intensa que el tomate.'),
        items: [
          [`${Math.round(bbqBatch * 0.70)} g`, 'kétchup'],
          [`${Math.round(bbqBatch * 0.12)} g`, 'azúcar moreno'],
          [`${Math.round(bbqBatch * 0.10)} ml`, 'vinagre de manzana'],
          [`${Math.round(bbqBatch * 0.05)} g`, 'miel'],
          [`${Math.round(bbqBatch * 0.05)} g`, 'mostaza'],
          [`${Math.round(bbqBatch * 0.04)} ml`, 'salsa Worcestershire (o salsa de soja)'],
          [fmtTsp(bbqBatch / 200), 'pimentón ahumado'],
          [fmtTsp(bbqBatch / 400), 'ajo en polvo'],
          ['al gusto', 'sal, pimienta negra y una pizca de cayena'],
        ],
      },
      {
        id: 'bbq', name: 'Base blanca cremosa BBQ',
        best: false,
        note: 'Para pizzas de bacon o pepperoni crujiente. Extiende una capa fina para no ablandar la masa. Vale la barbacoa comprada o la casera de arriba.',
        items: [
          [`${Math.round(bbq * 0.6)} g`, 'nata para cocinar (18 % M.G.)'],
          [`${Math.round(bbq * 0.4)} g`, 'salsa barbacoa'],
        ],
      },
    ];

    const lowG = Math.round((out.style.id === 'detroit' ? 230 : out.style.chain ? 115 : out.style.id === 'ny' ? 110 : out.style.id === 'romana' ? 90 : 85) * f / 5) * 5;
    const freshG = Math.round(lowG * 1.15 / 5) * 5;
    const cheese = { low: lowG, fresh: freshG };
    return { sauces, cheese, isPan, classics: chain ? classics(out) : [] };
  }

  /** Pizzas clásicas de reparto: cantidades para una pizza del tamaño elegido. */
  function classics(out) {
    const k = areaFactor(out);
    const g = (x) => `${Math.max(5, Math.round(x * k / 5) * 5)} g`;
    const ml = (x) => `${Math.max(5, Math.round(x * k / 5) * 5)} ml`;
    const tom = [g(70), 'tomate estilo reparto'];
    return [
      {
        id: 'margarita', name: 'Margarita',
        items: [[g(80), 'tomate estilo reparto'], [g(125), 'mozzarella rallada'], ['1 pizca', 'orégano seco']],
        note: 'La base de todas: algo más de tomate y de queso, y nada más. Con el queso hasta casi el borde. Si tienes albahaca fresca, unas hojas al sacarla.',
      },
      {
        id: 'barbacoa', name: 'Barbacoa',
        items: [[g(60), 'salsa barbacoa (en vez de tomate)'], [g(110), 'mozzarella rallada'], [g(70), 'carne picada de ternera o mixta'], [g(40), 'bacon en tiras'], [g(30), 'cebolla en juliana fina']],
        note: 'Sofríe antes la carne picada con sal y pimienta, desmenuzada y bien escurrida de grasa. Un hilo más de barbacoa al sacarla.',
      },
      {
        id: 'carbonara-cremosa', name: 'Carbonara cremosa',
        items: [[ml(60), 'nata para cocinar (en vez de tomate)'], [g(10), 'parmesano, mezclado con la nata'], [g(100), 'mozzarella rallada'], [g(50), 'bacon en tiras'], [g(50), 'champiñón laminado fino'], [g(30), 'cebolla en juliana fina']],
        note: 'La versión de las cadenas: base de nata, sin huevo. Pimienta negra al sacarla.',
      },
      {
        id: 'cuatro-quesos', name: 'Cuatro quesos',
        items: [tom, [g(70), 'mozzarella rallada'], [g(30), 'emmental rallado'], [g(30), 'cheddar rallado'], [g(25), 'queso azul en trocitos']],
        note: 'El azul, repartido en trocitos pequeños: si no, domina todo. Un poco de orégano al sacarla.',
      },
      {
        id: 'jamon-queso', name: 'Jamón y queso',
        items: [tom, [g(110), 'mozzarella rallada'], [g(70), 'jamón york en tiras o en lonchas troceadas'], ['1 pizca', 'orégano seco']],
        note: 'La más sencilla: el jamón repartido por encima del queso para que se tueste un poco en los bordes. Si te gusta más jugosa, ponlo debajo del queso.',
      },
      {
        id: 'hawaiana', name: 'Hawaiana',
        items: [tom, [g(100), 'mozzarella rallada'], [g(60), 'jamón york en tiras'], [g(70), 'piña en almíbar, muy escurrida']],
        note: 'Seca bien la piña con papel de cocina: si no, encharca la pizza.',
      },
      {
        id: 'pepperoni', name: 'Pepperoni',
        items: [tom, [g(110), 'mozzarella rallada'], [g(45), 'pepperoni en lonchas finas']],
        note: 'El pepperoni encima del queso, sin solaparlo mucho: se riza y suelta su grasa. Para la doble, el doble de pepperoni y un poco más de queso.',
      },
      {
        id: 'vegetal', name: 'Vegetal',
        items: [tom, [g(100), 'mozzarella rallada'], [g(40), 'champiñón laminado'], [g(30), 'pimiento verde en tiras finas'], [g(30), 'cebolla en juliana'], [g(40), 'tomate natural en rodajas finas'], [g(20), 'aceitunas negras en rodajas']],
        note: 'Corta todo muy fino: en 10 min de horno las verduras gruesas quedan crudas y sueltan agua.',
      },
      {
        id: 'pollo', name: 'Pollo y bacon',
        items: [tom, [g(100), 'mozzarella rallada'], [g(60), 'pollo asado o a la plancha, desmigado'], [g(35), 'bacon en tiras'], [g(30), 'cebolla morada en juliana'], [g(30), 'maíz dulce escurrido']],
        note: 'El pollo ya cocinado y desmigado fino. Queda muy bien cambiando el tomate por barbacoa.',
      },
    ];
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
    STYLES, OVENS, BAKE, YEAST_TYPES, PREFERMENTS, TABLE, TABLE_T, TABLE_H, MEASURED, FIT,
    yeastFormula, yeastPct, tableLookup, fridgeFactor, yeastMeasure, waterAdvice,
    ambientLimit, calculate, toppings, diameterFor, fmtHours, fmtClock,
    recommendedHours, minHoursAt, replan, stageAt, rate, work,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PM;
  else root.PM = PM;
})(typeof window !== 'undefined' ? window : globalThis);
