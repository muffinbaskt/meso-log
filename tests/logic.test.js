// Logic tests for Meso Log. Run: node tests/logic.test.js
// Loads the first <script> block of ../index.html (the pure domain logic) and exercises it.
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const src = html.match(/<script>([\s\S]*?)<\/script>/)[1];
eval(src + `
;globalThis.T = {
  get S() { return S }, set S(v) { S = v },
  seedState, buildSession, applyMuscle, setDelta, distribute, planLoad, rirFor, ex, nextPending, planDone, planStats, brkGap,
  exHistory, lastPerf, loadMode, totOf, dayDiff, deriveSoreness, dueSoreness, trackWorked, normalize, today, e1rm, vsPlan, matchTargets, withType, makeEx, convertUnits, blankDays, syncDay, upgradeLib, libEx, LIB, quickMeso, isDl, unsafeBackup, setBodyweight, usesBw, ivlNext, applyMuscle, ssGroups, prioDelta, reorderItems, replaceItem, dropUntouched, noteDue, hasNote, filterEx, loggedIds, blankFilter, removeItem, parseHr, addHr, hrAvg, replanEx, planSet, explainMuscle, explainEx, srcIdx, reweigh, copyDays, pickDays, platesFor, recordOf, hrZone, recCycles, recoveryStats, untrackWorked, upgradeTpl, builtinTpls, TPL_V
};`);

let ok = 0, bad = 0;
const eq = (a, b, m) => {
  if (JSON.stringify(a) === JSON.stringify(b)) ok++;
  else { bad++; console.log('FAIL', m, JSON.stringify(a), '!=', JSON.stringify(b)); }
};
// The original Upper / Lower sample, kept as a fixture so the end-to-end checks stay the same.
const UL = [
  { name: 'Upper A', weekday: 0, items: [['bench-press-wide-grip', 4], ['pullup-parallel-grip', 3], ['dumbbell-shoulder-press', 3], ['cable-triceps-pushdown-bar', 3], ['dumbbell-curl-alternating', 3]] },
  { name: 'Lower A', weekday: 1, items: [['back-squat', 3], ['romanian-deadlift', 3], ['leg-extension', 3], ['standing-calf-raise', 3]] },
  { name: 'Upper B', weekday: 3, items: [['seated-cable-row', 3], ['incline-dumbbell-press', 3], ['dumbbell-lateral-raise', 3], ['overhead-cable-triceps-extension', 3], ['concentration-curl', 3], ['dumbbell-bent-over-shrug', 2]] },
  { name: 'Lower B', weekday: 4, items: [['leg-press', 3], ['lying-leg-curl', 3], ['hip-thrust-barbell', 3], ['seated-calf-raise', 3], ['cable-crunch', 3]] }]
  .map(d => ({ ...d, items: d.items.map(([exId, sets]) => ({ exId, sets })) }));
const dstr = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

T.S = T.seedState(); T.normalize();

// ---- target RIR ladder ----
eq([1, 2, 3, 4, 5].map(w => T.rirFor({ weeks: 5 }, w)), [3, 2, 1, 0, 5], 'rir 5 weeks (last is deload)');
eq([1, 2, 3, 4, 5, 6].map(w => T.rirFor({ weeks: 6 }, w)), [3, 2, 2, 1, 0, 5], 'rir 6 weeks');
eq([1, 2, 3, 4, 5].map(w => T.rirFor({ weeks: 5, style: 'test' }, w)), [0.5, 2, 1, 0, 5], 'test week, 5 weeks');
eq([1, 2, 3, 4].map(w => T.rirFor({ weeks: 4, style: 'test' }, w)), [0.5, 2, 0, 5], 'test week, 4 weeks');
eq([1, 2, 3, 4, 5, 6].map(w => T.rirFor({ weeks: 6, style: 'test' }, w)), [0.5, 2, 1, 1, 0, 5], 'test week, 6 weeks');
eq([1, 2, 3, 4, 5, 6, 7, 8].map(w => T.rirFor({ weeks: 8, style: 'test' }, w)), [0.5, 2, 2, 1, 1, 0, 0, 5], 'test week, 8 weeks: two weeks at each level');
{ const e = { lo: 8, hi: 12, inc: 5 };
  // 140 x 10 at 0-1 RIR in the test week, planned for week 2 at 2 RIR: same weight, fewer reps than the test.
  eq(T.planLoad(e, { tot: 140, r: 10, rir: 0.5 }, 2, false), { w: 140, r: 9 }, 'week 2 after a test week backs off to 2 RIR');
  eq(T.planLoad(e, { tot: 140, r: 10, rir: 3 }, 0.5, false).r > 10, true, 'test week after a standard block asks for more reps'); }

// ---- set changes ----
eq(T.setDelta(0, 1, 1), 0, 'never sore adds nothing (soreness can come from another day)');
eq(T.setDelta(1, 1, 1), 0, 'recovered early adds nothing');
eq(T.setDelta(2, 1, 1), 0, 'just in time');
eq(T.setDelta(3, 1, 1), -1, 'still sore takes 1 off');
eq(T.setDelta(2, 1, 2), -1, 'last volume pushed limits');
eq(T.setDelta(3, 1, 3), -3, 'still sore + too much');
eq(T.setDelta(0, 0, 0), 2, 'not enough + low pump while fresh');
eq(T.setDelta(2, null, null), 0, 'no previous ratings');
eq(T.distribute([3, 3], 2), [4, 4], 'add spreads');
eq(T.distribute([4, 2], 1), [4, 3], 'add goes to smallest');
eq(T.distribute([3, 2], -2), [2, 1], 'remove comes from largest (5 sets -> 3)');
eq(T.distribute([1, 1], -3), [1, 1], 'floor of 1 set');
eq(T.distribute([6, 6], 2), [6, 6], 'cap of 6 sets');
eq(T.distribute([2], 3), [3], 'one exercise moves at most 1 set (deadlift 2 never jumps to 5)');
eq(T.distribute([3, 3], -3), [2, 2], 'removals capped at 1 per exercise too');
eq(T.distribute([2, 3, 3], 2), [3, 4, 3], 'adds still go to the smallest first');

// ---- weight and rep progression, total-weight mode ----
const e = { lo: 8, hi: 12, inc: 5, bw: false };
const mT = { side: false, bar: 0 };
eq(T.planLoad(e, null, 3, false, mT), { w: null, r: 10 }, 'no history');
eq(T.planLoad(e, { tot: 100, r: 10, rir: 3 }, 2, false, mT), { w: 100, r: 11 }, 'hold weight, +1 rep');
eq(T.planLoad(e, { tot: 100, r: 12, rir: 1 }, 0, false, mT), { w: 105, r: 11 }, 'step up past top of range');
eq(T.planLoad(e, { tot: 100, r: 12, rir: 0 }, 3, false, mT), { w: 100, r: 9 }, 'fresh block restarts at 3 RIR');
// recovery week session: first exercise per muscle, 1-2 sets
{ const keep = T.S; T.S = T.seedState(); T.normalize();
  const m = { id: 'rw', weeks: 5, start: '2026-10-26', days: [{ name: 'L', items: [['back-squat', 4], ['leg-extension', 3], ['romanian-deadlift', 2], ['standing-calf-raise', 3]].map(([exId, sets]) => ({ exId, sets })) }], sessions: {}, created: 9 };
  T.S.mesos.push(m); const s = T.buildSession(m, 5, 0), w1 = T.buildSession(m, 1, 0);
  const mus = s.exs.map(x => T.ex(x.exId).muscle);
  eq([new Set(mus).size === mus.length, s.exs.length < w1.exs.length], [true, true], 'recovery week keeps one exercise per muscle');
  eq(s.exs.every(x => x.sets.length >= 1 && x.sets.length <= 2), true, 'recovery week has 1-2 sets');
  T.S = keep; }
eq(T.planLoad(e, { tot: 100, r: 10, rir: 1 }, 5, true, mT), { w: 75, r: 4 }, 'recovery week: 75% weight, reps at 40%');
eq(T.planLoad({ ...e, bw: true }, { tot: 214, r: 10, rir: 1 }, 5, true, mT), { w: 214, r: 4 }, 'bodyweight recovery week cuts reps to 40%');

// ---- weight entry: one end vs total ----
const bench = T.ex('bench-press-wide-grip'), curl = T.ex('dumbbell-curl-alternating'), pullup = T.ex('pullup-parallel-grip');
eq(T.loadMode(bench), { side: false, bar: 0 }, 'new users enter barbell weight as total');
eq(T.S.prefs.needsSetup, true, 'new users get the setup sheet');
T.S.prefs.barLoad = 'side';
eq(T.loadMode(bench), { side: true, bar: 45 }, 'one end pref uses the 45 bar');
eq(T.loadMode(curl), { side: false, bar: 0 }, 'dumbbell is total');
eq(T.loadMode(pullup), { side: false, bar: 0, bwo: true, abw: T.S.prefs.bw }, 'bodyweight-only uses bodyweight');
T.S.prefs.barLoad = 'total'; eq(T.loadMode(bench), { side: false, bar: 0 }, 'global pref total'); T.S.prefs.barLoad = 'side';
eq(T.loadMode({ ...bench, load: 'total' }), { side: false, bar: 0 }, 'per-exercise override total');
eq(T.loadMode({ ...curl, load: 'side', bar: 20 }), { side: true, bar: 20 }, 'per-exercise override one end + custom bar');
eq(T.totOf({ side: true, bar: 45 }, 25), 95, '25 per end + 45 bar = 95');
eq(T.totOf({ side: false }, 95), 95, 'total passes through');
const mS = { side: true, bar: 45 };
const pT = T.planLoad(e, { tot: 95, r: 10, rir: 3 }, 2, false, mT);
const pS = T.planLoad({ ...e, inc: 5 }, { tot: 95, r: 10, rir: 3 }, 2, false, mS);
eq(pT.r, pS.r, 'same reps in either mode');
eq(pS.w, (pT.w - 45) / 2, 'same total in either mode');
const bS = T.planLoad({ ...e, inc: 5 }, { tot: 95, r: 12, rir: 1 }, 0, false, mS);
eq(45 + 2 * bS.w, 100, 'a 5 lb step adds 5 total, 2.5 on each end');
eq(bS.w, 27.5, 'one end goes 25 -> 27.5');
eq(T.planLoad({ lo: 6, hi: 10, inc: 10 }, { tot: 185, r: 10, rir: 1 }, 0, false, mS), { w: 72.5, r: 10 }, 'a 10 lb library step still moves one end by 2.5 (70 -> 72.5)');
const dS = T.planLoad({ ...e, inc: 5 }, { tot: 145, r: 10, rir: 1 }, 5, true, mS);
eq(dS.w >= 0, true, 'per-end deload never negative');
eq(T.e1rm(T.totOf({ side: true, bar: 45 }, 25), 10) > T.e1rm(25, 10) * 3, true, 'one end read as total would understate strength');
// landmine: only one end loaded
eq(T.totOf({ side: true, lm: true, bar: 45 }, 60), 105, 'landmine total = bar + one end');
const mL = { side: true, lm: true, bar: 45 };
const lL = T.planLoad({ ...e, inc: 5 }, { tot: 105, r: 12, rir: 1 }, 0, false, mL);
eq(lL.w, 62.5, 'landmine step adds 2.5 to the end');
eq(T.planLoad({ ...e, inc: 5 }, { tot: 102.5, r: 10, rir: 3 }, 2, false, mS).w % 2.5, 0, 'one end snaps to 2.5 (no 28.75)');
eq(T.loadMode({ ...bench, load: 'lm', bar: 45 }), { side: true, bar: 45, lm: true }, 'landmine load mode');
// weighted bodyweight: added weight snaps to the step when bodyweight drifted
{ const ePl = { lo: 8, hi: 12, inc: 5, bw: true, plus: true };
  const p1 = T.planLoad(ePl, { tot: 255, r: 9, rir: 1, pr: 9, ptot: 255 }, 0, false, { side: false, bar: 0, plus: true, abw: 212 });
  eq(p1.w % 5, 0, 'added weight is a multiple of the step (no 43 lb)');
  const p0 = T.planLoad(ePl, { tot: 255, r: 9, rir: 1, pr: 9, ptot: 255 }, 0, false, { side: false, bar: 0, plus: true, abw: 215 });
  eq(p0.w, 40, 'same bodyweight keeps 40 added'); }

// ---- end to end: sessions, history, next week ----
T.S = T.seedState(); T.normalize();
T.S.prefs.barLoad = 'side';   // these checks cover one-end entry
const m = { id: 'm1', name: 't', weeks: 5, start: '2026-10-26', days: JSON.parse(JSON.stringify(UL)), sessions: {}, created: 1, template: 'x' };
T.S.mesos.push(m); T.S.activeMeso = 'm1';
const s1 = T.buildSession(m, 1, 0); m.sessions['1-0'] = s1;
const bx = s1.exs.find(x => x.exId === 'bench-press-wide-grip');
eq([bx.side, bx.bar], [true, 45], 'session exercise stores its entry mode');
eq(bx.sets.length, 4, 'template sets');
eq(s1.exs.find(x => x.exId === 'pullup-parallel-grip').sets[0].w, 200, 'bodyweight prefill');
bx.sets.forEach(t => { t.w = 25; t.r = 10; t.done = true; });
eq(T.lastPerf('bench-press-wide-grip', m, 999).tot, 95, 'last performance is total weight');
const h = T.exHistory('bench-press-wide-grip');
eq([h[0].top.w, h[0].top.tot, h[0].top.side], [25, 95, true], 'history keeps entered weight and total');
const s2 = T.buildSession(m, 2, 0);
const b2 = s2.exs.find(x => x.exId === 'bench-press-wide-grip');
eq([b2.sets[0].w, b2.sets[0].r], [25, 11], 'week 2 holds 25 per end, +1 rep');

// soreness changes sets, logged sets are protected
s1.fb.chest = { pump: 1, vol: 1, post: true }; s1.fb.biceps = { pump: 0, vol: 0, post: true };
s1.exs.forEach(x => x.sets.forEach(t => { t.done = true; t.w = t.w || 40; t.r = t.r || 10; }));
s1.done = true;
const s2b = T.buildSession(m, 2, 0);
s2b.fb.biceps = { sor: 0 }; T.applyMuscle(m, s2b, 'biceps');
eq(s2b.exs.find(x => x.exId === 'dumbbell-curl-alternating').sets.length, 4, 'low pump + not enough volume: +1 set, the most one exercise can move');
s2b.fb.chest = { sor: 3 }; T.applyMuscle(m, s2b, 'chest');
eq(s2b.exs[0].sets.length, 3, 'still sore: -1 set');
s2b.exs[0].sets[0].done = true; s2b.exs[0].sets[1].done = true; s2b.fb.chest = { sor: 3 }; T.applyMuscle(m, s2b, 'chest');
eq(s2b.exs[0].sets.length >= 2, true, 'logged sets are never removed');

// ---- soreness check-ins ----
const D = T.today();
T.S.track = {};
eq(T.dueSoreness().length, 0, 'nothing tracked');
T.trackWorked('chest'); eq(T.dueSoreness().length, 0, 'not due the day you train');
T.S.track.chest.workedOn = dstr(1); eq(T.dueSoreness().map(x => x.id), ['chest'], 'asked the day after');
T.S.track.chest.lastAsked = D; eq(T.dueSoreness().length, 0, 'only once per day');
T.S.track.chest.lastAsked = dstr(1); eq(T.dueSoreness().length, 1, 'yes yesterday: asked again today');
T.S.track.chest.status = 'healed'; eq(T.dueSoreness().length, 0, 'no: not asked again');
T.trackWorked('chest'); T.S.track.chest.workedOn = dstr(1); eq(T.dueSoreness().length, 1, 'trained again: asked again');

const tr = o => { T.S.track.back = { workedOn: dstr(7), status: 'open', asked: [], lastAsked: null, healedOn: null, ...o }; return T.deriveSoreness('back'); };
eq(tr({}), null, 'never asked: unknown, so the manual prompt shows');
eq(tr({ asked: [{ sore: true }] }), 3, 'still sore at next session');
eq(tr({ status: 'healed', healedOn: dstr(6), asked: [{ sore: false }] }), 0, 'said no on day one: never got sore');
eq(tr({ status: 'healed', healedOn: dstr(4), asked: [{ sore: true }, { sore: false }] }), 1, 'healed 3 days after, 7 day gap: early');
eq(tr({ workedOn: dstr(3), status: 'healed', healedOn: dstr(1), asked: [{ sore: true }, { sore: false }] }), 2, 'healed 2 days after, 3 day gap: just in time');
eq(tr({ workedOn: D, asked: [{ sore: true }] }), null, 'same-day session: unknown');
eq(T.dayDiff('2026-10-27', '2026-10-28'), 1, 'dayDiff');
eq(T.dayDiff('2026-02-28', '2026-03-01'), 1, 'dayDiff across a month');

// ---- saved data keeps its settings ----
T.S = { v: 1, prefs: { unit: 'lb', bw: 180, bar: 45, barLoad: 'side' }, exercises: [], templates: [], mesos: [], activeMeso: null };
T.normalize();
eq([T.S.prefs.barLoad, T.S.prefs.needsSetup], ['side', undefined], 'saved one-end pref is kept and no setup sheet');
T.S = { v: 1, prefs: { unit: 'lb', bw: 180 }, exercises: [], templates: [], mesos: [], activeMeso: null };
T.normalize();
eq(T.S.prefs.barLoad, 'total', 'missing pref falls back to total');

// ---- up / down icon against the plan ----
const tot = { side: false }, per = { side: true, bar: 45 };
eq(T.vsPlan(tot, { w: 100, r: 11, pw: 100, pr: 10, done: true }, 2), 'up', 'more reps at planned weight is up');
eq(T.vsPlan(tot, { w: 100, r: 10, pw: 100, pr: 10, done: true }, 2), null, 'hitting the plan exactly shows nothing');
eq(T.vsPlan(tot, { w: 100, r: 9, pw: 100, pr: 10, done: true }, 2), 'down', 'fewer reps at planned weight is down');
eq(T.vsPlan(tot, { w: 90, r: 10, pw: 100, pr: 10, done: true }, 2), 'down', 'less weight at planned reps is down');
{ // typed a lighter weight: reps are re-planned but capped at the top of the range; the icon must use the uncapped target
  const t = { w: 60, r: 12, pw: 60, pr: 12 };
  T.reweigh(per, t, 45, 1, 12);
  eq([t.pw, t.pr, Math.round(t.pe1 * 10) / 10], [45, 12, 236.5], 'back-off set at 45/end: reps capped at 12');
  eq([21, 22, 23].map(r => T.vsPlan(per, { ...t, w: 45, r, done: true }, 3, 1)), ['down', null, 'up'], '45 x 21 is below the real target (22), not up');
  eq(T.vsPlan(per, { ...t, w: 45, r: 21, done: true }, 3), 'up', 'without the week target it falls back to the capped plan'); }
eq(T.vsPlan(tot, { w: 100, r: 12, pw: 100, pr: 10, done: true }, 1), null, 'never in week 1');
eq(T.vsPlan(tot, { w: 100, r: 5, pw: 100, pr: 10, done: true }, 1), null, 'no down in week 1 either');
eq(T.vsPlan(tot, { w: 135, r: 10, pw: null, pr: 10, done: true }, 2), null, 'no planned weight, nothing to compare');
eq(T.vsPlan(tot, { w: 100, r: 5, pw: 100, pr: 10, done: false }, 2), null, 'unlogged sets show nothing');
eq(T.vsPlan(per, { w: 50, r: 10, pw: 45, pr: 10, done: true }, 3), 'up', 'one-end entry compares totals');

// ---- set types ----
{ const x = { sets: [{ w: 50, r: 14, pw: 50, pr: 12, done: true }, withTy({ w: 50, r: 12, pw: 50, pr: 12, done: false }, 'match'),
    withTy({ w: 50, r: 12, pw: 50, pr: 12, done: false }, 'myo'), withTy({ w: 50, r: 9, pw: 50, pr: 12, done: true }, 'match')] };
  eq(T.matchTargets(x), [1], 'only unlogged match sets change');
  eq([x.sets[1].r, x.sets[1].pr], [14, 14], 'match target becomes set 1 reps');
  eq(x.sets[2].r, 12, 'myorep keeps the normal target');
  eq(x.sets[3].r, 9, 'logged match set is left alone');
  x.sets[0].done = false; eq(T.matchTargets(x), [], 'nothing to match until set 1 is logged'); }
function withTy(t, ty) { return T.withType(t, ty); }
eq(T.withType({}, 'reg').ty, undefined, 'regular stores no type');
eq(T.withType({}, 'bogus').ty, undefined, 'unknown types are ignored');
{ // strength estimate prefers regular sets over myoreps
  T.S = T.seedState(); T.normalize();
  const mm = { id: 'm2', name: 't', weeks: 5, start: '2026-10-26', days: JSON.parse(JSON.stringify(UL)), sessions: {}, created: 2, template: 'x' };
  T.S.mesos.push(mm); T.S.activeMeso = 'm2';
  const exId = mm.days[0].items[0].exId;
  mm.sessions['1-0'] = { wk: 1, di: 0, key: '1-0', done: true, fb: {}, exs: [{ exId, side: false, bar: 0, planned: 2, base: 2,
    sets: [{ w: 100, r: 10, done: true }, { w: 100, r: 25, done: true, ty: 'myo' }] }] };
  eq(T.lastPerf(exId, mm, 100).r, 10, 'myorep total reps do not set the strength estimate');
  mm.sessions['1-0'].exs[0].sets[0].ty = 'myo';
  eq(T.lastPerf(exId, mm, 100).r, 25, 'all-myorep session still counts');
  mm.sessions['1-0'].exs[0].sets[1].ty = 'match';
  const nx = T.makeEx(mm, 2, 0, exId, 3);
  eq(nx.sets.map(t => t.ty), ['myo', 'match'], 'types carry to the same sets next week'); }

{ // each set is planned from the same set last time, so fatigue drop-offs carry over
  T.S = T.seedState(); T.normalize();
  const mm = { id: 'm3', name: 't', weeks: 5, start: '2026-10-26', days: JSON.parse(JSON.stringify(UL)), sessions: {}, created: 3, template: 'x', style: 'test' };
  T.S.mesos.push(mm); T.S.activeMeso = 'm3';
  const exId = mm.days[0].items[0].exId, e = T.ex(exId); e.lo = 8; e.hi = 15; e.inc = 5; e.load = 'total'; e.bw = false;
  mm.sessions['1-0'] = { wk: 1, di: 0, key: '1-0', done: true, fb: {}, exs: [{ exId, side: false, bar: 0, planned: 3, base: 3,
    sets: [{ w: 30, r: 11, done: true }, { w: 25, r: 11, done: true }, { w: 25, r: 11, done: true }] }] };
  const nx = T.makeEx(mm, 2, 0, exId, 3);
  eq(nx.sets.map(t => [t.w, t.r]), [[30, 10], [25, 10], [25, 10]], 'later sets follow their own last result');
  eq(nx.sets.map(t => [t.pw, t.pr]), [[30, 10], [25, 10], [25, 10]], 'planned values match');
  mm.sessions['1-0'].exs[0].sets[2].done = false;
  eq(T.makeEx(mm, 2, 0, exId, 3).sets.map(t => t.w), [30, 25, 25], 'an unlogged set follows the set before it');
  mm.sessions['1-0'].exs[0].planned = 4;
  eq(T.makeEx(mm, 2, 0, exId, 4).sets.map(t => t.w), [30, 25, 25, 25], 'an extra set copies the last one');
  mm.sessions['1-0'].exs[0].sets[0].done = false;
  eq(T.makeEx(mm, 2, 0, exId, 3).sets[0].w, 25, 'a first set with no result uses the best set'); }
{ // Recalculate plan re-plans only unlogged sets of an already saved workout
  T.S = T.seedState(); T.normalize();
  const mm = { id: 'm4', name: 't', weeks: 5, start: '2026-10-26', days: JSON.parse(JSON.stringify(UL)), sessions: {}, created: 4, template: 'x', style: 'test' };
  T.S.mesos.push(mm); T.S.activeMeso = 'm4';
  const exId = mm.days[0].items[0].exId, e = T.ex(exId); e.lo = 8; e.hi = 15; e.inc = 5; e.load = 'total'; e.bw = false;
  mm.sessions['1-0'] = { wk: 1, di: 0, key: '1-0', done: true, fb: {}, exs: [{ exId, side: false, bar: 0, planned: 3, base: 3,
    sets: [{ w: 30, r: 11, done: true }, { w: 25, r: 11, done: true }, { w: 25, r: 11, done: true }] }] };
  const old = { wk: 2, di: 0, key: '2-0', done: false, fb: {}, exs: [{ exId, side: false, bar: 0, planned: 4, base: 3,
    sets: [{ w: 30, r: 10, pw: 30, pr: 10, done: true }, { w: 30, r: 10, pw: 30, pr: 10, done: false, ty: 'myo' }, { w: 30, r: 10, pw: 30, pr: 10, done: false }, { w: 30, r: 10, pw: 30, pr: 10, done: false }] }] };
  mm.sessions['2-0'] = old;
  const x = old.exs[0];
  eq(T.replanEx(mm, old, x), 3, 'counts changed sets');
  eq(x.sets.map(t => [t.w, t.r, t.pw, t.pr]), [[30, 10, 30, 10], [25, 10, 25, 10], [25, 10, 25, 10], [25, 10, 25, 10]], 'unlogged sets follow their own last result');
  eq([x.sets.length, x.sets[1].ty, x.sets[0].done], [4, 'myo', true], 'keeps set count, types and logged sets');
  eq(T.replanEx(mm, old, x), 0, 'a second run changes nothing');
  x.side = true; x.bar = 0; x.sets[2].w = 99;
  T.replanEx(mm, old, x); eq(x.sets[2].w, 12.5, 'converts into per-end entry'); }
{ // per-set plans still follow bodyweight: added weight keeps the total load, bodyweight-only reps use the new bodyweight
  T.S = T.seedState(); T.normalize(); T.S.prefs.bw = 180;
  const mm = { id: 'm5', name: 't', weeks: 5, start: '2026-10-26', days: JSON.parse(JSON.stringify(UL)), sessions: {}, created: 5, template: 'x' };
  T.S.mesos.push(mm); T.S.activeMeso = 'm5';
  const exId = mm.days[0].items[0].exId, e = T.ex(exId); Object.assign(e, { lo: 5, hi: 15, inc: 5, bw: true, plus: true });
  mm.sessions['1-0'] = { wk: 1, di: 0, key: '1-0', done: true, fb: {}, exs: [{ exId, plus: true, abw: 180, side: false, bar: 0, planned: 2, base: 2,
    sets: [{ w: 45, r: 10, done: true }, { w: 25, r: 10, done: true }] }] };
  T.S.prefs.bw = 190;
  eq(T.makeEx(mm, 2, 0, exId, 2).sets.map(t => t.w), [35, 15], 'heavier: each set\'s added weight drops to keep its total');
  e.plus = false; const x = mm.sessions['1-0'].exs[0]; delete x.plus; x.bwo = true; x.sets[0].w = 180; x.sets[1].w = 180; x.sets[1].r = 8;
  const b = T.makeEx(mm, 2, 0, exId, 2);
  eq(b.sets.map(t => t.w), [190, 190], 'bodyweight-only sets use the new bodyweight');
  eq(b.sets[0].r > b.sets[1].r, true, 'and keep their own rep drop-off'); }
{ // bodyweight-only reps follow a bodyweight change, without drifting
  T.S = T.seedState(); T.normalize();
  const pu = T.S.exercises.find(e => e.bw && !e.plus && !e.assist);
  const s = { exs: [{ exId: pu.id, bwo: true, abw: 215, sets: [{ w: 215, r: 10, pw: 215, pr: 10, done: true }, { w: 215, r: 10, pw: 215, pr: 10 }, { w: 215, r: 7, pw: 215, pr: 8 }] }] };
  T.setBodyweight(s, 230, 2);
  const x = s.exs[0];
  eq(x.sets[1].w, 230, 'weight follows bodyweight');
  eq([x.sets[1].r, x.sets[1].pr], [7, 7], 'heavier means fewer reps (215x10 at 2 RIR -> 7 at 230)');
  eq([x.sets[2].r, x.sets[2].pr], [7, 5], 'reps typed over are kept, the plan still moves');
  eq([x.sets[0].w, x.sets[0].r], [215, 10], 'logged sets are untouched');
  T.setBodyweight(s, 220, 2); T.setBodyweight(s, 215, 2);
  eq(x.sets[1].pr, 10, 'changing back restores the original reps');
  T.setBodyweight(s, 230, null); eq([x.sets[1].w, x.sets[1].pr], [230, 10], 'deload (no RIR) changes the weight only'); }
{ // an added set gets its own position's plan, the same as Recalculate plan would give
  T.S = T.seedState(); T.normalize(); T.S.prefs.bw = 230;
  const mm = { id: 'm6', name: 't', weeks: 5, start: '2026-10-26', days: JSON.parse(JSON.stringify(UL)), sessions: {}, created: 6, template: 'x' };
  T.S.mesos.push(mm); T.S.activeMeso = 'm6';
  const exId = mm.days[0].items[0].exId, e = T.ex(exId); Object.assign(e, { lo: 5, hi: 20, inc: 5, bw: true }); delete e.plus; delete e.assist;
  mm.sessions['1-0'] = { wk: 1, di: 0, key: '1-0', done: true, fb: {}, exs: [{ exId, bwo: true, abw: 215, side: false, bar: 0, planned: 3, base: 3,
    sets: [{ w: 215, r: 12, done: true }, { w: 215, r: 9, done: true }, { w: 215, r: 7, done: true }] }] };
  const s = { wk: 2, di: 0, key: '2-0', done: false, fb: {}, exs: [T.makeEx(mm, 2, 0, exId, 1)] }, x = s.exs[0];
  x.sets = x.sets.slice(0, 1);
  const q = T.planSet(mm, s, x, 1);
  const fresh = T.makeEx(mm, 2, 0, exId, 3).sets;
  eq([q.w, q.r], [fresh[1].w, fresh[1].r], 'set 2 is planned from last time\'s set 2');
  eq(q.r < x.sets[0].pr, true, 'so it is not a copy of set 1');
  eq(T.planSet(mm, s, x, 5).r, fresh[2].r, 'past last time\'s sets it follows the last one'); }
{ // behind the scenes: explanations match what the rules did
  T.S = T.seedState(); T.normalize();
  const mm = { id: 'm7', name: 't', weeks: 5, start: '2026-10-26', days: JSON.parse(JSON.stringify(UL)), sessions: {}, created: 7, template: 'x', style: 'test', prio: {} };
  T.S.mesos.push(mm); T.S.activeMeso = 'm7';
  const exId = mm.days[0].items[0].exId, e = T.ex(exId), mu = e.muscle; Object.assign(e, { lo: 8, hi: 15, inc: 5, bw: false, load: 'total' });
  mm.sessions['1-0'] = { wk: 1, di: 0, key: '1-0', done: true, date: '2026-11-10', fb: { [mu]: { sor: 1, pump: 0, vol: 0 } }, exs: [{ exId, side: false, bar: 0, planned: 3, base: 3,
    sets: [{ w: 30, r: 11, done: true }, { w: 25, r: 11, done: true }, { w: 25, r: 11, done: true }] }] };
  const s = T.buildSession(mm, 2, 0); s.fb[mu] = { sor: 0, auto: true }; T.applyMuscle(mm, s, mu);
  const em = T.explainMuscle(mm, s, mu);
  eq(em.parts.map(p => [p.k, p.v]), [['sor', 0], ['vol', 1], ['pump', 1]], 'parts: soreness, volume, low pump');
  eq([em.total, em.applied], [2, 2], 'total matches what was applied');
  eq([em.auto, em.prev.date], [true, '2026-11-10'], 'source and last workout');
  mm.prio[mu] = 'maint'; s.fb[mu] = { sor: 3 }; eq(T.explainMuscle(mm, s, mu).total, T.prioDelta(T.setDelta(3, 0, 0), 'maint', 3, 0), 'priority step matches prioDelta');
  const x = s.exs.find(z => z.exId === exId), ee = T.explainEx(mm, s, x);
  eq([ee.from.wk, ee.from.date, ee.best.rir], [1, '2026-11-10', 0.5], 'numbers come from last time');
  eq(ee.sets.slice(0, 3).map(q => [q.j, q.plan.w, q.plan.r]), [[0, 30, 10], [1, 25, 10], [2, 25, 10]], 'each set shows its source and plan');
  eq([ee.sets.length, ee.sets[3].j], [4, 2], 'one exercise gains at most 1 set; the extra set follows the last set');
  eq([T.srcIdx([null, {}, null], 2), T.srcIdx([null], 0)], [1, -1], 'srcIdx finds the nearest earlier result'); }
{ // typing a new weight re-plans the reps at the same estimated max
  const x = { side: false, bar: 0 }, t = { w: 60, r: 10, pw: 60, pr: 10 };
  eq(T.reweigh(x, t, 55, 2, 15), true, 'changes the set');
  eq([t.w, t.pw, t.r, t.pr], [60, 55, 14, 14], 'lighter: 60x10 at 2 RIR -> 55x14 (the weight input itself is set by the caller)');
  T.reweigh(x, t, 45, 2, 15); eq(t.r, 15, 'stops at the top of the rep range (formula says 24)');
  T.reweigh(x, t, 65, 2, 15); eq(t.r, 7, 'heavier: fewer reps (65x7)');
  T.reweigh(x, t, 60, 2, 15); eq(t.r, 10, 'going back restores the planned reps, no drift');
  const typed = { w: 60, r: 8, pw: 60, pr: 10 }; eq(T.reweigh(x, typed, 45, 2), false, 'reps typed over are left alone');
  eq(T.reweigh(x, { w: 60, r: 10, pw: 60, pr: 10, done: true }, 45, 2), false, 'logged sets are left alone');
  eq(T.reweigh(x, { w: 60, r: 10, pw: 60, pr: 10 }, 45, null), false, 'no target (deload) = weight only');
  eq(T.reweigh({ bwo: true, abw: 200 }, { w: 200, r: 10, pw: 200, pr: 10 }, 210, 2), false, 'bodyweight-only is handled by the bodyweight box');
  const sd = { side: true, bar: 45 }, u = { w: 45, r: 10, pw: 45, pr: 10 }; T.reweigh(sd, u, 35, 2);
  eq(u.r, 17, 'per-end entry works on the total (135x10 -> 115x17)');
  const pl = { plus: true, abw: 200 }, q = { w: 25, r: 8, pw: 25, pr: 8 }; T.reweigh(pl, q, 0, 2);
  eq(q.r, 13, 'added weight down to 0 still re-plans on the total (225x8 -> 200x13)'); }
// ---- lb / kg conversion ----
{ const mk = () => ({ v: 1, prefs: { unit: 'lb', bw: 180, bar: 45, barLoad: 'side' },
    exercises: [{ id: 'a', inc: 5, bar: 35 }, { id: 'b', inc: 2.5 }, { id: 'c', inc: 5, bar: 50 }], templates: [], track: {}, activeMeso: 'm',
    mesos: [{ id: 'm', sessions: { '1-0': { exs: [{ exId: 'a', side: true, bar: 45, sets: [{ w: 135, r: 8, pw: 135, pr: 8, done: true }, { w: null, r: 8, pw: null, pr: 8 }] }] } } }] });
  const st = T.convertUnits(mk(), 'kg'), x = st.mesos[0].sessions['1-0'].exs[0];
  eq(st.prefs.unit, 'kg', 'unit switches');
  eq(Math.round(x.sets[0].w * 100) / 100, 61.23, '135 lb logged becomes 61.23 kg');
  eq(Math.round(st.prefs.bw * 10) / 10, 81.6, 'bodyweight converts');
  eq([st.prefs.bar, st.exercises[0].bar], [20, 15], 'standard bars swap 45 to 20, 35 to 15');
  eq(Math.round(st.exercises[2].bar * 100) / 100, 22.68, 'non-standard bar converts exactly');
  eq([st.exercises[0].inc, st.exercises[1].inc], [2.5, 1.25], 'weight steps halve');
  eq(x.sets[1].w, null, 'empty weights stay empty');
  eq(Math.round(x.bar * 100) / 100, 20.41, 'logged bar converts exactly so totals stay true');
  const back = T.convertUnits(st, 'lb'), xb = back.mesos[0].sessions['1-0'].exs[0];
  eq(Math.abs(xb.sets[0].w - 135) < 1e-9 && Math.abs(xb.bar - 45) < 1e-9 && Math.abs(back.prefs.bw - 180) < 1e-9, true, 'switching back restores exact numbers');
  eq([back.prefs.bar, back.exercises[0].inc, back.exercises[1].inc, back.exercises[0].bar], [45, 5, 2.5, 35], 'settings round-trip');
  eq(T.planLoad({ lo: 8, hi: 12, inc: 2.5 }, { tot: 61.2349, r: 8, rir: 3 }, 2, false).w, 61.25, 'suggestions after a switch snap to 0.25');
  const same = mk(); T.convertUnits(same, 'lb'); eq(same.mesos[0].sessions['1-0'].exs[0].sets[0].w, 135, 'same unit is a no-op'); }

// ---- blank mesocycles ----
eq(T.blankDays(3).map(d => [d.name, d.weekday, d.items.length]), [['Day 1', 0, 0], ['Day 2', 2, 0], ['Day 3', 4, 0]], 'blank days spread over the week');
eq([1, 2, 3, 4, 5, 6, 7].map(n => T.blankDays(n).length), [1, 2, 3, 4, 5, 6, 7], 'any number of days');
{ T.S = T.seedState(); T.normalize();
  const bm = { id: 'b', name: 'b', weeks: 4, start: '2026-11-02', days: T.blankDays(2), sessions: {}, created: 3, template: 'Blank', blank: true };
  T.S.mesos.push(bm);
  const s1 = T.buildSession(bm, 1, 0); eq(s1.exs.length, 0, 'blank day starts empty');
  s1.exs.push(T.makeEx(bm, 1, 0, 'bench-press-barbell', 3), T.makeEx(bm, 1, 0, 'barbell-row', 4)); T.syncDay(bm, s1);
  eq(T.buildSession(bm, 2, 0).exs.map(x => [x.exId, x.sets.length]), [['bench-press-barbell', 3], ['barbell-row', 4]], 'added exercises carry to next week');
  eq(T.buildSession(bm, 2, 1).exs.length, 0, 'other days are unaffected');
  s1.exs.reverse(); T.syncDay(bm, s1); eq(bm.days[0].items.map(i => i.exId), ['barbell-row', 'bench-press-barbell'], 'order carries too');
  const tm = { days: [{ items: [{ exId: 'x', sets: 3 }] }] }; T.syncDay(tm, { di: 0, exs: [] }); eq(tm.days[0].items.length, 1, 'template blocks never change their days'); }

// ---- exercise library ----
{ T.S = T.seedState(); T.normalize();
  eq(T.S.exercises.length, T.LIB.length, 'new users get the whole library');
  eq(new Set(T.S.exercises.map(e => e.id)).size, T.S.exercises.length, 'library ids are unique');
  eq(['ab-wheel', 'burpee', 'curl-machine', 'bodyweight-squat-2-3'].some(id => T.ex(id)), false, 'custom exercises from the other app are left out');
  eq(T.ex('bench-press-barbell').name, 'Bench Press (Medium Grip)', 'old ids keep working under the new name');
  eq([T.S.templates.length, T.S.templates.some(t => t.id === 'tpl-6day')], [7, false], 'new users get the 7 built-ins, not the owner plan');
  eq(UL.every(d => d.items.every(i => T.ex(i.exId))), true, 'the old sample\'s exercises are all still in the library');
  // An older account: old default names, a renamed built-in, a custom exercise, and logged history.
  const old = { v: 1, prefs: { unit: 'kg', bw: 80 }, exercises: [
      { id: 'barbell-row', name: 'Barbell Row', muscle: 'back', equip: 'Barbell', lo: 6, hi: 10, inc: 2.5 },
      { id: 'face-pull', name: 'My Face Pulls', muscle: 'shoulders', equip: 'Cable', lo: 12, hi: 20, inc: 2.5 },
      { id: 'hack-squat', name: 'Hack Squat', muscle: 'quads', equip: 'Machine', lo: 6, hi: 8, inc: 5 },
      { id: 'my-thing', name: 'Pec Dec Flye', muscle: 'chest', equip: 'Machine', lo: 10, hi: 15, inc: 5 }],
    templates: [], mesos: [], activeMeso: null, track: {} };
  eq(T.upgradeLib(old), true, 'old library upgrades');
  const by = id => old.exercises.find(e => e.id === id);
  eq(by('barbell-row').name, 'Barbell Bent Over Row', 'untouched built-in gets its new name');
  eq(by('face-pull').name, 'My Face Pulls', 'a name the user changed is kept');
  eq([by('hack-squat').lo, by('hack-squat').hi], [6, 8], 'user settings are never overwritten');
  eq(old.exercises.filter(e => e.name.toLowerCase() === 'pec dec flye').length, 1, 'no duplicate of an exercise the user already made');
  eq(by('arnold-press').inc, 2.5, 'added exercises use kg steps for kg users');
  eq(!!by('bodyweight-squat'), true, 'an old account gets later additions too');
  eq(T.upgradeLib(old), false, 'upgrade runs once');
  const n = old.exercises.length; old.exercises = old.exercises.filter(e => e.id !== 'arnold-press'); T.upgradeLib(old);
  eq(old.exercises.length, n - 1, 'a deleted exercise does not come back'); }
{ // assisted machines: entered weight is assistance, so less assistance is progress
  T.S = T.seedState(); T.normalize(); T.S.prefs.bw = 200;
  const a = T.ex('assisted-pullup-normal-grip');
  eq([a.assist, a.bw], [true, false], 'assisted exercises are flagged');
  const mode = T.loadMode(a); eq(mode, { side: false, bar: 0, assist: true, abw: 200 }, 'assisted load mode uses bodyweight');
  eq(T.totOf(mode, 60), 140, 'load moved = bodyweight - assistance');
  const p = T.planLoad(a, { tot: 140, r: 14, rir: 0 }, 0, false, mode);
  eq(p.w < 60, true, 'beating the top of the range means less assistance');
  eq(T.planLoad(a, { tot: 140, r: 10, rir: 2 }, 2, false, mode).w, 60, 'holds assistance while reps climb');
  eq(T.planLoad(a, { tot: 195, r: 14, rir: 0 }, 0, false, mode).w >= 0, true, 'assistance never goes below zero');
  eq(T.vsPlan(mode, { w: 50, r: 10, pw: 60, pr: 10, done: true }, 2), 'up', 'less assistance than planned is up'); }

// ---- bodyweight exercises ----
{ T.S = T.seedState(); T.normalize(); T.S.prefs.bw = 200;
  const wp = T.ex('pullup-weighted-normal-grip'), pu = T.ex('pullup-parallel-grip');
  eq([wp.plus, wp.bw, !!pu.plus], [true, true, false], 'weighted bodyweight exercises take added weight');
  const mp = T.loadMode(wp); eq(T.totOf(mp, 25), 225, 'total = bodyweight + added');
  eq(T.planLoad(wp, null, 3, false, mp).w, 0, 'first time starts with nothing added');
  eq(T.planLoad(wp, { tot: 225, r: 10, rir: 2 }, 2, false, mp).w, 25, 'holds the same total');
  const mb = T.loadMode(pu);
  eq(T.planLoad(pu, { tot: 200, r: 8, rir: 3 }, 2, false, mb), { w: 200, r: 8, rf: 8.5 }, 'bodyweight-only progresses by reps (half speed), never adds weight');
  // half speed: hitting the plan each week gives +1 rep every other week
  let lp = { tot: 200, r: 8, rir: 3, pr: 8, ptot: 200 }, got = [];
  for (const t of [2, 1, 0]) { const q = T.planLoad(pu, lp, t, false, mb); got.push(q.r); lp = { tot: 200, r: q.r, rir: t, pr: q.r, prf: q.rf, ptot: 200 }; }
  eq(got, [8, 9, 9], 'bodyweight: 8 at 3 left → 8, 9, 9 as the tank drops 2, 1, 0 (half a rep per step)');
  eq(T.planLoad(pu, { tot: 200, r: 10, rir: 3, pr: 8, ptot: 200 }, 2, false, mb).r, 9, 'reps above the plan count half: 10 done vs 8 planned → 9 + half step');
  eq(T.planLoad(pu, { tot: 200, r: 6, rir: 3, pr: 8, ptot: 200 }, 2, false, mb).r, 6, 'reps below the plan count fully');
  eq(T.planLoad(pu, { tot: 200, r: 8, rir: 2, pr: 8, prf: 9.5, ptot: 200 }, 1, false, mb).r, 8, 'a stale hidden half rep (does not match the shown plan) is ignored');
  eq(T.planLoad(wp, { tot: 225, r: 8, rir: 3, pr: 8, ptot: 225 }, 2, false, mp), { w: 25, r: 8, rf: 8.5 }, 'weighted pull-ups use half speed too');
  const bench = T.ex('bench-press-wide-grip');
  eq(T.planLoad(bench, { tot: 135, r: 8, rir: 3, pr: 8, ptot: 135 }, 2, false, T.loadMode(bench)).r, 9, 'other exercises keep the normal speed');
  eq(T.planLoad(pu, { tot: 200, r: 14, rir: 0 }, 0, false, mb).w, 200, 'even past the top of the range');
  // A session with all three kinds, then bodyweight goes up 5.
  const s = { exs: [
    { exId: wp.id, plus: true, abw: 200, sets: [{ w: 25, pw: 25, r: 8, done: true }, { w: 25, pw: 25, r: 8 }] },
    { exId: pu.id, bwo: true, abw: 200, sets: [{ w: 200, pw: 200, r: 9 }] },
    { exId: 'assisted-dip', assist: true, abw: 200, sets: [{ w: 60, pw: 60, r: 10 }] },
    { exId: 'barbell-bent-over-row', sets: [{ w: 135, pw: 135, r: 8 }] }] };
  eq(T.usesBw(s), true, 'session uses bodyweight');
  T.setBodyweight(s, 205);
  eq([s.exs[0].sets[1].w, s.exs[0].sets[1].pw, s.exs[0].sets[0].w], [20, 20, 25], 'heavier: added weight drops, logged sets untouched');
  eq(s.exs[1].sets[0].w, 205, 'bodyweight-only takes the new bodyweight');
  eq(s.exs[2].sets[0].w, 65, 'heavier: more assistance keeps the load');
  eq(s.exs[3].sets[0].w, 135, 'other exercises unchanged');
  T.setBodyweight(s, 240); eq(s.exs[0].sets[1].w, 0, 'added weight never goes below zero');
  eq(T.usesBw({ exs: [{ sets: [] }] }), false, 'no bodyweight exercises, no prompt');
  const s2 = { exs: [{ exId: wp.id, plus: true, abw: 200, sets: [{ w: 22.5, pw: 22.5, r: 8 }] }] }; T.setBodyweight(s2, 200);
  eq(s2.exs[0].sets[0].w, 22.5, 'same bodyweight leaves weights exactly as they are');
  const old = { v: 1, libv: 2, prefs: {}, exercises: [{ ...wp, plus: undefined }, { ...T.ex('pushup-weighted-narrow-grip'), plus: undefined, equip: 'Weighted vest' }], templates: [], mesos: [] };
  T.upgradeLib(old); eq([old.exercises[0].plus, old.exercises[1].plus], [true, undefined], 'upgrade flags untouched weighted exercises only'); }

// ---- interval (EMOM) exercises ----
{ const done = tg => tg.map(r => ({ pr: r, r, done: true }));
  eq(T.ivlNext(null, 10, 10), [10, 10, 10, 10, 10, 10, 10, 10, 10, 10], 'first time: every round at the starting reps');
  let tg = [10, 10, 10, 10, 10, 10, 10, 10, 10, 10]; const totals = [];
  for (let w = 0; w < 6; w++) { tg = T.ivlNext(done(tg), 10, 10); totals.push(tg.reduce((a, b) => a + b, 0)); }
  eq(totals, [102, 104, 106, 108, 110, 112], 'adds 2 reps a week, base goes up when every round has the extra rep');
  eq(T.ivlNext(done([10, 10, 10, 10, 10, 10, 10, 10, 11, 11]), 10, 10), [10, 10, 10, 10, 10, 10, 11, 11, 11, 11], 'the extra reps grow from the end');
  const missed = [10, 10, 10, 10, 10, 10, 10, 10, 11, 11].map((r, i) => ({ pr: r, r: i === 9 ? 10 : r, done: true }));
  eq(T.ivlNext(missed, 10, 10), [10, 10, 10, 10, 10, 10, 10, 10, 11, 11], 'a missed round repeats the week');
  eq(T.ivlNext(done([10, 10, 10, 10, 10, 10, 10, 10, 11, 11]), 12, 10), [10, 10, 10, 10, 10, 10, 10, 10, 11, 11, 11, 11], 'more rounds keeps base and extras');
  T.S = T.seedState(); T.normalize();
  T.S.exercises.push({ id: 'burpee', name: 'Burpee', muscle: 'quads', equip: 'Bodyweight', lo: 8, hi: 12, inc: 5, bw: true, ivl: { rounds: 10, reps: 10, secs: 60 } });
  const m = { id: 'iv', name: 'iv', weeks: 5, start: '2026-11-02', days: [{ name: 'D', weekday: 0, items: [{ exId: 'burpee', sets: 3 }, { exId: 'leg-press', sets: 3 }] }], sessions: {}, created: 9, template: 'x' };
  T.S.mesos.push(m);
  const tot = x => x.sets.reduce((a, t) => a + t.pr, 0);
  for (let wk = 1; wk <= 5; wk++) { const s = T.buildSession(m, wk, 0); s.exs[0].sets.forEach(t => { t.done = true; }); m.sessions[s.key] = s; }
  eq([1, 2, 3, 4, 5].map(wk => tot(m.sessions[wk + '-0'].exs[0])), [100, 102, 104, 106, 60], 'a 5-week block: 100, 102, 104, 106, deload 60');
  eq(m.sessions['1-0'].exs[0].sets.length, 10, 'rounds come from the exercise, not the template set count');
  const s = T.buildSession(m, 2, 0); s.fb = { quads: { sor: 0 } };
  T.applyMuscle(m, s, 'quads'); eq(s.exs[0].sets.length, 10, 'set adjustments never change interval rounds');
  const m2 = { ...m, id: 'iv2', created: 10, sessions: {} }; T.S.mesos.push(m2);
  eq(tot(T.buildSession(m2, 1, 0).exs[0]), 108, 'the next mesocycle picks up where the last one finished'); }

// ---- supersets ----
eq(T.ssGroups([{}, { ss: true }, {}, {}]), [[0], [1, 2], [3]], 'a link joins an exercise to the next');
eq(T.ssGroups([{ ss: true }, { ss: true }, {}]), [[0, 1, 2]], 'links chain into a circuit');
eq(T.ssGroups([{}, { ss: true }]), [[0], [1]], 'a link on the last exercise does nothing');
eq(T.ssGroups([{ ss: true }, { ivl: true }]), [[0], [1]], 'interval exercises never link');
{ T.S = T.seedState(); T.normalize();
  const m = { id: 'ss', name: 'ss', weeks: 4, start: '2026-11-02', days: [{ name: 'D', weekday: 0, items: [{ exId: 'push-up', sets: 3, ss: true }, { exId: 'goblet-squat', sets: 3 }] }], sessions: {}, created: 11, template: 'x' };
  T.S.mesos.push(m);
  const s1 = T.buildSession(m, 1, 0); eq(T.ssGroups(s1.exs), [[0, 1]], 'a linked day item builds a linked session');
  eq(T.ssGroups(T.buildSession(m, 3, 0).exs), [[0, 1]], 'and stays linked in later weeks');
  const b = { id: 'sb', blank: true, days: [{ items: [] }] }; T.syncDay(b, { di: 0, exs: [{ exId: 'a', base: 3, sets: [], ss: true }, { exId: 'b', base: 3, sets: [] }] });
  eq(b.days[0].items, [{ exId: 'a', sets: 3, ss: true }, { exId: 'b', sets: 3 }], 'blank days remember links'); }

// ---- muscle priorities ----
eq(T.prioDelta(1, 'grow', 1, 1), 1, 'grow is the standard rule');
eq(T.prioDelta(1, 'emph', 1, 1), 2, 'emphasize adds one more set when recovered');
eq(T.prioDelta(0, 'emph', 0, null), 1, 'emphasize adds when nothing else would');
eq(T.prioDelta(1, 'emph', 2, 1), 1, 'emphasize does not push a muscle that recovered just in time');
eq(T.prioDelta(1, 'emph', 1, 2), 1, 'or one that is near its volume limit');
eq(T.prioDelta(-2, 'emph', 3, 3), -2, 'emphasize still removes sets when it is too much');
eq(T.prioDelta(2, 'emph', 0, 0), 3, 'no muscle-wide cap: distribute limits each exercise to 1 set');
eq(T.prioDelta(2, 'maint', 0, 0), 0, 'maintain never adds');
eq(T.prioDelta(-2, 'maint', 3, 3), -2, 'maintain still removes');
{ T.S = T.seedState(); T.normalize();
  const m = { id: 'pr', name: 'pr', weeks: 5, start: '2026-11-02', days: [{ name: 'D', weekday: 0, items: [{ exId: 'goblet-squat', sets: 3 }, { exId: 'leg-press', sets: 3 }] }], sessions: {}, created: 12, template: 'x', prio: { quads: 'maint' } };
  T.S.mesos.push(m);
  const s1 = T.buildSession(m, 1, 0); s1.exs.forEach(x => x.sets.forEach(t => { t.done = true; })); s1.fb = { quads: { sor: 0, pump: 2, vol: 0 } }; m.sessions[s1.key] = s1;
  const s2 = T.buildSession(m, 2, 0); s2.fb = { quads: { sor: 0 } }; T.applyMuscle(m, s2, 'quads');
  eq([s2.fb.quads.delta, s2.exs.map(x => x.sets.length)], [0, [3, 3]], 'maintain keeps sets even when feedback says add');
  m.prio = { quads: 'emph' }; const s3 = T.buildSession(m, 2, 0); s3.fb = { quads: { sor: 0 } }; T.applyMuscle(m, s3, 'quads');
  eq([s3.fb.quads.delta, s3.exs.map(x => x.sets.length)], [2, [4, 4]], 'emphasize adds one more, still at most 1 per exercise'); }

{ const v3 = { v: 1, libv: 3, prefs: { unit: 'lb' }, exercises: [{ id: 'leg-press', name: 'Leg Press', muscle: 'quads', equip: 'Machine', lo: 10, hi: 15, inc: 10 }], templates: [], mesos: [] };
  eq(T.upgradeLib(v3), true, 'a version-3 account upgrades');
  eq(v3.exercises.map(e => e.name), ['Leg Press', 'Bodyweight Squat'], 'it gets only the newly added exercise');
  const e = v3.exercises[1]; eq([e.muscle, e.bw, e.lo, e.hi], ['quads', true, 10, 20], 'Bodyweight Squat: quads, bodyweight, 10-20 reps');
  v3.exercises.pop(); v3.libv = 8; eq(T.upgradeLib(v3), false, 'deleting it later sticks'); }

// ---- replace and reorder for the rest of the mesocycle ----
{ const items = [{ exId: 'a', sets: 3 }, { exId: 'b', sets: 4, ss: true }, { exId: 'c', sets: 2 }, { exId: 'd', sets: 3 }];
  eq(T.reorderItems(items, ['c', 'a', 'b', 'd']).map(i => i.exId), ['c', 'a', 'b', 'd'], 'day plan takes the new order');
  eq(T.reorderItems(items, ['c', 'a']).map(i => i.exId), ['c', 'a', 'b', 'd'], 'exercises not in today\'s workout keep their place at the end');
  eq(T.reorderItems(items, ['b', 'a'])[0], { exId: 'b', sets: 4, ss: true }, 'set counts and links move with the exercise');
  const it2 = items.map(i => ({ ...i })); eq(T.replaceItem(it2, 2, 'c', 'z'), true, 'replace finds the slot'); eq(it2.map(i => i.exId), ['a', 'b', 'z', 'd'], 'only that slot changes');
  const it3 = [{ exId: 'a', sets: 3 }, { exId: 'c', sets: 2 }]; T.replaceItem(it3, 0, 'c', 'z'); eq(it3.map(i => i.exId), ['a', 'z'], 'falls back to matching the exercise when positions differ');
  const m = { sessions: { '2-0': { wk: 2, di: 0, exs: [{ sets: [{ done: false }] }] }, '3-0': { wk: 3, di: 0, exs: [{ sets: [{ done: true }] }] }, '2-1': { wk: 2, di: 1, exs: [] }, '1-0': { wk: 1, di: 0, exs: [] } } };
  T.dropUntouched(m, 0, 1); eq(Object.keys(m.sessions).sort(), ['1-0', '2-1', '3-0'], 'later unstarted sessions of that day rebuild; started ones and other days stay'); }

// ---- notes and reminders ----
{ T.S = T.seedState(); T.normalize();
  T.ex('dumbbell-curl-alternating').pin = 'Elbows still, slow down';
  const set = d => ({ w: 50, r: 10, done: d });
  const s = { exs: [
    { exId: 'bench-press-wide-grip', sets: [set(true), set(false)] },
    { exId: 'dumbbell-curl-alternating', sets: [set(false)] },
    { exId: 'leg-press', sets: [set(false)] }] };
  eq([T.hasNote(s.exs[0]), T.hasNote(s.exs[1])], [false, true], 'a pinned note shows wherever the exercise appears');
  eq(T.noteDue(s, 1), false, 'not due while bench press still has a set left');
  s.exs[0].sets[1].done = true; eq(T.noteDue(s, 1), true, 'due as soon as the last bench set is logged');
  s.exs[1].noteSeen = true; eq(T.noteDue(s, 1), false, 'reading it clears the reminder');
  s.exs[0].note = 'Pause on the chest'; eq(T.noteDue(s, 0), true, 'the first exercise\'s note is due from the start');
  s.exs[2].note = 'Feet high'; eq(T.noteDue(s, 2), false, 'later notes wait for the exercise before them');
  const ss = { exs: [
    { exId: 'bench-press-wide-grip', sets: [set(true)] },
    { exId: 'push-up', ss: true, sets: [set(true)] }, { exId: 'goblet-squat', sets: [set(false)] },
    { exId: 'leg-press', note: 'x', sets: [set(false)] }] };
  eq(T.noteDue(ss, 3), false, 'after a superset, the reminder waits for the whole superset'); ss.exs[2].sets[0].done = true;
  eq(T.noteDue(ss, 3), true, 'and appears once both are done'); }

// ---- quick workouts ----
{ T.S = T.seedState(); T.normalize();
  const q = T.quickMeso('plan-1');
  eq([q.quick, q.weeks, q.days.length, q.ret], [true, 1, 1, 'plan-1'], 'a quick workout is one week, one day, and remembers the plan it came from');
  eq([T.rirFor(q, 1), T.isDl(q, 1), T.isDl({ weeks: 5 }, 5)], [2, false, true], 'no deload in a quick workout; it assumes 2 RIR');
  q.created = 1000; T.S.mesos.push(q);
  eq(T.makeEx(q, 1, 0, 'bench-press-wide-grip', 3).sets[0].w, null, 'first time ever: no weight to suggest');
  q.sessions['1-0'] = { wk: 1, di: 0, key: '1-0', date: T.today(), done: true, fb: {}, exs: [{ exId: 'bench-press-wide-grip', side: false, bar: 0, sets: [{ w: 185, r: 8, done: true }, { w: 185, r: 7, done: true }] }] };
  const q2 = T.quickMeso(); q2.created = 2000; T.S.mesos.push(q2);
  const x = T.makeEx(q2, 1, 0, 'bench-press-wide-grip', 3);
  eq([x.sets.length, x.sets[0].w, x.sets[0].r], [3, 185, 8], 'the next quick workout repeats the best set from last time');
  const h = T.exHistory('bench-press-wide-grip');
  eq([h.length, h[0].quick, h[0].date], [1, true, T.today()], 'quick workout sets show in the exercise history');
  const m = { id: 'm', name: 'Block', weeks: 5, days: UL, sessions: {}, created: 3000, style: 'std' }; T.S.mesos.push(m);
  eq(T.makeEx(m, 1, 0, 'bench-press-wide-grip', 3).sets[0].w, 185, 'a mesocycle started later picks up the weight from a quick workout');
  const mOld = { id: 'o', name: 'Old', weeks: 5, days: UL, sessions: {}, created: 500, style: 'std' }; T.S.mesos.push(mOld);
  eq(T.makeEx(mOld, 2, 0, 'bench-press-wide-grip', 3).sets[0].w, null, 'a quick workout done during a running mesocycle does not change its plan');
  const s = { wk: 1, di: 0, fb: { chest: { sor: 0 } }, exs: [{ exId: 'bench-press-wide-grip', base: 3, planned: 3, sets: [{ done: true }, { done: false }, { done: false }] }] };
  T.applyMuscle(q2, s, 'chest'); eq(s.exs[0].sets.length, 3, 'feedback never changes sets in a quick workout'); }

// ---- backup import safety ----
{ T.S = T.seedState(); T.normalize();
  // The owner's own backup lives outside the repo (personal data); checked when it is there.
  const rb = path.join(__dirname, '..', '..', 'Stuff 4 ClaudeBot3000', 'meso-log-backup-2026-10-29.json');
  if (fs.existsSync(rb)) eq(T.unsafeBackup(JSON.parse(fs.readFileSync(rb, 'utf8'))), null, 'the owner\'s real backup passes');
  eq(T.unsafeBackup(JSON.parse(JSON.stringify(T.S))), null, 'a fresh account passes');
  eq(T.unsafeBackup({ exercises: [{ id: 'x', name: '<b>Curl</b> "fun"', pin: 'a < b & c' }] }), null, 'markup in names and notes is fine (always escaped)');
  eq(T.unsafeBackup({ exercises: [{ id: 'x" onclick="alert(1)', name: 'Curl' }] }), 'backup.exercises.0.id', 'a quote in an id is refused');
  eq(T.unsafeBackup({ exercises: [{ id: 'x', lo: '<img src=x onerror=alert(1)>' }] }), 'backup.exercises.0.lo', 'markup in a number field is refused');
  eq(T.unsafeBackup({ mesos: [{ sessions: { '<x>': {} } }] }), 'backup.mesos.0.sessions.<x>', 'markup in a key is refused'); }

// Exercise picker filter
{
  T.S = T.seedState(); T.normalize();
  const K = ['Barbell', 'Dumbbell', 'Cable', 'Machine', 'Smith Machine', 'Freemotion', 'Bodyweight', 'Bodyweight + weight', 'Assisted machine'];
  const all = T.S.exercises, F = o => Object.assign(T.blankFilter(), o);
  eq(T.filterEx(all, F({}), K).length, all.length, 'no filter keeps everything');
  eq(T.filterEx(all, F({ mu: ['chest', 'back'] }), K).every(e => e.muscle === 'chest' || e.muscle === 'back'), true, 'muscles widen within the part');
  const cd = T.filterEx(all, F({ mu: ['chest'], eq: ['Dumbbell'] }), K);
  eq(cd.length > 0 && cd.every(e => e.muscle === 'chest' && e.equip === 'Dumbbell'), true, 'parts narrow each other');
  T.S.exercises.push({ id: 'my-thing', name: 'My Thing', muscle: 'chest', equip: 'Hammer Strength', lo: 8, hi: 12, inc: 5 });
  eq(T.filterEx(T.S.exercises, F({ src: ['mine'] }), K).map(e => e.id), ['my-thing'], 'made by me = not in the library');
  eq(T.filterEx(T.S.exercises, F({ eq: ['other'] }), K).map(e => e.id), ['my-thing'], 'unlisted equipment counts as other');
  eq(T.filterEx(T.S.exercises, F({ src: ['lib'] }), K).length, all.length - 1, 'built-in excludes custom');
  eq(T.filterEx(T.S.exercises, F({ done: true }), K).length, 0, 'nothing logged yet');
  T.S.mesos.push({ id: 'fm', name: 'f', sessions: { a: { exs: [{ exId: 'my-thing', sets: [{ done: true, w: 10, r: 8 }] }, { exId: 'back-squat', sets: [{ done: false }] }] } } });
  eq(T.filterEx(T.S.exercises, F({ done: true }), K).map(e => e.id), ['my-thing'], 'logged = has a finished set');
}

{ const it = [{ exId: 'a', sets: 3 }, { exId: 'b', sets: 3 }, { exId: 'a', sets: 2 }];
  eq(T.removeItem(it, 2, 'a'), true, 'remove finds the slot'); eq(it, [{ exId: 'a', sets: 3 }, { exId: 'b', sets: 3 }], 'only that slot goes');
  T.removeItem(it, 5, 'b'); eq(it.map(i => i.exId), ['a'], 'falls back to matching the exercise');
  eq(T.removeItem(it, 0, 'z'), false, 'missing exercise changes nothing'); }
{ T.S = T.seedState(); T.normalize();
  T.S.mesos.push({ id: 'fm2', name: 'F', created: 1, start: '2026-01-01', weeks: 2, sessions: { '1-0': { wk: 1, di: 0, key: '1-0', exs: [{ exId: 'back-squat', form: 2, sets: [{ done: true, w: 100, r: 5 }] }] } } });
  eq(T.exHistory('back-squat').map(r => r.form), [2], 'history carries the form rating');
  eq(T.exHistory('back-squat').map(r => r.di), [0], 'history carries the day index');
  eq(T.exHistory('back-squat').map(r => r.bw), [null], 'no bodyweight on a loaded exercise');
  T.S.mesos.push({ id: 'fm3', name: 'G', created: 2, start: '2026-01-02', weeks: 2, sessions: { '1-0': { wk: 1, di: 0, key: '1-0', exs: [{ exId: 'pull-up', bwo: true, abw: 215, sets: [{ done: true, w: 215, r: 8 }] }] } } });
  eq(T.exHistory('pull-up').map(r => r.bw), [215], 'history carries that day\'s bodyweight'); }
{ const s = { exs: [{ exId: 'push-up', bwo: true, abw: 180, sets: [{ w: 180, pw: 180, r: 10, done: true }, { w: 175, pw: 180, r: 10 }] }] };
  T.setBodyweight(s, 180); eq(s.exs[0].sets.map(t => t.w), [180, 180], 'bodyweight-only unlogged sets snap to bodyweight even when it is unchanged');
  T.setBodyweight(s, 185); eq(s.exs[0].sets.map(t => t.w), [180, 185], 'logged sets keep the weight they were done at'); }
{ const dv = b => new DataView(new Uint8Array(b).buffer);
  eq(T.parseHr(dv([0x00, 72])), 72, '8-bit heart rate');
  eq(T.parseHr(dv([0x01, 0x2c, 0x01])), 300, '16-bit heart rate, little endian');
  eq(T.parseHr(dv([0x16, 130, 0, 0])), 130, 'other flag bits (contact, RR) ignored');
  const s = {};
  [[100, 0], [120, 4000], [140, 10000], [0, 11000], [250, 12000], [110, 21000]].forEach(([b, t]) => T.addHr(s, b, t));
  eq([s.hr.n, s.hr.max, T.hrAvg(s.hr)], [4, 140, 118], 'out-of-range readings skipped; avg and peak');
  eq(s.hr.pts, [100, 140, 110], 'one stored point per 10 s'); }
{ // one workout day's answers never change another day's sets
  T.S = T.seedState(); T.normalize();
  const m = { id: 'sd', name: 'sd', weeks: 5, start: '2026-11-02', days: [{ name: 'Tue', weekday: 1, items: [{ exId: 'dumbbell-curl-alternating', sets: 3 }] }, { name: 'Sat', weekday: 5, items: [{ exId: 'dumbbell-curl-alternating', sets: 2 }] }], sessions: {}, created: 13, template: 'x', prio: {} };
  T.S.mesos.push(m);
  const tue = T.buildSession(m, 1, 0), sat = T.buildSession(m, 1, 1);
  [tue, sat].forEach(s => { s.exs.forEach(x => x.sets.forEach(t => { t.w = 20; t.r = 10; t.done = true; })); s.done = true; m.sessions[s.key] = s; });
  tue.fb = { biceps: { pump: 0, vol: 0 } }; sat.fb = { biceps: { pump: 1, vol: 1 } };
  const sat2 = T.buildSession(m, 2, 1); sat2.fb.biceps = { sor: 0 }; T.applyMuscle(m, sat2, 'biceps');
  eq([sat2.fb.biceps.delta, sat2.exs[0].sets.length], [0, 2], 'Saturday follows last Saturday only, not Tuesday');
  const tue2 = T.buildSession(m, 2, 0); tue2.fb.biceps = { sor: 0 }; T.applyMuscle(m, tue2, 'biceps');
  eq([tue2.fb.biceps.delta, tue2.exs[0].sets.length], [2, 4], 'Tuesday follows last Tuesday (+1, the most one exercise moves)');
  tue2.exs.forEach(x => x.sets.forEach(t => { t.w = 20; t.r = 10; t.done = true; })); tue2.done = true; m.sessions[tue2.key] = tue2;
  eq(T.buildSession(m, 3, 1).exs[0].sets.length, 2, 'Saturday\'s base set count comes from last Saturday, not Tuesday'); }
{ // copying a plan: same days and order, sets from the last hard week (not the halved recovery week)
  T.S = T.seedState(); T.normalize();
  const m = { id: 'cp', name: 'cp', weeks: 3, start: '2026-11-02', days: [{ name: 'Push', weekday: 1, items: [{ exId: 'bench-press-wide-grip', sets: 3, ss: true }, { exId: 'dumbbell-lateral-raise', sets: 2 }, { exId: 'leg-extension', sets: 3 }] }], sessions: {}, created: 14, template: 'x', prio: {} };
  T.S.mesos.push(m);
  const mk = (wk, counts, done = true) => { const s = T.buildSession(m, wk, 0); s.exs.forEach((x, i) => { x.planned = counts[i]; x.sets = x.sets.slice(0, 1); x.sets.forEach(t => { t.w = 20; t.r = 10; t.done = done; }); }); m.sessions[s.key] = s; };
  mk(1, [3, 2, 3]); mk(2, [5, 3, 3]); mk(3, [3, 2, 2]);   // week 3 is the recovery week
  m.sessions['2-0'].exs[2].sets[0].done = false;            // leg extension not logged in week 2: falls back to week 1
  const d = T.copyDays(m);
  eq(d.map(x => [x.name, x.weekday]), [['Push', 1]], 'copy keeps day names and weekdays');
  eq(d[0].items, [{ exId: 'bench-press-wide-grip', sets: 5, ss: true }, { exId: 'dumbbell-lateral-raise', sets: 3 }, { exId: 'leg-extension', sets: 3 }], 'copy keeps order and supersets; sets from the last logged non-recovery week');
  d[0].items[0].sets = 9; eq(m.days[0].items[0].sets, 3, 'copy does not share objects with the source plan'); }
eq(T.pickDays([4, 0, 2, 0]), [{ name: 'Day 1', weekday: 0, items: [] }, { name: 'Day 2', weekday: 2, items: [] }, { name: 'Day 3', weekday: 4, items: [] }], 'picked weekdays: sorted, no repeats, named in order');
// plates
eq(T.platesFor(92.5, 'lb'), { per: [45, 45, 2.5], left: 0 }, 'plates: 92.5 a side');
eq(T.platesFor(70, 'lb'), { per: [45, 25], left: 0 }, 'plates: 70 a side');
eq(T.platesFor(41, 'lb'), { per: [35, 5], left: 1 }, 'plates: what they cannot make is left over');
eq(T.platesFor(41.25, 'kg'), { per: [25, 15, 1.25], left: 0 }, 'plates in kg');
eq(T.platesFor(0, 'lb'), { per: [], left: 0 }, 'plates: none');
// records
{ const prior = [{ tot: 200, r: 8 }, { tot: 225, r: 5 }];
  eq(T.recordOf([], 300, 5), null, 'record: none the first time');
  eq(T.recordOf(prior, 200, 10), 'max', 'record: more reps at the same load beats the estimated max');
  eq(T.recordOf(prior, 230, 3), 'heavy', 'record: heaviest load even with a lower estimated max');
  eq(T.recordOf(prior, 230, 3, true), null, 'record: no heaviest for bodyweight-only');
  eq(T.recordOf(prior, 185, 8), null, 'record: lighter with the same reps as 200 x 8 is nothing');
  eq(T.recordOf([{ tot: 200, r: 10 }, { tot: 150, r: 20 }], 150, 21), 'reps', 'record: most reps at this weight');
  eq(T.recordOf(prior, 200, 8), null, 'record: equal is not a record'); }
// zones
eq([90, 95, 114, 133, 152, 171, 200].map(b => T.hrZone(b, 190)), [-1, 0, 1, 2, 3, 4, 4], 'heart rate zones by % of max');
{ const s = {}; [[100, 0], [120, 2000], [180, 4000], [181, 20000]].forEach(([b, t]) => T.addHr(s, b, t, 190));
  eq(s.hr.z, [0, 2, 0, 0, 7], 'time in zones: gap to each reading goes to its zone, capped at 5 s'); }
// poor form holds the load
{ const e = { lo: 8, hi: 12, inc: 5 }, lp = { tot: 100, r: 12, rir: 3 };
  eq(T.planLoad(e, lp, 2, false, {}).w > 100, true, 'normal: 100 x 12 at 3 left steps the weight up');
  eq(T.planLoad(e, { ...lp, hold: true }, 2, false, {}), { w: 100, r: 12 }, 'poor form: same weight, reps capped at the top of the range');
  eq(T.planLoad(e, { tot: 100, r: 6, rir: 0, hold: true }, 2, false, {}).w < 100, true, 'poor form can still step down');
  eq(T.planLoad({ lo: 5, hi: 15, inc: 5, bw: true }, { tot: 200, r: 8, pr: 8, ptot: 200, rir: 3, hold: true }, 2, false, { bwo: true, abw: 200 }).r, 8, 'poor form on bodyweight-only: no extra reps'); }
// v5 library: 10 lb barbell steps become 5, user-picked steps stay
{ const st = T.seedState(); st.libv = 4; const sq = st.exercises.find(e => e.name === 'Barbell Squat (High Bar)'), dl = st.exercises.find(e => e.name === 'Romanian Deadlift');
  sq.inc = 10; dl.inc = 15; T.upgradeLib(st);
  eq([sq.inc, dl.inc, st.libv], [5, 15, 8], 'old 10 lb squat step becomes 5; a custom 15 stays'); }
{ const st = T.seedState(); st.libv = 5; const mh = st.exercises.find(e => e.name === 'Machine Hip Thrust'); mh.load = 'total'; mh.bar = 45;
  st.mesos = [{ id: 'mm', sessions: { a: { done: false, exs: [{ exId: mh.id, side: false, bar: 0, sets: [{ w: 180, pw: 180, r: 10 }] }] },
    b: { done: true, exs: [{ exId: mh.id, side: false, bar: 0, sets: [{ w: 170, r: 10, done: true }] }] } } }];
  T.upgradeLib(st);
  const ua = st.mesos[0].sessions.a.exs[0], ub = st.mesos[0].sessions.b.exs[0];
  eq([ua.side, ua.bar, ua.sets[0].w, ua.sets[0].pw], [true, 0, 180, 180], 'unfinished workout is re-read as one end, numbers kept');
  eq([ub.side, ub.sets[0].w], [true, 170], 'history is re-read the same way, numbers kept');
  // the owner's case: exercise already one end from the earlier run, today's workout still total
  st.libv = 7; ua.side = false; ua.bar = 0; ua.sets[0].w = 75; ua.sets[0].pw = 75; T.upgradeLib(st);
  eq([ua.side, ua.sets[0].w], [true, 75], 'already-one-end exercise still converts its workout, 75 stays 75');
  eq(mh.load, 'side', 'machine hip thrust enters one end');
  const keep = T.S; T.S = st; eq(T.loadMode(mh), { side: true, bar: 0 }, 'plate-loaded machine has no bar'); T.S = keep; }
// plan complete: every workout done or skipped; totals and gains leave out skipped and recovery-week workouts
{ const S0 = T.S; const st = T.seedState(); T.S = st; const sq = st.exercises.find(e => e.name === 'Barbell Squat (High Bar)');
  const W = (w, r) => ({ exs: [{ exId: sq.id, sets: [{ w, r, done: true }, { w, r: 0, done: false }] }] });
  const m = { id: 'pm', weeks: 3, days: [{ name: 'A' }, { name: 'B' }], sessions: {} };
  m.sessions['1-0'] = { wk: 1, di: 0, done: true, ...W(100, 10) }; m.sessions['1-1'] = { wk: 1, di: 1, done: true, skipped: true, exs: [] };
  m.sessions['2-0'] = { wk: 2, di: 0, done: true, ...W(110, 10) }; m.sessions['2-1'] = { wk: 2, di: 1, done: true, ...W(105, 8) };
  m.sessions['3-0'] = { wk: 3, di: 0, done: true, ...W(60, 3) };
  eq(T.planDone(m), false, 'plan not complete with the last workout open');
  m.sessions['3-1'] = { wk: 3, di: 1, done: true, skipped: true, exs: [] };
  eq(T.planDone(m), true, 'skipping the last workout completes the plan');
  eq(T.planDone({ ...m, quick: true }), false, 'a quick workout is never a plan');
  const ps = T.planStats(m);
  eq([ps.done, ps.skipped, ps.sets, ps.reps, ps.vol], [4, 2, 4, 31, 1000 + 1100 + 840 + 180], 'plan totals: skipped counted apart, every logged set counts');
  eq(ps.gains.map(g => [g.exId === sq.id, Math.round(g.first), Math.round(g.last), g.pct]), [[true, 133, 147, 10]], 'gains: first vs best later hard workout, recovery week left out');
  T.S = S0; }
// back after a break: last hard workout > 21 days before -> plan from a 10% lower estimate (5% bodyweight); flag shown
{ T.S = T.seedState(); T.normalize();
  const old = { id: 'o1', name: 'old', weeks: 5, start: '2026-01-01', days: JSON.parse(JSON.stringify(UL)), sessions: {}, created: 1, template: 'x' };
  const mm = { id: 'n1', name: 'new', weeks: 5, start: '2026-03-01', days: JSON.parse(JSON.stringify(UL)), sessions: {}, created: 2, template: 'x' };
  T.S.mesos.push(old, mm); T.S.activeMeso = 'n1';
  const exId = mm.days[0].items[0].exId, e = T.ex(exId); e.lo = 8; e.hi = 12; e.inc = 5; e.load = 'total'; e.bw = false;
  old.sessions['4-0'] = { wk: 4, di: 0, key: '4-0', done: true, date: '2026-02-01', fb: {}, exs: [{ exId, side: false, bar: 0, planned: 1, base: 1, sets: [{ w: 100, r: 10, done: true }] }] };
  const at = d => { mm.sessions['1-0'] = { wk: 1, di: 0, key: '1-0', date: d, fb: {}, exs: [] }; const x = T.makeEx(mm, 1, 0, exId, 1); return [x.brk || 0, x.sets[0].w, x.sets[0].r]; };
  eq(at('2026-02-15'), [0, 100, 7], '2 weeks later: no change (100 x 7 at 3 left)');
  eq(at('2026-03-01'), [28, 90, 7], '4 weeks later: about 10% lighter, flagged with the days off');
  mm.sessions['5-0'] = { wk: 5, di: 0, key: '5-0', date: '2026-03-01', fb: {}, exs: [] };
  old.sessions['4-0'].exs[0].sets = [{ w: 60, r: 10, done: true }, { w: 60, r: 9, done: true }, { w: 55, r: 10, done: true }];
  { mm.sessions['1-0'] = { wk: 1, di: 0, key: '1-0', date: '2026-03-01', fb: {}, exs: [] }; const ws = T.makeEx(mm, 1, 0, exId, 3).sets.map(t => t.w);
    eq([ws.every(w => w % 5 === 0), ws[0] < 60], [true, true], 'lighter weights stay on the step (no 54 or 49.5)'); }
  eq(T.brkGap(mm, 5, 0, { from: { date: '2026-02-01' } }), 0, 'never on the recovery week');
  eq(T.brkGap({ ...mm, quick: true }, 1, 0, { from: { date: '2025-01-01' } }), 0, 'never in a quick workout'); }
// ---- recovery chart: check-in cycles are kept when a muscle is trained again ----
{ const keep = T.S; T.S = T.seedState(); T.normalize();
  T.S.track.quads = { workedOn: dstr(7), status: 'healed', asked: [{ d: dstr(6), sore: true }, { d: dstr(5), sore: false }], lastAsked: dstr(5), healedOn: dstr(5) };
  T.trackWorked('quads');
  eq(T.S.slog, [{ mu: 'quads', w: dstr(7), h: dstr(5), s: 1, n: dstr(0) }], 'training again keeps the closed cycle');
  eq(T.S.track.quads.workedOn, dstr(0), 'and opens a new one');
  T.trackWorked('quads'); eq(T.S.slog.length, 1, 'trained twice in a day: nothing extra kept');
  T.S.track.calves = { workedOn: dstr(3), status: 'open', asked: [], lastAsked: null, healedOn: null };
  T.trackWorked('calves'); eq(T.S.slog.length, 1, 'never answered: not kept');
  const old = { workedOn: dstr(4), status: 'open', asked: [{ d: dstr(3), sore: true }], lastAsked: dstr(3), healedOn: null };
  T.S.track.chest = old; T.trackWorked('chest');
  eq(T.S.slog[1], { mu: 'chest', w: dstr(4), h: null, s: 1, n: dstr(0) }, 'still sore when trained again');
  T.untrackWorked('chest', old); eq(T.S.slog.map(c => c.mu), ['quads'], 'unticking the first set drops it again');
  T.S.slog.push({ mu: 'chest', w: dstr(10), h: null, s: 1, n: dstr(7) }, { mu: 'chest', w: dstr(7), h: null, s: 0, n: dstr(4) });
  T.S.track.chest = { workedOn: dstr(4), status: 'healed', asked: [{ d: dstr(3), sore: true }, { d: dstr(1), sore: false }], lastAsked: dstr(1), healedOn: dstr(1) };
  eq(T.recCycles('chest').map(c => [c.d, c.cut]), [[3, true], [0, false], [3, false]], 'cycles: lower bound, never sore, current healed one');
  // sessions: chest trained every 3-4 days, soreness answers counted
  const m = { id: 'r1', name: 'R', weeks: 5, days: [], sessions: {} }, sx = (key, date, sor) => ({ key, wk: 1, di: 0, date, done: true, fb: sor == null ? {} : { chest: { sor } },
    exs: [{ exId: 'bench-press-wide-grip', sets: [{ done: true, w: 100, r: 8 }] }] });
  m.sessions = { a: sx('a', dstr(14), null), b: sx('b', dstr(11), 1), c: sx('c', dstr(7), 3), d: sx('d', dstr(4), 0), e: sx('e', dstr(40), null) };
  T.S.mesos = [m];
  const r = T.recoveryStats().find(z => z.mu === 'chest');
  eq([r.n, r.avg, r.cut, r.never, r.gap, r.rat, r.now], [3, 2, 1, 1, 3, [1, 1, 0, 1], null], 'chest recovery stats (26-day break left out of the gap)');
  T.S.track.back = { workedOn: dstr(2), status: 'open', asked: [{ d: dstr(1), sore: true }], lastAsked: dstr(1), healedOn: null };
  eq(T.recoveryStats().find(z => z.mu === 'back').now, 2, 'sore right now, day 2');
  eq(T.recoveryStats().some(z => z.mu === 'calves'), false, 'nothing to show: left out');
  T.S = keep; }
// ---- built-in templates ----
{ const st = T.seedState(), ids = new Set(st.exercises.map(e => e.id)), bt = T.builtinTpls();
  eq([st.templates.length, st.templates[0].id, st.tplv], [7, 'tpl-fullbody3', T.TPL_V], 'new users: the 7 built-ins only');
  eq(bt.flatMap(t => t.days.flatMap(d => d.items)).filter(i => !ids.has(i.exId)).length, 0, 'every built-in exercise is in the library');
  eq(bt.filter(t => new Set(t.days.map(d => d.weekday)).size !== t.days.length).map(t => t.id), [], 'no built-in uses a weekday twice');
  eq(bt.map(t => t.days.length), [3, 4, 6, 3, 3, 4, 2], 'days per built-in');
  const old = { templates: [{ id: 'tpl-6day', name: 'Mine', days: [] }, { id: 'tpl-ppl6', name: 'Edited PPL', days: [] }] };
  eq(T.upgradeTpl(old), true, 'existing account gets the new ones');
  eq([old.templates.length, old.templates[1].name, old.tplv], [8, 'Edited PPL', T.TPL_V], 'added once, an edited one with the same id is kept');
  old.templates = old.templates.filter(t => t.id !== 'tpl-db3');
  eq([T.upgradeTpl(old), old.templates.some(t => t.id === 'tpl-db3')], [false, false], 'a deleted built-in does not come back'); }
console.log(ok + ' passed, ' + bad + ' failed');
process.exit(bad ? 1 : 0);
