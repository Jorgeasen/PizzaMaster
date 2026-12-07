/* PizzaMaster: interfaz. Depende de calc.js (window.PM). */
(function () {
  'use strict';
  const PM = window.PM;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const MIN = 60e3, H = 3600e3;

  const KEY_SETTINGS = 'pm.settings.v1';
  const KEY_RECIPES = 'pm.recipes.v1';
  const KEY_ALARMS = 'pm.alarms.v2';
  const KEY_ACTIVE = 'pm.active.v1';
  const KEY_THEME = 'pm.theme';

  // ---------------------------------------------------------------------------
  // Utilidades
  // ---------------------------------------------------------------------------
  const nf = (v, d = 0) => Number(v).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: false });
  const nfT = (t) => nf(t, t % 1 ? 1 : 0);
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, def) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? def : v; } catch (e) { return def; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* modo privado */ } };
  const pad = (n) => String(n).padStart(2, '0');
  const toLocalInput = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const fromLocalInput = (s) => { const t = new Date(s).getTime(); return isNaN(t) ? null : t; };
  const ceil5 = (ms) => Math.ceil(ms / (5 * MIN)) * 5 * MIN;
  const floor5 = (ms) => Math.floor(ms / (5 * MIN)) * 5 * MIN;
  const icons = () => { if (window.lucide) window.lucide.createIcons(); };
  const clone = (o) => JSON.parse(JSON.stringify(o));

  const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  function dayLabel(ms) {
    const d = new Date(ms), today = new Date();
    const a = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const b = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const diff = Math.round((a - b) / (24 * H));
    const base = `${DAYS[d.getDay()]} ${d.getDate()}`;
    if (diff === 0) return `Hoy, ${base}`;
    if (diff === 1) return `Mañana, ${base}`;
    if (diff === -1) return `Ayer, ${base}`;
    return base.charAt(0).toUpperCase() + base.slice(1);
  }
  function shortDay(ms) {
    const l = dayLabel(ms);
    return l.startsWith('Hoy') ? 'Hoy' : l.startsWith('Mañana') ? 'Mañana' : l.startsWith('Ayer') ? 'Ayer' : l;
  }
  const when = (ms) => `${shortDay(ms).toLowerCase()} a las ${PM.fmtClock(ms)}`;

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 3600);
  }

  // ---------------------------------------------------------------------------
  // Estado
  // ---------------------------------------------------------------------------
  function defaultTimes() {
    const now = Date.now();
    const start = ceil5(now);
    const d = new Date(start); d.setHours(21, 0, 0, 0);
    let eat = d.getTime();
    if (eat - start < 8 * H) eat += 24 * H;
    return { start, eat };
  }

  const DEFAULTS = {
    style: 'napolitana', count: 4, ballWeight: 280, panL: 35, panW: 25, hydration: 65,
    oven: 'home', kneading: 'mixer', yeastType: 'instant', cheese: 'low', sauce: 'tomato',
    semolina: false, ovenLight: false, temp: 22, strategy: 'auto',
    preferment: 'none', prefPct: 30, planMode: 'start', durationH: 24,
  };
  const PERSISTED = Object.keys(DEFAULTS);

  const state = Object.assign({}, DEFAULTS, load(KEY_SETTINGS, {}), defaultTimes());

  const SHARE_MAP = {
    s: 'style', n: 'count', w: 'ballWeight', pl: 'panL', pw: 'panW', h: 'hydration', o: 'oven', k: 'kneading',
    y: 'yeastType', c: 'cheese', sa: 'sauce', st: 'strategy', pf: 'preferment', pp: 'prefPct',
  };
  function applyHash() {
    if (!location.hash || location.hash.length < 3) return false;
    const p = new URLSearchParams(location.hash.slice(1));
    let any = false;
    for (const [k, field] of Object.entries(SHARE_MAP)) {
      if (!p.has(k)) continue;
      const v = p.get(k);
      state[field] = typeof DEFAULTS[field] === 'number' ? Number(v) : v;
      any = true;
    }
    if (!PM.STYLES[state.style]) state.style = DEFAULTS.style;
    if (state.preferment !== 'none' && !PM.PREFERMENTS[state.preferment]) state.preferment = 'none';
    if (!['vodka', 'pesto', 'bbq', 'carbonara'].includes(state.sauce)) state.sauce = 'tomato';
    return any;
  }
  function shareUrl() {
    const p = new URLSearchParams();
    const pan = PM.STYLES[state.style].shape === 'pan';
    for (const [k, field] of Object.entries(SHARE_MAP)) {
      if (field === 'ballWeight' && pan) continue;
      if ((field === 'panL' || field === 'panW') && !pan) continue;
      if (field === 'prefPct' && state.preferment === 'none') continue;
      p.set(k, state[field]);
    }
    return `${location.origin}${location.pathname}#${p.toString()}`;
  }

  function persist() {
    const o = {};
    PERSISTED.forEach(k => { o[k] = state[k]; });
    save(KEY_SETTINGS, o);
  }

  function suggestedBall(styleId, oven) {
    const st = PM.STYLES[styleId];
    return st.shape === 'pan' ? null : st.ball[oven === 'high' ? 'high' : 'home'];
  }

  const prefOf = () => PM.PREFERMENTS[state.preferment] || null;

  // ---------------------------------------------------------------------------
  // Formulario
  // ---------------------------------------------------------------------------
  function buildStyles() {
    $('#styles').innerHTML = Object.values(PM.STYLES).map(s => `
      <div class="style-card">
        <input type="radio" name="style" id="style-${s.id}" value="${s.id}">
        <label for="style-${s.id}"><b>${esc(s.name)}</b><span>${esc(s.blurb)}</span></label>
      </div>`).join('');
  }

  function ballChips() {
    const st = PM.STYLES[state.style];
    const opts = st.ballChips || [[210, 'Pequeña'], [250, 'Estándar'], [280, 'Generosa'], [320, 'Grande']];
    $('#ballChips').innerHTML = opts.map(([g, l]) =>
      `<button type="button" class="chip" data-ball="${g}" aria-pressed="${state.ballWeight === g}">${l} ${g} g</button>`).join('');
  }

  function panChips() {
    const opts = state.style === 'detroit'
      ? [[35, 25, 'Detroit 10×14″'], [25, 20, 'Detroit 8×10″'], [30, 30, 'Cuadrado 30 cm']]
      : [[40, 30, 'Bandeja 40×30'], [44, 36, 'Bandeja del horno'], [60, 40, 'Teglia 60×40']];
    $('#panChips').innerHTML = opts.map(([l, w, name]) =>
      `<button type="button" class="chip" data-pan="${l}x${w}" aria-pressed="${state.panL === l && state.panW === w}">${name}</button>`).join('');
  }

  function eatChips() {
    const now = new Date();
    const at = (addDays, h) => { const d = new Date(now); d.setDate(d.getDate() + addDays); d.setHours(h, 0, 0, 0); return d.getTime(); };
    const minEat = state.planMode === 'eat' ? Date.now() + H : state.start + 2.5 * H;
    const opts = [
      [at(0, 14), 'Hoy 14:00'], [at(0, 21), 'Hoy 21:00'], [at(1, 14), 'Mañana 14:00'], [at(1, 21), 'Mañana 21:00'],
      [at(2, 21), 'Pasado mañana 21:00'], [at(3, 21), 'En 3 días, 21:00'],
    ].filter(([t]) => t > minEat);
    $('#eatChips').innerHTML = opts.slice(0, 5).map(([t, l]) =>
      `<button type="button" class="chip" data-eat="${t}" aria-pressed="${state.eat === t}">${l}</button>`).join('');
  }

  function durChips() {
    const rec = PM.recommendedHours(state.style, state.preferment);
    const pf = prefOf();
    let opts = pf ? [14, 18, 24, 36, 48] : [6, 8, 12, 24, 48, 72];
    if (!opts.includes(rec)) opts = opts.concat(rec).sort((a, b) => a - b);
    $('#durChips').innerHTML = opts.map(h =>
      `<button type="button" class="chip" data-dur="${h}" aria-pressed="${state.durationH === h}">${h} h${h === rec ? ' (recomendado)' : ''}</button>`).join('');
  }

  function syncForm() {
    const st = PM.STYLES[state.style];
    const f = $('#form');
    const pf = prefOf();
    $(`#style-${state.style}`).checked = true;
    $('#countOut').textContent = state.count;
    $('#roundBox').hidden = st.shape === 'pan';
    $('#panBox').hidden = st.shape !== 'pan';
    $('#ballWeight').value = state.ballWeight;
    $('#panL').value = state.panL; $('#panW').value = state.panW;
    $('#hydration').value = state.hydration; $('#hydOut').textContent = state.hydration;
    const pos = v => (v - 55) / 25 * 100;
    const band = $('#hydBand');
    band.style.left = `calc(${pos(st.hyd[0])}% + ${(0.5 - pos(st.hyd[0]) / 100) * 16}px)`;
    band.style.width = `calc(${pos(st.hyd[1]) - pos(st.hyd[0])}%)`;
    $('#hydRec').textContent = `Recomendado ${st.hyd[0]}–${st.hyd[1]} %`;
    ['oven', 'kneading', 'yeastType', 'cheese', 'sauce', 'strategy', 'preferment', 'planMode'].forEach(n => {
      const el = f.querySelector(`input[name="${n}"][value="${state[n]}"]`);
      if (el) el.checked = true;
    });
    const isPan = st.shape === 'pan';
    const homeOnly = isPan || !!st.homeOnly;
    $('#oven-high').disabled = homeOnly;
    if (homeOnly) $('#oven-home').checked = true;
    $('#ovenHint').textContent = isPan
      ? `${st.name} se hornea en molde o bandeja: se usa el horno de casa.`
      : st.homeOnly
        ? `${st.name} lleva azúcar y se hornea a unos 250 °C: se usa el horno de casa.`
        : 'Horno pizzero: Ooni, Ariete, Gozney, Effeuno y similares.';
    $('#semolina').checked = !!state.semolina;
    $('#ovenLight').checked = !!state.ovenLight;
    $('#temp').value = state.temp; $('#tempOut').textContent = nfT(state.temp);

    // Planificación
    const fromEat = state.planMode === 'eat';
    $('#startBox').hidden = fromEat;
    $('#durBox').hidden = !fromEat;
    $('#startLbl').textContent = pf ? `Preparo ${pf.the}` : 'Empiezo a amasar';
    $('#start').value = toLocalInput(state.start);
    $('#eat').value = toLocalInput(state.eat);
    if (fromEat) durChips();

    // Prefermento
    $('#prefBox').hidden = !pf;
    $('#stratBox').hidden = !!pf;
    if (pf) {
      const r = $('#prefPct');
      r.min = pf.pct[0]; r.max = pf.pct[1];
      state.prefPct = Math.min(pf.pct[1], Math.max(pf.pct[0], state.prefPct));
      r.value = state.prefPct; $('#prefPctOut').textContent = state.prefPct;
      $('#prefMin').textContent = `${pf.pct[0]} %`; $('#prefMax').textContent = `${pf.pct[1]} %`;
      $('#prefHint').textContent = pf.id === 'poolish'
        ? 'Poolish: harina y la misma cantidad de agua con un poco de levadura, de 8 a 24 h antes. Da una miga más abierta y aromática.'
        : 'Biga: harina con un 45 % de agua, apenas mezclada, de 12 a 48 h antes. Da más fuerza y un sabor más profundo. Típica de la napolitana contemporánea.';
    } else {
      $('#prefHint').textContent = '';
    }

    if (isPan) {
      $('#panHint').textContent = `${nf(Math.round(state.panL * state.panW * st.density))} g de masa por ${st.id === 'detroit' ? 'molde' : 'bandeja'} (${nf(st.density, 2)} g por cm²).`;
      panChips();
    } else {
      const d = PM.diameterFor(state.ballWeight, st.tf);
      $('#diamHint').textContent = `≈ ${nf(d)} cm de diámetro`;
      ballChips();
    }
    eatChips();
  }

  function onInput(e) {
    const t = e.target;
    if (!t.name) return;
    const prevStyle = state.style, prevOven = state.oven;
    switch (t.name) {
      case 'style': {
        state.style = t.value;
        const st = PM.STYLES[t.value];
        state.hydration = st.hydDefault;
        if (st.shape === 'pan') { state.panL = st.pan.l; state.panW = st.pan.w; }
        else state.ballWeight = suggestedBall(t.value, state.oven);
        state.durationH = PM.recommendedHours(state.style, state.preferment);
        break;
      }
      case 'preferment': {
        state.preferment = t.value;
        const pf = prefOf();
        if (pf) state.prefPct = pf.def;
        state.durationH = PM.recommendedHours(state.style, state.preferment);
        break;
      }
      case 'oven':
        state.oven = t.value;
        if (state.ballWeight === suggestedBall(prevStyle, prevOven)) state.ballWeight = suggestedBall(state.style, state.oven);
        break;
      case 'ballWeight': { const v = Number(t.value); if (v >= 100 && v <= 900) state.ballWeight = v; else return; break; }
      case 'panL': case 'panW': { const v = Number(t.value); if (v >= 10 && v <= 80) state[t.name] = v; else return; break; }
      case 'hydration': case 'temp': case 'prefPct': state[t.name] = Number(t.value); break;
      case 'semolina': case 'ovenLight': state[t.name] = t.checked; break;
      case 'start': { const v = fromLocalInput(t.value); if (v) state.start = v; else return; break; }
      case 'eat': { const v = fromLocalInput(t.value); if (v) state.eat = v; else return; break; }
      default: state[t.name] = t.value;
    }
    persist();
    update(t.type === 'number' || t.type === 'datetime-local' ? t : null);
  }

  function onClick(e) {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.step) {
      state.count = Math.min(6, Math.max(1, state.count + Number(b.dataset.step)));
    } else if (b.dataset.ball) {
      state.ballWeight = Number(b.dataset.ball);
    } else if (b.dataset.pan) {
      const [l, w] = b.dataset.pan.split('x').map(Number); state.panL = l; state.panW = w;
    } else if (b.dataset.eat) {
      state.eat = Number(b.dataset.eat);
    } else if (b.dataset.dur) {
      state.durationH = Number(b.dataset.dur);
    } else if (b.id === 'nowBtn') {
      const dur = state.eat - state.start;
      state.start = ceil5(Date.now());
      if (state.eat <= state.start) state.eat = state.start + dur;
    } else return;
    persist();
    update();
  }

  // ---------------------------------------------------------------------------
  // Cálculo y render del plan
  // ---------------------------------------------------------------------------
  let R = null; // último resultado del plan

  function update(skipEl) {
    const keep = skipEl ? skipEl.value : null;
    if (state.planMode === 'eat') state.start = floor5(state.eat - state.durationH * H);
    syncForm();
    if (skipEl) skipEl.value = keep;
    R = PM.calculate(Object.assign({}, state));
    planNotes();
    renderAlerts(R, $('#alerts'));
    renderIngredients(R, $('#ing'), $('#totalLine'), false);
    renderFacts();
    renderTimeline(R, $('#timeline'), 'plan');
    $('#alarmNote').textContent = R.ok ? 'Los avisos solo suenan con esta página abierta. Para no fallar, añádelos al calendario.' : '';
    renderGuide();
    renderTable();
    renderMobile();
    renderActive();
    syncAlarms();
    $('#waBtn').href = 'https://wa.me/?text=' + encodeURIComponent(summaryText(R));
    icons();
  }

  function planNotes() {
    const pf = prefOf();
    const verb = pf ? `preparar ${pf.the}` : 'empezar a amasar';
    const now = Date.now();
    if (state.planMode === 'eat') {
      const past = state.start < now - 5 * MIN;
      $('#startOut').innerHTML = `${pf ? `Prepara ${esc(pf.the)}` : 'Empieza a amasar'}<b>${esc(dayLabel(state.start))}, ${PM.fmtClock(state.start)}</b>${past ? '<span>Esa hora ya ha pasado: elige menos horas de fermentación o una cena más tarde.</span>' : ''}`;
      if (past) R.warnings.unshift({ level: 'warn', text: `Para fermentar ${state.durationH} h tendrías que haber empezado ${when(state.start)}. Elige menos horas o retrasa la cena.` });
    }
    const L = R.latestStart;
    if (L) {
      const late = L < now;
      $('#latestHint').textContent = late
        ? `Para comer a esa hora ya no da tiempo a ${verb}: la última opción era ${when(L)}.`
        : `Lo más tarde que puedes ${verb} es ${when(L)}${pf ? '' : ', con una fermentación exprés'}.`;
    } else $('#latestHint').textContent = '';
  }

  const ALERT_ICON = { error: 'octagon-alert', warn: 'triangle-alert', info: 'info', tip: 'lightbulb' };
  function renderAlerts(res, el, extra) {
    const order = { error: 0, warn: 1, tip: 2, info: 3 };
    const list = (extra || []).concat(res.warnings).slice().sort((a, b) => order[a.level] - order[b.level]);
    el.innerHTML = list.map(w =>
      `<div class="alert ${w.level}" role="${w.level === 'error' ? 'alert' : 'note'}"><i data-lucide="${ALERT_ICON[w.level]}"></i><div>${esc(w.text)}</div></div>`).join('');
  }

  function yeastName(res) {
    return { instant: 'Levadura seca de panadería', active: 'Levadura seca activa', fresh: 'Levadura fresca' }[res.yeastTypeId];
  }

  function totalText(res) {
    const st = res.style;
    const unitTxt = st.shape === 'pan'
      ? `${res.n} ${res.unitLabel} de ${res.pan.l}×${res.pan.w} cm, ${nf(res.unitWeight)} g de masa cada una`
      : `${res.n} ${res.unitLabel} de ${nf(res.unitWeight)} g, ≈ ${nf(res.diameter)} cm`;
    return `${nf(res.total)} g de masa. ${unitTxt}.`;
  }

  function dilutionHtml(d) {
    return `<div class="dilution"><b>Método de dilución:</b> disuelve 1 g de levadura en 100 g de agua, remueve bien y añade <b>${nf(d.mix)} g</b> de esa mezcla. Resta esos ${nf(d.mix)} g del agua y tira el resto.</div>`;
  }

  function renderIngredients(res, ul, totalEl, compact) {
    const w = res.weights, p = res.pct, st = res.style;
    if (totalEl) totalEl.textContent = totalText(res);
    const rows = [];
    const row = (cls, name, pct, grams, dec, note) => rows.push(`
      <li class="${cls}">
        <span class="name">${name}${pct != null ? `<span class="pct">${nf(pct, pct < 1 ? 2 : pct % 1 ? 1 : 0)} %</span>` : ''}</span>
        <span class="w">${nf(grams, dec)}<small>g</small></span>
        ${note ? `<span class="note">${note}</span>` : ''}
      </li>`);
    // Con un horario imposible no hay levadura que recomendar: no se enseña un número de relleno.
    const yeastRow = (grams, pct, measure, dil) => rows.push(!res.ok ? `
      <li class="yeast">
        <span class="name">${yeastName(res)}</span>
        <span class="w">—</span>
        <span class="note">Con estas horas no hay una cantidad que funcione. Arregla el horario (mira el aviso en rojo) y aparecerá aquí.</span>
      </li>` : `
      <li class="yeast">
        <span class="name">${yeastName(res)}${pct != null ? `<span class="pct">${nf(pct, pct < 0.1 ? 3 : 2)} %</span>` : ''}</span>
        <span class="w">${nf(grams, 2)}<small>g</small></span>
        <span class="note">${esc(measure)}</span>
        ${dil ? dilutionHtml(dil) : ''}
      </li>`);
    const oilNote = res.panOil ? `Más ${res.panOil} ml por ${st.id === 'detroit' ? 'molde' : 'bandeja'} para untarlo.` : '';

    if (res.pref) {
      const pr = res.pref, fi = res.final;
      rows.push(`<li class="group"><b>${esc(pr.name)}</b><span>${nf(pr.pct)} % de la harina, ${nf(pr.hyd)} % de agua. Se prepara ${esc(when(pr.start))}.</span></li>`);
      row('', 'Harina', null, pr.flour, 0, esc(st.flour));
      row('', 'Agua', null, pr.water, 0, res.water && res.water.prefNote ? esc(res.water.prefNote) : '');
      yeastRow(pr.yeast, null, pr.yeastMeasure, pr.dilution);
      rows.push(`<li class="group"><b>Masa final</b><span>Se amasa ${esc(when(pr.finalMix))}.</span></li>`);
      row('', 'Harina', null, fi.flour, 0, '');
      row('', 'Agua', null, fi.water, 0, res.waterReserve ? `Reserva <b>${nf(res.waterReserve)} g</b> para añadir con la sal.` : res.water ? esc(res.water.text) : '');
      row('', 'Sal', null, fi.salt, 1, '');
      if (p.oil > 0) row('', esc(st.oilName || 'Aceite de oliva virgen extra'), null, fi.oil, 1, oilNote);
      if (p.sugar > 0) row('', 'Azúcar o miel', null, fi.sugar, 1, '');
      if (p.milk > 0) row('', 'Leche en polvo', null, fi.milk, 1, 'Da el sabor y el dorado de la masa de reparto. Si no tienes, cambia 30 g de agua por leche entera por cada 100 g de agua.');
      if (fi.yeast >= 0.01) yeastRow(fi.yeast, null, fi.yeastMeasure, fi.dilution);
      else rows.push(`<li><span class="note">Sin levadura extra: ${esc(pr.the)} ya lleva la suficiente.</span></li>`);
      rows.push(`<li><span class="note">En total: ${nf(w.flour)} g de harina y ${nf(w.water)} g de agua (${nf(p.water)} %).</span></li>`);
    } else {
      row(compact ? '' : 'flour', 'Harina', 100, w.flour, 0, esc(st.flour));
      row('water', 'Agua', p.water, w.water, 0, res.waterReserve
        ? `Reserva <b>${nf(res.waterReserve)} g</b> para añadir con la sal.`
        : res.water ? esc(res.water.text) : '');
      row('salt', 'Sal', p.salt, w.salt, 1, '');
      if (p.oil > 0) row('oil', esc(st.oilName || 'Aceite de oliva virgen extra'), p.oil, w.oil, 1, oilNote);
      if (p.sugar > 0) row('sugar', 'Azúcar o miel', p.sugar, w.sugar, 1, '');
      if (p.milk > 0) row('milk', 'Leche en polvo', p.milk, w.milk, 1, 'Da el sabor y el dorado de la masa de reparto. Si no tienes, cambia 30 g de agua por leche entera por cada 100 g de agua.');
      yeastRow(w.yeast, p.yeast, res.yeastMeasure, res.dilution);
    }
    ul.innerHTML = rows.join('');
  }

  function stratText(res) {
    if (!res.strategy) return '';
    const T = nfT(res.fermT);
    if (res.strategy === 'pref') {
      const pr = res.pref;
      const cold = pr.fridgeH > 0 ? ` (${PM.fmtHours(pr.fridgeH)} en nevera)` : '';
      return `${pr.name}: ${PM.fmtHours(pr.hours)}${cold}. Masa final: ${PM.fmtHours(res.ambientH)} a ${T} °C${res.useLight ? ' con la luz del horno' : ''}.`;
    }
    if (res.strategy === 'mixed') {
      return `${PM.fmtHours(res.bulkFirstH)} a ${T} °C, ${PM.fmtHours(res.fridgeH)} en nevera y ${PM.fmtHours(res.ambientH - res.bulkFirstH)} a ${T} °C`;
    }
    return `${PM.fmtHours(res.totalH)} a ${T} °C${res.useLight ? ' (con la luz del horno)' : ''}`;
  }

  function stratName(res) {
    return res.strategy === 'pref' ? `Con ${res.pref.name.toLowerCase()}` : res.strategy === 'mixed' ? 'Ambiente + nevera' : 'Todo a ambiente';
  }

  function renderFacts() {
    const out = [];
    if (R.strategy) {
      const src = R.yeastSource === 'tabla' ? ['', 'Según mediciones reales'] : R.yeastSource === 'prefermento' ? ['est', 'Prefermento: estimación'] : ['est', 'Estimación'];
      out.push(`<div class="fact"><h3><i data-lucide="${R.strategy === 'mixed' ? 'refrigerator' : R.strategy === 'pref' ? 'wheat' : 'thermometer'}"></i>Fermentación</h3>
        <p class="big">${esc(stratName(R))}</p><p>${esc(stratText(R))}</p>
        <p style="margin-top:6px"><span class="src ${src[0]}">${src[1]}</span>
        <button class="linkish" type="button" data-goto="tab-tab">Ver tabla</button></p></div>`);
      $('#stratHint').textContent = state.strategy === 'auto' && R.strategy !== 'pref'
        ? `Con estas horas y esta temperatura toca: ${stratName(R).toLowerCase()}.` : '';
    } else {
      $('#stratHint').textContent = '';
    }
    if (R.water) {
      out.push(`<div class="fact"><h3><i data-lucide="droplet"></i>Temperatura del agua</h3>
        <p class="big">≈ ${nf(R.water.ideal)} °C</p><p>${esc(R.water.text)} Así la masa sale de amasar a unos ${R.water.targetDough} °C.</p></div>`);
    }
    const bake = (PM.BAKE[R.ovenId][R.style.id] || PM.BAKE.home[R.style.id]);
    out.push(`<div class="fact"><h3><i data-lucide="flame"></i>${esc(R.oven.name)}</h3>
      <p class="big">${esc(R.oven.temp)}</p><p>${esc(bake.text)}</p></div>`);
    $('#facts').innerHTML = out.join('');
  }

  function renderTimeline(res, el, scope) {
    if (!res.ok || !res.steps.length) {
      el.innerHTML = '<li class="hint">Ajusta las horas para ver el horario.</li>';
      return;
    }
    const now = Date.now();
    const next = res.steps.find(s => s.time > now);
    let lastDay = '';
    const alarms = load(KEY_ALARMS, {});
    el.innerHTML = res.steps.map(s => {
      const day = dayLabel(s.time);
      const head = day !== lastDay ? `<li class="tl-day">${esc(day)}</li>` : '';
      lastDay = day;
      const changed = scope === 'active' && s.key.startsWith('r-');
      const cls = ['tl', s.minor ? 'minor' : '', s.time < now ? 'past' : '', s === next ? 'next' : '', changed ? 'changed' : ''].join(' ');
      const id = `${scope}:${s.key}`;
      const on = alarms[id] && alarms[id].time === s.time;
      const bell = s.alarm && s.time > now
        ? `<button type="button" class="icon-btn bell" data-alarm="${id}" aria-pressed="${!!on}" aria-label="${on ? 'Quitar aviso' : 'Avisarme'}: ${esc(s.title)} a las ${PM.fmtClock(s.time)}"><i data-lucide="${on ? 'bell-ring' : 'bell'}"></i>${on ? 'Aviso puesto' : 'Avisarme'}</button>`
        : '';
      return `${head}<li class="${cls}">
        <span class="time">${PM.fmtClock(s.time)}</span>
        <span class="rail" aria-hidden="true"></span>
        <div class="body">
          <div class="title"><b>${esc(s.title)}</b>${bell}</div>
          ${s.detail ? `<p class="detail">${esc(s.detail)}</p>` : ''}
          ${s.alert && s.time > now ? `<div class="crit" role="alert"><i data-lucide="triangle-alert"></i>${esc(s.alert)}</div>` : ''}
        </div></li>`;
    }).join('');
  }

  function renderMobile() {
    const w = R.weights;
    $('#mobileSum').innerHTML = `<b>Harina ${nf(w.flour)} g</b><b>Agua ${nf(w.water)} g</b><b>Levadura ${R.ok ? `${nf(w.yeast, 2)} g` : '—'}</b>`;
  }

  // ---------------------------------------------------------------------------
  // Masa en marcha
  // ---------------------------------------------------------------------------
  const getActive = () => load(KEY_ACTIVE, null);
  const setActive = (a) => { if (a) save(KEY_ACTIVE, a); else localStorage.removeItem(KEY_ACTIVE); };

  function renderActive() {
    const a = getActive();
    $('#active').hidden = !a;
    $('#startDoughBtn').innerHTML = a ? '<i data-lucide="play"></i>Empezar otra masa' : '<i data-lucide="play"></i>Empiezo esta masa';
    if (!a) return;
    const res = a.res;
    const first = res.steps[0];
    $('#activeMeta').textContent = `${res.style.name}${res.pref ? ` con ${res.pref.name.toLowerCase()}` : ''}. Empezada ${when(first.time)}. Para comer ${when(res.eat)}.`;
    const extra = [];
    if (a.log && a.log.length) {
      const l = a.log[a.log.length - 1];
      extra.push({ level: 'info', text: `Ajustada ${when(l.at)}: ${l.note}` });
    }
    renderAlerts({ warnings: a.warnings || [] }, $('#aAlerts'), extra);
    renderIngredients(res, $('#aIng'), $('#aTotal'), true);
    renderTimeline(res, $('#aTimeline'), 'active');
  }

  // ---------------------------------------------------------------------------
  // Modo cocina: paso actual en grande, pantalla encendida y temporizador de horno
  // ---------------------------------------------------------------------------
  const K = { res: null, idx: 0, follow: true, lock: null, tick: null, oven: null };

  function kitchenRes() {
    const a = getActive();
    return a ? a.res : (R && R.ok ? R : null);
  }
  function bakeMinutes(res) {
    return (PM.BAKE[res.ovenId][res.style.id] || PM.BAKE.home[res.style.id]).min;
  }
  function unitWord(res) {
    if (res.style.shape !== 'pan') return 'pizza';
    return res.style.id === 'detroit' ? 'molde' : 'bandeja';
  }
  function currentIdx(res) {
    const now = Date.now();
    let i = 0;
    res.steps.forEach((s, j) => { if (s.time <= now) i = j; });
    return i;
  }
  const mmss = (ms) => {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  function inMinutes(ms) {
    const m = Math.round(ms / MIN);
    if (m <= 0) return 'ahora';
    if (m < 60) return `en ${m} min`;
    return `en ${PM.fmtHours(m / 60)}`;
  }

  async function keepAwake() {
    const el = $('#kWake');
    if (!('wakeLock' in navigator)) { el.textContent = 'Tu navegador no deja mantener la pantalla encendida: tócala de vez en cuando.'; return; }
    try {
      K.lock = await navigator.wakeLock.request('screen');
      el.textContent = 'La pantalla se queda encendida mientras esté abierto.';
      K.lock.addEventListener('release', () => { K.lock = null; });
    } catch (e) {
      el.textContent = 'No he podido mantener la pantalla encendida (¿ahorro de batería?).';
    }
  }

  function openKitchen() {
    const res = kitchenRes();
    if (!res) { toast('Primero ajusta las horas: ahora mismo el horario no es válido.'); return; }
    K.res = res;
    K.follow = true;
    K.idx = currentIdx(res);
    if (!K.oven || K.oven.total !== res.n || K.oven.min !== bakeMinutes(res)) {
      K.oven = { total: res.n, min: bakeMinutes(res), i: 0, endAt: 0, left: 0, state: 'idle', lastTurn: 0, rings: 0 };
    }
    $('#kitchenDlg').showModal();
    keepAwake();
    renderKitchen();
    clearInterval(K.tick);
    K.tick = setInterval(kitchenTick, 250);
  }
  function closeKitchen() {
    clearInterval(K.tick); K.tick = null;
    if (K.lock) { K.lock.release().catch(() => {}); K.lock = null; }
    if ($('#kitchenDlg').open) $('#kitchenDlg').close();
    if (K.oven && K.oven.state === 'running') toast('El temporizador del horno sigue en marcha: te avisaré al terminar.');
  }

  function renderKitchen() {
    const res = K.res, steps = res.steps;
    if (K.follow) K.idx = currentIdx(res);
    const s = steps[K.idx], now = Date.now();
    const nextS = steps[K.idx + 1];
    const today = dayLabel(s.time).startsWith('Hoy');
    $('#kWhen').innerHTML = s.time > now && s.time - now < MIN
      ? `Ahora, a las <b>${PM.fmtClock(s.time)}</b>`
      : s.time > now
      ? `Próximo paso, a las <b>${PM.fmtClock(s.time)}</b>${today ? '' : ` (${esc(dayLabel(s.time).toLowerCase())})`}, ${inMinutes(s.time - now)}`
      : `Desde las <b>${PM.fmtClock(s.time)}</b>${today ? '' : ` (${esc(dayLabel(s.time).toLowerCase())})`}`;
    $('#kStepTitle').textContent = s.title;
    $('#kStepDetail').textContent = s.detail || '';
    $('#kStepAlert').innerHTML = s.alert && s.time > now - 30 * MIN ? `<div class="crit" role="alert"><i data-lucide="triangle-alert"></i>${esc(s.alert)}</div>` : '';
    $('#kNext').innerHTML = nextS
      ? `Después: <b>${esc(nextS.title)}</b> a las ${PM.fmtClock(nextS.time)}, ${inMinutes(nextS.time - now)}.`
      : '';
    $('#kNext').hidden = !nextS;
    $('#kPos').innerHTML = `Paso ${K.idx + 1} de ${steps.length}${K.follow ? '' : '<br><button type="button" class="linklike" id="kNow">Volver al paso de ahora</button>'}`;
    $('#kPrev').disabled = K.idx === 0;
    $('#kNextBtn').disabled = K.idx >= steps.length - 1;
    renderOven();
    icons();
  }

  function renderOven() {
    const o = K.oven, res = K.res, w = unitWord(res);
    const n = o.i + 1, many = o.total > 1;
    const card = $('#kOven');
    card.classList.toggle('done', o.state === 'done');
    const label = many ? `${w === 'pizza' ? 'Pizza' : w === 'molde' ? 'Molde' : 'Bandeja'} ${n} de ${o.total}` : (w === 'pizza' ? 'Tu pizza' : `Tu ${w}`);
    $('#kOvenTitle').textContent = o.state === 'finished' ? 'Horno' : `Horno: ${label}`;
    const art = w === 'pizza' || w === 'bandeja' ? 'la' : 'el';
    let count = '', msg = '', btns = '';
    if (o.state === 'idle') {
      count = mmss(o.min * MIN);
      msg = `Cuando ${art} metas, pulsa el botón y te aviso para sacar${art}.`;
      btns = `<button class="btn primary big" type="button" data-k="start"><i data-lucide="timer"></i>Meter ${art} ${w}${many ? ` ${n}` : ''}</button>`;
    } else if (o.state === 'running' || o.state === 'paused') {
      const left = o.state === 'running' ? o.endAt - Date.now() : o.left;
      count = mmss(left);
      msg = o.state === 'paused' ? 'En pausa.' : (res.ovenId === 'high' ? 'Gírala cada 30–40 s: te doy un toque.' : 'Mira por el cristal: el borde tiene que estar dorado.');
      btns = `<button class="btn" type="button" data-k="minus">−30 s</button>
        <button class="btn" type="button" data-k="${o.state === 'running' ? 'pause' : 'resume'}">${o.state === 'running' ? 'Pausa' : 'Seguir'}</button>
        <button class="btn" type="button" data-k="plus">+30 s</button>
        <button class="btn primary big" type="button" data-k="out"><i data-lucide="check"></i>Ya ${art} he sacado</button>`;
    } else if (o.state === 'done') {
      count = '0:00';
      msg = `¡Saca ${art} ${w}${many ? ` ${n}` : ''}!`;
      btns = `<button class="btn" type="button" data-k="plus">+30 s más</button>
        <button class="btn primary big" type="button" data-k="out"><i data-lucide="check"></i>Ya ${art} he sacado</button>`;
    } else {
      count = '';
      msg = many ? `¡Todas fuera! A comer.` : '¡Fuera! A comer.';
      btns = `<button class="btn" type="button" data-k="reset"><i data-lucide="rotate-ccw"></i>Empezar de nuevo</button>`;
    }
    $('#kCount').textContent = count;
    $('#kMsg').textContent = msg;
    if ($('#kBtns').dataset.sig !== o.state + o.i) {
      $('#kBtns').innerHTML = btns;
      $('#kBtns').dataset.sig = o.state + o.i;
    }
  }

  function ovenAction(k) {
    const o = K.oven, now = Date.now();
    if (k === 'start') { o.endAt = now + o.min * MIN; o.state = 'running'; o.lastTurn = now; o.rings = 0; }
    else if (k === 'pause') { o.left = o.endAt - now; o.state = 'paused'; }
    else if (k === 'resume') { o.endAt = now + o.left; o.state = 'running'; o.lastTurn = now; }
    else if (k === 'plus' || k === 'minus') {
      const d = (k === 'plus' ? 30 : -30) * 1000;
      if (o.state === 'paused') o.left = Math.max(1000, o.left + d);
      else if (o.state === 'done') { o.endAt = now + 30000; o.state = 'running'; o.rings = 0; }
      else o.endAt = Math.max(now + 1000, o.endAt + d);
    } else if (k === 'out') {
      o.i += 1; o.rings = 0;
      o.state = o.i >= o.total ? 'finished' : 'idle';
    } else if (k === 'reset') { o.i = 0; o.state = 'idle'; }
    $('#kBtns').dataset.sig = '';
    renderOven();
    icons();
  }

  function ping() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 660; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);
      o.start(); o.stop(ctx.currentTime + 0.2);
    } catch (e) { /* sin audio */ }
  }

  // El temporizador también avisa con el modo cocina cerrado
  setInterval(() => { if (!K.tick) ovenCheck(); }, 1000);

  function ovenCheck() {
    const o = K.oven;
    if (!o) return;
    const now = Date.now();
    if (o.state === 'running') {
      if (now >= o.endAt) {
        o.state = 'done'; o.doneAt = now; o.rings = 1;
        const w = unitWord(K.res), many = o.total > 1;
        const art = w === 'pizza' || w === 'bandeja' ? 'la' : 'el';
        notify(`¡Saca ${art} ${w}${many ? ` ${o.i + 1}` : ''}!`, many && o.i + 1 < o.total ? `Después mete ${art} siguiente.` : 'A comer.');
        $('#kBtns').dataset.sig = '';
      } else if (K.res.ovenId === 'high' && now - o.lastTurn >= 35000 && o.endAt - now > 15000) {
        o.lastTurn = now; ping();
      }
    } else if (o.state === 'done' && o.rings < 4 && now - o.doneAt >= o.rings * 15000) {
      o.rings += 1; beep();
      if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
    }
  }

  function kitchenTick() {
    ovenCheck();
    const sec = new Date().getSeconds();
    $('#kClock').textContent = PM.fmtClock(Date.now());
    if (K.follow && sec === 0) renderKitchen();
    else renderOven();
    if (K.oven.state !== 'running') icons();
  }

  function startDough() {
    if (!R.ok) { toast('Primero ajusta las horas: ahora mismo el horario no es válido.'); return; }
    if (getActive() && !confirm('Ya tienes una masa en marcha. ¿La sustituyo por esta?')) return;
    const first = R.steps[0].time, now = Date.now();
    if (Math.abs(first - now) > 20 * MIN) {
      const pf = prefOf();
      const ask = `Tu horario empieza ${when(first)}. ¿Empiezas ahora? Si aceptas, lo recalculo para empezar ahora mismo (cambia un poco la levadura: pésala después). Si cancelas, guardo el horario tal cual.`;
      if (confirm(ask)) {
        state.planMode = 'start';
        state.start = floor5(now);
        persist();
        update();
        if (!R.ok) { toast(`Empezando ahora no da tiempo a ${pf ? 'preparar ' + pf.the : 'hacer la masa'} para esa hora. Cambia la hora de comer.`); return; }
      }
    }
    clearAlarms('active:');
    setActive({ startedAt: Date.now(), input: clone(state), res: clone(R), log: [], warnings: [] });
    update();
    $('#active').scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth' });
    toast('Masa en marcha guardada. Si algo cambia, pulsa «Algo ha cambiado».');
  }

  function endDough() {
    if (!confirm('¿Terminar esta masa? Se borra su horario y sus avisos.')) return;
    clearAlarms('active:');
    setActive(null);
    update();
    toast('Masa terminada. ¡Que aproveche!');
  }

  // Diálogo "Algo ha cambiado"
  let chState = null;
  function openChange() {
    const a = getActive();
    if (!a) return;
    const now = Date.now();
    if (now < a.res.steps[0].time - 15 * MIN) {
      toast('Esta masa aún no ha empezado: cambia los datos del plan y vuelve a pulsar «Empiezo esta masa».');
      return;
    }
    const st = PM.stageAt(a.res, now);
    chState = { stage: st.stage, since: st.since, temp: a.input.temp, ovenLight: !!a.input.ovenLight, eat: a.res.eat };
    const isPan = a.res.style.shape === 'pan';
    const opts = [];
    if (a.res.pref && now < a.res.pref.finalMix) opts.push(['pref', `${a.res.pref.name}, aún sin amasar`]);
    opts.push(['bulk', 'En bloque, fuera de la nevera'], ['fridge', 'En la nevera'], ['balls', isPan ? 'Ya en el molde' : 'Ya boleada']);
    $('#stageSeg').innerHTML = opts.map(([v, l]) =>
      `<input type="radio" name="chStage" id="chs-${v}" value="${v}"${v === chState.stage ? ' checked' : ''}><label for="chs-${v}">${esc(l)}</label>`).join('');
    $('#chSince').value = toLocalInput(chState.since);
    $('#chTemp').value = chState.temp; $('#chTempOut').textContent = nfT(chState.temp);
    $('#chLight').checked = chState.ovenLight;
    $('#chEat').value = toLocalInput(chState.eat);
    const base = a.res.eat;
    const chips = [[-2, 'Adelantar 2 h'], [-1, 'Adelantar 1 h'], [1, 'Retrasar 1 h'], [2, 'Retrasar 2 h'], [24, 'Mañana a la misma hora']];
    $('#chEatChips').innerHTML = chips.map(([h, l]) => `<button type="button" class="chip" data-cheat="${base + h * H}">${l}</button>`).join('');
    previewChange();
    $('#changeDlg').showModal();
    icons();
  }

  function readChange() {
    const s = $('input[name="chStage"]:checked');
    return {
      now: Date.now(),
      stage: s ? s.value : chState.stage,
      since: fromLocalInput($('#chSince').value) || chState.since,
      temp: Number($('#chTemp').value),
      ovenLight: $('#chLight').checked,
      eat: fromLocalInput($('#chEat').value) || chState.eat,
    };
  }

  function previewChange() {
    const a = getActive();
    const ch = readChange();
    $('#chTempOut').textContent = nfT(ch.temp);
    $('#chSince').disabled = ch.stage === 'pref';
    const p = PM.replan(a.res, a.input, ch);
    const box = $('#chPreview');
    if (!p.ok) { box.innerHTML = p.warnings.map(w => `<p class="warn">${esc(w.text)}</p>`).join(''); $('#chApply').disabled = true; return; }
    $('#chApply').disabled = false;
    const upcoming = p.steps.filter(s => s.time > ch.now - 5 * MIN && s.key !== 'eat').slice(0, 4);
    box.innerHTML = `<b>${esc(p.note)}</b>
      ${p.warnings.map(w => `<p class="${w.level === 'warn' ? 'warn' : ''}">${esc(w.text)}</p>`).join('')}
      <ul>${upcoming.map(s => `<li>${esc(shortDay(s.time))} ${PM.fmtClock(s.time)}: ${esc(s.title)}</li>`).join('')}</ul>`;
  }

  function applyChange() {
    const a = getActive();
    const ch = readChange();
    const p = PM.replan(a.res, a.input, ch);
    if (!p.ok) return;
    const res = a.res;
    res.steps = p.steps;
    res.segments = p.segments;
    res.targetWork = res.targetWork != null ? res.targetWork : PM.work(res.segments, Infinity);
    res.eat = p.eat;
    res.bakeStart = p.bakeStart;
    if (p.mode === 'shift' && res.pref) {
      const k = p.steps.find(s => s.key === 'knead' && s.time > ch.now - MIN);
      if (k) { res.fermStart += k.time - res.pref.finalMix; res.pref.finalMix = k.time; }
    }
    a.input.temp = ch.temp;
    a.input.ovenLight = ch.ovenLight;
    a.warnings = p.warnings;
    a.log = (a.log || []).concat({ at: ch.now, note: p.note });
    setActive(a);
    $('#changeDlg').close();
    update();
    toast('Horario ajustado.');
  }

  // ---------------------------------------------------------------------------
  // Guía: montaje, problemas, tabla
  // ---------------------------------------------------------------------------
  function recipeList(items) {
    return `<ul class="recipe">${items.map(([q, n]) => `<li><b>${esc(q)}</b><span>${esc(n)}</span></li>`).join('')}</ul>`;
  }

  function renderGuide() {
    const T = PM.toppings(R);
    const st = R.style, isPan = T.isPan, high = R.ovenId === 'high';
    const units = isPan ? `${R.n} ${R.unitLabel}` : `${R.n} ${R.n === 1 ? 'pizza' : 'pizzas'}`;

    const sauces = T.sauces.map(s => `
      <div class="card">
        <h3>${esc(s.name)}${s.best ? `<span class="badge">${esc(s.badge || 'Recomendada para tu horno')}</span>` : ''}</h3>
        <p class="hint" style="margin:0">Para ${units}.</p>
        ${recipeList(s.items)}
        <p>${esc(s.note)}</p>
      </div>`).join('');

    const freshSel = state.cheese === 'fresh';
    const cheese = `
      <div class="card">
        <h3><i data-lucide="milk"></i>Queso</h3>
        ${recipeList([[`${T.cheese.low} g`, 'mozzarella rallada o en bloque (baja humedad)'], [`${T.cheese.fresh} g`, 'o mozzarella fresca, bien escurrida']])}
        <ul>
          <li><b>Rallada o en bloque:</b> sácala de la nevera 30 min antes, a la vez que enciendes el horno, para que funda al mismo ritmo que se hace la masa.${high ? ' En el horno pizzero no te pases de cantidad: una capa gruesa hace de escudo y la masa de debajo queda cruda.' : ''}</li>
          <li><b>Fresca:</b> córtala en bastones y déjala escurrir en un colador dentro de la nevera al menos 2–3 h antes. Si no, encharca la ${high ? 'piedra' : 'bandeja'}.${freshSel ? ' Ya lo tienes en el horario.' : ''}</li>
          ${st.id === 'detroit' ? '<li><b>Detroit:</b> el queso va en dados hasta tocar las paredes del molde: así se forma el borde tostado. Si encuentras queso tipo brick o havarti, mézclalo con la mozzarella.</li>' : ''}
        </ul>
      </div>`;

    const base = state.semolina
      ? 'Base estirada sobre sémola rimacinata por las dos caras, sacudiendo el exceso.'
      : 'Base estirada sobre un poco de harina (la sémola rimacinata se pega mucho menos y no se quema).';
    let order;
    if (st.id === 'detroit') {
      order = ['Masa ya estirada en el molde aceitado.', 'Pepperoni directamente sobre la masa (si lleva).', 'Queso en dados hasta los bordes, tocando las paredes.', 'Al horno. La salsa va encima en dos o tres franjas, al final o recién sacada.'];
    } else if (st.id === 'romana') {
      order = ['Masa estirada en la bandeja aceitada.', 'Salsa, en capa fina, con las yemas de los dedos.', 'Primer horneado de 10–12 min en la parte baja.', 'Mozzarella y el resto de ingredientes, y 5–6 min más.', 'Albahaca, rúcula o jamón al sacarla.'];
    } else {
      order = [base, 'Salsa, a temperatura ambiente (nunca recién salida de la nevera).', 'Queso.', 'Verduras, cortadas muy finas.', 'Embutidos curados (pepperoni, bacon) arriba del todo: reciben el calor directo, quedan crujientes y sueltan su grasa sobre el queso.'];
    }
    const assembly = `
      <div class="card">
        <h3><i data-lucide="layers"></i>Orden de montaje</h3>
        <ol>${order.map(o => `<li>${esc(o)}</li>`).join('')}</ol>
      </div>
      <div class="card">
        <h3><i data-lucide="carrot"></i>Consejos por ingrediente</h3>
        <ul>
          <li><b>Cebolla:</b> en juliana casi transparente.${!high ? ' En el horno de casa puedes saltearla 2 min antes para quitarle agua y dulcificarla.' : ''}</li>
          <li><b>Champiñones y verduras con agua:</b> laminados muy finos y con moderación, o salteados antes.</li>
          <li><b>Albahaca fresca, rúcula, jamón serrano:</b> al salir del horno, para que no se quemen ni se sequen.</li>
          ${!high && st.id === 'napolitana' ? '<li><b>Napolitana en horno de casa:</b> si tu horno tiene grill, hornea primero solo con tomate abajo y pon el queso para los últimos minutos con el grill.</li>' : ''}
        </ul>
      </div>`;

    const classics = T.classics.length ? `
      <h3 class="classics-title">Pizzas clásicas de reparto</h3>
      <p class="hint">Cantidades para cada pizza de ~${nf(Math.round(R.diameter))} cm. Puedes hacer una de cada.</p>
      <div class="cards">${T.classics.map(c => `
        <div class="card">
          <h3>${esc(c.name)}</h3>
          ${recipeList(c.items)}
          <p>${esc(c.note)}</p>
        </div>`).join('')}</div>` : '';
    $('#p-mont').innerHTML = `<div class="cards">${sauces}</div>${classics}<div class="cards">${cheese}${assembly}</div>`;

    $('#p-prob').innerHTML = `
      <div class="card">
        <h3><i data-lucide="pointer"></i>La prueba del dedo</h3>
        <p>Antes de estirar, presiona suavemente medio centímetro sobre una bola con la yema del dedo.</p>
        <div class="finger">
          <div><b>Vuelve enseguida</b>Le falta reposo. Espera 20–30 min y prueba otra vez.</div>
          <div class="good"><b>Vuelve despacio y queda una marca leve</b>Punto óptimo: a estirar.</div>
          <div><b>Se queda hundida o se desinfla</b>Se ha pasado. Estírala con mucho cuidado, sin aplastar el borde, y hornéala ya.</div>
        </div>
      </div>
      <div class="cards">
        <div class="card"><h3><i data-lucide="refresh-cw"></i>Se ha movido la cena o hace más calor</h3>
          <p>Pulsa «Empiezo esta masa» al amasar. Si luego algo cambia, «Algo ha cambiado» recalcula el resto del horario: nevera si va adelantada, luz del horno si va retrasada.</p></div>
        <div class="card"><h3><i data-lucide="alarm-clock-off"></i>Se me pasó la hora de bolear</h3>
          <p>Bolea igualmente, pero muy suave: forma la bola sin darle mucha tensión para no romper la estructura. Después déjalas en el horno apagado con la luz encendida (~24 °C) para que el gluten se relaje antes de estirar.</p></div>
        <div class="card"><h3><i data-lucide="shrink"></i>La masa se encoge al estirar</h3>
          <p>El gluten está tenso: tapa la bola y déjala 15–20 min. Si pasa a menudo, bolea antes (más tiempo entre bolear y hornear).</p></div>
        <div class="card"><h3><i data-lucide="snowflake"></i>La masa no sube</h3>
          <p>Hace demasiado frío o la levadura está vieja. Ponla en el horno apagado con la luz encendida y dale una hora más. Comprueba la fecha de la levadura.</p></div>
        <div class="card"><h3><i data-lucide="hand"></i>Está muy pegajosa</h3>
          <p>Mójate las manos en vez de añadir harina: cambia la hidratación. Unos pliegues cada 30 min la hacen manejable. La próxima vez baja 2–3 puntos de hidratación.</p></div>
        <div class="card"><h3><i data-lucide="cooking-pot"></i>Base cruda bajo los ingredientes</h3>
          <p>Demasiada carga o salsa aguada. Usa menos queso, reduce la salsa y precalienta más la piedra o la bandeja.</p></div>
        <div class="card"><h3><i data-lucide="flame-kindling"></i>Base quemada y arriba cruda</h3>
          <p>En el horno pizzero baja la llama antes de meter la pizza y gírala más a menudo. En el de casa, sube la pizza un nivel los últimos minutos o termina con el grill.</p></div>
      </div>`;
  }

  function renderTable() {
    const T = PM.TABLE_T, Hs = PM.TABLE_H;
    const hasR = R.strategy && R.hEff;
    const nearT = hasR ? T.reduce((a, b) => Math.abs(b - R.fermT) < Math.abs(a - R.fermT) ? b : a) : null;
    const nearH = hasR ? Hs.reduce((a, b) => Math.abs(Math.log(b / R.hEff)) < Math.abs(Math.log(a / R.hEff)) ? b : a) : null;
    const fmtP = v => nf(v, v < 0.1 ? 3 : 2);
    const rows = T.map((t, i) => `<tr><th scope="row">${t} °C</th>${PM.TABLE[i].map((v, j) =>
      `<td class="${t === nearT && Hs[j] === nearH ? 'near' : ''}">${fmtP(v)}</td>`).join('')}</tr>`).join('');
    const meas = PM.MEASURED.map(m => `${nfT(m.T)} °C y ${nfT(m.h)} h: ${fmtP(m.pct)} %`).join('; ');
    const F = PM.FIT;
    const mine = !hasR ? '' : R.pref
      ? `Tu masa final: ${PM.fmtHours(R.hEff)} a ${nfT(R.fermT)} °C (casilla más cercana resaltada).`
      : `Tu masa: <b>${fmtP(R.yeastPctInstant)} %</b> para ${PM.fmtHours(R.hEff)} equivalentes a ${nfT(R.fermT)} °C (casilla más cercana resaltada).`;
    $('#p-tab').innerHTML = `
      <div class="card">
        <h3><i data-lucide="table"></i>Levadura seca de panadería, en % sobre la harina</h3>
        <p>Filas: temperatura de fermentación. Columnas: horas a esa temperatura. Entre casillas se interpola. ${mine}</p>
        <div class="ytable-wrap"><table class="ytable">
          <thead><tr><th scope="col">Temp.</th>${Hs.map(h => `<th scope="col">${h} h</th>`).join('')}</tr></thead>
          <tbody>${rows}</tbody>
        </table></div>
        <p class="hint">Para seca activa multiplica por 1,25; para fresca, por 3.</p>
      </div>
      <div class="cards">
        <div class="card"><h3><i data-lucide="flask-conical"></i>De dónde salen los números</h3>
          <p>La tabla parte de mediciones reales: ${esc(meas)}.</p>
          <p>Con ellas se ajustó por mínimos cuadrados una fórmula en la que el calor pesa más cuanto más larga es la fermentación, y cada casilla se corrigió hacia las mediciones cercanas.</p></div>
        <div class="card"><h3><i data-lucide="sigma"></i>Fuera de la tabla</h3>
          <p>Por debajo de 17 °C, por encima de 26 °C, con menos de 4 h o más de 24 h se usa la fórmula, empalmada con el borde de la tabla para que no haya saltos:</p>
          <p style="font-family:var(--display);font-weight:600">ln % = ${nf(F.c, 3)} − ${nf(F.a, 3)}·ln h − ${nf(F.b, 3)}·(T − 20) − ${nf(F.d, 4)}·(T − 20)·ln h</p></div>
        <div class="card"><h3><i data-lucide="refrigerator"></i>Las horas de nevera</h3>
          <p>A unos 4 °C la masa fermenta a un 15 % de la velocidad que a 20 °C. Cada hora de nevera cuenta como 0,15 h a 20 °C${hasR && R.fridgeH ? `; a tus ${nfT(R.fermT)} °C, como ${nf(R.fridgeFactor, 2)} h` : ''}. Las horas a ambiente y las de nevera se suman como horas equivalentes.</p></div>
        <div class="card"><h3><i data-lucide="wheat"></i>Prefermentos</h3>
          <p>El poolish lleva un 45 % de la levadura que llevaría una masa directa de las mismas horas (con tanta agua fermenta rápido); la biga, un 160 % (con un 45 % de agua va lenta). En la nevera un prefermento cuenta el doble que una masa, porque tarda en enfriarse.</p>
          <p>La masa final lleva algo de levadura extra cuando el prefermento es menos del 50 % de la harina. Son estimaciones: fíate del aspecto del prefermento.</p></div>
      </div>`;
  }

  // ---------------------------------------------------------------------------
  // Exportar: resumen, calendario, enlace
  // ---------------------------------------------------------------------------
  function summaryText(res) {
    const w = res.weights, p = res.pct, st = res.style;
    const L = [];
    const yq = (g, m) => (res.ok ? `${nf(g, 2)} g (${m})` : '— (con estas horas no da tiempo: ajusta el horario)');
    const fmtSize = st.shape === 'pan' ? `${res.n} ${res.unitLabel} de ${res.pan.l}×${res.pan.w} cm` : `${res.n} ${res.unitLabel} de ${res.unitWeight} g`;
    L.push(`🍕 Pizza ${st.name}: ${fmtSize} (${nf(res.total)} g de masa, ${nf(p.water)} % de hidratación)`);
    L.push('');
    if (res.pref) {
      const pr = res.pref, fi = res.final;
      L.push(`*${pr.name}* (${nf(pr.pct)} % de la harina)`);
      L.push(`Harina: ${nf(pr.flour)} g`);
      L.push(`Agua: ${nf(pr.water)} g`);
      L.push(`${yeastName(res)}: ${yq(pr.yeast, pr.yeastMeasure)}`);
      L.push('');
      L.push('*Masa final*');
      L.push(`Harina: ${nf(fi.flour)} g`);
      L.push(`Agua: ${nf(fi.water)} g`);
      L.push(`Sal: ${nf(fi.salt, 1)} g`);
      if (p.oil) L.push(`Aceite de oliva: ${nf(fi.oil, 1)} g`);
      if (p.sugar) L.push(`Azúcar: ${nf(fi.sugar, 1)} g`);
      if (p.milk) L.push(`Leche en polvo: ${nf(fi.milk, 1)} g`);
      if (fi.yeast >= 0.01) L.push(`${yeastName(res)}: ${yq(fi.yeast, fi.yeastMeasure)}`);
    } else {
      L.push('*Ingredientes*');
      L.push(`Harina: ${nf(w.flour)} g`);
      L.push(`Agua: ${nf(w.water)} g${res.water ? ` (a unos ${nf(res.water.ideal)} °C)` : ''}`);
      L.push(`Sal: ${nf(w.salt, 1)} g`);
      if (p.oil) L.push(`Aceite de oliva: ${nf(w.oil, 1)} g`);
      if (p.sugar) L.push(`Azúcar: ${nf(w.sugar, 1)} g`);
      if (p.milk) L.push(`Leche en polvo: ${nf(w.milk, 1)} g`);
      L.push(`${yeastName(res)}: ${yq(w.yeast, res.yeastMeasure)}`);
    }
    if (res.strategy) {
      L.push('');
      L.push(`*Fermentación:* ${stratName(res).toLowerCase()}. ${stratText(res)}`);
    }
    if (res.ok && res.steps.length) {
      L.push('');
      L.push('*Horario*');
      let last = '';
      res.steps.forEach(s => {
        const d = shortDay(s.time);
        L.push(`${d !== last ? d + ' ' : ''}${PM.fmtClock(s.time)}  ${s.title}${s.alert ? ' (' + s.alert + ')' : ''}`);
        last = d;
      });
    }
    L.push('');
    L.push(`Calculado con PizzaMaster: ${location.origin}${location.pathname}`);
    return L.join('\n');
  }

  async function copy(text, okMsg) {
    try {
      await navigator.clipboard.writeText(text);
      toast(okMsg);
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast(okMsg); } catch (e2) { toast('No se ha podido copiar.'); }
      ta.remove();
    }
  }

  function icsDate(ms) {
    const d = new Date(ms);
    return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
  }
  const icsEsc = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  function fold(line) {
    const out = [];
    let s = line;
    while (s.length > 70) { out.push(s.slice(0, 70)); s = ' ' + s.slice(70); }
    out.push(s);
    return out.join('\r\n');
  }
  function downloadIcs(res, onlyFuture) {
    if (!res.ok) { toast('Primero ajusta las horas.'); return; }
    const now = Date.now();
    const stamp = icsDate(now);
    const steps = res.steps.filter(s => (s.alarm || s.key === 'eat') && (!onlyFuture || s.time > now));
    const uidBase = res.steps[0] ? res.steps[0].time : now;
    const evs = steps.map(s => [
      'BEGIN:VEVENT',
      `UID:pizzamaster-${uidBase}-${s.key}@pizzamaster`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${icsDate(s.time)}`,
      `DTEND:${icsDate(s.time + (s.duration || 10) * MIN)}`,
      `SUMMARY:${icsEsc('Pizza: ' + s.title)}`,
      `DESCRIPTION:${icsEsc((s.alert ? s.alert + '\n' : '') + (s.detail || ''))}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(s.title)}`, 'TRIGGER:-PT0M', 'END:VALARM',
      'END:VEVENT',
    ].map(fold).join('\r\n'));
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PizzaMaster//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...evs, 'END:VCALENDAR'].join('\r\n');
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'pizza-horario.ics';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Horario descargado: ábrelo para añadirlo a tu calendario.');
  }

  // ---------------------------------------------------------------------------
  // Avisos en el navegador (claves "plan:paso" y "active:paso")
  // ---------------------------------------------------------------------------
  const timers = {};
  function stepsFor(id) {
    const [scope, key] = id.split(':');
    const res = scope === 'active' ? (getActive() || {}).res : R;
    if (!res || !res.ok) return null;
    return res.steps.find(s => s.key === key) || null;
  }
  function beep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.35, 0.7].forEach(t => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.25);
        o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.3);
      });
    } catch (e) { /* sin audio */ }
  }
  async function notify(title, body) {
    beep();
    if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
    toast(`${title}${body ? ': ' + body : ''}`);
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
        if (reg) reg.showNotification(title, { body, icon: 'icon.svg', tag: title });
        else new Notification(title, { body, icon: 'icon.svg' });
      } catch (e) { /* ignorado */ }
    }
  }
  function arm(id, a) {
    clearTimeout(timers[id]);
    const delay = a.time - Date.now();
    if (delay <= 0 || delay > 2 ** 31 - 1) return;
    timers[id] = setTimeout(() => {
      notify(`Pizza: ${a.title}`, a.alert || `Son las ${PM.fmtClock(a.time)}.`);
      const al = load(KEY_ALARMS, {}); delete al[id]; save(KEY_ALARMS, al);
      update();
    }, delay);
  }
  function syncAlarms() {
    const al = load(KEY_ALARMS, {});
    let changed = false;
    for (const id of Object.keys(al)) {
      const step = stepsFor(id);
      if (!step || step.time <= Date.now()) { clearTimeout(timers[id]); delete al[id]; changed = true; continue; }
      if (al[id].time !== step.time) { al[id] = { time: step.time, title: step.title, alert: step.alert || null }; changed = true; }
      arm(id, al[id]);
    }
    if (changed) {
      save(KEY_ALARMS, al);
      renderTimeline(R, $('#timeline'), 'plan');
      const a = getActive(); if (a) renderTimeline(a.res, $('#aTimeline'), 'active');
      icons();
    }
  }
  function clearAlarms(prefix) {
    const al = load(KEY_ALARMS, {});
    Object.keys(al).filter(k => k.startsWith(prefix)).forEach(k => { clearTimeout(timers[k]); delete al[k]; });
    save(KEY_ALARMS, al);
  }
  async function toggleAlarm(id) {
    const al = load(KEY_ALARMS, {});
    const step = stepsFor(id);
    if (!step) return;
    if (al[id]) {
      delete al[id]; clearTimeout(timers[id]);
      toast('Aviso quitado.');
    } else {
      if ('Notification' in window && Notification.permission === 'default') {
        try { await Notification.requestPermission(); } catch (e) { /* ignorado */ }
      }
      al[id] = { time: step.time, title: step.title, alert: step.alert || null };
      toast(`Te aviso a las ${PM.fmtClock(step.time)} si la página sigue abierta.`);
    }
    save(KEY_ALARMS, al);
    update();
  }

  // ---------------------------------------------------------------------------
  // Recetas guardadas
  // ---------------------------------------------------------------------------
  function renderSaved() {
    const list = load(KEY_RECIPES, []);
    $('#savedList').innerHTML = list.length
      ? list.map((r, i) => {
        const st = PM.STYLES[r.data.style];
        const fmt = st && st.shape === 'pan' ? `${r.data.count} × ${r.data.panL}×${r.data.panW} cm` : `${r.data.count} × ${r.data.ballWeight} g`;
        const pf = PM.PREFERMENTS[r.data.preferment];
        return `<li><span><b>${esc(r.name)}</b><small>${esc(st ? st.name : '')}, ${esc(fmt)}, ${r.data.hydration} %${pf ? `, ${esc(pf.name.toLowerCase())}` : ''}</small></span>
          <button class="btn" type="button" data-load="${i}">Usar</button>
          <button class="icon-btn" type="button" data-del="${i}" aria-label="Borrar ${esc(r.name)}"><i data-lucide="trash-2"></i></button></li>`;
      }).join('')
      : '<li class="hint" style="border:0">Aún no tienes recetas. Pon un nombre y guarda la configuración actual.</li>';
    icons();
  }
  function saveRecipe() {
    const name = $('#recipeName').value.trim() || `${PM.STYLES[state.style].name} ${new Date().toLocaleDateString('es-ES')}`;
    const data = {};
    PERSISTED.forEach(k => { data[k] = state[k]; });
    const list = load(KEY_RECIPES, []);
    list.unshift({ name, data, saved: Date.now() });
    save(KEY_RECIPES, list.slice(0, 30));
    $('#recipeName').value = '';
    renderSaved();
    toast(`Receta «${name}» guardada.`);
  }

  // ---------------------------------------------------------------------------
  // Pestañas y tema
  // ---------------------------------------------------------------------------
  function selectTab(id, focus) {
    $$('.tab').forEach(t => {
      const on = t.id === id;
      t.setAttribute('aria-selected', on);
      t.tabIndex = on ? 0 : -1;
      $('#' + t.getAttribute('aria-controls')).hidden = !on;
      if (on && focus) t.focus();
    });
  }
  function setThemeIcon() {
    const dark = document.documentElement.dataset.theme === 'dark';
    $('#themeBtn').innerHTML = `<i data-lucide="${dark ? 'sun' : 'moon'}"></i>`;
    icons();
  }
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------------------------------------------------------------------------
  // Arranque
  // ---------------------------------------------------------------------------
  function init() {
    // Migra avisos de la versión anterior (sin ámbito)
    try {
      const old = JSON.parse(localStorage.getItem('pm.alarms.v1') || 'null');
      if (old) {
        const al = load(KEY_ALARMS, {});
        Object.entries(old).forEach(([k, v]) => { al['plan:' + k] = v; });
        save(KEY_ALARMS, al);
        localStorage.removeItem('pm.alarms.v1');
      }
    } catch (e) { /* ignorado */ }

    buildStyles();
    if (applyHash()) {
      persist();
      history.replaceState(null, '', location.pathname + location.search);
      setTimeout(() => toast('Receta compartida cargada. Ajusta tus horas.'), 300);
    }
    const form = $('#form');
    form.addEventListener('input', onInput);
    form.addEventListener('change', e => { if (e.target.type === 'radio' || e.target.type === 'checkbox' || e.target.type === 'range') return; onInput(e); });
    form.addEventListener('click', onClick);

    const onBell = e => { const b = e.target.closest('[data-alarm]'); if (b) toggleAlarm(b.dataset.alarm); };
    $('#timeline').addEventListener('click', onBell);
    $('#aTimeline').addEventListener('click', onBell);
    $('#facts').addEventListener('click', e => {
      const b = e.target.closest('[data-goto]');
      if (b) { selectTab(b.dataset.goto, true); $('.guide').scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth' }); }
    });
    $('#copyBtn').addEventListener('click', () => copy(summaryText(R), 'Resumen copiado.'));
    $('#linkBtn').addEventListener('click', async () => {
      const url = shareUrl();
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        try { await navigator.share({ title: 'Receta de pizza', url }); return; } catch (e) { /* cancelado */ }
      }
      copy(url, 'Enlace copiado. Quien lo abra verá esta receta con sus propias horas.');
    });
    $('#icsBtn').addEventListener('click', () => downloadIcs(R));

    // Masa en marcha
    $('#startDoughBtn').addEventListener('click', startDough);
    $('#endDoughBtn').addEventListener('click', endDough);
    $('#aCopyBtn').addEventListener('click', () => { const a = getActive(); if (a) copy(summaryText(a.res), 'Resumen copiado.'); });
    $('#aIcsBtn').addEventListener('click', () => { const a = getActive(); if (a) downloadIcs(a.res, true); });
    $('#changedBtn').addEventListener('click', openChange);

    // Modo cocina
    $('#kitchenBtn').addEventListener('click', openKitchen);
    $('#aKitchenBtn').addEventListener('click', openKitchen);
    $('#kClose').addEventListener('click', closeKitchen);
    $('#kitchenDlg').addEventListener('cancel', (e) => { e.preventDefault(); closeKitchen(); });
    $('#kPrev').addEventListener('click', () => { K.follow = false; K.idx = Math.max(0, K.idx - 1); renderKitchen(); });
    $('#kNextBtn').addEventListener('click', () => { K.follow = false; K.idx = Math.min(K.res.steps.length - 1, K.idx + 1); renderKitchen(); });
    $('#kPos').addEventListener('click', (e) => { if (e.target.id === 'kNow') { K.follow = true; renderKitchen(); } });
    $('#kBtns').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) ovenAction(b.dataset.k); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && $('#kitchenDlg').open && !K.lock) keepAwake();
    });
    const dlgC = $('#changeDlg');
    dlgC.addEventListener('input', previewChange);
    dlgC.addEventListener('change', previewChange);
    dlgC.addEventListener('click', e => {
      const c = e.target.closest('[data-cheat]');
      if (c) { $('#chEat').value = toLocalInput(Number(c.dataset.cheat)); previewChange(); }
    });
    $('#chCancel').addEventListener('click', () => dlgC.close());
    $('#chApply').addEventListener('click', applyChange);

    // Recetas
    const dlg = $('#savedDlg');
    const openSaved = () => { renderSaved(); dlg.showModal(); };
    $('#openSaved').addEventListener('click', openSaved);
    $('#saveBtn').addEventListener('click', () => { openSaved(); $('#recipeName').focus(); });
    $('#closeSaved').addEventListener('click', () => dlg.close());
    $('#doSave').addEventListener('click', saveRecipe);
    $('#recipeName').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveRecipe(); } });
    $('#savedList').addEventListener('click', e => {
      const l = e.target.closest('[data-load]'), d = e.target.closest('[data-del]');
      const list = load(KEY_RECIPES, []);
      if (l) {
        const r = list[Number(l.dataset.load)];
        Object.assign(state, DEFAULTS, r.data);
        persist(); update(); dlg.close();
        toast(`Usando «${r.name}». Revisa las horas.`);
      } else if (d) {
        list.splice(Number(d.dataset.del), 1); save(KEY_RECIPES, list); renderSaved();
      }
    });

    $$('.tab').forEach(t => {
      t.addEventListener('click', () => selectTab(t.id));
      t.addEventListener('keydown', e => {
        const tabs = $$('.tab'), i = tabs.indexOf(t);
        if (e.key === 'ArrowRight') selectTab(tabs[(i + 1) % tabs.length].id, true);
        if (e.key === 'ArrowLeft') selectTab(tabs[(i - 1 + tabs.length) % tabs.length].id, true);
      });
    });

    $('#themeBtn').addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      localStorage.setItem(KEY_THEME, next);
      setThemeIcon();
    });

    update();
    setThemeIcon();
    // Refresca qué paso es el siguiente y la hora de inicio en modo "dime cuándo empezar"
    setInterval(() => {
      const el = document.activeElement;
      const typing = el && el.closest && el.closest('#form') && (el.type === 'number' || el.type === 'datetime-local');
      update(typing ? el : null);
    }, 60e3);

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('sw.js').catch(() => { /* sin modo offline */ });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
