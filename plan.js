/* Workouts and diet: your own library, weekly split and loose menu. Uses app.js and tracker.js helpers. */
const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Monday first, as Date.getDay() numbers
const dayName = (n, style = 'long') => new Date(2026, 0, 4 + n).toLocaleDateString(undefined, { weekday: style });
const SLOTS = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];

const list = (key) => store.json(key).list || [];
function put(key, value) {
  const ok = store.set(key, JSON.stringify(value));
  $('planError').textContent = ok ? '' : BLOCKED;
  renderPlan();
  renderToday();
}
const options = (select, choices, value) => {
  select.replaceChildren(...choices.map(([v, label]) => el('option', { value: v, textContent: label })));
  select.value = value;
};
const action = (label, onClick) => {
  const button = el('button', { type: 'button', textContent: label });
  button.addEventListener('click', onClick);
  return button;
};

/* Weekly split */
function setDay(n, changes) {
  const split = store.json('split');
  split[n] = { run: 1, ...split[n], ...changes };
  put('split', split);
}

function renderSplit() {
  const split = store.json('split');
  const workouts = list('workouts');
  const planned = WEEK.map((n) => split[n]?.run || 1);

  $('weekPlan').replaceChildren(...WEEK.map((n) => {
    const workout = el('select', { id: `w${n}` });
    options(workout, [['', 'Not set'], ...workouts.map((w) => [w.id, w.name])], workouts.some((w) => w.id === split[n]?.workout) ? split[n].workout : '');
    workout.addEventListener('change', () => setDay(n, { workout: workout.value }));
    const run = el('select', { id: `r${n}` });
    options(run, [[1, '1 km'], [3, '3 km'], [5, '5 km']], split[n]?.run || 1);
    run.addEventListener('change', () => setDay(n, { run: Number(run.value) }));
    workout.setAttribute('aria-label', `${dayName(n)} workout`);
    run.setAttribute('aria-label', `${dayName(n)} run`);
    return el('li', { className: n === new Date().getDay() ? 'now' : '' }, el('b', { textContent: dayName(n, 'short') }), workout, run);
  }));

  const count = (km) => planned.filter((r) => r === km).length;
  $('planSummary').textContent = `Planned: 3 km on ${count(3)} of 2 days, 5 km on ${count(5)} of 1 day.`;
}

/* Saved workouts and meals share the same add, edit and delete behaviour */
function library(form, key, read, submitLabel) {
  const button = form.querySelector('[type="submit"]');
  const cancel = form.querySelector('[data-cancel]');
  let editing = null;
  const stop = () => {
    editing = null;
    form.reset();
    button.textContent = submitLabel;
    cancel.hidden = true;
  };
  cancel.addEventListener('click', stop);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const item = { ...read(form.elements), id: editing || String(Date.now()) };
    if (!item.name) return form.elements.title.focus();
    const items = list(key);
    const at = items.findIndex((i) => i.id === item.id);
    if (at < 0) items.push(item);
    else items[at] = item;
    stop();
    put(key, { list: items });
  });
  return {
    edit(item) {
      editing = item.id;
      for (const field of form.elements) {
        if (field.name) field.value = field.name === 'title' ? item.name : item[field.name];
      }
      button.textContent = 'Save changes';
      cancel.hidden = false;
      form.scrollIntoView({ block: 'center' });
      form.elements.title.focus();
    },
    remove(item) {
      if (!confirm(`Delete "${item.name}"?`)) return;
      if (editing === item.id) stop();
      put(key, { list: list(key).filter((i) => i.id !== item.id) });
    },
  };
}

const workoutBook = library($('workoutForm'), 'workouts', (f) => ({
  name: f.title.value.trim(),
  mins: Number(f.mins.value),
  exercises: f.exercises.value.trim(),
}), 'Add workout');

const mealBook = library($('mealForm'), 'meals', (f) => ({
  name: f.title.value.trim(),
  slot: f.slot.value,
  protein: Number(f.protein.value),
  notes: f.notes.value.trim(),
}), 'Add meal');

function renderWorkouts() {
  const items = list('workouts');
  $('workoutList').replaceChildren(...(items.length ? items.map((w) =>
    el('article', {},
      el('header', {}, el('h3', { textContent: w.name }), el('b', { textContent: `${w.mins} min` })),
      el('ul', {}, ...w.exercises.split('\n').filter(Boolean).map((line) => el('li', { textContent: line }))),
      el('footer', {}, action('Edit', () => workoutBook.edit(w)), action('Delete', () => workoutBook.remove(w)))))
    : [el('p', { className: 'empty', textContent: 'No workouts yet. Add your first one below, then give it a day under Week.' })]));
}

/* Every day from today to the 23rd birthday, following the weekly split */
function renderUntil() {
  const dob = store.get('dob');
  const box = $('until');
  if (!dob) {
    box.replaceChildren(el('p', { className: 'empty' }, el('a', { href: '#home', textContent: 'Add your date of birth' }), ' to see your plan up to your birthday.'));
    return;
  }
  const end = birthday23(dob).toISOString().slice(0, 10);
  const open = new Set([...box.querySelectorAll('details[open]')].map((d) => d.dataset.month));
  const months = new Map();
  let km = 0;
  let days = 0;
  for (let day = fromKey(today); dateKey(day) < end; day = addDays(day, 1)) {
    const plan = planFor(dateKey(day));
    const month = day.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    if (!months.has(month)) months.set(month, []);
    months.get(month).push(el('li', {},
      el('b', { textContent: day.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' }) }),
      el('span', { textContent: plan.name || 'Workout not set' }),
      el('i', { textContent: `${plan.run} km` })));
    km += plan.run;
    days++;
  }
  box.replaceChildren(
    el('p', { className: 'sum', textContent: `${days} training days and ${km} km of running left.` }),
    ...[...months].map(([month, rows], i) => {
      const details = el('details', { open: open.size ? open.has(month) : i === 0 },
        el('summary', { textContent: month }), el('ul', {}, ...rows));
      details.dataset.month = month;
      return details;
    }));
}

/* Meals */
function renderMeals() {
  const items = list('meals');
  $('mealList').replaceChildren(...(items.length ? SLOTS.flatMap((slot) => {
    const meals = items.filter((m) => m.slot === slot);
    if (!meals.length) return [];
    return [el('h3', { className: 'group', textContent: slot }), ...meals.map((m) =>
      el('article', {},
        el('header', {}, el('h3', { textContent: m.name }), el('b', { textContent: `${m.protein} g protein` })),
        el('p', { textContent: m.notes }),
        el('footer', {},
          action('Ate it today', () => {
            save({ protein: (entry().protein || 0) + m.protein });
            $('mealNote').textContent = `Added ${m.protein} g. Today's protein is ${entry().protein} g.`;
          }),
          action('Edit', () => mealBook.edit(m)),
          action('Delete', () => mealBook.remove(m)))))];
  }) : [el('p', { className: 'empty', textContent: 'No meals yet. Add the ones you actually like to eat.' })]));
}

function renderMenu() {
  const menu = store.json('menu');
  const meals = list('meals');
  let total = 0;
  $('menu').replaceChildren(...SLOTS.map((slot) => {
    const choices = meals.filter((m) => m.slot === slot);
    const chosen = choices.find((m) => m.id === menu[slot]);
    total += chosen?.protein || 0;
    const select = el('select', { id: `menu${slot}` });
    options(select, [['', 'Not set'], ...choices.map((m) => [m.id, `${m.name} (${m.protein} g)`])], chosen?.id || '');
    select.addEventListener('change', () => put('menu', { ...store.json('menu'), [slot]: select.value }));
    return el('li', {}, el('label', { htmlFor: select.id, textContent: slot }), select);
  }));
  const goal = proteinGoal();
  $('menuTotal').textContent = !goal ? `${total} g protein. Add your weight under Body to see your target.`
    : total >= goal ? `${total} g protein. That covers your ${goal} g target.`
    : `${total} g protein, ${goal - total} g short of your ${goal} g target.`;
}

for (const field of $('rulesForm').querySelectorAll('textarea')) {
  field.value = store.get(field.name) || '';
  field.addEventListener('input', () => {
    $('planError').textContent = store.set(field.name, field.value) ? '' : BLOCKED;
  });
}
$('rulesForm').addEventListener('submit', (event) => event.preventDefault());

function renderPlan() {
  // keep keyboard focus on a dropdown that is about to be rebuilt
  const focused = document.activeElement?.tagName === 'SELECT' ? document.activeElement.id : '';
  renderSplit();
  renderWorkouts();
  renderUntil();
  renderMeals();
  renderMenu();
  if (focused) $(focused)?.focus();
}
renderPlan();
