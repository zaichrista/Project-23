const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

// Storage can be blocked (private browsing), so never let it break the page.
const store = {
  get(key) { try { return localStorage.getItem('p23.' + key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem('p23.' + key, value); return true; } catch { return false; } },
  json(key) { try { return JSON.parse(this.get(key)) || {}; } catch { return {}; } },
};
const write = (key, value) => {
  $('error').textContent = store.set(key, JSON.stringify(value)) ? '' : 'This browser is blocking storage, so this will not be saved.';
};

// Local calendar date, so the day turns over at your midnight
const dateKey = (d = new Date()) =>
  [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
const fromKey = (key) => new Date(key + 'T12:00');
const shiftKey = (key, n) => {
  const d = fromKey(key);
  d.setDate(d.getDate() + n);
  return dateKey(d);
};
const mondayOf = (key) => shiftKey(key, -((fromKey(key).getDay() + 6) % 7));

let today = dateKey();

/* ---------- What has been done ---------- */
// done: { date: { type: { ticks: { step: true }, km, complete } } }
const doneLog = () => store.json('done');
const dailyLog = () => store.json('log');
const earlierSessions = () => store.json('sessions').list || []; // logged before the app was simplified
const groupOf = (type) => SESSIONS[type].group;
const scheduled = (key) => DEFAULT_WEEK[fromKey(key).getDay()];

// Finished session types on each date
function finishedOn(key, done = doneLog()) {
  const types = Object.keys(done[key] || {}).filter((t) => done[key][t].complete);
  const earlier = earlierSessions().filter((r) => r.date === key && r.finished && SESSIONS[r.type]).map((r) => r.type);
  return [...new Set([...types, ...earlier])];
}

// A week's seven slots; a workout counts whichever day of the week it was done
function week(key) {
  const monday = mondayOf(key);
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => shiftKey(monday, i));
  const done = doneLog();
  const free = days.flatMap((d) => finishedOn(d, done).map(groupOf));
  return days.map((date) => {
    const type = scheduled(date);
    const at = free.indexOf(groupOf(type));
    if (at >= 0) free.splice(at, 1);
    return { date, type, done: at >= 0 };
  });
}

function kmRun() {
  const done = doneLog();
  const daily = dailyLog();
  const earlier = earlierSessions().filter((r) => r.km > 0);
  const counted = new Set([...Object.keys(done), ...earlier.map((r) => r.date)]);
  let km = 0;
  for (const day of Object.values(done)) for (const s of Object.values(day)) km += s.km || 0;
  for (const r of earlier) km += r.km;
  for (const [date, e] of Object.entries(daily)) if (e.workout && e.run && !counted.has(date)) km += e.run;
  return Math.round(km * 10) / 10;
}

/* ---------- Daily habits ---------- */
const CUP_ML = 250;
const CUPS = 8; // 8 x 250 ml = 2 L

const proteinGoal = () => {
  const kg = Number(store.json('stats').weight);
  return kg > 0 ? Math.round(kg * 1.2) : 0;
};

function isOn(habit, e) {
  if (habit === 'water') return (e.water || 0) >= CUPS * CUP_ML;
  if (habit === 'protein') {
    const goal = proteinGoal();
    return Boolean(e.proteinDone) || (goal > 0 && (e.protein || 0) >= goal);
  }
  return Boolean(e[habit]);
}

function mark(changes) {
  checkDay(); // a tap just after midnight belongs to the new day
  const log = dailyLog();
  log[today] = { ...log[today], ...changes, goal: proteinGoal() };
  write('log', log);
}

function renderHabits() {
  const e = dailyLog()[today] || {};
  const goal = proteinGoal();
  for (const row of document.querySelectorAll('[data-habit]')) {
    const habit = row.dataset.habit;
    const complete = isOn(habit, e);
    row.classList.toggle('done', complete);
    row.querySelector('[data-tick]')?.setAttribute('aria-pressed', complete);
    row.querySelector('.state').textContent =
      habit === 'water' ? `${(e.water || 0) / 1000} L` :
      habit === 'protein' ? `${e.protein || 0} g` :
      complete ? 'Done' : '';
  }
  $('proteinTarget').replaceChildren(...(goal ? [`At least ${goal} g`] : [el('a', { href: '#body', textContent: 'Add your weight' }), ' to set your target']));
  [...$('cups').children].forEach((cup, i) => cup.setAttribute('aria-pressed', (e.water || 0) >= (i + 1) * CUP_ML));
  for (const key of ['eaten', 'burned']) {
    if (document.activeElement !== $(key)) $(key).value = e[key] ?? '';
  }
}

for (let i = 1; i <= CUPS; i++) {
  const cup = el('button', { type: 'button', ariaLabel: `${i * CUP_ML} ml` });
  // tapping the last full cup empties it
  cup.addEventListener('click', () => { mark({ water: (dailyLog()[today]?.water === i * CUP_ML ? i - 1 : i) * CUP_ML }); render(); });
  $('cups').append(cup);
}
for (const button of document.querySelectorAll('[data-tick]')) {
  button.addEventListener('click', () => { mark({ [button.dataset.tick]: !dailyLog()[today]?.[button.dataset.tick] }); render(); });
}
for (const button of document.querySelectorAll('[data-protein]')) {
  button.addEventListener('click', () => {
    mark({ protein: Math.max(0, (dailyLog()[today]?.protein || 0) + Number(button.dataset.protein)), proteinDone: false });
    render();
  });
}
// calories are only recorded: no target and no running balance
for (const key of ['eaten', 'burned']) {
  $(key).addEventListener('change', () => {
    if (!$(key).validity.valid) return $(key).reportValidity();
    mark({ [key]: $(key).value === '' ? undefined : Number($(key).value) });
    render();
  });
}

function renderCalories() {
  const log = dailyLog();
  const cell = (n) => el('td', { textContent: n ?? '–' });
  $('calories').replaceChildren(
    el('tr', {}, ...['Day', 'Eaten', 'Burned'].map((t) => el('th', { scope: 'col', textContent: t }))),
    ...[0, 1, 2, 3, 4, 5, 6].map((back) => {
      const key = shiftKey(today, -back);
      return el('tr', {},
        el('th', { scope: 'row', textContent: fromKey(key).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) }),
        cell(log[key]?.eaten), cell(log[key]?.burned));
    }));
}

/* ---------- Measurements, with a dated snapshot of each change ---------- */
function renderStatsNote() {
  const last = Object.keys(store.json('statsHistory')).sort().pop();
  $('statsNote').textContent = last
    ? `Last updated ${fromKey(last).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}.`
    : 'Weight in kg, height in cm, everything else in inches. Saves as you go.';
}
for (const input of $('statsForm').querySelectorAll('input')) {
  input.value = store.json('stats')[input.name] ?? '';
  input.addEventListener('change', () => {
    if (!input.validity.valid) {
      $('statsNote').textContent = 'Use a number from 1 to 300, with two decimals at most. Not saved.';
      return;
    }
    const stats = store.json('stats');
    if (input.value) stats[input.name] = Number(input.value);
    else delete stats[input.name];
    const history = store.json('statsHistory');
    const reading = { ...history[dateKey()], [input.name]: stats[input.name] };
    if (!input.value) delete reading[input.name];
    if (Object.keys(reading).length) history[dateKey()] = reading;
    else delete history[dateKey()];
    if (store.set('stats', JSON.stringify(stats)) && store.set('statsHistory', JSON.stringify(history))) renderStatsNote();
    else $('statsNote').textContent = 'This browser is blocking storage, so this will not be saved.';
    render();
  });
}
$('statsForm').addEventListener('submit', (event) => event.preventDefault());

function tickRow(id, name, note, checked, onChange) {
  const box = el('input', { type: 'checkbox', id, checked });
  box.addEventListener('change', () => { checkDay(); onChange(box.checked); render(); $(id)?.focus(); });
  return el('li', {}, el('label', { className: 'tick' }, box,
    el('span', {}, el('b', { textContent: name }), el('small', { textContent: note }))));
}

/* ---------- Today ---------- */
// #today shows the scheduled session; #today/B does another one today
const chosenType = () => {
  const [page, type] = location.hash.slice(1).split('/');
  return page === 'today' && SESSIONS[type] ? type : scheduled(today);
};

function stepsFor(type) {
  const s = SESSIONS[type];
  if (s.kind === 'run') return [{ name: `Run ${s.km} km`, note: 'Easy, Zone 2. Walking is fine.', km: s.km }];
  if (s.kind === 'recovery') return [{ name: 'Rest well', note: 'Optional gentle walk or stretch' }];
  return [
    { name: `Jog ${s.km} km`, note: 'Easy warm-up', km: s.km },
    ...s.exercises.map((e) => ({ name: e.name, note: `${e.sets} × ${e.reps}${e.side ? ' each side' : ''}`, kg: e.kg })),
  ];
}

// One remembered weight per exercise, optional
function weightBox(name, kind) {
  const label = kind === 'assist' ? 'Assistance' : 'Weight';
  const input = el('input', { type: 'number', inputMode: 'decimal', min: 0, step: 'any', value: store.json('weights')[name] ?? '', ariaLabel: `${label} in kg for ${name}` });
  input.addEventListener('change', () => write('weights', { ...store.json('weights'), [name]: input.value }));
  return el('label', { className: 'kg' }, input, kind === 'assist' ? 'kg help' : 'kg');
}

function tickStep(type, index, on) {
  const done = doneLog();
  const day = done[today] || {};
  const session = day[type] || { ticks: {} };
  const steps = stepsFor(type);
  if (on) session.ticks[index] = true;
  else delete session.ticks[index];
  session.km = steps.reduce((km, step, i) => km + (session.ticks[i] && step.km || 0), 0);
  const wasComplete = session.complete;
  session.complete = steps.every((_, i) => session.ticks[i]);
  done[today] = { ...day, [type]: session };
  write('done', done);
  if (session.complete !== Boolean(wasComplete)) mark({ workout: finishedOn(today).length > 0 });
}

function renderToday() {
  const type = chosenType();
  const session = SESSIONS[type];
  const over = today > END;
  const ticks = doneLog()[today]?.[type]?.ticks || {};
  const finished = finishedOn(today).includes(type);

  $('todayDate').textContent = fromKey(today).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  $('title').textContent = over ? 'Programme done' : session.name;
  $('focus').replaceChildren(...(type !== scheduled(today) ? [el('a', { href: '#today', textContent: `Back to today's ${SESSIONS[scheduled(today)].name}` })]
    : session.kind === 'strength' ? ['Rest 1 to 2 minutes between sets. Stop if it hurts.'] : []));

  $('steps').replaceChildren(...stepsFor(type).map((step, i) => {
    const row = tickRow(`step${i}`, step.name, step.note, finished || Boolean(ticks[i]), (on) => tickStep(type, i, on));
    if (step.kg) row.append(weightBox(step.name, step.kg));
    return row;
  }));
  $('finished').textContent = finished ? (session.kind === 'recovery' ? 'Rest day done.' : 'Workout complete.') : '';
  $('how').hidden = session.kind !== 'strength';
  $('cues').replaceChildren(...(session.exercises || []).flatMap((e) => [el('dt', { textContent: e.name }), el('dd', { textContent: CUES[e.name] })]));

  renderHabits();

  const completed = finishedOn(today)[0];
  $('homeToday').textContent = over ? 'Programme done.' : `Today: ${SESSIONS[completed || scheduled(today)].name}${completed ? ', done' : ''}.`;
}

/* ---------- Week and progress ---------- */
function renderWeek() {
  $('weekList').replaceChildren(...week(today).map((slot) => {
    const s = SESSIONS[slot.type];
    const link = el('a', { href: slot.date === today ? '#today' : `#today/${slot.type}` },
      el('span', { textContent: fromKey(slot.date).toLocaleDateString(undefined, { weekday: 'short' }) }),
      el('span', { textContent: s.kind === 'run' ? `${s.name}, ${s.km} km` : s.name }),
      el('span', { textContent: slot.done ? '✓ Done' : slot.date === today ? 'Today' : '' }));
    if (slot.date === today) link.setAttribute('aria-current', 'date');
    return el('li', {}, link);
  }));
  $('phase').textContent = PHASES.find(([until]) => today <= until)?.[1] || '';
}

function renderProgress() {
  let sessions = 0;
  for (let key = START; key <= today && key <= END; key = shiftKey(key, 7)) sessions += week(key).filter((s) => s.done).length;
  const left = Math.max(0, Math.round((fromKey(END) - fromKey(today)) / DAY));
  $('totals').replaceChildren(...[
    ['Days to 28 March', left],
    ['This week', `${week(today).filter((s) => s.done).length}/7`],
    ['Sessions done', sessions],
    ['Km run', kmRun()],
  ].map(([label, value]) => el('div', {}, el('dt', { textContent: label }), el('dd', { textContent: value }))));

  const goals = store.json('goals');
  $('goals').replaceChildren(...GOALS.map(([key, name]) =>
    tickRow(key, name, goals[key] ? `Done ${fromKey(goals[key]).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : 'Tick when you do it', Boolean(goals[key]),
      (on) => write('goals', { ...store.json('goals'), [key]: on ? today : '' }))));
}

/* ---------- Countdown ---------- */
const DAY = 86400000;

function birthday23(dob) {
  const [y, m, d] = dob.split('-').map(Number);
  return new Date(Date.UTC(y + 23, m - 1, d)); // 29 Feb rolls to 1 Mar
}

function daysUntil(date) {
  const now = new Date();
  return Math.round((date - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / DAY);
}

function renderCountdown() {
  const dob = store.get('dob');
  const left = dob ? daysUntil(birthday23(dob)) : null;
  const text = dob ? String(Math.max(left, 0)) : '???';
  $('days').replaceChildren(...[...text].map((char, i) => {
    const flap = el('span', { className: 'flap', textContent: char });
    flap.style.setProperty('--i', i);
    return flap;
  }));
  $('daysLabel').textContent = !dob || left > 1 ? 'days until I turn 23' : left === 1 ? 'day until I turn 23' : 'days left. Happy 23rd.';
  // once set, the form stays out of the way
  $('dobForm').hidden = Boolean(dob);
}

$('dobForm').addEventListener('submit', (event) => {
  event.preventDefault();
  const dob = $('dob').value;
  const error =
    !dob ? 'Pick your date of birth first.' :
    daysUntil(birthday23(dob)) < 0 ? 'That date puts your 23rd birthday in the past. Check the year.' :
    new Date(dob) > new Date() ? 'That date is in the future. Check the year.' : '';
  $('dobError').textContent = error;
  if (error) return;
  store.set('dob', dob);
  renderCountdown();
});

/* ---------- Manifestation ---------- */
function renderShout() {
  $('shoutText').textContent = $('mind').value.trim() || "Write what you're manifesting";
}
$('mind').value = store.get('mind') || '';
$('mind').addEventListener('input', () => { store.set('mind', $('mind').value); renderShout(); });

// Once a day, the manifestation takes over the whole screen
function askToManifest() {
  const words = $('mind').value.trim();
  if (!words || dailyLog()[today]?.manifest || store.get('asked') === today || $('ask').open) return;
  store.set('asked', today);
  $('askText').textContent = words;
  $('ask').showModal();
}
$('said').addEventListener('click', () => { mark({ manifest: true }); $('ask').close(); render(); });
$('later').addEventListener('click', () => $('ask').close());

new ResizeObserver(([entry]) => {
  document.documentElement.style.setProperty('--shout', `${entry.target.offsetHeight}px`);
}).observe(document.querySelector('.shout'));

/* ---------- Pages ---------- */
function render() {
  renderToday();
  renderWeek();
  renderProgress();
  renderCalories();
}

function showPage() {
  const name = location.hash.slice(1).split('/')[0];
  const pages = [...document.querySelectorAll('[data-page]')];
  const page = pages.find((p) => p.dataset.page === name) || pages[0];
  for (const other of pages) other.hidden = other !== page;
  for (const link of document.querySelectorAll('[data-nav]')) link.setAttribute('aria-current', link.dataset.nav === page.dataset.page);
  render();
  scrollTo(0, 0);
}
addEventListener('hashchange', showPage);

/* A new day may start while the page is open or asleep on a phone */
function checkDay() {
  if (dateKey() === today) return;
  today = dateKey();
  renderCountdown();
  render();
}
function wake() {
  if (document.hidden) return;
  checkDay();
  askToManifest();
}
document.addEventListener('visibilitychange', wake);
setInterval(wake, 60000);

$('foundation').append(...FOUNDATION.map(([, name, amount]) => el('li', {}, el('b', { textContent: name }), `, ${amount}`)));
renderCountdown();
renderStatsNote();
renderShout();
showPage();
askToManifest();
