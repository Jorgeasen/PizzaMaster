// Tests del motor de cálculo. Ejecutar con: node --test tests/
const test = require('node:test');
const assert = require('node:assert');
const PM = require('../calc.js');

const H = 3600e3;
const base = (over = {}) => Object.assign({
  style: 'napolitana', count: 4, ballWeight: 250, hydration: 65, oven: 'high', kneading: 'mixer',
  yeastType: 'instant', temp: 22, ovenLight: false, cheese: 'low', strategy: 'auto',
  start: Date.UTC(2026, 11, 7, 9, 0), eat: Date.UTC(2026, 11, 7, 21, 0),
}, over);

test('los pesos suman el total de masa', () => {
  const r = PM.calculate(base());
  const w = r.weights;
  const sum = w.flour + w.water + w.salt + w.oil + w.sugar + w.yeast;
  assert.ok(Math.abs(sum - 1000) <= 2, `suma ${sum}`);
});

test('porcentaje panadero: agua y sal sobre harina', () => {
  const r = PM.calculate(base({ style: 'ny', oven: 'home', ballWeight: 450, hydration: 62 }));
  assert.ok(Math.abs(r.weights.water / r.weights.flour - 0.62) < 0.005);
  assert.ok(Math.abs(r.weights.salt / r.weights.flour - 0.025) < 0.002);
  assert.ok(r.weights.oil > 0 && r.weights.sugar > 0);
});

test('la tabla reproduce las mediciones reales dentro de un margen razonable', () => {
  for (const m of PM.MEASURED) {
    const { pct } = PM.yeastPct(m.T, m.h);
    const ratio = pct / m.pct;
    assert.ok(ratio > 0.6 && ratio < 1.5, `${m.T}°C ${m.h}h: ${pct.toFixed(3)} vs ${m.pct}`);
  }
});

test('a 26 °C y 12 h ya no se pasa de levadura', () => {
  const { pct } = PM.yeastPct(26, 12);
  assert.ok(pct < 0.08, `pct ${pct}`);
});

test('menos levadura con más calor y con más horas', () => {
  let prev = Infinity;
  for (const T of [12, 15, 17, 20, 23, 26, 29, 31]) {
    const { pct } = PM.yeastPct(T, 10);
    assert.ok(pct < prev, `T=${T}`);
    prev = pct;
  }
  prev = Infinity;
  for (const h of [2.5, 3, 4, 6, 9, 12, 18, 24, 36, 48]) {
    const { pct } = PM.yeastPct(22, h);
    assert.ok(pct < prev, `h=${h}`);
    prev = pct;
  }
});

test('sin saltos al salir de la tabla', () => {
  const a = PM.yeastPct(26, 24).pct, b = PM.yeastPct(26.01, 24).pct;
  assert.ok(Math.abs(a - b) / a < 0.01);
  const c = PM.yeastPct(22, 24).pct, d = PM.yeastPct(22, 24.05).pct;
  assert.ok(Math.abs(c - d) / c < 0.01);
  assert.equal(PM.yeastPct(22, 30).source, 'fórmula');
  assert.equal(PM.yeastPct(22, 10).source, 'tabla');
});

test('auto elige mixta en fermentaciones largas y calurosas', () => {
  const r = PM.calculate(base({ temp: 26, eat: Date.UTC(2026, 11, 8, 21, 0) }));
  assert.equal(r.strategy, 'mixed');
  assert.ok(r.fridgeH > 20);
  assert.ok(r.steps.some(s => s.key === 'fridge-in'));
  const order = r.steps.map(s => s.key);
  assert.ok(order.indexOf('fridge-in') < order.indexOf('ball'));
});

test('mixta usa menos horas equivalentes que todo a ambiente', () => {
  const amb = PM.calculate(base({ temp: 22, strategy: 'ambient' }));
  const mix = PM.calculate(base({ temp: 22, strategy: 'mixed' }));
  assert.equal(mix.strategy, 'mixed');
  assert.ok(mix.hEff < amb.hEff);
  assert.ok(mix.weights.yeast > amb.weights.yeast);
});

test('mixta sin tiempo suficiente cae a ambiente con aviso', () => {
  const r = PM.calculate(base({ strategy: 'mixed', eat: Date.UTC(2026, 11, 7, 15, 0) }));
  assert.equal(r.strategy, 'ambient');
  assert.ok(r.warnings.some(w => w.level === 'warn'));
});

test('tiempo imposible da error', () => {
  const r = PM.calculate(base({ eat: Date.UTC(2026, 11, 7, 10, 30) }));
  assert.equal(r.ok, false);
  assert.ok(r.warnings.some(w => w.level === 'error'));
  const r2 = PM.calculate(base({ eat: Date.UTC(2026, 11, 7, 8, 0) }));
  assert.equal(r2.ok, false);
});

test('boleado: mitad del tiempo si hay menos de 5 h', () => {
  const r = PM.calculate(base({ eat: Date.UTC(2026, 11, 7, 13, 0) }));
  const ball = r.steps.find(s => s.key === 'ball');
  const bake = r.steps.find(s => s.key === 'bake');
  const off = (bake.time - ball.time) / H;
  assert.ok(off >= 1.7 && off <= 2.1, `off ${off}`);
});

test('boleado según temperatura con tiempo de sobra', () => {
  const offAt = (temp) => {
    const r = PM.calculate(base({ temp, strategy: 'ambient' }));
    const ball = r.steps.find(s => s.key === 'ball');
    const bake = r.steps.find(s => s.key === 'bake');
    return (bake.time - ball.time) / H;
  };
  assert.equal(offAt(26), 3.75);
  assert.equal(offAt(22), 3.5);
  assert.equal(offAt(18), 4.75);
});

test('luz del horno: fermenta a 24 °C y avisa al precalentar', () => {
  const r = PM.calculate(base({ temp: 17, ovenLight: true }));
  assert.equal(r.fermT, 24);
  const pre = r.steps.find(s => s.key === 'preheat');
  assert.ok(pre.alert && /tupper/i.test(pre.alert));
});

test('estilos en molde fuerzan horno de casa y usan área de bandeja', () => {
  const r = PM.calculate(base({ style: 'detroit', oven: 'high', hydration: 72, count: 1, panL: 35, panW: 25 }));
  assert.equal(r.ovenId, 'home');
  assert.equal(r.unitWeight, Math.round(35 * 25 * 0.5));
});

test('New York en horno pizzero sin azúcar', () => {
  const r = PM.calculate(base({ style: 'ny', oven: 'high', hydration: 62 }));
  assert.equal(r.weights.sugar, 0);
});

test('tipos de levadura', () => {
  const a = PM.calculate(base({ yeastType: 'instant' }));
  const f = PM.calculate(base({ yeastType: 'fresh' }));
  const ac = PM.calculate(base({ yeastType: 'active' }));
  assert.ok(Math.abs(f.weights.yeast / a.weights.yeast - 3) < 0.1);
  assert.ok(Math.abs(ac.weights.yeast / a.weights.yeast - 1.25) < 0.1);
});

test('dilución para cantidades diminutas', () => {
  const r = PM.calculate(base({ temp: 26, count: 1, eat: Date.UTC(2026, 11, 7, 21, 0), strategy: 'ambient' }));
  assert.ok(r.weights.yeast < 0.3);
  assert.ok(r.dilution && r.dilution.mix >= 1);
});

test('agua: recomendaciones por temperatura', () => {
  assert.match(PM.waterAdvice(26, 'mixer').text, /nevera/);
  assert.match(PM.waterAdvice(22, 'mixer').text, /fresca/);
  assert.match(PM.waterAdvice(18, 'hand').text, /templada/);
});

test('reserva 15 % de agua con amasadora e hidratación alta', () => {
  const r = PM.calculate(base({ hydration: 70 }));
  assert.equal(r.waterReserve, Math.round(r.weights.water * 0.15));
  const r2 = PM.calculate(base({ hydration: 65 }));
  assert.equal(r2.waterReserve, undefined);
});

test('el cronograma está ordenado y termina en la hora de comer', () => {
  const r = PM.calculate(base({ cheese: 'fresh', ovenLight: true, temp: 18 }));
  for (let i = 1; i < r.steps.length; i++) assert.ok(r.steps[i].time >= r.steps[i - 1].time);
  assert.equal(r.steps[r.steps.length - 1].key, 'eat');
  assert.ok(r.steps.some(s => s.key === 'drain'));
});

test('toppings escalan con el número de pizzas', () => {
  const one = PM.toppings(PM.calculate(base({ count: 1 })));
  const four = PM.toppings(PM.calculate(base({ count: 4 })));
  const t1 = parseInt(one.sauces[0].items[0][0]), t4 = parseInt(four.sauces[0].items[0][0]);
  assert.ok(Math.abs(t4 / t1 - 4) < 0.3);
});

test('medidas caseras', () => {
  assert.match(PM.yeastMeasure(0.05, 'instant'), /dilución/);
  assert.match(PM.yeastMeasure(0.3, 'instant'), /pizca/);
  assert.match(PM.yeastMeasure(1.55, 'instant'), /1\/2 cucharadita/);
  assert.match(PM.yeastMeasure(12, 'fresh'), /medio cubo/);
});

test('los pliegues nunca caen después de meter la masa en la nevera', () => {
  const r = PM.calculate(base({ style: 'detroit', hydration: 72, count: 1, temp: 17, ovenLight: true, strategy: 'mixed', eat: Date.UTC(2026, 11, 8, 21, 0) }));
  const fridge = r.steps.find(s => s.key === 'fridge-in');
  const folds = r.steps.filter(s => s.key.startsWith('fold'));
  assert.equal(folds.length, 3);
  folds.forEach(f => assert.ok(f.time < fridge.time));
});

// ---------------------------------------------------------------------------
// Prefermentos
// ---------------------------------------------------------------------------
const day2 = (h, m = 0) => Date.UTC(2026, 11, 8, h, m);

test('poolish: reparte harina y agua y suma el total', () => {
  const r = PM.calculate(base({ preferment: 'poolish', prefPct: 30, start: Date.UTC(2026, 11, 7, 21, 0), eat: day2(21) }));
  assert.ok(r.ok, JSON.stringify(r.warnings));
  assert.equal(r.pref.flour, Math.round(r.weights.flour * 0.3));
  assert.equal(r.pref.water, r.pref.flour); // 100 % de hidratación
  assert.equal(r.final.flour + r.pref.flour, r.weights.flour);
  assert.equal(r.final.water + r.pref.water, r.weights.water);
  assert.ok(r.final.yeast > 0, 'con 30 % de poolish hace falta algo de levadura en la masa final');
  const keys = r.steps.map(s => s.key);
  assert.ok(keys.indexOf('pref') < keys.indexOf('knead'));
  assert.equal(r.steps.find(s => s.key === 'knead').title, 'Amasado final');
});

test('biga al 50 % o más: sin levadura en la masa final', () => {
  const r = PM.calculate(base({ preferment: 'biga', prefPct: 60, start: Date.UTC(2026, 11, 7, 18, 0), eat: day2(21) }));
  assert.ok(r.ok);
  assert.equal(r.final.yeast, 0);
  assert.equal(r.pref.water, Math.round(r.pref.flour * 0.45));
});

test('prefermento sin horas suficientes da error con hora límite', () => {
  const r = PM.calculate(base({ preferment: 'biga', start: Date.UTC(2026, 11, 7, 9, 0), eat: Date.UTC(2026, 11, 7, 21, 0) }));
  assert.equal(r.ok, false);
  assert.ok(r.warnings.some(w => w.level === 'error' && /biga/.test(w.text)));
});

test('prefermento largo con calor va a la nevera', () => {
  const r = PM.calculate(base({ preferment: 'poolish', temp: 26, start: Date.UTC(2026, 11, 7, 9, 0), eat: day2(21) }));
  assert.ok(r.pref.fridgeH > 0);
  assert.ok(r.steps.some(s => s.key === 'pref-fridge') && r.steps.some(s => s.key === 'pref-out'));
});

test('más horas de prefermento, menos levadura en él', () => {
  const a = PM.calculate(base({ preferment: 'poolish', temp: 20, start: day2(1), eat: day2(21) }));
  assert.equal(a.pref.fridgeH, 0);
  const b = PM.calculate(base({ preferment: 'poolish', temp: 20, start: Date.UTC(2026, 11, 8, 5, 0), eat: day2(21) }));
  assert.ok(a.pref.yeastPct < b.pref.yeastPct);
});

// ---------------------------------------------------------------------------
// ¿Cuándo empiezo?
// ---------------------------------------------------------------------------
test('hora límite: empezar justo entonces no da error y un poco después sí', () => {
  const eat = Date.UTC(2026, 11, 7, 21, 0);
  const r = PM.calculate(base({ eat }));
  assert.ok(r.latestStart < eat);
  const atLimit = PM.calculate(base({ eat, start: r.latestStart }));
  assert.ok(atLimit.ok, JSON.stringify(atLimit.warnings));
  const late = PM.calculate(base({ eat, start: r.latestStart + 90 * 60e3 }));
  assert.ok(!late.ok || late.pct.yeast > 1.5);
});

test('duración recomendada por estilo y prefermento', () => {
  assert.equal(PM.recommendedHours('napolitana'), 24);
  assert.equal(PM.recommendedHours('detroit'), 8);
  assert.equal(PM.recommendedHours('ny', 'biga'), 24);
});

// ---------------------------------------------------------------------------
// Algo ha cambiado
// ---------------------------------------------------------------------------
const H_ = 3600e3;
function started(over) {
  const input = base(Object.assign({ temp: 22, strategy: 'ambient' }, over));
  return { input, res: PM.calculate(input) };
}

test('sin cambios: el plan sigue a temperatura ambiente', () => {
  const { input, res } = started();
  const now = res.fermStart + 2 * H_;
  const p = PM.replan(res, input, { now, stage: 'bulk', since: res.fermStart, temp: 22, eat: res.eat });
  assert.ok(p.ok);
  assert.equal(p.mode, 'keep');
});

test('cena 4 h más tarde: mete la masa en la nevera', () => {
  const { input, res } = started();
  const now = res.fermStart + 3 * H_;
  const p = PM.replan(res, input, { now, stage: 'bulk', since: res.fermStart, temp: 22, eat: res.eat + 4 * H_ });
  assert.equal(p.mode, 'slow');
  assert.ok(p.x > 3);
  const fin = p.steps.find(s => s.key === 'r-fridge-in');
  const fout = p.steps.find(s => s.key === 'r-fridge-out');
  assert.ok(fin && fout && fout.time > fin.time);
  const ball = p.steps.find(s => s.key === 'r-ball');
  assert.ok(ball.time >= fout.time);
  assert.equal(p.steps[p.steps.length - 1].key, 'eat');
  assert.equal(p.steps[p.steps.length - 1].time, res.eat + 4 * H_);
});

test('cena adelantada con luz en el horno: acelera con la luz', () => {
  const { input, res } = started({ temp: 22, ovenLight: true });
  const now = res.fermStart + 2 * H_;
  const p = PM.replan(res, input, { now, stage: 'bulk', since: res.fermStart, temp: 22, ovenLight: true, eat: res.eat - 2 * H_ });
  assert.ok(['fast', 'late'].includes(p.mode));
  assert.ok(p.steps.some(s => s.key === 'r-light'));
  const pre = p.steps.find(s => s.key === 'preheat');
  assert.ok(pre.alert);
});

test('cena muy adelantada: avisa de que no llega', () => {
  const { input, res } = started();
  const now = res.fermStart + 1 * H_;
  const p = PM.replan(res, input, { now, stage: 'bulk', since: res.fermStart, temp: 22, eat: now + 3 * H_ });
  assert.equal(p.mode, 'late');
  assert.ok(p.readyAt > now);
});

test('ola de calor: va adelantada y frena con nevera', () => {
  const { input, res } = started({ temp: 20 });
  const now = res.fermStart + 4 * H_;
  const p = PM.replan(res, input, { now, stage: 'bulk', since: res.fermStart, temp: 28, eat: res.eat });
  assert.equal(p.mode, 'slow');
});

test('desde la nevera y va retrasada: sacar ya', () => {
  const input = base({ temp: 22, strategy: 'mixed', eat: Date.UTC(2026, 11, 8, 21, 0) });
  const res = PM.calculate(input);
  const fin = res.steps.find(s => s.key === 'fridge-in').time;
  const now = fin + 10 * H_;
  const p = PM.replan(res, input, { now, stage: 'fridge', since: fin, temp: 22, eat: now + 5 * H_ });
  assert.ok(p.steps.some(s => s.key === 'r-fridge-out' && s.time <= now + 5 * 60e3));
});

test('replan dos veces seguidas mantiene la coherencia', () => {
  const { input, res } = started();
  const now1 = res.fermStart + 2 * H_;
  const p1 = PM.replan(res, input, { now: now1, stage: 'bulk', since: res.fermStart, temp: 22, eat: res.eat + 3 * H_ });
  const res2 = Object.assign({}, res, { steps: p1.steps, segments: p1.segments, eat: p1.eat, bakeStart: p1.bakeStart });
  const now2 = now1 + 1 * H_;
  const st = PM.stageAt(res2, now2);
  assert.equal(st.stage, 'fridge');
  const p2 = PM.replan(res2, input, { now: now2, stage: st.stage, since: st.since, temp: 22, eat: p1.eat });
  assert.ok(p2.ok);
  assert.ok(['keep', 'slow'].includes(p2.mode), p2.mode);
});

test('prefermento sin usar: retrasar la cena lo manda a la nevera', () => {
  const input = base({ preferment: 'poolish', start: Date.UTC(2026, 11, 7, 21, 0), eat: day2(21) });
  const res = PM.calculate(input);
  const now = res.pref.start + 2 * H_;
  const p = PM.replan(res, input, { now, stage: 'pref', since: res.pref.start, temp: 22, eat: res.eat + 5 * H_ });
  assert.ok(p.ok);
  assert.ok(p.steps.some(s => s.key === 'r-pref-fridge'));
  const knead = p.steps.find(s => s.key === 'knead' && s.time > now);
  assert.equal(knead.time, res.pref.finalMix + 5 * H_);
});

test('si se bolea al sacar de la nevera, es un único paso', () => {
  const { input, res } = started();
  const now = res.fermStart + 3 * H_;
  const p = PM.replan(res, input, { now, stage: 'bulk', since: res.fermStart, temp: 22, eat: res.eat + 4 * H_ });
  const future = p.steps.filter(s => s.time > now);
  const times = future.filter(s => s.key === 'r-fridge-out' || s.key === 'r-ball').map(s => s.time);
  assert.equal(new Set(times).size, times.length, 'no debe haber dos pasos a la misma hora');
});

test('salsa vodka: receta escalada y paso 2 h antes del horno', () => {
  const r = PM.calculate(base({ count: 4, sauce: 'vodka' }));
  const sv = PM.toppings(r).sauces.find(s => s.id === 'vodka');
  assert.ok(sv && sv.best);
  assert.ok(parseInt(sv.items[0][0]) >= 225); // 75 % de al menos 300 g
  const st = r.steps.find(s => s.key === 'sauce');
  assert.equal(st.title, 'Preparar la salsa vodka');
  assert.equal(r.bakeStart - st.time, 2 * 3600e3);
  const t = PM.calculate(base({ count: 4 }));
  assert.equal(t.bakeStart - t.steps.find(s => s.key === 'sauce').time, 75 * 60e3);
  assert.ok(!PM.toppings(t).sauces.find(s => s.id === 'vodka').best);
});

test('salsa vodka: con una pizza propone un mínimo de 300 g', () => {
  const sv = PM.toppings(PM.calculate(base({ count: 1, sauce: 'vodka' }))).sauces.find(s => s.id === 'vodka');
  assert.equal(sv.items[0][0], '225 g');
  assert.match(sv.note, /Cantidades para 300 g/);
});

test('pesto: receta en la guía, paso propio y aviso en horno pizzero', () => {
  const r = PM.calculate(base({ count: 4, sauce: 'pesto' }));
  const p = PM.toppings(r).sauces.find(s => s.id === 'pesto');
  assert.ok(p && p.best);
  const st = r.steps.find(s => s.key === 'sauce');
  assert.equal(st.title, 'Preparar el pesto');
  const hi = PM.calculate(base({ count: 1, sauce: 'pesto', oven: 'high' }));
  assert.match(hi.steps.find(s => s.key === 'sauce').detail, /al sacarla/);
  assert.match(PM.toppings(hi).sauces.find(s => s.id === 'pesto').note, /Cantidades para 150 g/);
});

test('barbacoa: receta casera, paso 90 min antes y mínimo de 200 g', () => {
  const r = PM.calculate(base({ count: 1, sauce: 'bbq' }));
  const b = PM.toppings(r).sauces.find(s => s.id === 'barbacoa');
  assert.ok(b && b.best);
  assert.equal(b.items[0][0], '140 g');
  const st = r.steps.find(s => s.key === 'sauce');
  assert.equal(st.title, 'Preparar la salsa barbacoa');
  assert.equal(r.bakeStart - st.time, 90 * 60e3);
});

test('carbonara: yemas escaladas y crema 30 min antes del horno', () => {
  const r = PM.calculate(base({ count: 4, sauce: 'carbonara' }));
  const c = PM.toppings(r).sauces.find(s => s.id === 'carbonara');
  assert.ok(c && c.best);
  assert.ok(Number(c.items[0][0]) >= 4);
  const st = r.steps.find(s => s.key === 'sauce');
  assert.equal(st.title, 'Preparar la crema carbonara');
  assert.equal(r.bakeStart - st.time, 30 * 60e3);
  const one = PM.toppings(PM.calculate(base({ count: 1, sauce: 'carbonara' }))).sauces.find(s => s.id === 'carbonara');
  assert.equal(one.items[0][0], '2');
});

test('estilos de reparto: pesos con leche en polvo, solo horno de casa y pizzas clásicas', () => {
  for (const style of ['letras', 'parchis']) {
    const r = PM.calculate(base({ style, oven: 'high', ballWeight: PM.STYLES[style].ball.home, hydration: PM.STYLES[style].hydDefault }));
    assert.equal(r.ovenId, 'home');
    const w = r.weights;
    const sum = w.flour + w.water + w.salt + w.oil + w.sugar + w.milk + w.yeast;
    assert.ok(Math.abs(sum - r.total) <= 2, `${style}: suma ${sum} de ${r.total}`);
    assert.ok(Math.abs(r.diameter - 28) < 0.6, `${style}: ${r.diameter} cm`);
    const T = PM.toppings(r);
    assert.ok(T.sauces[0].id === 'cadena' && T.sauces[0].best);
    assert.ok(!T.sauces.find(s => s.id === 'napoletana').best);
    assert.equal(T.classics.length, 7);
  }
  const l = PM.calculate(base({ style: 'letras', oven: 'home', ballWeight: 370, hydration: 60 }));
  assert.ok(l.weights.milk > 0);
  assert.match(l.steps.find(s => s.key === 'ball').title, /stirar en las bandejas/);
  assert.equal(l.steps.find(s => s.key === 'bake').title, 'Montar y hornear');
  const p = PM.calculate(base({ style: 'parchis', oven: 'home', ballWeight: 280, hydration: 59 }));
  assert.equal(p.weights.milk, 0);
  assert.ok(p.steps.find(s => s.key === 'butter'));
  assert.equal(PM.toppings(PM.calculate(base())).classics.length, 0);
});
