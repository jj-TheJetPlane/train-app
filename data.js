// Default program, mobility sessions, and schedule. Loads are for the 9-week cycle starting Nov 30, 2026.
const PROGRAM_VERSION = 2;
const DEFAULT_PROGRAM = [
  { id: 'd1-2', day: 1, slot: '1', name: 'Back squat', sets: 4, reps: '5', rest: '2 min', unit: 'lb', start: 225, add: 5, every: 1, round: 5, cue: 'Brace first, full depth. Stop 1-2 reps short of failure.' },
  { id: 'd1-3A', day: 1, slot: '2A', name: 'Barbell bench press', sets: 3, reps: '6', rest: '45-60 s', unit: 'lb', start: 165, add: 5, every: 2, round: 5, cue: 'Superset with 2B. Feet planted, shoulder blades pinched.' },
  { id: 'd1-dbrow', day: 1, slot: '2B', name: 'Dumbbell row (per DB)', sets: 3, reps: '8/side', rest: '90 s after pair', unit: 'lb', start: 55, add: 5, every: 2, round: 5, cue: 'Flat back, pull toward the hip.' },

  { id: 'd2-2', day: 2, slot: '1', name: 'Trap bar deadlift', sets: 4, reps: '4', rest: '2 min', unit: 'lb', start: 315, add: 5, every: 1, round: 5, cue: 'Push the floor away. Reset each rep.' },
  { id: 'd2-3A', day: 2, slot: '2A', name: 'Overhead DB press (per DB)', sets: 3, reps: '8', rest: '45-60 s', unit: 'lb', start: 40, add: 5, every: 4, round: 5, cue: 'Superset with 2B. Ribs down, glutes tight.' },
  { id: 'd2-3B', day: 2, slot: '2B', name: 'Wide-grip pull-up', sets: 3, reps: '8', rest: '90 s after pair', unit: 'lb', start: 0, add: 0, every: 2, round: 2.5, repStart: 8, repAdd: 1, cue: 'Chest to bar. Bodyweight, add reps as the cycle goes.' },

  { id: 'd3-2A', day: 3, slot: '1A', name: 'Bulgarian split squat (per DB)', sets: 3, reps: '8/leg', rest: '45 s', unit: 'lb', start: 40, add: 5, every: 2, round: 5, cue: 'Superset with 1B. Torso slightly forward, front heel down.' },
  { id: 'd3-2B', day: 3, slot: '1B', name: 'Incline DB press (per DB)', sets: 3, reps: '8-10', rest: '60-75 s after pair', unit: 'lb', start: 65, add: 5, every: 2, round: 5, cue: 'Control the lowering phase.' },
  { id: 'd3-3A', day: 3, slot: '2A', name: 'Single-leg RDL (per DB)', sets: 3, reps: '8/leg', rest: '45 s', unit: 'lb', start: 40, add: 5, every: 2, round: 5, cue: 'Superset with 2B. Hips square, soft knee.' },
  { id: 'd3-cablerow', day: 3, slot: '2B', name: 'Seated cable row', sets: 3, reps: '10', rest: '60-75 s after pair', unit: 'lb', start: 160, add: 5, every: 2, round: 5, cue: 'Sit tall, squeeze at the finish for 1 s.' },
];

const WARMUP = [
  '3 min easy cardio + dynamic moves (leg swings, hip circles)',
  'Prehab circuit, 2 rounds: hip bridge x10, side-lying leg raise x10/side, Copenhagen plank x20 s/side, back extension x10',
  '2 ramp-up sets of your first heavy lift',
];
const COOLDOWN = '3 min easy nasal breathing + light stretch';

// secs = seconds per hold, sides = 1 or 2, sets = number of sets. Items without secs are rep-based.
const MOBILITY = {
  A: {
    name: 'Mobility A', title: 'Hips + Ankles + Front Core', mins: 19,
    items: [
      { block: 'Release', name: 'Calf smash with lacrosse ball', dose: '1 min/side', secs: 60, sides: 2, cue: 'Cross the other leg on top for more pressure. Flex and point the foot.' },
      { block: 'Release', name: 'Glute / piriformis smash', dose: '90 s/side', secs: 90, sides: 2, cue: 'Sit on the ball with a figure-4 leg. Hold tender spots and breathe. Avoid the sciatic nerve.' },
      { block: 'Mobilize', name: 'Banded ankle distraction + knee-to-wall rocks', dose: '1 min/side', secs: 60, sides: 2, cue: 'Band pulls the ankle back. Heel down, knee tracks over the toes.' },
      { block: 'Mobilize', name: 'Couch stretch (contract-relax)', dose: '2 min/side', secs: 120, sides: 2, cue: 'Brace and squeeze the glute. 10 s gentle push, relax, go deeper.' },
      { block: 'Mobilize', name: 'Deep squat hold, pry knees out', dose: '2 min', secs: 120, sides: 1, cue: 'Heels down, chest tall, neutral spine. Push knees out with your elbows.' },
      { block: 'Prehab', name: 'Banded lateral walks', dose: '2x10 steps/side', cue: 'Stay low, toes forward, no leaning.' },
      { block: 'Core', name: 'Dead bug (braced)', dose: '2x8/side', cue: 'Low back flat, exhale as the limbs extend.' },
      { block: 'Core', name: 'Hollow hold', dose: '2x20 s', secs: 20, sides: 1, sets: 2, cue: 'Ribs down, lower back pressed to the floor.' },
    ],
  },
  B: {
    name: 'Mobility B', title: 'Upper Body + Shoulders + Lateral Core', mins: 17,
    items: [
      { block: 'Release', name: 'Peanut (2 taped balls) on the upper back', dose: '2 min', secs: 120, sides: 1, cue: 'Roll up and down the spine, then hold with arms overhead. Never on the neck or lower back.' },
      { block: 'Release', name: 'Pec smash with ball against a wall', dose: '1 min/side', secs: 60, sides: 2, cue: 'Move the arm through its range while pressing.' },
      { block: 'Release', name: 'Lat / teres smash', dose: '1 min/side', secs: 60, sides: 2, cue: 'Ball against a wall or side-lying. Raise the arm overhead to floss the tissue.' },
      { block: 'Mobilize', name: 'Banded shoulder distraction', dose: '1 min/side', secs: 60, sides: 2, cue: 'Band high on the upper arm, lean away, keep ribs down.' },
      { block: 'Mobilize', name: 'Kneeling thoracic extension over a bench', dose: '90 s', secs: 90, sides: 1, cue: 'Arms overhead. Breathe out and sink the chest toward the floor.' },
      { block: 'Prehab', name: 'Banded external rotation', dose: '2x12/side', cue: 'Elbow pinned to the side, slow lowering.' },
      { block: 'Prehab', name: 'Band pull-aparts or face pulls', dose: '2x15', cue: 'Squeeze shoulder blades together, no shrugging.' },
      { block: 'Core', name: 'Side plank with top-leg lift', dose: '2x25 s/side', secs: 25, sides: 2, sets: 2, cue: 'Straight line from head to heels.' },
      { block: 'Core', name: 'Bird dog (3 s pause)', dose: '2x6/side', cue: 'Hips level, no arching.' },
    ],
  },
  C: {
    name: 'Mobility C', title: 'Full Body + Rotational Core', mins: 19,
    items: [
      { block: 'Release', name: 'Quad smash with ball or roller', dose: '1 min/side', secs: 60, sides: 2, cue: 'Bend and straighten the knee while pressing.' },
      { block: 'Release', name: 'Hamstring floss', dose: '1 min/side', secs: 60, sides: 2, cue: 'Ball behind the knee on a bench. Straighten and bend the leg slowly.' },
      { block: 'Mobilize', name: "Adductor 'frog' rock-backs (contract-relax)", dose: '2 min', secs: 120, sides: 1, cue: 'Neutral spine, rock hips back toward the heels.' },
      { block: 'Mobilize', name: 'Pigeon stretch', dose: '90 s/side', secs: 90, sides: 2, cue: 'Square hips, fold forward over the front shin.' },
      { block: 'Mobilize', name: 'Spiderman lunge with thoracic rotation', dose: '6/side', cue: 'Reach the arm to the ceiling, follow with your eyes.' },
      { block: 'Mobilize', name: 'Overhead position with a broomstick', dose: '3x20 s', secs: 20, sides: 1, sets: 3, cue: 'Arms locked, ribs down, biceps by the ears.' },
      { block: 'Prehab', name: 'Short-foot holds + toe spreading', dose: '1 min/side', secs: 60, sides: 2, cue: 'Shorten the foot without curling the toes.' },
      { block: 'Core', name: 'Bear hold with shoulder taps', dose: '2x10/side', cue: 'Hips level, knees an inch off the floor.' },
      { block: 'Core', name: 'Hollow body rock', dose: '2x10', cue: 'Keep the lower back pressed down.' },
    ],
  },
};
for (const k of Object.keys(MOBILITY)) MOBILITY[k].items.forEach((it, i) => { it.id = `${k}${i + 1}`; });

// dow: 1 = Monday ... 7 = Sunday
const SESSIONS = [
  { id: 'L1', type: 'lift', day: 1, name: 'Day 1', title: 'Squat + Horizontal Push/Pull', dow: 1, mins: 30 },
  { id: 'MA', type: 'mob', key: 'A', name: 'Mobility A', title: 'Hips + Ankles + Front Core', dow: 2, mins: 19 },
  { id: 'L2', type: 'lift', day: 2, name: 'Day 2', title: 'Hinge + Vertical Push/Pull', dow: 3, mins: 30 },
  { id: 'MB', type: 'mob', key: 'B', name: 'Mobility B', title: 'Upper Body + Shoulders + Lateral Core', dow: 4, mins: 17 },
  { id: 'L3', type: 'lift', day: 3, name: 'Day 3', title: 'Single-Leg + Incline', dow: 5, mins: 32 },
  { id: 'MC', type: 'mob', key: 'C', name: 'Mobility C', title: 'Full Body + Rotational Core', dow: 6, mins: 19 },
];

const MAIN_LIFTS = [
  { id: 'd1-2', label: 'Back squat' },
  { id: 'd1-3A', label: 'Bench press' },
  { id: 'd2-2', label: 'Trap bar deadlift' },
  { id: 'd1-dbrow', label: 'Dumbbell row' },
];
