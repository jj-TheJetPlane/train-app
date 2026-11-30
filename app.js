(() => {
'use strict';
const KEY = 'train.v1';
const DAY = 86400000;

// ---------- small helpers ----------
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v;
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(kid));
  }
  return el;
}
const $ = (s) => document.querySelector(s);
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const todayIso = () => iso(new Date());
const utc = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / DAY);
const addDays = (s, n) => { const d = fromIso(s); d.setDate(d.getDate() + n); return iso(d); };
const dowOf = (s) => ((fromIso(s).getDay() + 6) % 7) + 1; // Mon=1..Sun=7
const mondayOnOrBefore = (s) => addDays(s, -(dowOf(s) - 1));
const mondayOnOrAfter = (s) => { const d = dowOf(s); return d === 1 ? s : addDays(s, 8 - d); };
const fmtDate = (s) => fromIso(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
const trim = (n) => String(+Number(n).toFixed(2));
const mmss = (sec) => { const t = Math.max(0, Math.ceil(sec)); return `${Math.floor(t / 60)}:${pad(t % 60)}`; };
const rnd = (x, r) => (r ? Math.round(x / r) * r : x);
const clampWeeks = (n) => Math.min(16, Math.max(2, Math.round(n) || 4));
const DATA_VERSION = 4;
// Block 1: Nov 30, 3 build weeks and a Christmas deload. Block 2 starts by itself on Dec 28
// and continues the progression 3 weeks in, with the deload the week of Jan 25.
const BLOCK2 = { cycleStart: '2026-12-28', cycleWeeks: 5, offset: 3 };
const DOW_NAMES = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// ---------- state ----------
function defaultState() {
  const planned = todayIso() < BLOCK2.cycleStart;
  return {
    weekOffset: 0, planned: planned ? [{ ...BLOCK2 }] : [],
    v: 1, programVersion: PROGRAM_VERSION, dataVersion: DATA_VERSION, retired: [], cycle: 1, cycleWeeks: planned ? 4 : 5, cycleStart: planned ? '2026-11-30' : mondayOnOrAfter(todayIso()), weekOverride: null,
    settings: { deloadLoad: 0.9, deloadSets: 0.6, nextBasis: 'Wk 3', rpe: [7, 8, 9, 6] },
    program: JSON.parse(JSON.stringify(DEFAULT_PROGRAM)), logs: {}, history: [],
  };
}
// Apply program updates to saved data. Logged workouts are never deleted.
function migrate(s) {
  if ((s.programVersion || 1) < 2) {
    // Trimmed lifting days: keep edited loads on lifts that stay, remember removed ones for history.
    const saved = new Map(s.program.map((e) => [e.id, e]));
    const kept = new Set(DEFAULT_PROGRAM.map((e) => e.id));
    s.retired = (s.retired || []).concat(s.program.filter((e) => !kept.has(e.id)));
    s.program = DEFAULT_PROGRAM.map((e) => (saved.has(e.id) ? { ...saved.get(e.id), slot: e.slot, cue: e.cue } : { ...e }));
    s.programVersion = 2;
  }
  if ((s.dataVersion || 2) < 3) {
    startLongCycle(s);
    s.dataVersion = 3;
  }
  if (s.dataVersion < 4) {
    if (s.cycleStart === '2026-11-30' && s.cycleWeeks === 9) {
      s.cycleWeeks = 4;
      s.weekOffset = 0;
      s.planned = [{ ...BLOCK2 }];
      s.weekOverride = null;
    }
    s.dataVersion = 4;
  }
  return s;
}
// One-time change: a 9-week cycle starting Nov 30, 2026, with the deload the week of Jan 25, 2027.
function startLongCycle(s) {
  const START = '2026-11-30';
  if (todayIso() > '2027-01-31') { s.cycleWeeks = s.cycleWeeks || 4; return; }
  if (s.cycleStart < START) {
    const old = s.cycle;
    const weekLoads = (ex) => {
      const base = (k) => rnd(ex.start + k * ex.add, ex.round);
      return [base(0), base(1), base(2), rnd(base(2) * s.settings.deloadLoad, ex.round)];
    };
    const loads = Object.fromEntries(s.program.map((ex) => [ex.id, weekLoads(ex)]));
    const peak = Object.fromEntries(s.program.map((ex) => [ex.id, loads[ex.id][2]]));
    s.history.push({ cycle: old, cycleStart: s.cycleStart, loads, peak });
    s.cycle = old + 1;
    // Anything already logged on or after the new start date belongs to the new cycle.
    for (const [key, log] of Object.entries(s.logs)) {
      const [c, , sid] = key.split('-');
      if (Number(c) !== old || !(log.date >= START)) continue;
      s.logs[`${s.cycle}-${Math.min(9, Math.floor(daysBetween(START, log.date) / 7) + 1)}-${sid}`] = log;
      delete s.logs[key];
    }
  }
  // Week 1 start, add, rounding, and weeks per step. Lifts not listed keep their saved start.
  const plan = {
    'd1-2': [225, 5, 5, 1], 'd1-3A': [165, 5, 5, 2], 'd2-2': [315, 5, 5, 1], 'd2-3A': [40, 5, 5, 4],
    'd3-2A': [40, 5, 5, 2], 'd3-2B': [65, 5, 5, 2], 'd3-3A': [40, 5, 5, 2], 'd3-cablerow': [160, 5, 5, 2],
  };
  s.program.forEach((ex) => {
    ex.every = 2;
    if (plan[ex.id]) [ex.start, ex.add, ex.round, ex.every] = plan[ex.id];
    // Pull-ups progress by reps at bodyweight.
    if (ex.id === 'd2-3B') {
      const { name, cue, reps, start, add, repStart, repAdd } = DEFAULT_PROGRAM.find((e) => e.id === ex.id);
      Object.assign(ex, { name, cue, reps, start, add, repStart, repAdd });
    }
  });
  s.cycleStart = START;
  s.cycleWeeks = 9;
  s.weekOverride = null;
}
let loadFailed = false;
function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && s.program && s.settings) {
        if ((s.dataVersion || 2) < DATA_VERSION) localStorage.setItem(`${KEY}.before-v${DATA_VERSION}`, raw);
        return migrate(s);
      }
    }
  } catch (e) {
    loadFailed = true; // never overwrite saved data that could not be read
    console.error(e);
  }
  return defaultState();
}
let S = loadState();
const ui = { week: null, lastRoute: '', rest: null, guided: null, wake: null, tickStarted: false };
function save() {
  if (loadFailed) { toast('Saved data could not be loaded, so nothing is being saved.'); return; }
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Could not save. Storage may be full or blocked.'); }
}
save();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

// ---------- program math ----------
const weeks = () => S.cycleWeeks || 4;
const offset = () => S.weekOffset || 0;
// Weeks before the last one build (adding load every `every` weeks). The last week is the deload.
function loadFor(ex, wk) {
  const base = (w) => rnd(ex.start + Math.floor((w - 1 + offset()) / (ex.every || 1)) * ex.add, ex.round);
  return wk < weeks() ? base(wk) : rnd(base(weeks() - 1) * S.settings.deloadLoad, ex.round);
}
function rpeFor(wk) {
  const [first, , peak, deload] = S.settings.rpe;
  if (wk >= weeks()) return deload;
  if (weeks() <= 2) return peak;
  return Math.round((first + (peak - first) * (wk - 1) / (weeks() - 2)) * 2) / 2;
}
// Lifts with repStart add reps instead of load. The deload applies the load factor to peak reps.
const byReps = (ex) => ex.repStart != null;
function repsFor(ex, wk) {
  if (!byReps(ex)) return ex.reps;
  const base = (w) => ex.repStart + Math.floor((w - 1 + offset()) / (ex.every || 1)) * ex.repAdd;
  return String(wk < weeks() ? base(wk) : Math.round(base(weeks() - 1) * S.settings.deloadLoad));
}
function setsFor(ex, wk) {
  return wk === weeks() ? Math.max(1, Math.ceil(+(ex.sets * S.settings.deloadSets).toFixed(6))) : ex.sets;
}
function fmtLoad(ex, v) {
  if (!v) return ex.unit === 'in' ? '0 in' : 'BW';
  return `${trim(v)} ${ex.unit === 'BW' ? 'lb' : ex.unit}`;
}
function restSecs(s) {
  if (/minimal/i.test(s)) return 30;
  const nums = (s.match(/\d+/g) || []).map(Number);
  if (!nums.length) return 60;
  return Math.max(...nums) * (/min/i.test(s) ? 60 : 1);
}
const firstNum = (s) => { const m = String(s).match(/\d+(\.\d+)?/); return m ? Number(m[0]) : ''; };
const e1rm = (w, r) => (w > 0 && r > 0 ? w * (1 + r / 30) : 0);
const exById = (id) => S.program.find((e) => e.id === id) || (S.retired || []).find((e) => e.id === id);
const exFor = (day) => S.program.filter((e) => e.day === day);

// ---------- week / cycle ----------
function archiveCycle() {
  const peak = {};
  MAIN_LIFTS.forEach((m) => { const ex = exById(m.id); if (ex) peak[m.id] = loadFor(ex, weeks() - 1); });
  S.history.push({ cycle: S.cycle, cycleStart: S.cycleStart, loads: Object.fromEntries(S.program.map((ex) => [ex.id, Array.from({ length: weeks() }, (_, i) => loadFor(ex, i + 1))])), peak });
}
// Switch to a planned block once its start date arrives.
function advancePlanned() {
  let changed = false;
  while (S.planned && S.planned.length && todayIso() >= S.planned[0].cycleStart) {
    const next = S.planned.shift();
    const old = S.cycle;
    archiveCycle();
    S.cycle += 1; S.cycleStart = next.cycleStart; S.cycleWeeks = next.cycleWeeks; S.weekOffset = next.offset; S.weekOverride = null;
    for (const [key, log] of Object.entries(S.logs)) {
      const [c, , sid] = key.split('-');
      if (Number(c) !== old || !(log.date >= next.cycleStart)) continue;
      const wk = Math.min(next.cycleWeeks, Math.floor(daysBetween(next.cycleStart, log.date) / 7) + 1);
      S.logs[`${S.cycle}-${wk}-${sid}`] = log;
      delete S.logs[key];
    }
    changed = true;
  }
  if (changed) { ui.week = null; save(); }
  return changed;
}
function calWeek() {
  const d = daysBetween(S.cycleStart, todayIso());
  if (d < 0) return { wk: 1, pre: -d, done: false };
  const w = Math.floor(d / 7) + 1;
  return { wk: Math.min(w, weeks()), pre: 0, done: w > weeks() };
}
const activeWeek = () => Math.min(S.weekOverride || calWeek().wk, weeks());
const viewWeek = () => Math.min(ui.week || activeWeek(), weeks());

// ---------- logs ----------
const logKey = (sid, wk, cycle = S.cycle) => `${cycle}-${wk}-${sid}`;
const getLog = (sid, wk) => S.logs[logKey(sid, wk)];
function ensureLog(sid, wk) {
  const k = logKey(sid, wk);
  if (!S.logs[k]) S.logs[k] = { startedAt: Date.now(), finishedAt: null, date: todayIso(), ex: {}, mob: {}, notes: '' };
  return S.logs[k];
}
function status(sid, wk) {
  const l = getLog(sid, wk);
  if (!l) return 'open';
  if (l.finishedAt) return 'done';
  const touched = Object.keys(l.mob || {}).length || Object.values(l.ex || {}).some((e) => e.sets.some((s) => s.done));
  return touched ? 'prog' : 'open';
}
function makeEx(ex, wk) {
  const w = loadFor(ex, wk);
  const n = setsFor(ex, wk);
  return { sets: Array.from({ length: n }, () => ({ w: w || '', r: '', done: false })), note: '', t: { load: w, sets: n, reps: repsFor(ex, wk) } };
}
function exData(sid, wk, ex, create) {
  const log = create ? ensureLog(sid, wk) : getLog(sid, wk);
  if (log && log.ex[ex.id]) return log.ex[ex.id];
  const d = makeEx(ex, wk);
  if (create) log.ex[ex.id] = d;
  return d;
}

// ---------- audio / wake lock / toast ----------
let actx = null;
function unlockAudio() {
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!actx && C) actx = new C();
    if (actx && actx.state === 'suspended') actx.resume();
  } catch (e) { /* ignore */ }
}
function beep(n = 3) {
  try {
    if (!actx) return;
    for (let i = 0; i < n; i++) {
      const o = actx.createOscillator(); const g = actx.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(actx.destination);
      const t = actx.currentTime + i * 0.22;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.start(t); o.stop(t + 0.18);
    }
  } catch (e) { /* ignore */ }
  try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) { /* ignore */ }
}
async function wake(on) {
  try {
    if (on && 'wakeLock' in navigator && !ui.wake) {
      ui.wake = await navigator.wakeLock.request('screen');
      ui.wake.addEventListener('release', () => { ui.wake = null; });
    } else if (!on && ui.wake) { await ui.wake.release(); ui.wake = null; }
  } catch (e) { ui.wake = null; }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && advancePlanned()) render();
  if (document.visibilityState === 'visible' && (ui.guided || ui.rest || /^#\/(lift|mob)\//.test(location.hash))) wake(true);
});
function toast(msg) {
  const t = h('div', { class: 'toast' }, msg);
  document.body.append(t);
  setTimeout(() => t.remove(), 2600);
}

// ---------- rest timer ----------
function startRest(secs, label) {
  ui.rest = { end: Date.now() + secs * 1000, total: secs, label, done: false };
  drawRest();
}
function drawRest() {
  const bar = $('#restbar');
  const r = ui.rest;
  if (!r || /^#\/(plan|progress|settings)/.test(location.hash) || ui.guided) { bar.className = ''; bar.replaceChildren(); return; }
  bar.className = 'show' + (r.done ? ' done' : '');
  bar.replaceChildren(h('div', { class: 'in' },
    h('div', { class: 't', id: 'rtime' }, r.done ? 'Go!' : mmss((r.end - Date.now()) / 1000)),
    h('div', { class: 'grow small b' }, r.done ? 'Rest over' : 'Rest', h('div', { class: 'small', style: 'font-weight:400;opacity:.85' }, r.label || '')),
    r.done ? null : h('button', { onclick: () => { r.end += 15000; r.total += 15; drawRest(); } }, '+15s'),
    h('button', { onclick: () => { ui.rest = null; drawRest(); } }, r.done ? 'Close' : 'Skip')));
}

// ---------- main tick (rest timer + guided timer) ----------
function startTick() {
  if (ui.tickStarted) return;
  ui.tickStarted = true;
  setInterval(() => {
    const r = ui.rest;
    if (r && !r.done) {
      const left = (r.end - Date.now()) / 1000;
      if (left <= 0) { r.done = true; beep(3); drawRest(); setTimeout(() => { if (ui.rest === r) { ui.rest = null; drawRest(); } }, 8000); }
      else { const el = $('#rtime'); if (el) el.textContent = mmss(left); }
    }
    if (ui.guided) tickGuided();
    const el = $('#elapsed');
    if (el && el.dataset.start) el.textContent = mmss((Date.now() - Number(el.dataset.start)) / 1000);
  }, 250);
}

// ---------- tabs / routing ----------
const ICONS = {
  today: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  plan: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h8M8 17h5"/>',
  progress: '<path d="M4 19V5M4 19h16"/><path d="M8 15l4-4 3 3 5-6"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
};
function drawTabs() {
  const route = location.hash.slice(2).split('/')[0] || 'today';
  const cur = route === 'lift' || route === 'mob' ? 'today' : route;
  const items = [['today', 'Today'], ['plan', 'Plan'], ['progress', 'Progress'], ['settings', 'Settings']];
  const nav = $('#tabs');
  nav.replaceChildren(h('div', { class: 'in' }, items.map(([k, t]) => {
    const a = h('a', { href: `#/${k === 'today' ? '' : k}`, class: cur === k ? 'on' : '' });
    a.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[k]}</svg>`;
    a.append(t);
    return a;
  })));
}
function render() {
  advancePlanned();
  const route = location.hash.slice(2);
  const [name, arg] = route.split('/');
  const y = window.scrollY;
  let view;
  try {
    if (name === 'lift') view = viewLift(Number(arg));
    else if (name === 'mob') view = viewMob(arg);
    else if (name === 'plan') view = viewPlan();
    else if (name === 'progress') view = viewProgress();
    else if (name === 'settings') view = viewSettings();
    else view = viewToday();
  } catch (e) {
    view = h('div', { class: 'card' }, h('div', { class: 'b' }, 'Something went wrong'), h('div', { class: 'small muted' }, String(e && e.message)));
    console.error(e);
  }
  $('#app').replaceChildren(view);
  drawTabs();
  drawRest();
  if (ui.lastRoute !== route) window.scrollTo(0, 0); else window.scrollTo(0, y);
  ui.lastRoute = route;
  wake(name === 'lift' || name === 'mob');
}
window.addEventListener('hashchange', render);
const go = (hash) => { if (location.hash === hash) render(); else location.hash = hash; };

// ---------- Today ----------
function viewToday() {
  const cw = calWeek();
  const aw = activeWeek();
  const wk = viewWeek();
  const v = h('div', {});
  v.append(h('h1', {}, 'Train'));
  v.append(h('div', { class: 'row' },
    h('div', { class: 'sub grow' }, `Cycle ${S.cycle} · Week ${aw}`),
    aw === weeks() ? h('span', { class: 'chip warn' }, 'DELOAD WEEK') : h('span', { class: 'chip acc' }, `Target RPE ${rpeFor(aw)}`)));

  if (cw.pre > 0 && !S.weekOverride) {
    v.append(h('div', { class: 'banner info' }, `Cycle starts ${fmtDate(S.cycleStart)} (in ${cw.pre} day${cw.pre > 1 ? 's' : ''}).`,
      h('button', { class: 'btn primary', onclick: () => { S.cycleStart = mondayOnOrBefore(todayIso()); save(); render(); } }, 'Start this week now')));
  }
  if (cw.done && !S.weekOverride) {
    v.append(h('div', { class: 'banner' }, `Cycle ${S.cycle} is complete. Review your new start loads and begin cycle ${S.cycle + 1}.`,
      h('button', { class: 'btn primary', onclick: openRollForward }, 'Review and start next cycle')));
  }

  // today's session
  const dow = dowOf(todayIso());
  const todays = SESSIONS.find((s) => s.dow === dow);
  const card = h('div', { class: 'card' });
  if (todays) {
    const st = status(todays.id, aw);
    card.append(h('div', { class: 'sub' }, `Today, ${DOW_NAMES[dow]}`),
      h('div', { class: 'b', style: 'font-size:20px;margin:2px 0' }, `${todays.name}: ${todays.title}`),
      h('div', { class: 'small muted' }, `About ${todays.mins} min`),
      h('div', { style: 'margin-top:12px' }, h('button', { class: 'btn primary', onclick: () => openSession(todays, aw) },
        st === 'done' ? 'View workout' : st === 'prog' ? 'Continue' : 'Start')));
  } else {
    card.append(h('div', { class: 'sub' }, `Today, ${DOW_NAMES[dow]}`), h('div', { class: 'b', style: 'font-size:20px' }, 'Rest day'),
      h('div', { class: 'small muted' }, 'Sleep, eat, walk. Next up: Day 1 on Monday.'));
  }
  v.append(card);

  // week picker
  const wkStart = addDays(S.cycleStart, (wk - 1) * 7);
  v.append(h('h2', {}, `Week ${wk} of ${weeks()} · ${fmtDate(wkStart)} to ${fmtDate(addDays(wkStart, 6))}`));
  v.append(h('div', { class: 'seg many' }, Array.from({ length: weeks() }, (_, i) => i + 1).map((w) =>
    h('button', { class: `${w === wk ? 'on' : ''} ${w === weeks() ? 'dl' : ''}`, onclick: () => { ui.week = w; render(); } }, w === weeks() ? 'Deload' : String(w)))));
  const rows = h('div', { class: 'card', style: 'padding:4px 14px' });
  let doneCount = 0;
  SESSIONS.forEach((s) => {
    const st = status(s.id, wk);
    if (st === 'done') doneCount++;
    rows.append(h('div', { class: 'row tap', style: 'padding:12px 0;border-top:1px solid var(--line);cursor:pointer', onclick: () => openSession(s, wk) },
      h('div', { class: `status ${st}` }, st === 'done' ? '✓' : st === 'prog' ? '…' : ''),
      h('div', { class: 'grow' }, h('div', { class: 'b' }, `${s.name}`), h('div', { class: 'small muted' }, `${DOW_NAMES[s.dow].slice(0, 3)} · ${s.title}`)),
      h('span', { class: 'muted' }, '›')));
  });
  rows.firstChild.style.borderTop = '0';
  v.append(rows);
  v.append(h('div', { class: 'small muted', style: 'margin:0 4px' }, `${doneCount} of 6 done in week ${wk}`));

  // cycle progress
  let lifts = 0, mobs = 0;
  for (let w = 1; w <= weeks(); w++) SESSIONS.forEach((s) => { if (status(s.id, w) === 'done') (s.type === 'lift' ? lifts++ : mobs++); });
  v.append(h('h2', {}, `Cycle ${S.cycle} progress`));
  v.append(h('div', { class: 'card' },
    h('div', { class: 'row small' }, h('div', { class: 'grow' }, 'Lifting'), h('div', { class: 'b' }, `${lifts} / ${weeks() * 3}`)),
    h('div', { class: 'bar', style: 'margin:6px 0 12px' }, h('i', { style: `width:${lifts / (weeks() * 3) * 100}%` })),
    h('div', { class: 'row small' }, h('div', { class: 'grow' }, 'Mobility'), h('div', { class: 'b' }, `${mobs} / ${weeks() * 3}`)),
    h('div', { class: 'bar', style: 'margin-top:6px' }, h('i', { style: `width:${mobs / (weeks() * 3) * 100}%` }))));
  return v;
}
function openSession(s, wk) {
  ui.week = wk;
  go(s.type === 'lift' ? `#/lift/${s.day}` : `#/mob/${s.key}`);
}

// ---------- Lift session ----------
function viewLift(day) {
  const sess = SESSIONS.find((s) => s.type === 'lift' && s.day === day);
  const wk = viewWeek();
  const log = getLog(sess.id, wk);
  const finished = !!(log && log.finishedAt);
  const v = h('div', {});
  v.append(h('div', { class: 'top' }, h('button', { class: 'back', onclick: () => go('#/') }, '‹ Today'),
    log && log.startedAt && !finished ? h('span', { class: 'chip', id: 'elapsed', 'data-start': log.startedAt }, '0:00') : null));
  v.append(h('h1', {}, `${sess.name}: ${sess.title}`));
  v.append(h('div', { class: 'row', style: 'margin:4px 0 8px' },
    h('span', { class: `chip ${wk === weeks() ? 'warn' : 'acc'}` }, wk === weeks() ? `Week ${wk} · deload` : `Week ${wk}`),
    h('span', { class: 'chip' }, `Target RPE ${rpeFor(wk)}`),
    finished ? h('span', { class: 'chip ok' }, 'Complete') : null));

  v.append(h('details', { class: 'card' }, h('summary', {}, 'Warm-up (about 9 min)'),
    h('ul', { class: 'plain' }, WARMUP.map((t) => h('li', {}, t))),
    h('div', { class: 'small muted', style: 'margin-top:8px' }, `Cool-down: ${COOLDOWN}`)));

  exFor(day).forEach((ex) => v.append(exCard(sess, wk, ex)));

  v.append(h('h2', {}, 'Notes'));
  v.append(h('textarea', { class: 'inp', placeholder: 'How it felt, jump heights, carry loads...', value: log ? log.notes : '',
    onchange: (e) => { ensureLog(sess.id, wk).notes = e.target.value; save(); } }));
  v.append(h('div', { style: 'margin-top:14px' }, finished
    ? h('button', { class: 'btn', onclick: () => { getLog(sess.id, wk).finishedAt = null; save(); render(); } }, 'Reopen workout')
    : h('button', { class: 'btn ok', onclick: () => finishSession(sess, wk) }, 'Finish workout')));
  return v;
}
function exCard(sess, wk, ex) {
  const d = exData(sess.id, wk, ex, false);
  const log = getLog(sess.id, wk);
  const load = d.t.load;
  const letter = /[A-C]$/.test(ex.slot);
  const card = h('div', { class: 'card' });
  card.append(h('div', { class: 'ex-head' },
    h('div', { class: 'slot' }, ex.slot),
    h('div', { class: 'grow' },
      h('div', { class: 'b' }, ex.name),
      h('div', { class: 'target' }, `${d.t.sets} x ${d.t.reps} @ ${fmtLoad(ex, load)}`),
      h('div', { class: 'cue' }, `Rest ${ex.rest}${letter ? ' · superset' : ''}`),
      h('div', { class: 'cue' }, ex.cue))));
  const hdrUnit = ex.unit === 'BW' || byReps(ex) ? '+lb' : ex.unit;
  card.append(h('div', { class: 'sethead' }, h('span', {}, 'Set'), h('span', {}, hdrUnit), h('span', {}, 'Reps'), h('span', {}, '')));
  d.sets.forEach((s, i) => {
    const row = h('div', { class: `set ${s.done ? 'done' : ''}` },
      h('div', { class: 'sn' }, i + 1),
      h('input', { class: 'inp', type: 'number', inputmode: 'decimal', step: 'any', placeholder: 'BW', value: s.w, 'aria-label': `Set ${i + 1} weight`,
        onchange: (e) => { exData(sess.id, wk, ex, true).sets[i].w = e.target.value; save(); } }),
      h('input', { class: 'inp', type: 'number', inputmode: 'numeric', placeholder: String(d.t.reps).replace(/\/.*|\s*m$/, ''), value: s.r, 'aria-label': `Set ${i + 1} reps`,
        onchange: (e) => { exData(sess.id, wk, ex, true).sets[i].r = e.target.value; save(); } }),
      h('button', { class: 'chk', 'aria-label': `Complete set ${i + 1}`, onclick: (e) => {
        unlockAudio();
        const row = e.currentTarget.parentElement;
        const ins = row.querySelectorAll('input');
        const dd = exData(sess.id, wk, ex, true);
        const set = dd.sets[i];
        set.w = ins[0].value; set.r = ins[1].value;
        set.done = !set.done;
        if (set.done && set.r === '') set.r = String(firstNum(dd.t.reps));
        save();
        if (set.done) {
          const last = dd.sets.every((x) => x.done);
          const lastEx = exFor(ex.day).every((e2) => { const d2 = exData(sess.id, wk, e2, false); return d2.sets.every((x) => x.done); });
          if (!lastEx && !/minimal/i.test(ex.rest) || (!last && /minimal/i.test(ex.rest))) startRest(restSecs(ex.rest), `${ex.slot} ${ex.name}`);
          else if (lastEx) { ui.rest = null; }
        }
        render();
      } }, s.done ? '✓' : ''));
    card.append(row);
  });
  card.append(h('div', { class: 'addset' },
    h('button', { class: 'btn sm', onclick: () => { const dd = exData(sess.id, wk, ex, true); const last = dd.sets[dd.sets.length - 1]; dd.sets.push({ w: last ? last.w : '', r: '', done: false }); save(); render(); } }, '+ Set'),
    d.sets.length > 1 ? h('button', { class: 'btn sm', onclick: () => { const dd = exData(sess.id, wk, ex, true); dd.sets.pop(); save(); render(); } }, '- Set') : null));
  card.append(h('input', { class: 'inp text', style: 'margin-top:10px;min-height:42px', placeholder: 'Note (e.g. jump distance, how it felt)', value: d.note,
    onchange: (e) => { exData(sess.id, wk, ex, true).note = e.target.value; save(); } }));
  return card;
}
function finishSession(sess, wk) {
  const log = ensureLog(sess.id, wk);
  log.finishedAt = Date.now();
  log.date = todayIso();
  save();
  ui.rest = null;
  toast('Workout saved. Nice work.');
  go('#/');
}

// ---------- Mobility session ----------
function viewMob(key) {
  const def = MOBILITY[key];
  const sess = SESSIONS.find((s) => s.type === 'mob' && s.key === key);
  const wk = viewWeek();
  const log = getLog(sess.id, wk);
  const finished = !!(log && log.finishedAt);
  const doneN = def.items.filter((it) => log && log.mob[it.id]).length;
  const v = h('div', {});
  v.append(h('div', { class: 'top' }, h('button', { class: 'back', onclick: () => go('#/') }, '‹ Today')));
  v.append(h('h1', {}, `${def.name}: ${def.title}`));
  v.append(h('div', { class: 'row', style: 'margin:4px 0 8px' },
    h('span', { class: `chip ${wk === weeks() ? 'warn' : 'acc'}` }, wk === weeks() ? `Week ${wk} · easy week` : `Week ${wk}`),
    h('span', { class: 'chip' }, `About ${def.mins} min`),
    finished ? h('span', { class: 'chip ok' }, 'Complete') : null));
  v.append(h('details', { class: 'card' }, h('summary', {}, 'How to do these'),
    h('ul', { class: 'plain small' },
      h('li', {}, 'Set a braced, neutral position first. About 2 min per position when you can.'),
      h('li', {}, 'Contract-relax: 10 s at about 20% effort, relax, then go deeper.'),
      h('li', {}, 'Ball work: hold tender spots and breathe. Avoid joints, bones, and nerves. Sharp pain or tingling means move off.'),
      h('li', {}, 'You need a lacrosse ball, a loop band, a wall, a bench or couch, and a broomstick.'))));
  v.append(h('div', { class: 'row small muted', style: 'margin:6px 4px' }, h('div', { class: 'grow' }, `${doneN} of ${def.items.length} done`)));
  v.append(h('div', { class: 'bar', style: 'margin:0 4px 12px' }, h('i', { style: `width:${doneN / def.items.length * 100}%` })));
  v.append(h('button', { class: 'btn primary', onclick: () => startGuided(sess.id, key, wk) }, doneN ? 'Continue guided session' : 'Start guided session'));

  const card = h('div', { class: 'card', style: 'margin-top:14px;padding-top:4px;padding-bottom:4px' });
  let lastBlock = '';
  def.items.forEach((it) => {
    const on = !!(log && log.mob[it.id]);
    if (it.block !== lastBlock) { card.append(h('div', { class: 'small muted b', style: 'text-transform:uppercase;letter-spacing:.05em;padding:10px 0 0' }, it.block)); lastBlock = it.block; }
    card.append(h('div', { class: 'mob-item' },
      h('button', { class: `tick ${on ? 'on' : ''}`, 'aria-label': `Mark ${it.name} done`, onclick: () => { const l = ensureLog(sess.id, wk); if (l.mob[it.id]) delete l.mob[it.id]; else l.mob[it.id] = true; save(); render(); } }, on ? '✓' : ''),
      h('div', { class: 'grow' }, h('div', { class: 'b' }, it.name), h('div', { class: 'target' }, it.dose), h('div', { class: 'cue' }, it.cue))));
  });
  v.append(card);
  v.append(h('h2', {}, 'Notes'));
  v.append(h('textarea', { class: 'inp', placeholder: 'Tight spots, what felt good...', value: log ? log.notes : '', onchange: (e) => { ensureLog(sess.id, wk).notes = e.target.value; save(); } }));
  v.append(h('div', { style: 'margin-top:14px' }, finished
    ? h('button', { class: 'btn', onclick: () => { getLog(sess.id, wk).finishedAt = null; save(); render(); } }, 'Reopen session')
    : h('button', { class: 'btn ok', onclick: () => finishMob(sess.id, wk) }, 'Finish session')));
  return v;
}
function finishMob(sid, wk) {
  const log = ensureLog(sid, wk);
  log.finishedAt = Date.now(); log.date = todayIso(); save();
  toast('Session saved.');
  go('#/');
}

// ---------- Guided mobility ----------
function startGuided(sid, key, wk) {
  unlockAudio();
  const def = MOBILITY[key];
  const log = getLog(sid, wk);
  let i = def.items.findIndex((it) => !(log && log.mob[it.id]));
  if (i < 0) i = 0;
  ui.guided = { sid, key, wk, i, phase: 'ready', seg: 0, end: 0, remain: 0, label: '' };
  ui.rest = null; drawRest();
  wake(true);
  drawGuided();
}
function segs(it) { return (it.sets || 1) * (it.sides || 1); }
function segLabel(it, seg) {
  const sides = it.sides || 1; const sets = it.sets || 1;
  const parts = [];
  if (sets > 1) parts.push(`Set ${Math.floor(seg / sides) + 1} of ${sets}`);
  if (sides > 1) parts.push(`Side ${(seg % sides) + 1} of ${sides}`);
  return parts.join(' · ');
}
function closeGuided() {
  ui.guided = null;
  const o = $('#overlay'); o.className = ''; o.replaceChildren();
  render();
}
function drawGuided() {
  const g = ui.guided; if (!g) return;
  const def = MOBILITY[g.key]; const it = def.items[g.i];
  const o = $('#overlay'); o.className = '';
  const wrap = h('div', { class: 'g-wrap' });
  wrap.append(h('div', { class: 'top' }, h('button', { class: 'back', onclick: closeGuided }, '✕ Close'), h('span', { class: 'chip' }, `${Math.min(g.i + 1, def.items.length)} / ${def.items.length}`)));
  wrap.append(h('div', { class: 'bar g-prog' }, h('i', { style: `width:${g.i / def.items.length * 100}%` })));

  if (g.phase === 'complete') {
    wrap.append(h('div', { class: 'g-sp' }), h('div', { class: 'g-title', style: 'text-align:center' }, 'Session complete'),
      h('div', { class: 'sub', style: 'text-align:center' }, `${def.name} is done. Nice work.`), h('div', { class: 'g-sp' }),
      h('div', { class: 'g-btns' }, h('button', { class: 'btn ok', onclick: () => { finishMob(g.sid, g.wk); ui.guided = null; o.replaceChildren(); } }, 'Save and finish')));
    o.replaceChildren(wrap); return;
  }

  wrap.append(h('div', { class: 'chip acc', style: 'align-self:flex-start;margin-top:14px' }, it.block));
  wrap.append(h('div', { class: 'g-title' }, it.name));
  wrap.append(h('div', { class: 'target' }, it.dose));
  wrap.append(h('div', { class: 'cue', style: 'font-size:15px;margin-top:6px' }, it.cue));

  const timed = !!it.secs;
  if (g.phase === 'ready') {
    wrap.append(h('div', { class: 'g-sp' }));
    if (timed) wrap.append(h('div', { class: 'g-time', style: 'opacity:.5' }, mmss(it.secs)), h('div', { class: 'sub', style: 'text-align:center' }, segs(it) > 1 ? `${segs(it)} timed holds. Get into position, then start.` : 'Get into position, then start.'));
    else wrap.append(h('div', { class: 'sub', style: 'text-align:center;font-size:18px' }, 'Do the reps, then tap Done.'));
    wrap.append(h('div', { class: 'g-sp' }));
    wrap.append(h('div', { class: 'g-btns' },
      h('button', { class: 'btn primary', onclick: () => { unlockAudio(); if (timed) { g.phase = 'run'; g.seg = 0; g.end = Date.now() + it.secs * 1000; drawGuided(); } else completeItem(); } }, timed ? 'Start timer' : 'Done'),
      h('div', { class: 'g-btns two' },
        h('button', { class: 'btn', disabled: g.i === 0, onclick: () => { g.i = Math.max(0, g.i - 1); g.phase = 'ready'; drawGuided(); } }, '‹ Previous'),
        h('button', { class: 'btn', onclick: () => nextItem(false) }, 'Skip ›'))));
  } else {
    const run = g.phase === 'run' || g.phase === 'paused';
    wrap.append(h('div', { class: 'g-sp' }));
    wrap.append(h('div', { class: 'g-time', id: 'gtime' }, run ? mmss(Math.ceil(((g.phase === 'paused' ? g.remain : g.end - Date.now())) / 1000)) : String(Math.ceil((g.end - Date.now()) / 1000))));
    wrap.append(h('div', { class: 'sub', style: 'text-align:center', id: 'glabel' }, g.phase === 'switch' ? g.label : segLabel(it, g.seg) || 'Hold and breathe'));
    wrap.append(h('div', { class: 'g-sp' }));
    if (g.phase === 'switch') {
      wrap.append(h('div', { class: 'g-btns' }, h('button', { class: 'btn primary', onclick: () => startNextSegment() }, 'Start now')));
    } else {
      wrap.append(h('div', { class: 'g-btns two' },
        g.phase === 'paused' ? h('button', { class: 'btn primary', onclick: () => { g.phase = 'run'; g.end = Date.now() + g.remain; drawGuided(); } }, 'Resume')
          : h('button', { class: 'btn', onclick: () => { g.remain = Math.max(0, g.end - Date.now()); g.phase = 'paused'; drawGuided(); } }, 'Pause'),
        h('button', { class: 'btn', onclick: () => endSegment() }, 'Skip hold')));
    }
  }
  o.replaceChildren(wrap);
}
function tickGuided() {
  const g = ui.guided; if (!g || !(g.phase === 'run' || g.phase === 'switch')) return;
  const left = (g.end - Date.now()) / 1000;
  if (left <= 0) { g.phase === 'run' ? endSegment() : startNextSegment(); return; }
  const el = $('#gtime');
  if (el) el.textContent = g.phase === 'run' ? mmss(Math.ceil(left)) : String(Math.ceil(left));
}
function endSegment() {
  const g = ui.guided; const it = MOBILITY[g.key].items[g.i];
  beep(2);
  g.seg++;
  if (g.seg >= segs(it)) { completeItem(); return; }
  const sides = it.sides || 1;
  const newSet = g.seg % sides === 0;
  g.phase = 'switch'; g.label = newSet ? 'Rest, then next set' : 'Switch sides';
  g.end = Date.now() + (newSet ? 10000 : 5000);
  drawGuided();
}
function startNextSegment() {
  const g = ui.guided; const it = MOBILITY[g.key].items[g.i];
  g.phase = 'run'; g.end = Date.now() + it.secs * 1000; drawGuided();
}
function completeItem() { nextItem(true); }
function nextItem(markDone) {
  const g = ui.guided; const def = MOBILITY[g.key];
  if (markDone) { ensureLog(g.sid, g.wk).mob[def.items[g.i].id] = true; save(); }
  g.i++; g.seg = 0; g.phase = 'ready';
  if (g.i >= def.items.length) { g.i = def.items.length; g.phase = 'complete'; beep(3); }
  drawGuided();
}

// ---------- Plan ----------
function viewPlan() {
  const v = h('div', {});
  v.append(h('h1', {}, 'Plan'));
  v.append(h('div', { class: 'sub' }, `Cycle ${S.cycle} loads. Tap a lift to edit its start load, weekly add, or sets.`));
  [1, 2, 3].forEach((day) => {
    const s = SESSIONS.find((x) => x.type === 'lift' && x.day === day);
    v.append(h('h2', {}, `${s.name}: ${s.title}`));
    const card = h('div', { class: 'card', style: 'padding:4px 14px' });
    exFor(day).forEach((ex, i) => {
      card.append(h('div', { class: 'row', style: `padding:12px 0;${i ? 'border-top:1px solid var(--line);' : ''}cursor:pointer`, onclick: () => openEditEx(ex.id) },
        h('div', { class: 'slot', style: 'min-width:30px;height:30px;font-size:12px' }, ex.slot),
        h('div', { class: 'grow' }, h('div', { class: 'b' }, ex.name),
          h('div', { class: 'small muted' }, byReps(ex)
            ? `${ex.sets} sets · +${ex.repAdd} rep every ${(ex.every || 1) > 1 ? `${ex.every} weeks` : 'week'}`
            : `${ex.sets} x ${ex.reps}${ex.add ? ` · +${trim(ex.add)} ${ex.unit === 'BW' ? '' : ex.unit} every ${(ex.every || 1) > 1 ? `${ex.every} weeks` : 'week'}` : ''}`),
          (() => {
            const at = (w) => (byReps(ex) ? `${repsFor(ex, w)} reps` : fmtLoad(ex, loadFor(ex, w)));
            return h('div', { class: 'small' }, `Week 1: ${at(1)} · Peak: ${at(weeks() - 1)} · `, h('span', { style: 'color:var(--warn)' }, `Deload: ${at(weeks())}`));
          })()),
        h('span', { class: 'muted' }, '›')));
    });
    v.append(card);
  });
  v.append(h('h2', {}, 'Mobility'));
  v.append(h('div', { class: 'card' }, ['A', 'B', 'C'].map((k) => h('div', { class: 'row', style: 'padding:6px 0' },
    h('div', { class: 'grow' }, h('div', { class: 'b' }, MOBILITY[k].name), h('div', { class: 'small muted' }, MOBILITY[k].title)), h('span', { class: 'small muted' }, `${MOBILITY[k].items.length} moves`)))));
  return v;
}
function openEditEx(id) {
  const ex = exById(id);
  const o = $('#overlay'); o.className = 'sheetwrap';
  const f = (label, key, type = 'number', extra = {}) => h('div', { class: 'field' }, h('label', {}, label),
    h('input', { class: 'inp text', id: `f-${key}`, type, inputmode: type === 'number' ? 'decimal' : 'text', step: 'any', value: ex[key], ...extra }));
  const close = () => { o.className = ''; o.replaceChildren(); };
  o.replaceChildren(h('div', { class: 'sheet' },
    h('div', { class: 'b', style: 'font-size:18px' }, ex.name),
    h('div', { class: 'small muted' }, 'The progression begins at the start load and goes up by the add amount every N weeks. A continued block picks up partway up. The last week is the deload.'),
    h('div', { class: 'two' }, f(`Start load (${ex.unit})`, 'start'), f('Add', 'add')),
    f('Add every N weeks', 'every', 'number', { value: ex.every || 1 }),
    h('div', { class: 'two' }, f('Round to', 'round'), f('Sets', 'sets')),
    byReps(ex)
      ? h('div', { class: 'two' }, f('Start reps', 'repStart'), f('Reps added per step', 'repAdd'))
      : null,
    h('div', { class: 'two' }, byReps(ex) ? null : f('Reps', 'reps', 'text'), f('Rest', 'rest', 'text')),
    h('div', { class: 'two', style: 'margin-top:14px' },
      h('button', { class: 'btn', onclick: close }, 'Cancel'),
      h('button', { class: 'btn primary', onclick: () => {
        ['start', 'add', 'every', 'round', 'sets'].forEach((k) => { ex[k] = num($(`#f-${k}`).value); });
        if (!ex.round) ex.round = 1; ex.every = Math.max(1, Math.round(ex.every)); if (ex.sets < 1) ex.sets = 1;
        if (byReps(ex)) { ex.repStart = Math.max(1, Math.round(num($('#f-repStart').value))); ex.repAdd = Math.max(0, Math.round(num($('#f-repAdd').value))); ex.reps = String(ex.repStart); }
        else ex.reps = $('#f-reps').value || ex.reps;
        ex.rest = $('#f-rest').value || ex.rest;
        save(); close(); render();
      } }, 'Save'))));
}

// ---------- Progress ----------
function allSessionsFor(exId) {
  const out = [];
  for (const [k, l] of Object.entries(S.logs)) {
    const d = l.ex && l.ex[exId]; if (!d) continue;
    const best = Math.max(0, ...d.sets.filter((s) => s.done).map((s) => e1rm(num(s.w), num(s.r))));
    if (best > 0) out.push({ date: l.date || '', key: k, v: best, top: d.sets.filter((s) => s.done).reduce((m, s) => Math.max(m, num(s.w)), 0) });
  }
  return out.sort((a, b) => (a.date + a.key).localeCompare(b.date + b.key));
}
function sparkline(vals) {
  if (vals.length < 2) return null;
  const W = 300, Hh = 80, p = 8;
  const mn = Math.min(...vals), mx = Math.max(...vals), rg = mx - mn || 1;
  const pts = vals.map((v, i) => `${(p + i * (W - 2 * p) / (vals.length - 1)).toFixed(1)},${(Hh - p - (v - mn) / rg * (Hh - 2 * p)).toFixed(1)}`);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${Hh}`); svg.setAttribute('class', 'chart');
  svg.innerHTML = `<polyline fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${pts.join(' ')}"/>` +
    pts.map((pt) => `<circle cx="${pt.split(',')[0]}" cy="${pt.split(',')[1]}" r="3.5" fill="var(--accent)"/>`).join('');
  return svg;
}
function viewProgress() {
  const v = h('div', {});
  v.append(h('h1', {}, 'Progress'));
  v.append(h('div', { class: 'sub' }, 'Estimated 1RM uses the Epley formula on your best completed set. Treat it as a trend.'));
  v.append(h('h2', {}, 'Estimated 1RM'));
  MAIN_LIFTS.forEach((m) => {
    const sess = allSessionsFor(m.id);
    const card = h('div', { class: 'card' });
    const best = sess.length ? Math.max(...sess.map((x) => x.v)) : 0;
    card.append(h('div', { class: 'row' }, h('div', { class: 'grow b' }, m.label),
      h('div', { class: 'b' }, best ? `${Math.round(best)} lb` : 'No data yet')));
    if (sess.length) card.append(h('div', { class: 'small muted' }, `Latest ${Math.round(sess[sess.length - 1].v)} lb · ${sess.length} session${sess.length > 1 ? 's' : ''} logged`));
    const sp = sparkline(sess.map((x) => x.v));
    if (sp) card.append(h('div', { style: 'margin-top:8px' }, sp));
    v.append(card);
  });
  v.append(h('h2', {}, `Planned loads, cycle ${S.cycle}`));
  const rows = MAIN_LIFTS.map((m) => ({ m, ex: S.program.find((e) => e.id === m.id) })).filter((r) => r.ex);
  const short = { 'd1-2': 'Squat', 'd1-3A': 'Bench', 'd2-2': 'Deadlift', 'd1-dbrow': 'DB row' };
  const tbl = h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, h('th', {}, 'Week'), rows.map((r) => h('th', {}, short[r.m.id] || r.m.label)))),
    h('tbody', {}, Array.from({ length: weeks() }, (_, i) => i + 1).map((w) => h('tr', {},
      h('td', { class: w === weeks() ? 'dl' : '' }, `${w} · ${fmtDate(addDays(S.cycleStart, (w - 1) * 7))}`),
      rows.map((r) => h('td', { class: w === weeks() ? 'dl' : '' }, trim(loadFor(r.ex, w))))))));
  v.append(h('div', { class: 'card' }, tbl));
  if (S.history.length) {
    v.append(h('h2', {}, 'Past cycles'));
    v.append(h('div', { class: 'card' }, S.history.slice().reverse().map((c) => h('div', { style: 'padding:8px 0' },
      h('div', { class: 'b' }, `Cycle ${c.cycle} · started ${fmtDate(c.cycleStart)}`),
      h('div', { class: 'small muted' }, MAIN_LIFTS.map((m) => c.peak[m.id] != null ? `${m.label} ${trim(c.peak[m.id])}` : '').filter(Boolean).join(' · '))))));
  }
  return v;
}

// ---------- Roll forward ----------
function openRollForward() {
  const basis = Math.max(1, S.settings.nextBasis === 'Wk 2' ? weeks() - 2 : weeks() - 1);
  const o = $('#overlay'); o.className = '';
  const newStart = {};
  S.program.forEach((ex) => { newStart[ex.id] = byReps(ex) ? repsFor(ex, basis) : loadFor(ex, basis); });
  const startDate = mondayOnOrAfter(todayIso());
  const close = () => { o.replaceChildren(); };
  const wrap = h('div', { class: 'g-wrap' });
  wrap.append(h('div', { class: 'top' }, h('button', { class: 'back', onclick: close }, '✕ Close')));
  wrap.append(h('h1', {}, `Start cycle ${S.cycle + 1}`));
  wrap.append(h('div', { class: 'sub' }, `New starting targets come from your Week ${basis} loads. Adjust any lift before you confirm.`));
  const card = h('div', { class: 'card', style: 'margin-top:12px' });
  S.program.forEach((ex, i) => {
    card.append(h('div', { class: 'row', style: `padding:8px 0;${i ? 'border-top:1px solid var(--line);' : ''}` },
      h('div', { class: 'grow' }, h('div', { class: 'b small' }, ex.name), h('div', { class: 'small muted' }, byReps(ex) ? `Start reps. Was ${ex.repStart}` : `Was ${fmtLoad(ex, ex.start)}`)),
      h('input', { class: 'inp', style: 'width:100px', type: 'number', inputmode: 'decimal', step: 'any', value: newStart[ex.id], id: `rf-${ex.id}` })));
  });
  wrap.append(card);
  wrap.append(h('div', { class: 'field' }, h('label', {}, 'Cycle start date (Monday)'), h('input', { class: 'inp text', type: 'date', id: 'rf-date', value: startDate })));
  wrap.append(h('div', { class: 'field' }, h('label', {}, 'Cycle length in weeks (including the deload)'), h('input', { class: 'inp text', type: 'number', inputmode: 'numeric', id: 'rf-weeks', value: weeks() })));
  wrap.append(h('div', { class: 'g-btns' }, h('button', { class: 'btn primary', onclick: () => {
    archiveCycle();
    S.weekOffset = 0; S.planned = [];
    S.program.forEach((ex) => {
      const v = num($(`#rf-${ex.id}`).value);
      if (byReps(ex)) { ex.repStart = Math.round(v); ex.reps = String(ex.repStart); } else ex.start = v;
    });
    S.cycleWeeks = clampWeeks(num($('#rf-weeks').value)); S.cycle += 1; S.cycleStart = $('#rf-date').value || startDate; S.weekOverride = null; ui.week = null;
    save(); close(); toast(`Cycle ${S.cycle} started.`); go('#/');
  } }, `Begin cycle ${S.cycle + 1}`)));
  o.replaceChildren(wrap);
}

// ---------- Settings ----------
function viewSettings() {
  const v = h('div', {});
  v.append(h('h1', {}, 'Settings'));
  v.append(h('h2', {}, 'Cycle'));
  v.append(h('div', { class: 'card' },
    h('div', { class: 'field' }, h('label', {}, `Cycle ${S.cycle} start date (Monday of Week 1)`), h('input', { class: 'inp text', type: 'date', value: S.cycleStart, onchange: (e) => { if (e.target.value) { S.cycleStart = e.target.value; save(); } } })),
    h('div', { class: 'field' }, h('label', {}, 'Cycle length in weeks (including the deload)'), h('input', { class: 'inp text', type: 'number', inputmode: 'numeric', value: weeks(), onchange: (e) => { S.cycleWeeks = clampWeeks(num(e.target.value)); ui.week = null; save(); render(); } }),
      h('div', { class: 'small muted', style: 'margin-top:4px' }, `Deload week starts ${fmtDate(addDays(S.cycleStart, (weeks() - 1) * 7))}.`,
        (S.planned || []).map((p) => ` Next block starts ${fmtDate(p.cycleStart)}, with its deload ${fmtDate(addDays(p.cycleStart, (p.cycleWeeks - 1) * 7))}.`))),
    h('div', { class: 'field' }, h('label', {}, 'Week override (use if you miss a week)'),
      (() => { const s = h('select', { class: 'inp text', onchange: (e) => { S.weekOverride = e.target.value ? Number(e.target.value) : null; ui.week = null; save(); } },
        h('option', { value: '' }, 'Follow the calendar'), Array.from({ length: weeks() }, (_, i) => h('option', { value: i + 1 }, `Force week ${i + 1}`))); s.value = S.weekOverride || ''; return s; })()),
    h('button', { class: 'btn', onclick: () => { if (confirm('End this cycle now and set up the next one?')) openRollForward(); } }, 'End cycle and start the next')));

  v.append(h('h2', {}, 'Periodization'));
  const st = S.settings;
  v.append(h('div', { class: 'card' },
    h('div', { class: 'two' },
      h('div', { class: 'field' }, h('label', {}, 'Deload load factor'), h('input', { class: 'inp text', type: 'number', inputmode: 'decimal', step: '0.05', value: st.deloadLoad, onchange: (e) => { st.deloadLoad = num(e.target.value) || 0.9; save(); } })),
      h('div', { class: 'field' }, h('label', {}, 'Deload set factor'), h('input', { class: 'inp text', type: 'number', inputmode: 'decimal', step: '0.05', value: st.deloadSets, onchange: (e) => { st.deloadSets = num(e.target.value) || 0.6; save(); } }))),
    h('div', { class: 'field' }, h('label', {}, 'Next cycle starts from'),
      (() => { const s = h('select', { class: 'inp text', onchange: (e) => { st.nextBasis = e.target.value; save(); } }, h('option', { value: 'Wk 3' }, 'Peak week loads (faster)'), h('option', { value: 'Wk 2' }, 'Week before the peak (conservative)')); s.value = st.nextBasis; return s; })()),
    h('div', { class: 'field' }, h('label', {}, 'Target RPE: first week, peak week, deload'),
      h('div', { style: 'display:grid;grid-template-columns:repeat(3,1fr);gap:8px' }, [0, 2, 3].map((i) =>
        h('input', { class: 'inp', type: 'number', inputmode: 'decimal', step: '0.5', value: st.rpe[i], onchange: (e) => { st.rpe[i] = num(e.target.value); save(); } }))))));

  v.append(h('h2', {}, 'Backup'));
  v.append(h('div', { class: 'card' },
    h('div', { class: 'small muted', style: 'margin-bottom:10px' }, 'Your data lives only on this phone. Export a backup now and then, especially before changing phones or clearing Safari data.'),
    h('div', { class: 'g-btns' },
      h('button', { class: 'btn primary', onclick: exportJSON }, 'Export backup (JSON)'),
      h('button', { class: 'btn', onclick: exportCSV }, 'Export set history (CSV)'),
      h('button', { class: 'btn', onclick: () => $('#importfile').click() }, 'Import backup'),
      h('input', { id: 'importfile', type: 'file', accept: '.json,application/json', style: 'display:none', onchange: importJSON }))));

  v.append(h('h2', {}, 'Danger zone'));
  v.append(h('div', { class: 'card' }, h('button', { class: 'btn danger', onclick: () => {
    if (confirm('Erase ALL data on this device? This cannot be undone. Export a backup first.')) { S = defaultState(); save(); ui.week = null; toast('All data erased.'); go('#/'); }
  } }, 'Erase all data')));
  v.append(h('div', { class: 'small muted', style: 'text-align:center;margin-top:16px' }, 'Train · data stored on this device'));
  return v;
}
async function shareOrDownload(name, text, type) {
  const file = new File([text], name, { type });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a); a.click(); a.remove();
}
function exportJSON() { shareOrDownload(`train-backup-${todayIso()}.json`, JSON.stringify(S, null, 2), 'application/json'); }
function exportCSV() {
  const rows = [['date', 'cycle', 'week', 'session', 'exercise', 'set', 'weight', 'reps', 'done', 'note']];
  for (const [k, l] of Object.entries(S.logs)) {
    const [cy, wk, sid] = k.split('-');
    for (const [exId, d] of Object.entries(l.ex || {})) {
      const ex = exById(exId);
      d.sets.forEach((s, i) => rows.push([l.date || '', cy, wk, sid, ex ? ex.name : exId, i + 1, s.w, s.r, s.done ? 1 : 0, i === 0 ? d.note : '']));
    }
    Object.keys(l.mob || {}).forEach((id) => rows.push([l.date || '', cy, wk, sid, id, '', '', '', 1, '']));
  }
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  shareOrDownload(`train-history-${todayIso()}.csv`, csv, 'text/csv');
}
function importJSON(e) {
  const f = e.target.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const s = JSON.parse(r.result);
      if (!s || !s.program || !s.settings || !s.logs) throw new Error('Not a Train backup file.');
      if (!confirm('Replace all data on this device with this backup?')) return;
      S = migrate(s); save(); ui.week = null; toast('Backup restored.'); go('#/');
    } catch (err) { toast(String(err.message || err)); }
  };
  r.readAsText(f);
  e.target.value = '';
}

// ---------- boot ----------
startTick();
render();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
