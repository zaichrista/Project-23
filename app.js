const $ = (id) => document.getElementById(id);
const $$ = (selector) => document.querySelectorAll(selector);

// Storage can be blocked (private browsing), so never let it break the page.
const store = {
  get(key) { try { return localStorage.getItem('p23.' + key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem('p23.' + key, value); return true; } catch { return false; } },
  json(key) { try { return JSON.parse(this.get(key)) || {}; } catch { return {}; } },
};
const BLOCKED = 'This browser is blocking storage, so this will not be saved.';

// Local calendar date, so the day turns over at your midnight
const dateKey = (d = new Date()) =>
  [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

const longDate = { weekday: 'long', day: 'numeric', month: 'long' };

/* Countdown */
const DAY = 86400000;

function birthday23(dob) {
  const [y, m, d] = dob.split('-').map(Number);
  return new Date(Date.UTC(y + 23, m - 1, d)); // 29 Feb rolls to 1 Mar
}

function daysUntil(date) {
  const now = new Date();
  return Math.round((date - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / DAY);
}

function showDays(text) {
  $('days').replaceChildren(...[...text].map((char, i) => {
    const flap = document.createElement('span');
    flap.className = 'flap';
    flap.style.setProperty('--i', i);
    flap.textContent = char;
    return flap;
  }));
}

let target = null;

function renderCountdown() {
  if (!target) {
    showDays('???');
    $('daysLabel').textContent = 'days until I turn 23';
    return;
  }
  const left = daysUntil(target);
  showDays(String(Math.max(left, 0)));
  $('daysLabel').textContent =
    left > 1 ? 'days until I turn 23' :
    left === 1 ? 'day until I turn 23' : 'days left. Happy 23rd.';
  $('dobForm').querySelector('button').textContent = 'Update date';
  $('bdayShort').textContent = target.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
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
  target = birthday23(dob);
  store.set('dob', dob);
  renderCountdown();
});

/* What the weekly split says for a date */
function planFor(key) {
  const day = store.json('split')[new Date(key + 'T12:00').getDay()] || {};
  const workout = (store.json('workouts').list || []).find((w) => w.id === day.workout);
  return { run: day.run || 1, name: workout?.name || '' };
}

/* Daily checklist */
const CUP_ML = 250;
const CUPS = 8; // 8 x 250 ml = 2 L
const PROTEIN_PER_KG = 1.2;

const log = store.json('log'); // { 'YYYY-MM-DD': { workout, run, water, protein, ... } }
let today = dateKey();

const entry = () => log[today] || {};
const proteinGoal = () => {
  const kg = Number(store.json('stats').weight);
  return kg > 0 ? Math.round(kg * PROTEIN_PER_KG) : 0;
};

function save(changes, day) {
  checkDay(); // a tap just after midnight belongs to the new day
  const key = day || today;
  // past days keep the protein target they had
  const goal = (key !== today && log[key]?.goal) || proteinGoal();
  const next = { ...log[key], ...changes, goal };
  if (next.workout && !next.run) next.run = planFor(key).run;
  log[key] = next;
  $('logError').textContent = store.set('log', JSON.stringify(log)) ? '' : BLOCKED;
  renderToday();
}

function isDone(habit, e, key = today) {
  if (habit === 'water') return (e.water || 0) >= CUPS * CUP_ML;
  if (habit === 'protein') {
    const goal = (key !== today && e.goal) || proteinGoal();
    return goal > 0 && (e.protein || 0) >= goal;
  }
  return Boolean(e[habit]);
}

// Runs counted from finished workouts since Monday
function weekRuns() {
  const now = new Date();
  const counts = { 3: 0, 5: 0 };
  for (let back = (now.getDay() + 6) % 7; back >= 0; back--) {
    const e = log[dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - back))];
    if (e?.workout && e.run in counts) counts[e.run]++;
  }
  return counts;
}

function renderToday() {
  const e = entry();
  const goal = proteinGoal();
  const rows = [...$$('[data-habit]')];
  let done = 0;

  for (const row of rows) {
    const habit = row.dataset.habit;
    const complete = isDone(habit, e);
    done += complete;
    row.classList.toggle('done', complete);
    row.querySelector('[data-tick]')?.setAttribute('aria-pressed', complete);
    row.querySelector('.state').textContent =
      habit === 'water' ? `${(e.water || 0) / 1000} L` :
      habit === 'protein' ? `${e.protein || 0} g` :
      complete ? 'Done' : '';
  }

  $('score').textContent = `${done}/${rows.length}`;
  $('todayDate').textContent = new Date().toLocaleDateString(undefined, longDate);
  $('proteinTarget').innerHTML = goal
    ? `At least ${goal} g. <a href="#diet">My meals</a>`
    : '<a href="#body">Add your weight</a> to set your target';
  for (const radio of $$('input[name="run"]')) radio.checked = Number(radio.value) === (e.run || planFor(today).run);
  const runs = weekRuns();
  $('weekRuns').textContent = `This week: 3 km ${runs[3]}/2, 5 km ${runs[5]}/1`;
  [...$('cups').children].forEach((cup, i) => cup.setAttribute('aria-pressed', (e.water || 0) >= (i + 1) * CUP_ML));
  const plan = planFor(today);
  $('workoutPlan').textContent = `${plan.name ? plan.name + '. ' : ''}At least 30 minutes, with a run`;
  $('homeToday').textContent = `Today: ${plan.name || 'workout'}, ${plan.run} km run. ${done} of ${rows.length} done.`;
  window.renderTracker?.();
}

for (let i = 1; i <= CUPS; i++) {
  const cup = document.createElement('button');
  cup.type = 'button';
  cup.setAttribute('aria-label', `${i * CUP_ML} ml`);
  // tapping the last full cup empties it
  cup.addEventListener('click', () => save({ water: (entry().water === i * CUP_ML ? i - 1 : i) * CUP_ML }));
  $('cups').append(cup);
}
for (const button of $$('[data-tick]')) {
  button.addEventListener('click', () => save({ [button.dataset.tick]: !entry()[button.dataset.tick] }));
}
for (const button of $$('[data-protein]')) {
  button.addEventListener('click', () => save({ protein: Math.max(0, (entry().protein || 0) + Number(button.dataset.protein)) }));
}
for (const radio of $$('input[name="run"]')) {
  radio.addEventListener('change', () => save({ run: Number(radio.value) }));
}

/* Goals: body sentence and mind manifestation */
function renderShout() {
  $('shoutText').textContent = $('mindGoal').value.trim() || "Write what you're manifesting";
}
for (const field of $('goalForm').querySelectorAll('input, textarea')) {
  field.value = store.get(field.name) || '';
  field.addEventListener('input', () => {
    $('saved').textContent = store.set(field.name, field.value) ? 'Saved on this device.' : BLOCKED;
    renderShout();
  });
}
$('goalForm').addEventListener('submit', (event) => event.preventDefault());

// Once a day, the manifestation takes over the whole screen
function askToManifest() {
  const words = $('mindGoal').value.trim();
  if (!words || entry().manifest || store.get('asked') === today || $('daily').open) return;
  store.set('asked', today);
  $('dailyText').textContent = words;
  $('daily').showModal();
}
$('said').addEventListener('click', () => { save({ manifest: true }); $('daily').close(); });
$('later').addEventListener('click', () => $('daily').close());

// Keep anchors and the first screen clear of the pinned banner, however tall it gets
new ResizeObserver(() => {
  document.documentElement.style.setProperty('--shout', `${$('shout').offsetHeight}px`);
}).observe($('shout'));

/* Body stats, with a dated snapshot kept for the tracker */
function renderStatsNote() {
  const last = Object.keys(store.json('statsHistory')).sort().pop();
  $('statsNote').textContent = last
    ? `Last updated ${new Date(last + 'T12:00').toLocaleDateString(undefined, longDate)}.`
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
    else $('statsNote').textContent = BLOCKED;
    if (log[today]) save({}); // refresh today's protein target
    else renderToday();
  });
}
$('statsForm').addEventListener('submit', (event) => event.preventDefault());

/* Pages: one screen at a time, addressed as #page or #page/section */
const pages = [...$$('[data-page]')];

function light(key) {
  for (const link of $$('[data-nav]')) link.setAttribute('aria-current', link.dataset.nav === key);
}

function showPage() {
  const [name, sub] = location.hash.slice(1).split('/');
  const page = pages.find((p) => p.dataset.page === name) || pages[0];
  for (const other of pages) other.hidden = other !== page;

  const subs = [...page.querySelectorAll('[data-sub]')];
  const active = subs.find((s) => s.dataset.sub === sub) || subs[0];
  for (const panel of subs) panel.hidden = panel !== active;
  for (const tab of page.querySelectorAll('[data-tab]')) tab.setAttribute('aria-current', tab.dataset.tab === active.dataset.sub);

  light(page.dataset.page);
  window.renderPlan?.();
  scrollTo(0, 0);
}
addEventListener('hashchange', showPage);

/* A new day may start while the page is open or asleep on a phone */
function checkDay() {
  if (dateKey() === today) return;
  today = dateKey();
  renderCountdown();
  renderToday();
}
function wake() {
  if (document.hidden) return;
  checkDay();
  askToManifest();
}
document.addEventListener('visibilitychange', wake);
setInterval(wake, 60000);

const savedDob = store.get('dob');
if (savedDob) {
  $('dob').value = savedDob;
  target = birthday23(savedDob);
}
renderCountdown();
renderStatsNote();
renderShout();
renderToday();
showPage();
askToManifest();
