// Default program, mobility sessions, and schedule. Loads match the tracker spreadsheet.
const DEFAULT_PROGRAM = [
  { day: 1, slot: '1', name: 'Box jump (box height)', sets: 4, reps: '3', rest: '60-90 s', unit: 'in', start: 30, add: 2, round: 1, cue: 'Land soft and stick it. Step down, never jump down.' },
  { day: 1, slot: '2', name: 'Back squat', sets: 4, reps: '5', rest: '2 min', unit: 'lb', start: 210, add: 10, round: 5, cue: 'Brace first, full depth. Stop 1-2 reps short of failure.' },
  { day: 1, slot: '3A', name: 'Barbell bench press', sets: 3, reps: '6', rest: '45-60 s', unit: 'lb', start: 155, add: 5, round: 5, cue: 'Superset with 3B. Feet planted, shoulder blades pinched.' },
  { day: 1, slot: '3B', name: 'Barbell row', sets: 3, reps: '8', rest: '90 s after pair', unit: 'lb', start: 155, add: 5, round: 5, cue: 'Flat back, pull to the lower ribs.' },
  { day: 1, slot: '4A', name: 'Pallof press', sets: 3, reps: '10/side', rest: '30 s', unit: 'lb', start: 15, add: 2.5, round: 2.5, cue: 'Resist the twist. Pause 2 s at full extension.' },
  { day: 1, slot: '4B', name: "Farmer's carry (per hand)", sets: 3, reps: '40 m', rest: '45 s', unit: 'lb', start: 50, add: 5, round: 5, cue: 'Tall posture, ribs down, short quick steps.' },

  { day: 2, slot: '1', name: 'Med ball slam', sets: 3, reps: '5', rest: '60 s', unit: 'lb', start: 12, add: 0, round: 1, cue: 'Max intent. Move to a heavier ball when speed holds.' },
  { day: 2, slot: '2', name: 'Trap bar deadlift', sets: 4, reps: '4', rest: '2 min', unit: 'lb', start: 300, add: 10, round: 5, cue: 'Push the floor away. Reset each rep.' },
  { day: 2, slot: '3A', name: 'Overhead DB press (per DB)', sets: 3, reps: '8', rest: '45-60 s', unit: 'lb', start: 30, add: 2.5, round: 2.5, cue: 'Superset with 3B. Ribs down, glutes tight.' },
  { day: 2, slot: '3B', name: 'Wide-grip pull-up (added weight)', sets: 3, reps: '6-10', rest: '90 s after pair', unit: 'lb', start: 0, add: 2.5, round: 2.5, cue: 'Chest to bar. Add load once you hit 3x10.' },
  { day: 2, slot: '4A', name: 'Ab wheel (or dead bug)', sets: 3, reps: '8-10', rest: '30 s', unit: 'BW', start: 0, add: 0, round: 1, cue: 'Ribs down, glutes tight. Stop before your back arches.' },
  { day: 2, slot: '4B', name: 'Suitcase carry (load per side)', sets: 3, reps: '30 m/side', rest: '45 s', unit: 'lb', start: 50, add: 5, round: 5, cue: 'Stay upright, do not lean toward the weight.' },

  { day: 3, slot: '1', name: 'Broad jump (log distance in note)', sets: 3, reps: '3', rest: '60-90 s', unit: 'BW', start: 0, add: 0, round: 1, cue: 'Swing arms, land balanced. Measure the best jump.' },
  { day: 3, slot: '2A', name: 'Bulgarian split squat (per DB)', sets: 3, reps: '8/leg', rest: '45 s', unit: 'lb', start: 35, add: 5, round: 2.5, cue: 'Superset with 2B. Torso slightly forward, front heel down.' },
  { day: 3, slot: '2B', name: 'Incline DB press (per DB)', sets: 3, reps: '8-10', rest: '60-75 s after pair', unit: 'lb', start: 55, add: 5, round: 2.5, cue: 'Control the lowering phase.' },
  { day: 3, slot: '3A', name: 'Single-leg RDL (per DB)', sets: 3, reps: '8/leg', rest: '45 s', unit: 'lb', start: 30, add: 5, round: 2.5, cue: 'Superset with 3B. Hips square, soft knee.' },
  { day: 3, slot: '3B', name: 'Chest-supported row', sets: 3, reps: '10', rest: '60-75 s after pair', unit: 'lb', start: 90, add: 5, round: 5, cue: 'Squeeze at the top for 1 s.' },
  { day: 3, slot: '4A', name: 'Pallof press', sets: 2, reps: '10/side', rest: 'minimal', unit: 'lb', start: 15, add: 2.5, round: 2.5, cue: 'Core circuit: 2 rounds of 4A, 4B, 4C.' },
  { day: 3, slot: '4B', name: 'Dead bug', sets: 2, reps: '8/side', rest: 'minimal', unit: 'BW', start: 0, add: 0, round: 1, cue: 'Low back stays flat on the floor.' },
  { day: 3, slot: '4C', name: "Farmer's carry (per hand)", sets: 2, reps: '40 m', rest: 'minimal', unit: 'lb', start: 50, add: 5, round: 5, cue: 'Finish with a strong grip.' },
].map(e => ({ id: `d${e.day}-${e.slot}`, ...e }));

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
  { id: 'L1', type: 'lift', day: 1, name: 'Day 1', title: 'Squat + Horizontal Push/Pull', dow: 1, mins: 42 },
  { id: 'MA', type: 'mob', key: 'A', name: 'Mobility A', title: 'Hips + Ankles + Front Core', dow: 2, mins: 19 },
  { id: 'L2', type: 'lift', day: 2, name: 'Day 2', title: 'Hinge + Vertical Push/Pull', dow: 3, mins: 42 },
  { id: 'MB', type: 'mob', key: 'B', name: 'Mobility B', title: 'Upper Body + Shoulders + Lateral Core', dow: 4, mins: 17 },
  { id: 'L3', type: 'lift', day: 3, name: 'Day 3', title: 'Single-Leg + Incline', dow: 5, mins: 42 },
  { id: 'MC', type: 'mob', key: 'C', name: 'Mobility C', title: 'Full Body + Rotational Core', dow: 6, mins: 19 },
];

const MAIN_LIFTS = [
  { id: 'd1-2', label: 'Back squat' },
  { id: 'd1-3A', label: 'Bench press' },
  { id: 'd2-2', label: 'Trap bar deadlift' },
  { id: 'd1-3B', label: 'Barbell row' },
];
