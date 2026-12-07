/* Tracker: reads the daily log and dated body readings. Uses helpers from app.js. */
const HABITS = [...$$('[data-habit]')].map((row) => ({
  key: row.dataset.habit,
  name: row.querySelector('h3').textContent,
}));
const METRICS = [...$('statsForm').querySelectorAll('input')]
  .filter((input) => input.name !== 'height')
  .map((input) => ({
    key: input.name,
    name: input.closest('label').firstChild.textContent.trim(),
    unit: input.nextElementSibling.textContent,
  }));

const fromKey = (key) => new Date(key + 'T12:00');
const addDays = (date, n) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n, 12);
const shortDate = (key) => fromKey(key).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const doneOn = (key) => HABITS.filter((h) => log[key] && isDone(h.key, log[key], key));
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

let monthShown = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let dayShown = today;
let metric = 'weight';

function renderTotals() {
  const keys = Object.keys(log);
  const full = (key) => doneOn(key).length === HABITS.length;

  // today does not break a streak until it is over
  let cursor = fromKey(today);
  if (!full(today)) cursor = addDays(cursor, -1);
  let streak = 0;
  while (full(dateKey(cursor))) { streak++; cursor = addDays(cursor, -1); }

  $('tStreak').textContent = streak;
  $('tFull').textContent = keys.filter(full).length;
  $('tShown').textContent = keys.filter((key) => doneOn(key).length > 0).length;
  $('tKm').textContent = keys.reduce((km, key) => km + (log[key].workout ? log[key].run || 1 : 0), 0);
}

function renderCalendar() {
  const year = monthShown.getFullYear();
  const month = monthShown.getMonth();
  $('monthName').textContent = monthShown.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  const cells = [];
  for (let i = (monthShown.getDay() + 6) % 7; i > 0; i--) cells.push(el('span'));
  const length = new Date(year, month + 1, 0).getDate();
  for (let day = 1; day <= length; day++) {
    const key = dateKey(new Date(year, month, day));
    const count = doneOn(key).length;
    const level = count === 0 ? 0 : count === HABITS.length ? 3 : count <= 3 ? 1 : 2;
    const cell = el('button', { type: 'button', className: `day l${level}`, disabled: key > today },
      el('span', { textContent: day }),
      el('small', { textContent: count || '' }));
    cell.setAttribute('aria-label', `${shortDate(key)}: ${count} of ${HABITS.length} done`);
    cell.setAttribute('aria-pressed', key === dayShown);
    if (key === today) cell.setAttribute('aria-current', 'date');
    cell.addEventListener('click', () => { dayShown = key; renderCalendar(); });
    cells.push(cell);
  }
  // rebuilding must not drop keyboard focus
  const focused = $('calendar').contains(document.activeElement)
    ? document.activeElement.getAttribute('aria-label')?.split(':')[0] : null;
  $('calendar').replaceChildren(...cells);
  if (focused) $('calendar').querySelector(`[aria-label^="${focused}:"]`)?.focus();
  $('nextMonth').disabled = dateKey(new Date(year, month + 1, 1)) > today;

  renderDay();
}

// Water and protein are amounts, so "done" fills them to the target and "not done" clears them
function toggle(habit, done) {
  const goal = log[dayShown]?.goal || proteinGoal();
  if (habit === 'water') return { water: done ? 0 : CUPS * CUP_ML };
  if (habit === 'protein') return { protein: done ? 0 : goal };
  return { [habit]: !done };
}

function renderDay() {
  const done = new Set(doneOn(dayShown).map((h) => h.key));
  const e = log[dayShown];
  const focused = $('dayList').parentElement.contains(document.activeElement)
    ? document.activeElement.dataset.edit : null;

  $('dayName').textContent = fromKey(dayShown).toLocaleDateString(undefined, longDate);
  $('dayCount').textContent = `${done.size} of ${HABITS.length} done. Tap to change.`;

  $('dayList').replaceChildren(...HABITS.map((h) => {
    const isOn = done.has(h.key);
    const noTarget = h.key === 'protein' && !(e?.goal || proteinGoal());
    const button = el('button', { type: 'button', className: isOn ? 'yes' : '', disabled: noTarget },
      el('span', { textContent: h.name }),
      el('b', { textContent: noTarget ? 'Add your weight first' : isOn ? 'Done' : 'Not done' }));
    button.setAttribute('aria-pressed', isOn);
    button.dataset.edit = h.key;
    button.addEventListener('click', () => save(toggle(h.key, isOn), dayShown));
    return el('li', {}, button);
  }));

  $('dayRun').hidden = !e?.workout;
  for (const button of $('dayRun').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', Number(button.dataset.km) === (e?.run || 1));
  }
  if (focused) $('dayList').parentElement.querySelector(`[data-edit="${focused}"]`)?.focus();
}

function renderWeek() {
  const days = [...Array(7)].map((_, i) => dateKey(addDays(fromKey(today), i - 6)));
  const head = el('tr', {}, el('td'),
    ...days.map((key) => el('th', { scope: 'col', textContent: fromKey(key).toLocaleDateString(undefined, { weekday: 'narrow' }) })),
    el('th', { scope: 'col', textContent: 'Total' }));
  const rows = HABITS.map((h) => {
    let total = 0;
    const cells = days.map((key) => {
      const done = Boolean(log[key] && isDone(h.key, log[key], key));
      total += done;
      const box = el('i', { className: done ? 'yes' : '' });
      box.setAttribute('role', 'img');
      box.setAttribute('aria-label', `${shortDate(key)}: ${done ? 'done' : 'not done'}`);
      return el('td', {}, box);
    });
    return el('tr', {}, el('th', { scope: 'row', textContent: h.name }), ...cells, el('td', { textContent: `${total}/7` }));
  });
  $('week').replaceChildren(head, ...rows);
}

const svg = (tag, attrs, text) => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  if (text !== undefined) node.textContent = text;
  return node;
};

function renderBody() {
  const { name, unit } = METRICS.find((m) => m.key === metric);
  const history = store.json('statsHistory');
  const points = Object.keys(history).sort()
    .filter((key) => history[key][metric] !== undefined)
    .map((key) => ({ key, value: history[key][metric] }));
  const round = (n) => Math.round(n * 100) / 100;

  for (const button of $('metrics').children) button.setAttribute('aria-pressed', button.dataset.metric === metric);
  $('chart').replaceChildren();
  $('readings').hidden = points.length === 0;

  if (!points.length) {
    $('now').textContent = '';
    $('change').replaceChildren(`No ${name.toLowerCase()} readings yet. `, el('a', { href: '#body', textContent: 'Add one' }), '.');
    return;
  }
  const first = points[0];
  const last = points[points.length - 1];
  const diff = round(last.value - first.value);
  $('now').textContent = `${last.value} ${unit}`;
  $('change').textContent = points.length === 1
    ? `First reading, ${shortDate(first.key)}. A line appears after a reading on another day.`
    : `${diff > 0 ? '+' : ''}${diff} ${unit} since ${shortDate(first.key)}`;

  $('readingRows').replaceChildren(...[...points].reverse().map((p) =>
    el('tr', {}, el('th', { scope: 'row', textContent: shortDate(p.key) }), el('td', { textContent: `${p.value} ${unit}` }))));

  if (points.length < 2) return;

  const width = $('chart').clientWidth;
  if (!width) return; // hidden page; drawn when it is shown
  const height = 220;
  const pad = { left: 44, right: 12, top: 12, bottom: 28 };
  const values = points.map((p) => p.value);
  const spread = Math.max(Math.max(...values) - Math.min(...values), 1);
  const low = Math.min(...values) - spread * 0.2;
  const high = Math.max(...values) + spread * 0.2;
  const start = fromKey(first.key);
  const span = fromKey(last.key) - start;
  const x = (key) => pad.left + ((fromKey(key) - start) / span) * (width - pad.left - pad.right);
  const y = (value) => pad.top + ((high - value) / (high - low)) * (height - pad.top - pad.bottom);

  const chart = svg('svg', { width, height, role: 'img', 'aria-label': `${name} from ${first.value} to ${last.value} ${unit}` });
  for (const tick of [low + spread * 0.2, (low + high) / 2, high - spread * 0.2]) {
    chart.append(
      svg('line', { class: 'grid', x1: pad.left, x2: width - pad.right, y1: y(tick), y2: y(tick) }),
      svg('text', { x: 0, y: y(tick) + 4 }, String(round(tick))));
  }
  chart.append(
    svg('text', { x: pad.left, y: height - 6 }, shortDate(first.key)),
    svg('text', { x: width - pad.right, y: height - 6, 'text-anchor': 'end' }, shortDate(last.key)),
    svg('polyline', { class: 'trend', points: points.map((p) => `${x(p.key)},${y(p.value)}`).join(' ') }));
  const dots = points.map((p) => svg('circle', { cx: x(p.key), cy: y(p.value), r: 5 }));
  chart.append(...dots);

  // Touch or hover anywhere to read the nearest point
  const point = (event) => {
    const at = event.clientX - chart.getBoundingClientRect().left;
    const distance = (p) => Math.abs(x(p.key) - at);
    const nearest = points.reduce((a, b) => (distance(b) < distance(a) ? b : a));
    dots.forEach((dot, i) => dot.setAttribute('r', points[i] === nearest ? 8 : 5));
    $('now').textContent = `${nearest.value} ${unit}`;
    $('change').textContent = `On ${shortDate(nearest.key)}`;
  };
  chart.addEventListener('pointermove', point);
  chart.addEventListener('pointerdown', point);
  chart.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') renderBody(); });
  $('chart').append(chart);
}

function renderTracker() {
  renderTotals();
  renderCalendar();
  renderWeek();
  renderBody();
}

for (const m of METRICS) {
  const button = el('button', { type: 'button', textContent: m.name });
  button.dataset.metric = m.key;
  button.addEventListener('click', () => { metric = m.key; renderBody(); });
  $('metrics').append(button);
}
const turnMonth = (step) => {
  monthShown = new Date(monthShown.getFullYear(), monthShown.getMonth() + step, 1);
  renderCalendar();
};
for (const button of $('dayRun').querySelectorAll('button')) {
  button.addEventListener('click', () => save({ run: Number(button.dataset.km) }, dayShown));
}
$('prevMonth').addEventListener('click', () => turnMonth(-1));
$('nextMonth').addEventListener('click', () => turnMonth(1));

let chartWidth = 0;
new ResizeObserver(([{ contentRect }]) => {
  if (contentRect.width !== chartWidth) { chartWidth = contentRect.width; renderBody(); }
}).observe($('chart'));

renderTracker();
