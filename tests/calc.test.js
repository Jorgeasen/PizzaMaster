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
