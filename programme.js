/* The training programme */
const START = '2026-12-07';
const END = '2027-03-28';

/* ---------- Prescription ---------- */
// [name, category, sets, reps, extras]
const ex = (name, cat, sets, reps = 10, extra = {}) => ({ name, cat, sets, reps, ...extra });
const SQUAT = ex('Squat with resistance band abduction', 'Squat', 3, 10, { kg: true });

const SESSIONS = {
  A: {
    name: 'Full Body A', kind: 'strength', group: 'A', km: 1,
    focus: 'Glutes, posture, back, shoulders and abdominal strength.',
    exercises: [
      SQUAT,
      ex('Back extensions', 'Bend', 3, 10, { kg: true }),
      ex('Shoulder press', 'Push', 2, 10, { kg: true }),
      ex('Pilates hinges', 'Push', 2),
      ex('Bent-over rows', 'Pull', 3, 10, { kg: true }),
      ex('Reverse lunge with resistance band', 'Lunge', 3, 10, { side: true, kg: true }),
      ex('Leg raises', 'Core', 2),
      ex('Crunches', 'Core', 2),
    ],
  },
  B: {
    name: 'Full Body B', kind: 'strength', group: 'B', km: 1,
    focus: 'Deep core, posterior chain, push-up and pull-up progression.',
    exercises: [
      SQUAT,
      ex('Dumbbell Romanian deadlifts', 'Bend', 3, 10, { kg: true }),
      ex('Serve the plates', 'Push', 2, 10, { kg: true }),
      ex('Push-ups', 'Push', 2, 10, {}),
      ex('Assisted pull-ups', 'Pull', 3, 10, { kg: 'assist' }),
      ex('Step-ups', 'Lunge', 3, 10, { side: true, kg: true }),
      ex('Dead bugs', 'Core', 2, 10, { side: true }),
      ex('Reverse mountain climbers', 'Core', 2, 10, { side: true }),
    ],
  },
  C: {
    name: 'Full Body C', kind: 'strength', group: 'C', km: 1,
    focus: 'Glute development, upper-body strength and core stability.',
    exercises: [
      SQUAT,
      ex('Hip thrusts', 'Bend', 3, 10, { kg: true }),
      ex('Shoulder press', 'Push', 2, 10, { kg: true }),
      ex('Bicep curls', 'Push accessory', 2, 10, { kg: true }),
      ex('Face pulls', 'Pull', 3, 10, { kg: true }),
      ex('Banded clamshells', 'Glute isolation', 3, 10, { side: true, kg: true }),
      ex('Plank shoulder touches', 'Core', 2, 10, { side: true }),
      ex('Side plank stretch', 'Core', 2, 10, { side: true }),
    ],
  },
  short1: { name: 'Short Run', kind: 'run', group: 'short', km: 3, focus: 'Easy to moderate, mostly Zone 2. Aerobic fitness and running technique. Walking breaks are fine.' },
  short2: { name: 'Short Run', kind: 'run', group: 'short', km: 3, focus: 'Easy to moderate, mostly Zone 2. Cardiovascular endurance. Walking breaks are fine.' },
  long: { name: 'Endurance Run', kind: 'run', group: 'long', km: 5, focus: 'Easy and conversational, mostly Zone 2. Building towards 10 km continuously. Walking breaks are fine.' },
  recovery: { name: 'Recovery Day', kind: 'recovery', group: 'recovery', km: 0, focus: 'No compulsory running or intensive training. Prioritise sleep, food and recovery.' },
};
// Date.getDay() numbers
const DEFAULT_WEEK = { 1: 'A', 2: 'short1', 3: 'B', 4: 'short2', 5: 'C', 6: 'long', 0: 'recovery' };

const FOUNDATION = [
  ['breathing', '360-degree diaphragmatic breathing', '60 seconds'],
  ['pelvic', 'Gentle pelvic floor contractions and full relaxation', '5 reps, letting go fully after each'],
  ['catcow', 'Cat-cows', '10 reps'],
  ['birddog', 'Bird dogs', '10 per side'],
  ['wallangel', 'Wall angels', '10 reps'],
  ['hipflexor', 'Hip flexor stretch', '30 seconds per side'],
];

const CUES = {
  'Squat with resistance band abduction': 'Band above the knees. Sit back and down, push the knees out against the band, keep the whole foot planted.',
  'Back extensions': 'Move from the hips with a long spine. Squeeze the glutes to come up and stop in a straight line.',
  'Shoulder press': 'Ribs down, glutes tight. Press overhead without arching the lower back.',
  'Pilates hinges': 'Keep one straight line from knees or hips to head. Move slowly and keep the ribs down.',
  'Bent-over rows': 'Hinge at the hips, flat back. Pull elbows towards the hips, then lower with control.',
  'Reverse lunge with resistance band': 'Step back softly, front foot flat. Drive up through the front heel.',
  'Leg raises': 'Press the lower back into the floor. Lower only as far as it stays there.',
  'Crunches': 'Exhale and curl the ribs towards the hips. Do not pull on the neck.',
  'Dumbbell Romanian deadlifts': 'Soft knees, push the hips back, weights close to the legs. Stop when the back would round.',
  'Serve the plates': 'Palms up, plates held like trays. Reach forward and return with shoulders down and ribs in.',
  'Push-ups': 'Hands under shoulders, body in one line. Hands on a bench or wall until floor reps are clean.',
  'Assisted pull-ups': 'Start by drawing the shoulders down, then pull the elbows to your sides. Lower slowly.',
  'Step-ups': 'Whole foot on the step. Push through it and avoid jumping off the back leg.',
  'Dead bugs': 'Lower back stays down. Reach opposite arm and leg while breathing out.',
  'Reverse mountain climbers': 'Move slowly with control and keep the pelvis still.',
  'Hip thrusts': 'Upper back on the bench, chin tucked. Drive through the heels and squeeze at the top.',
  'Bicep curls': 'Elbows stay by your sides. No swinging.',
  'Face pulls': 'Pull towards your forehead with elbows high, rotating the hands back.',
  'Banded clamshells': 'Hips stacked, feet together. Open the top knee without rolling back.',
  'Plank shoulder touches': 'Feet wide. Tap the opposite shoulder without letting the hips rock.',
  'Side plank stretch': 'Elbow under shoulder, lift the hips and lengthen the top side.',
};

const PHASES = [
  ['2026-12-31', 'December, foundation: learn the technique and show up.'],
  ['2027-01-31', 'January, strength: a little heavier, a little less assistance.'],
  ['2027-02-28', 'February, performance: lift more and run further.'],
  [END, 'March, assessment: test your 10 km, push-ups and pull-up.'],
];

const GOALS = [['run10', 'Run 10 km without stopping'], ['pushups', '10 push-ups in a row'], ['pullup', '1 unassisted pull-up']];
