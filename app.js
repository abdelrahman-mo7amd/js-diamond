// Diamond Appraisal Co., frontend
// Talks to the JS API at /api/*. No build step, no framework.

const FALLBACK_OPTIONS = {
  cut: ['Fair', 'Good', 'Very Good', 'Premium', 'Ideal'],
  color: ['J', 'I', 'H', 'G', 'F', 'E', 'D'],
  clarity: ['I1', 'SI2', 'SI1', 'VS2', 'VS1', 'VVS2', 'VVS1', 'IF'],
};

const DEFAULTS = { cut: 'Ideal', color: 'E', clarity: 'VVS1' };

const state = { cut: DEFAULTS.cut, color: DEFAULTS.color, clarity: DEFAULTS.clarity };

const $ = (id) => document.getElementById(id);

function money(n) {
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
}

function renderPills(containerId, field, options) {
  const el = $(containerId);
  el.innerHTML = '';
  options.forEach((opt) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pill' + (opt === state[field] ? ' active' : '');
    btn.textContent = opt;
    btn.setAttribute('aria-pressed', opt === state[field] ? 'true' : 'false');
    btn.addEventListener('click', () => {
      state[field] = opt;
      [...el.children].forEach((c) => {
        const isActive = c.textContent === opt;
        c.classList.toggle('active', isActive);
        c.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      });
    });
    el.appendChild(btn);
  });
}

async function loadOptions() {
  try {
    const res = await fetch('/api/options');
    if (!res.ok) throw new Error('bad response');
    const opts = await res.json();
    renderPills('pills-cut', 'cut', opts.cut);
    renderPills('pills-color', 'color', opts.color);
    renderPills('pills-clarity', 'clarity', opts.clarity);
    renderReportNo();
  } catch (e) {
    renderPills('pills-cut', 'cut', FALLBACK_OPTIONS.cut);
    renderPills('pills-color', 'color', FALLBACK_OPTIONS.color);
    renderPills('pills-clarity', 'clarity', FALLBACK_OPTIONS.clarity);
    renderReportNo();
  }
}

function reportLine() {
  const num = Math.floor(100000 + Math.random() * 899999);
  const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  return `Report No. ${num} · Issued ${date}`;
}

function renderReportNo() {
  const el = $('report-no');
  el.classList.add('live');
  el.innerHTML = `<span class="dot"></span> ${reportLine()}`;
}

function initCaratSlider() {
  const slider = $('sl-carat');
  const readout = $('sl-val');
  const update = () => { readout.textContent = `${Number(slider.value).toFixed(2)} ct`; };
  slider.addEventListener('input', update);
  update();
}

function gradeFraction(list, value) {
  const idx = list.indexOf(value);
  if (idx === -1) return 0;
  return idx / (list.length - 1);
}

function showError(msg) {
  const err = $('err');
  err.textContent = msg;
  err.hidden = false;
}

function clearError() {
  const err = $('err');
  err.hidden = true;
  err.textContent = '';
}

async function appraise() {
  clearError();

  const payload = {
    carat: $('sl-carat').value,
    cut: state.cut,
    color: state.color,
    clarity: state.clarity,
    depth: $('depth').value,
    table: $('table').value,
    x: $('x').value,
    y: $('y').value,
    z: $('z').value,
  };

  const btn = $('btn');
  const spin = $('spin');
  const btnTxt = $('btn-txt');
  btn.disabled = true;
  spin.hidden = false;
  btnTxt.textContent = 'Appraising…';

  try {
    const res = await fetch('/api/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();

    if (!res.ok) {
      showError(data.error || 'Could not appraise this stone.');
      return;
    }

    renderResult(data, payload);
  } catch (e) {
    showError('Could not reach the appraisal model. Check your connection and try again.');
  } finally {
    btn.disabled = false;
    spin.hidden = true;
    btnTxt.textContent = 'Appraise this stone';
  }
}

function renderResult(data, payload) {
  $('ph').hidden = true;

  const res = $('res');
  res.hidden = false;
  // restart the stamp animation on every new appraisal
  const stamp = $('stamp');
  stamp.style.animation = 'none';
  // eslint-disable-next-line no-unused-expressions
  stamp.offsetHeight;
  stamp.style.animation = '';

  $('pv').textContent = money(data['Predicted Price']);
  $('p-lo').textContent = money(data['Price (low)']);
  $('p-hi').textContent = money(data['Price (high)']);

  $('s-r2').textContent = data['R2 Score'].toFixed(3);
  $('s-mae').textContent = `± ${money(data.MAE)}`;
  $('s-ct').textContent = `${Number(payload.carat).toFixed(2)} ct`;

  const x = Number(payload.x), y = Number(payload.y), z = Number(payload.z);
  const volume = x * y * z;
  $('s-vol').textContent = `${volume.toFixed(1)} mm³`;

  $('foot-model').textContent = data.Model || 'LightGBM';

  const cutPct = gradeFraction(FALLBACK_OPTIONS.cut, state.cut) * 100;
  const colorPct = gradeFraction(FALLBACK_OPTIONS.color, state.color) * 100;
  const clarityPct = gradeFraction(FALLBACK_OPTIONS.clarity, state.clarity) * 100;

  $('b-cut').style.width = `${cutPct}%`;
  $('v-cut').textContent = state.cut;
  $('b-col').style.width = `${colorPct}%`;
  $('v-col').textContent = state.color;
  $('b-cla').style.width = `${clarityPct}%`;
  $('v-cla').textContent = state.clarity;
}

initCaratSlider();
loadOptions();
$('btn').addEventListener('click', appraise);
