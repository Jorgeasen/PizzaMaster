/* PizzaMaster: interfaz. Depende de calc.js (window.PM). */
(function () {
  'use strict';
  const PM = window.PM;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const MIN = 60e3, H = 3600e3;

  const KEY_SETTINGS = 'pm.settings.v1';
  const KEY_RECIPES = 'pm.recipes.v1';
  const KEY_ALARMS = 'pm.alarms.v1';
  const KEY_THEME = 'pm.theme';

  // ---------------------------------------------------------------------------
  // Utilidades
  // ---------------------------------------------------------------------------
  const nf = (v, d = 0) => Number(v).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: false });
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, def) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? def : v; } catch (e) { return def; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* modo privado */ } };
  const pad = (n) => String(n).padStart(2, '0');
  const toLocalInput = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const fromLocalInput = (s) => { const t = new Date(s).getTime(); return isNaN(t) ? null : t; };
  const ceil5 = (ms) => Math.ceil(ms / (5 * MIN)) * 5 * MIN;
  const icons = () => { if (window.lucide) window.lucide.createIcons(); };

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
    return l.startsWith('Hoy') ? 'Hoy' : l.startsWith('Mañana') ? 'Mañana' : l;
  }

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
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
    oven: 'home', kneading: 'mixer', yeastType: 'instant', cheese: 'low',
    semolina: false, ovenLight: false, temp: 22, strategy: 'auto',
  };
  const PERSISTED = Object.keys(DEFAULTS);

  const state = Object.assign({}, DEFAULTS, load(KEY_SETTINGS, {}), defaultTimes());

  // Recetas compartidas por enlace
  const SHARE_MAP = { s: 'style', n: 'count', w: 'ballWeight', pl: 'panL', pw: 'panW', h: 'hydration', o: 'oven', k: 'kneading', y: 'yeastType', c: 'cheese', st: 'strategy' };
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
    return any;
  }
  function shareUrl() {
    const p = new URLSearchParams();
    for (const [k, field] of Object.entries(SHARE_MAP)) {
      if (field === 'ballWeight' && PM.STYLES[state.style].shape === 'pan') continue;
      if ((field === 'panL' || field === 'panW') && PM.STYLES[state.style].shape !== 'pan') continue;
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
    const opts = st.id === 'ny'
      ? [[260, 'Individual'], [350, 'Mediana'], [450, 'Familiar'], [550, 'Grande']]
      : [[210, 'Pequeña'], [250, 'Estándar'], [280, 'Generosa'], [320, 'Grande']];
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
    const opts = [
      [at(0, 14), 'Hoy 14:00'], [at(0, 21), 'Hoy 21:00'], [at(1, 14), 'Mañana 14:00'], [at(1, 21), 'Mañana 21:00'],
      [at(2, 21), 'Pasado mañana 21:00'], [at(3, 21), 'En 3 días, 21:00'],
    ].filter(([t]) => t > state.start + 2.5 * H);
    $('#eatChips').innerHTML = opts.slice(0, 5).map(([t, l]) =>
      `<button type="button" class="chip" data-eat="${t}" aria-pressed="${state.eat === t}">${l}</button>`).join('');
  }

  function syncForm() {
    const st = PM.STYLES[state.style];
    const f = $('#form');
    $(`#style-${state.style}`).checked = true;
    $('#countOut').textContent = state.count;
    $('#roundBox').hidden = st.shape === 'pan';
    $('#panBox').hidden = st.shape !== 'pan';
    $('#ballWeight').value = state.ballWeight;
    $('#panL').value = state.panL; $('#panW').value = state.panW;
    $('#hydration').value = state.hydration; $('#hydOut').textContent = state.hydration;
    // Banda de hidratación recomendada
    const pos = v => (v - 55) / 25 * 100;
    const band = $('#hydBand');
    band.style.left = `calc(${pos(st.hyd[0])}% + ${(0.5 - pos(st.hyd[0]) / 100) * 16}px)`;
    band.style.width = `calc(${pos(st.hyd[1]) - pos(st.hyd[0])}%)`;
    $('#hydRec').textContent = `Recomendado ${st.hyd[0]}–${st.hyd[1]} %`;
    ['oven', 'kneading', 'yeastType', 'cheese', 'strategy'].forEach(n => {
      const el = f.querySelector(`input[name="${n}"][value="${state[n]}"]`);
      if (el) el.checked = true;
    });
    const isPan = st.shape === 'pan';
    $('#oven-high').disabled = isPan;
    if (isPan) $('#oven-home').checked = true;
    $('#ovenHint').textContent = isPan
      ? `${st.name} se hornea en molde o bandeja: se usa el horno de casa.`
      : 'Horno pizzero: Ooni, Ariete, Gozney, Effeuno y similares.';
    $('#semolina').checked = !!state.semolina;
    $('#ovenLight').checked = !!state.ovenLight;
    $('#temp').value = state.temp; $('#tempOut').textContent = nf(state.temp, state.temp % 1 ? 1 : 0);
    $('#start').value = toLocalInput(state.start);
    $('#eat').value = toLocalInput(state.eat);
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
        break;
      }
      case 'oven':
        state.oven = t.value;
        if (state.ballWeight === suggestedBall(prevStyle, prevOven)) state.ballWeight = suggestedBall(state.style, state.oven);
        break;
      case 'ballWeight': { const v = Number(t.value); if (v >= 100 && v <= 900) state.ballWeight = v; else return; break; }
      case 'panL': case 'panW': { const v = Number(t.value); if (v >= 10 && v <= 80) state[t.name] = v; else return; break; }
      case 'hydration': state.hydration = Number(t.value); break;
      case 'temp': state.temp = Number(t.value); break;
      case 'semolina': case 'ovenLight': state[t.name] = t.checked; break;
      case 'start': { const v = fromLocalInput(t.value); if (v) state.start = v; else return; break; }
      case 'eat': { const v = fromLocalInput(t.value); if (v) state.eat = v; else return; break; }
      default: state[t.name] = t.value;
    }
    persist();
    // No reescribimos el campo que el usuario está tecleando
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
    } else if (b.id === 'nowBtn') {
      const dur = state.eat - state.start;
      state.start = ceil5(Date.now());
      if (state.eat <= state.start) state.eat = state.start + dur;
    } else return;
    persist();
    update();
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  let R = null; // último resultado

  function calcInput() {
    return Object.assign({}, state, { count: state.count });
  }

  function update(skipEl) {
    const active = skipEl;
    const keep = active ? active.value : null;
    syncForm();
    if (active) active.value = keep;
    R = PM.calculate(calcInput());
    renderAlerts();
    renderIngredients();
    renderFacts();
    renderTimeline();
    renderGuide();
    renderTable();
    renderMobile();
    syncAlarms();
    $('#waBtn').href = 'https://wa.me/?text=' + encodeURIComponent(summaryText());
    icons();
  }

  const ALERT_ICON = { error: 'octagon-alert', warn: 'triangle-alert', info: 'info', tip: 'lightbulb' };
  function renderAlerts() {
    const order = { error: 0, warn: 1, tip: 2, info: 3 };
    const list = R.warnings.slice().sort((a, b) => order[a.level] - order[b.level]);
    $('#alerts').innerHTML = list.map(w =>
      `<div class="alert ${w.level}" role="${w.level === 'error' ? 'alert' : 'note'}"><i data-lucide="${ALERT_ICON[w.level]}"></i><div>${esc(w.text)}</div></div>`).join('');
  }

  function yeastName() {
    return { instant: 'Levadura seca de panadería', active: 'Levadura seca activa', fresh: 'Levadura fresca' }[R.yeastTypeId];
  }

  function renderIngredients() {
    const w = R.weights, p = R.pct;
    const st = R.style;
    const unitTxt = st.shape === 'pan'
      ? `${R.n} ${R.unitLabel} de ${R.pan.l}×${R.pan.w} cm, ${nf(R.unitWeight)} g de masa cada una`
      : `${R.n} ${R.unitLabel} de ${nf(R.unitWeight)} g, ≈ ${nf(R.diameter)} cm`;
    $('#totalLine').textContent = `${nf(R.total)} g de masa. ${unitTxt}.`;
    const rows = [];
    const row = (cls, name, pct, grams, dec, note) => rows.push(`
      <li class="${cls}">
        <span class="name">${name}<span class="pct">${nf(pct, pct < 1 ? 2 : pct % 1 ? 1 : 0)} %</span></span>
        <span class="w">${nf(grams, dec)}<small>g</small></span>
        ${note ? `<span class="note">${note}</span>` : ''}
      </li>`);
    row('flour', 'Harina', 100, w.flour, 0, esc(st.flour));
    row('water', 'Agua', p.water, w.water, 0, R.waterReserve
      ? `Reserva <b>${nf(R.waterReserve)} g</b> para añadir con la sal.`
      : R.water ? esc(R.water.text) : '');
    row('salt', 'Sal', p.salt, w.salt, 1, '');
    if (p.oil > 0) row('oil', 'Aceite de oliva virgen extra', p.oil, w.oil, 1, R.panOil ? `Más ${R.panOil} ml por ${st.id === 'detroit' ? 'molde' : 'bandeja'} para untarlo.` : '');
    if (p.sugar > 0) row('sugar', 'Azúcar o miel', p.sugar, w.sugar, 1, '');
    let yNote = esc(R.yeastMeasure);
    rows.push(`
      <li class="yeast">
        <span class="name">${yeastName()}<span class="pct">${nf(p.yeast, p.yeast < 0.1 ? 3 : 2)} %</span></span>
        <span class="w">${nf(w.yeast, 2)}<small>g</small></span>
        <span class="note">${yNote}</span>
        ${R.dilution ? `<div class="dilution"><b>Método de dilución:</b> disuelve 1 g de levadura en 100 g de agua, remueve bien y añade <b>${nf(R.dilution.mix)} g</b> de esa mezcla a la masa. Resta esos ${nf(R.dilution.mix)} g del agua de la receta y tira el resto.</div>` : ''}
      </li>`);
    $('#ing').innerHTML = rows.join('');
  }

  function stratText() {
    if (!R.strategy) return '';
    if (R.strategy === 'mixed') {
      return `${PM.fmtHours(R.bulkFirstH)} a ${nf(R.fermT)} °C, ${PM.fmtHours(R.fridgeH)} en nevera y ${PM.fmtHours(R.ambientH - R.bulkFirstH)} a ${nf(R.fermT)} °C`;
    }
    return `${PM.fmtHours(R.totalH)} a ${nf(R.fermT, R.fermT % 1 ? 1 : 0)} °C${R.useLight ? ' (con la luz del horno)' : ''}`;
  }

  function renderFacts() {
    const out = [];
    if (R.strategy) {
      const name = R.strategy === 'mixed' ? 'Ambiente + nevera' : 'Todo a ambiente';
      out.push(`<div class="fact"><h3><i data-lucide="${R.strategy === 'mixed' ? 'refrigerator' : 'thermometer'}"></i>Fermentación</h3>
        <p class="big">${name}</p><p>${esc(stratText())}</p>
        <p style="margin-top:6px"><span class="src ${R.yeastSource === 'tabla' ? '' : 'est'}">${R.yeastSource === 'tabla' ? 'Según mediciones reales' : 'Estimación'}</span>
        <button class="linkish" type="button" data-goto="tab-tab">Ver tabla</button></p></div>`);
      $('#stratHint').textContent = state.strategy === 'auto'
        ? `Con estas horas y esta temperatura toca: ${name.toLowerCase()}.`
        : '';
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

  function renderTimeline() {
    const el = $('#timeline');
    if (!R.ok || !R.steps.length) {
      el.innerHTML = `<li class="hint">Ajusta las horas para ver el horario.</li>`;
      $('#alarmNote').textContent = '';
      return;
    }
    const now = Date.now();
    const next = R.steps.find(s => s.time > now);
    let lastDay = '';
    const alarms = load(KEY_ALARMS, {});
    el.innerHTML = R.steps.map(s => {
      const day = dayLabel(s.time);
      const head = day !== lastDay ? `<li class="tl-day">${esc(day)}</li>` : '';
      lastDay = day;
      const cls = ['tl', s.minor ? 'minor' : '', s.time < now ? 'past' : '', s === next ? 'next' : ''].join(' ');
      const on = alarms[s.key] && alarms[s.key].time === s.time;
      const bell = s.alarm && s.time > now
        ? `<button type="button" class="icon-btn bell" data-alarm="${s.key}" aria-pressed="${!!on}" aria-label="${on ? 'Quitar aviso' : 'Avisarme'}: ${esc(s.title)} a las ${PM.fmtClock(s.time)}"><i data-lucide="${on ? 'bell-ring' : 'bell'}"></i>${on ? 'Aviso puesto' : 'Avisarme'}</button>`
        : '';
      return `${head}<li class="${cls}">
        <span class="time">${PM.fmtClock(s.time)}</span>
        <span class="rail" aria-hidden="true"></span>
        <div class="body">
          <div class="title"><b>${esc(s.title)}</b>${bell}</div>
          ${s.detail ? `<p class="detail">${esc(s.detail)}</p>` : ''}
          ${s.alert ? `<div class="crit" role="alert"><i data-lucide="triangle-alert"></i>${esc(s.alert)}</div>` : ''}
        </div></li>`;
    }).join('');
    $('#alarmNote').textContent = 'Los avisos solo suenan con esta página abierta. Para no fallar, añádelos al calendario.';
  }

  function renderMobile() {
    const w = R.weights;
    $('#mobileSum').innerHTML = `<b>Harina ${nf(w.flour)} g</b><b>Agua ${nf(w.water)} g</b><b>Levadura ${nf(w.yeast, 2)} g</b>`;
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
        <h3>${esc(s.name)}${s.best ? '<span class="badge">Recomendada para tu horno</span>' : ''}</h3>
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

    $('#p-mont').innerHTML = `<div class="cards">${sauces}</div><div class="cards">${cheese}${assembly}</div>`;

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
    const meas = PM.MEASURED.map(m => `${nf(m.T, m.T % 1 ? 1 : 0)} °C y ${nf(m.h, m.h % 1 ? 1 : 0)} h: ${fmtP(m.pct)} %`).join('; ');
    const F = PM.FIT;
    $('#p-tab').innerHTML = `
      <div class="card">
        <h3><i data-lucide="table"></i>Levadura seca de panadería, en % sobre la harina</h3>
        <p>Filas: temperatura de fermentación. Columnas: horas a esa temperatura. Entre casillas se interpola. ${hasR ? `Tu masa: <b>${fmtP(R.yeastPctInstant)} %</b> para ${PM.fmtHours(R.hEff)} equivalentes a ${nf(R.fermT, R.fermT % 1 ? 1 : 0)} °C (casilla más cercana resaltada).` : ''}</p>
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
          <p>A unos 4 °C la masa fermenta a un 15 % de la velocidad que a 20 °C. Cada hora de nevera cuenta como 0,15 h a 20 °C${hasR && R.fridgeH ? `; a tus ${nf(R.fermT)} °C, como ${nf(R.fridgeFactor, 2)} h` : ''}. Las horas a ambiente y las de nevera se suman como horas equivalentes.</p></div>
      </div>`;
  }

  // ---------------------------------------------------------------------------
  // Exportar: resumen, calendario, enlace
  // ---------------------------------------------------------------------------
  function summaryText() {
    const w = R.weights, p = R.pct, st = R.style;
    const L = [];
    const fmtSize = st.shape === 'pan' ? `${R.n} ${R.unitLabel} de ${R.pan.l}×${R.pan.w} cm` : `${R.n} ${R.unitLabel} de ${R.unitWeight} g`;
    L.push(`🍕 Pizza ${st.name}: ${fmtSize} (${nf(R.total)} g de masa, ${nf(p.water)} % de hidratación)`);
    L.push('');
    L.push('*Ingredientes*');
    L.push(`Harina: ${nf(w.flour)} g`);
    L.push(`Agua: ${nf(w.water)} g${R.water ? ` (a unos ${nf(R.water.ideal)} °C)` : ''}`);
    L.push(`Sal: ${nf(w.salt, 1)} g`);
    if (p.oil) L.push(`Aceite de oliva: ${nf(w.oil, 1)} g`);
    if (p.sugar) L.push(`Azúcar: ${nf(w.sugar, 1)} g`);
    L.push(`${yeastName()}: ${nf(w.yeast, 2)} g (${R.yeastMeasure})`);
    if (R.strategy) {
      L.push('');
      L.push(`*Fermentación:* ${R.strategy === 'mixed' ? 'ambiente + nevera' : 'todo a ambiente'}, ${stratText()}`);
    }
    if (R.ok && R.steps.length) {
      L.push('');
      L.push('*Horario*');
      let last = '';
      R.steps.forEach(s => {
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
  function downloadIcs() {
    if (!R.ok) { toast('Primero ajusta las horas.'); return; }
    const now = icsDate(Date.now());
    const evs = R.steps.filter(s => s.alarm || s.key === 'eat').map((s, i) => [
      'BEGIN:VEVENT',
      `UID:pizzamaster-${state.start}-${s.key}-${i}@pizzamaster`,
      `DTSTAMP:${now}`,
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
  // Avisos en el navegador
  // ---------------------------------------------------------------------------
  const timers = {};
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
  function arm(key, a) {
    clearTimeout(timers[key]);
    const delay = a.time - Date.now();
    if (delay <= 0 || delay > 2 ** 31 - 1) return;
    timers[key] = setTimeout(() => {
      notify(`Pizza: ${a.title}`, a.alert || `Son las ${PM.fmtClock(a.time)}.`);
      const al = load(KEY_ALARMS, {}); delete al[key]; save(KEY_ALARMS, al);
      update();
    }, delay);
  }
  function syncAlarms() {
    const al = load(KEY_ALARMS, {});
    let changed = false;
    for (const key of Object.keys(al)) {
      const step = R.ok && R.steps.find(s => s.key === key);
      if (!step || step.time <= Date.now()) { clearTimeout(timers[key]); delete al[key]; changed = true; continue; }
      if (al[key].time !== step.time) { al[key] = { time: step.time, title: step.title, alert: step.alert || null }; changed = true; }
      arm(key, al[key]);
    }
    if (changed) { save(KEY_ALARMS, al); renderTimeline(); icons(); }
  }
  async function toggleAlarm(key) {
    const al = load(KEY_ALARMS, {});
    const step = R.steps.find(s => s.key === key);
    if (!step) return;
    if (al[key]) {
      delete al[key]; clearTimeout(timers[key]);
      toast('Aviso quitado.');
    } else {
      if ('Notification' in window && Notification.permission === 'default') {
        try { await Notification.requestPermission(); } catch (e) { /* ignorado */ }
      }
      al[key] = { time: step.time, title: step.title, alert: step.alert || null };
      toast(`Te aviso a las ${PM.fmtClock(step.time)} si la página sigue abierta.`);
    }
    save(KEY_ALARMS, al);
    renderTimeline(); syncAlarms(); icons();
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
        return `<li><span><b>${esc(r.name)}</b><small>${esc(st ? st.name : '')}, ${esc(fmt)}, ${r.data.hydration} %</small></span>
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
  // Pestañas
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

  // ---------------------------------------------------------------------------
  // Tema
  // ---------------------------------------------------------------------------
  function setThemeIcon() {
    const dark = document.documentElement.dataset.theme === 'dark';
    $('#themeBtn').innerHTML = `<i data-lucide="${dark ? 'sun' : 'moon'}"></i>`;
    icons();
  }

  // ---------------------------------------------------------------------------
  // Arranque
  // ---------------------------------------------------------------------------
  function init() {
    buildStyles();
    if (applyHash()) {
      persist();
      history.replaceState(null, '', location.pathname + location.search);
      setTimeout(() => toast('Receta compartida cargada. Ajusta tus horas.'), 300);
    }
    const form = $('#form');
    form.addEventListener('input', onInput);
    form.addEventListener('change', e => { if (e.target.type === 'radio' || e.target.type === 'checkbox') return; onInput(e); });
    form.addEventListener('click', onClick);

    $('#timeline').addEventListener('click', e => { const b = e.target.closest('[data-alarm]'); if (b) toggleAlarm(b.dataset.alarm); });
    $('#facts').addEventListener('click', e => {
      const b = e.target.closest('[data-goto]');
      if (b) { selectTab(b.dataset.goto, true); $('.guide').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
    });
    $('#copyBtn').addEventListener('click', () => copy(summaryText(), 'Resumen copiado.'));
    $('#linkBtn').addEventListener('click', async () => {
      const url = shareUrl();
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        try { await navigator.share({ title: 'Receta de pizza', url }); return; } catch (e) { /* cancelado */ }
      }
      copy(url, 'Enlace copiado. Quien lo abra verá esta receta con sus propias horas.');
    });
    $('#icsBtn').addEventListener('click', downloadIcs);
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
    // Refresca qué paso es el siguiente
    setInterval(() => { renderTimeline(); icons(); }, 60e3);

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('sw.js').catch(() => { /* sin modo offline */ });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
