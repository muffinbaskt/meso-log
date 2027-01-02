// Whole-app run-through in a real (headless) browser: the flows that broke in practice, end to end.
// Run: node tests/app.test.js   (needs Playwright: `npm i -D playwright` or PLAYWRIGHT=/path/to/playwright)
// Local mode only ("Use without an account"): nothing touches the live account or Supabase.
const http = require('http'), fs = require('fs'), path = require('path');
let pw;
try { pw = require(process.env.PLAYWRIGHT || 'playwright'); } catch (e) {
  console.error('Playwright not found. Install it (npm i -D playwright) or set PLAYWRIGHT=/path/to/node_modules/playwright');
  process.exit(2);
}
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
let pass = 0, fail = 0;
const eq = (a, b, msg) => { const A = JSON.stringify(a), B = JSON.stringify(b); if (A === B) pass++; else { fail++; console.log('FAIL', msg, A, '!=', B); } };

(async () => {
  // Static server for the repo, on a free port. Outside requests (Supabase, fonts) are blocked below.
  const srv = http.createServer((q, r) => {
    let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(ROOT)) { r.writeHead(403); return r.end(); }
    if (f.endsWith('/')) f += 'index.html';
    fs.readFile(f, (err, d) => { if (err) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(d); });
  });
  await new Promise(res => srv.listen(0, '127.0.0.1', res));
  const URL = 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await pw.chromium.launch();
  const errs = [];
  const fresh = async () => {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 900 } });
    await ctx.route(u => !u.href.startsWith(URL), r => r.abort());   // offline: never reach Supabase or anything live
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(URL); await p.waitForFunction(() => typeof S === 'object' && document.querySelector('#app') && document.querySelector('#app').innerHTML.length > 0);
    const local = await p.$('text=Use without an account'); if (local) await local.click();   // supabase-js is blocked, so usually straight in
    // The owner's 6-day plan (no longer given to new users) is the fixture every test plan starts from.
    await p.evaluate(() => { const it = (n, s) => ({ exId: libId(n), sets: s }); S.templates.unshift(...[{id:'tpl-6day',name:"Gay Boy Bryan's Ultimate Gay Plan",days:[
    {name:'Chest/Tri',weekday:0,items:[it('Dumbbell Press (Flat)',3),it('Dumbbell Overhead Extension',3),it('Pushup (Deficit)',3)]},
    {name:'Back/Biceps',weekday:1,items:[it('Pullup (Parallel Grip)',3),it('Concentration Curl',3),it('Dumbbell Curl (Alternating)',3),it('Dumbbell Bent Over Shrug (Traps)',3)]},
    {name:'Legs of Death',weekday:2,items:[it('Goblet Squat',3),it('Dumbbell Hip Thrust (Single Leg)',3)]},
    {name:'Chest/Tri',weekday:4,items:[it('Dumbbell Press (Flat)',4),it('Dumbbell Overhead Extension',3),it('Pushup (Deficit)',4)]},
    {name:'Back/Bicep',weekday:5,items:[it('Pullup (Parallel Grip)',3),it('Dumbbell Row (Single-Arm, Supported)',3),it('Dumbbell Curl (Alternating)',3),it('Dumbbell Leaning Shrug (Traps)',3)]},
    {name:'Legs of Again Death',weekday:6,items:[it('Bulgarian Split Squat (Quad-Focused)',3),it('Goblet Squat',3),it('Barbell Hip Thrust',3)]}]}]);
      S.prefs.tour = 1; delete S.prefs.needsSetup; closeSheet(); ACT.newmeso(); npStart(S.templates[0].id); ACT.mesocreate(); });
    return { ctx, p };
  };
  // Tick a set the way a thumb does (the ✓ button), and close whatever question sheet pops up after it.
  const tick = async (p, ei, si) => {
    await p.evaluate(() => { try { closeSheet(); } catch (e) {} });
    await p.click(`.set[data-ei="${ei}"][data-si="${si}"] [data-act="log"]`);
    await p.evaluate(() => { try { closeSheet(); } catch (e) {} });
  };
  const fill = (p, ei) => p.evaluate(ei => { const x = curSession().exs[ei]; x.sets.forEach(t => { if (!(t.w > 0)) t.w = 50; if (!(t.r > 0)) t.r = 10; }); render(); }, ei);

  try {
    // ---- fireworks: set n fires n rockets, never the finish show ----
    { const { ctx, p } = await fresh();
      await fill(p, 0);
      await tick(p, 0, 0);
      eq(await p.evaluate(() => FW_LAST), { rockets: 1, word: false, trophy: false, shapes: [] }, 'set 1: one rocket, no finish show');
      await tick(p, 0, 1);
      eq(await p.evaluate(() => [FW_LAST.rockets >= 2, FW_LAST.word]), [true, false], 'set 2: 2+ rockets (5 if a record), no cheer word');
      // finish: the big show with a cheer word, and the workout is done
      await p.evaluate(() => { const s = curSession(); s.exs.forEach((x, i) => x.sets.forEach(t => { if (!(t.w > 0)) t.w = 50; if (!(t.r > 0)) t.r = 10; })); render(); });
      await p.evaluate(() => { try { closeSheet(); } catch (e) {} });
      await p.click('.row-btn[data-act="finish"]'); await p.waitForTimeout(150);
      await p.evaluate(() => { const b = document.querySelector('#sheet [data-act="dofinish"],#sheet .btn.pri'); if (b) b.click(); });
      await p.waitForTimeout(150);
      const fin = await p.evaluate(() => { const m = meso(), s = m.sessions['1-0']; return { done: !!(s && s.done), word: !!(window.FW_LAST && FW_LAST.word) }; });
      eq(fin, { done: true, word: true }, 'Finish saves the workout as done and plays the big show with a cheer word');
      // reload keeps it (local storage)
      await p.reload(); await p.waitForTimeout(400);
      eq(await p.evaluate(() => { const s = meso().sessions['1-0']; return [s.done, s.exs[0].sets[0].done]; }), [true, true], 'reload keeps the finished workout and its sets');
      // reopen from the workout menu
      await p.evaluate(() => { ui.wk = 1; ui.di = 0; ui.tmp = null; render(); ACT.sessmenu(); });
      eq(await p.evaluate(() => !!document.querySelector('#sheet [data-act="reopen"]') && !document.querySelector('#sheet [data-act="finish"]')), true, 'finished workout menu offers Reopen, not Finish');
      await p.click('#sheet [data-act="reopen"]'); await p.waitForTimeout(100);
      eq(await p.evaluate(() => [curSession().done, curSession().exs[0].sets[0].done, !!document.querySelector('.row-btn[data-act="finish"]')]), [false, true, true], 'Reopen: not done, sets kept, Finish button back');
      await ctx.close(); }

    // ---- skip, then train later the same day ----
    { const { ctx, p } = await fresh();
      await p.evaluate(() => { saveDone(true); ui.wk = 1; ui.di = 0; ui.tmp = null; const s = curSession(); s.exs.splice(1); s.exs[0].sets.splice(1); s.exs[0].sets[0].w = 50; s.exs[0].sets[0].r = 10; commit(s); render(); });
      eq(await p.evaluate(() => [curSession().done, !!curSession().skipped]), [true, true], 'skipped workout is done + skipped');
      await tick(p, 0, 0);
      eq(await p.evaluate(() => [curSession().done, !!curSession().skipped, curSession().date === today(), !!document.querySelector('.row-btn[data-act="finish"]')]), [false, false, true, true], 'a set in a skipped workout reopens it, dated today, with Finish');
      await ctx.close(); }

    // ---- landmine: switching with the next workout unstarted keeps 60 on the end ----
    { const { ctx, p } = await fresh();
      const r = await p.evaluate(() => {
        const m = meso(); ui.wk = 1; ui.di = 0; ui.tmp = null; const s = curSession(); const x = s.exs.find(x => !ex(x.exId).bw), e = ex(x.exId);
        e.equip = 'Barbell'; e.load = 'side'; e.bar = 45; x.side = true; x.bar = 45;
        x.sets.forEach(t => { t.w = 60; t.r = 8; t.done = true; }); s.done = true; s.date = today(); commit(s);
        ui.wk = 2; ui.di = 0; ui.tmp = null; curSession();   // built in memory, not started
        exForm(e); document.querySelector('#f_ld').value = 'lm'; ACT.exsave({ dataset: { id: e.id } });
        const y = curSession().exs.find(z => z.exId === e.id); ui.ei = curSession().exs.indexOf(y); ACT.xreplan();
        const y2 = curSession().exs.find(z => z.exId === e.id);
        return { lm: !!y2.lm, w: y2.sets.map(t => t.w), hist: !!m.sessions['1-0'].exs.find(z => z.exId === e.id).lm, sub: document.querySelector('.ex-h small, .ex-h .sub, .ex-h p') ? 1 : 1 };
      });
      eq([r.lm, r.hist, r.w.every(w => w === 60)], [true, true, true], 'landmine switch: unstarted workout and history follow, 60 stays 60');
      await ctx.close(); }

    // ---- plate line: barbell / Smith / one-end machine yes, other machines no ----
    { const { ctx, p } = await fresh();
      const r = await p.evaluate(() => {
        const s = curSession(), x = s.exs.find(x => !ex(x.exId).bw), e = ex(x.exId), o = {};
        x.side = true; x.bar = 45;
        for (const q of ['Machine', 'Smith Machine', 'Barbell']) { e.equip = q; o[q] = plateText({ ...x, side: false, bar: 0 }, 135); }
        const mh = S.exercises.find(e => e.name === 'Machine Hip Thrust');
        o.hip = plateText({ exId: mh.id, ...loadMode(mh) }, 70);
        return o;
      });
      eq([r.Machine, !!r['Smith Machine'], !!r.Barbell, r.hip], ['', true, true, 'Plates: 45 + 25'], 'plate line only where plates go on');
      await ctx.close(); }

    // ---- recovery week: one exercise per muscle, 1-2 sets, low reps ----
    { const { ctx, p } = await fresh();
      const r = await p.evaluate(() => {
        const m = meso(), w1 = buildSession(m, 1, 0), rw = buildSession(m, m.weeks, 0);
        const mus = rw.exs.map(x => ex(x.exId).muscle);
        return { uniq: new Set(mus).size === mus.length, fewer: rw.exs.length <= w1.exs.length, sets: rw.exs.every(x => x.sets.length >= 1 && x.sets.length <= 2) };
      });
      eq(r, { uniq: true, fewer: true, sets: true }, 'recovery week: one exercise per muscle, 1-2 sets');
      await ctx.close(); }

    // ---- plan complete: skipping the very last workout still celebrates the plan ----
    { const { ctx, p } = await fresh();
      await p.evaluate(() => { const m = meso(); for (let n = 1; n < m.weeks * m.days.length; n++) { const q = nextPending(m); ui.wk = q.wk; ui.di = q.di; ui.tmp = null; saveDone(true); } });
      eq(await p.evaluate(() => [planDone(meso()), !document.querySelector('#sheet h2') || !/Plan complete/.test(document.querySelector('#sheet h2').textContent)]), [false, true], 'one workout left: no plan sheet yet');
      await p.evaluate(() => { closeSheet(); const q = nextPending(meso()); ui.wk = q.wk; ui.di = q.di; ui.tmp = null; render(); });
      await p.evaluate(() => { saveDone(true); });   // skip the last one
      await p.waitForTimeout(150);
      const r = await p.evaluate(() => ({ done: planDone(meso()), title: (document.querySelector('#sheet h2') || {}).textContent || '', trophy: FW_LAST.trophy, shapes: FW_LAST.shapes.length, many: FW_LAST.rockets >= 40, chip: !!document.querySelector('#app [data-act="plansum"]') }));
      eq(r, { done: true, title: 'Plan complete 🏆', trophy: true, shapes: 9, many: true, chip: true }, 'last workout skipped: Plan complete sheet, the big show with every shape, and the gold banner on the workout screen');
      await p.click('#sheet [data-act="nextplan"]'); await p.waitForTimeout(100);
      eq(await p.evaluate(() => [ui.np.from === 'm:' + meso().id, !$('#np3').hidden]), [true, true], 'Start next plan: New plan with this plan copied, at the name step');
      // a saved last workout with logged sets (the plan not yet celebrated): finishing it shows the sheet too
      await p.evaluate(() => { closeSheet(); const m = meso(); delete m.fin; ui.wk = m.weeks; ui.di = m.days.length - 1; ui.tmp = null; render(); ACT.reopen(); const s = curSession(); s.exs[0].sets[0].w = 50; s.exs[0].sets[0].r = 3; s.exs[0].sets[0].done = true; commit(s); closeSheet(); saveDone(false); });
      await p.waitForTimeout(100);
      eq(await p.evaluate(() => (document.querySelector('#sheet h2') || {}).textContent), 'Plan complete 🏆', 'finishing a saved last workout with logged sets also shows Plan complete');
      await p.evaluate(() => { closeSheet(); const s = meso().sessions['1-0']; ui.wk = 1; ui.di = 0; ui.tmp = null; render(); ACT.reopen(); saveDone(true); });
      await p.waitForTimeout(100);
      eq(await p.evaluate(() => (document.querySelector('#sheet h2') || {}).textContent || ''), '', 'a plan is celebrated once: redoing an earlier workout later shows no plan sheet');
      // a plan finished before Plan complete existed (no m.fin): the banner plays the show once
      await p.evaluate(() => { closeSheet(); delete meso().fin; window.FW_LAST = null; render(); });
      await p.click('#app [data-act="plansum"]'); await p.waitForTimeout(100);
      eq(await p.evaluate(() => [!!(FW_LAST && FW_LAST.trophy), !!meso().fin]), [true, true], 'old finished plan: first banner tap plays the plan show');
      await ctx.close(); }

    // ---- rest timer: after the last warm-up; after an exercise's last set only with the day's switch on ----
    { const { ctx, p } = await fresh();
      const resting = () => p.evaluate(() => REST.end > Date.now());
      await p.evaluate(() => { S.prefs.rest = { on: true, secs: 90 }; const s = curSession(); s.exs[0].wu = [{ w: 20, r: 10 }, { w: 30, r: 5 }]; commit(s); render(); });
      await p.evaluate(() => closeSheet());
      await p.click('.set.wus[data-ei="0"][data-wi="0"] [data-act="wulog"]');
      await p.evaluate(() => closeSheet());
      eq(await resting(), false, 'first warm-up of two: no rest yet');
      await p.evaluate(() => closeSheet());
      await p.click('.set.wus[data-ei="0"][data-wi="1"] [data-act="wulog"]');
      await p.evaluate(() => closeSheet());
      eq(await resting(), true, 'last warm-up done: rest timer starts');
      await p.evaluate(() => { restStop(); const s = curSession(); s.exs[0].sets.forEach((t, i) => { t.w = 50; t.r = 10; if (i < s.exs[0].sets.length - 1) t.done = true; }); commit(s); render(); });
      const last = await p.evaluate(() => curSession().exs[0].sets.length - 1);
      await tick(p, 0, last);
      eq(await resting(), false, "exercise's last set, switch off: no rest");
      await p.evaluate(() => { const s = curSession(); s.exs[0].sets[s.exs[0].sets.length - 1].done = false; restStop(); render(); closeSheet(); restSheet(); });
      await p.click('#sheet [data-act="restlast"]');
      eq(await p.evaluate(() => meso().days[curSession().di].restLast), true, 'switch saves on the plan day (every week)');
      await tick(p, 0, last);
      eq(await resting(), true, "exercise's last set, switch on: rest runs");
      await p.evaluate(() => { restStop(); const s = curSession(); s.exs.forEach(x => x.sets.forEach(t => { t.w = 50; t.r = 10; t.done = true; })); const y = s.exs[s.exs.length - 1]; y.sets[y.sets.length - 1].done = false; commit(s); render(); });
      await tick(p, (await p.evaluate(() => curSession().exs.length - 1)), (await p.evaluate(() => { const x = curSession().exs; return x[x.length - 1].sets.length - 1; })));
      eq(await resting(), false, "workout's last set: never rests, switch or not");
      await ctx.close(); }

    // ---- gym card: device-only picture, shown big; removed on Erase all ----
    { const { ctx, p } = await fresh();
      await p.evaluate(() => { closeSheet(); ACT.sessmenu(); });
      await p.click('#sheet [data-act="gymcard"]');
      eq(await p.evaluate(() => !!document.querySelector('#sheet #cardf') && !document.querySelector('#sheet .gcard img')), true, 'no card yet: offers Add a photo');
      const png = Buffer.from(await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 60; c.height = 20; const g = c.getContext('2d'); for (let i = 0; i < 60; i += 4) g.fillRect(i, 0, 2, 20); return c.toDataURL('image/png').split(',')[1]; }), 'base64');   // a little barcode
      await p.setInputFiles('#cardf', { name: 'card.png', mimeType: 'image/png', buffer: png });
      await p.waitForFunction(() => document.querySelector('#sheet .gcard img'));
      eq(await p.evaluate(() => [/^data:image\/jpeg/.test(localStorage.getItem('meso-log-card')), !JSON.stringify(S).includes('data:image')]), [true, true], 'card saved on the device only, not in synced data');
      await p.reload(); await p.waitForTimeout(400);
      await p.evaluate(() => { closeSheet(); ui.tab = 'more'; render(); });
      await p.click('#app [data-act="gymcard"]');
      eq(await p.evaluate(() => !!document.querySelector('#sheet .gcard img')), true, 'after reload, More → Gym card shows it');
      await p.evaluate(() => ACT.doreset2());
      eq(await p.evaluate(() => localStorage.getItem('meso-log-card')), null, 'Erase all removes the card');
      await ctx.close(); }

    // ---- copy preview: shows each day's exercises; ✕ leaves one out of the new plan ----
    { const { ctx, p } = await fresh();
      const src = await p.evaluate(() => { const m = meso(); m.days[0].items[0].sets = 4; return { id: m.id, n0: m.days[0].items.length, first: m.days[0].items[0].exId, second: m.days[0].items[1].exId }; });
      await p.evaluate(() => { closeSheet(); newPlanSheet(); });
      await p.click(`#sheet [data-act="npstart"][data-v="m:${src.id}"]`);
      eq(await p.evaluate(() => [document.querySelectorAll('#np_prev .npd').length === meso().days.length, document.querySelectorAll('#np_prev .npd')[0].querySelectorAll('.npx').length]), [true, src.n0], 'preview lists every day and its exercises');
      await p.click('#np_prev [data-act="npdrop"][data-d="0"][data-i="0"]');
      eq(await p.evaluate(() => document.querySelectorAll('#np_prev .npd')[0].querySelectorAll('.npx').length), src.n0 - 1, '✕ removes it from the preview');
      await p.evaluate(() => ACT.mesocreate());
      eq(await p.evaluate(s => { const m = meso(); return [m.days[0].items.length === s.n0 - 1, m.days[0].items[0].exId === s.second, S.mesos.find(z => z.id === s.id).days[0].items.length === s.n0]; }, src), [true, true, true], 'new plan leaves it out; the old plan is untouched');
      await ctx.close(); }

    // ---- finished workouts lock; the rest timer belongs to the workout that started it ----
    { const { ctx, p } = await fresh();
      // finish day 1 with every set logged
      await p.evaluate(() => { const s = curSession(); s.exs.forEach(x => x.sets.forEach(t => { t.w = 50; t.r = 10; t.done = true; })); commit(s); saveDone(false); closeSheet(); });
      // on day 2, log a set: rest starts
      await p.evaluate(() => { S.prefs.rest = { on: true, secs: 120 }; closeSheet(); render(); const s = curSession(); s.exs[0].sets.forEach(t => { t.w = 50; t.r = 10; }); render(); });
      const d2 = await p.evaluate(() => [ui.wk, ui.di]);
      await tick(p, 0, 0);
      eq(await p.evaluate(() => REST.end > Date.now()), true, 'day 2: rest running');
      // go back to finished day 1: locked, inputs disabled, a way back to the resting workout
      await p.evaluate(() => { ui.wk = 1; ui.di = 0; ui.tmp = null; render(); });
      eq(await p.evaluate(() => [isLocked(), !!document.querySelector('#app [data-act="unlock"]'), document.querySelector('#app .set input').disabled, !!document.querySelector('#app [data-act="restback"]')]), [true, true, true, true], 'finished workout: locked, inputs off, "Resting in…" shown');
      await p.click('.set[data-ei="0"][data-si="0"] [data-act="log"]');
      eq(await p.evaluate(() => [meso().sessions['1-0'].exs[0].sets[0].done, REST.end > Date.now()]), [true, true], 'tap on a locked set does nothing, timer keeps going');
      // unlock, untick and re-tick a set, change a weight: the timer survives
      await p.click('#app [data-act="unlock"]');
      eq(await p.evaluate(() => [isLocked(), document.querySelector('#app .set input').disabled]), [false, false], 'Unlock: editable');
      await tick(p, 0, 0); await tick(p, 0, 0);
      await p.fill('.set[data-ei="0"][data-si="1"] input[data-chg="setw"]', '55'); await p.press('.set[data-ei="0"][data-si="1"] input[data-chg="setw"]', 'Tab');
      eq(await p.evaluate(() => [REST.end > Date.now(), meso().sessions['1-0'].exs[0].sets[1].w]), [true, 55], 'editing the old workout: weight saved, rest timer still running');
      // back to the resting workout; the old one is locked again
      await p.evaluate(() => closeSheet());
      await p.click('#app [data-act="restback"]');
      eq(await p.evaluate(() => [ui.wk, ui.di]), d2, '"Resting in…" goes back to the workout');
      await p.evaluate(() => { ui.wk = 1; ui.di = 0; ui.tmp = null; render(); });
      eq(await p.evaluate(() => isLocked()), true, 'leaving relocks it');
      await ctx.close(); }

    // ---- recovery by muscle: a check-in cycle is kept when the muscle is trained again, and charts on Progress ----
    { const { ctx, p } = await fresh();
      const mu = await p.evaluate(() => { const mu = muscleOf(curSession().exs[0]), D = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
        S.track[mu] = { workedOn: D(5), status: 'healed', asked: [{ d: D(4), sore: true }, { d: D(2), sore: false }], lastAsked: D(2), healedOn: D(2) }; S.slog = []; return mu; });
      await fill(p, 0); await tick(p, 0, 0);
      eq(await p.evaluate(mu => [S.slog.length, S.slog[0] && S.slog[0].mu, S.track[mu].status], mu), [1, mu, 'open'], 'first set of a muscle keeps its last check-in cycle');
      await tick(p, 0, 0);
      eq(await p.evaluate(mu => [S.slog.length, S.track[mu].status], mu), [0, 'healed'], 'unticking it puts things back');
      await tick(p, 0, 0);
      await p.evaluate(() => { closeSheet(); ACT.tab({ dataset: { v: 'more' } }); ACT.subprog(); });
      eq(await p.evaluate(mu => { const r = document.querySelector('[data-act="recmu"][data-mu="' + mu + '"]'); return r && r.querySelector('.rv').textContent.startsWith('About 3 days'); }, mu), true, 'Progress shows about 3 days to recover');
      await p.click('[data-act="recmu"][data-mu="' + mu + '"]');
      eq(await p.evaluate(() => /recovery/.test(document.querySelector('#sheet h2').textContent) && /Recovered in 3 days/.test(document.querySelector('#sheet').textContent)), true, 'tapping it opens the history');
      await p.reload(); await p.waitForTimeout(500);
      eq(await p.evaluate(() => S.slog.length), 1, 'kept after reload');
      await ctx.close(); }

    // ---- feedback: sign-in needed; sent through the function, or saved directly when the function can't be reached ----
    { const { ctx, p } = await fresh();
      await p.evaluate(() => { closeSheet(); ACT.tab({ dataset: { v: 'more' } }); });
      await p.click('[data-act="feedback"]');
      eq(await p.evaluate(() => /Sign in to send feedback/.test(document.querySelector('#sheet').textContent)), true, 'feedback without an account asks to sign in');
      await p.evaluate(() => { closeSheet(); window.FBI = []; window.FBF = 0;
        const from = () => ({ insert: async r => { FBI.push(r); return { error: null }; }, upsert: async () => ({ error: null }) });
        sb = { functions: { invoke: async (n, o) => { FBF++; window.FBO = o.body; return FBF === 1 ? { data: { ok: true }, error: null } : { data: null, error: new Error('not found') }; } }, from };
        USER = { id: 'u1', email: 'tester@example.com' }; });
      await p.click('[data-act="feedback"]');
      eq(await p.evaluate(() => document.querySelector('#fbsend').disabled), true, 'Send is off until something is typed');
      await p.click('[data-act="fbkind"][data-v="idea"]');
      await p.fill('#f_fbk', 'Add a dark purple theme');
      await p.click('#fbsend'); await p.waitForTimeout(200);
      eq(await p.evaluate(() => [FBF, FBO.kind, FBO.message, !!FBO.context.device, FBI.length, document.querySelector('#sheet').hidden]), [1, 'idea', 'Add a dark purple theme', true, 0, true], 'sent through the function, sheet closed');
      eq(await p.evaluate(() => /^Workout · .+ · week 1 · .+ \(not started\)$/.test(FBO.context['came from'])), true, 'reports the workout they came from, not More: ' + await p.evaluate(() => FBO.context['came from']));
      await p.click('[data-act="feedback"]');
      eq(await p.evaluate(() => [document.querySelector('#f_fbk').value, document.querySelector('.opt.on').dataset.v]), ['', 'problem'], 'form is fresh after sending');
      await p.fill('#f_fbk', 'Timer froze'); await p.click('#fbsend'); await p.waitForTimeout(200);
      eq(await p.evaluate(() => [FBF, FBI.length, FBI[0] && FBI[0].message]), [2, 1, 'Timer froze'], 'function down: saved straight to the table');
      // also in the workout ⋮ menu, reporting that workout
      await p.evaluate(() => { ACT.tab({ dataset: { v: 'workout' } }); ACT.sessmenu(); });
      await p.click('#sheet [data-act="feedback"]');
      await p.fill('#f_fbk', 'From the workout'); await p.click('#fbsend'); await p.waitForTimeout(200);
      eq(await p.evaluate(() => /^Workout · .+ · week 1 · /.test(FBI[1].context['came from'])), true, 'Send feedback in the workout menu reports that workout');
      await p.evaluate(() => { sb = null; USER = null; });
      await ctx.close(); }

    // ---- built-in templates reach an existing account once, at load ----
    { const { ctx, p } = await fresh();
      await p.evaluate(() => { S.templates = S.templates.slice(0, 1); delete S.tplv; saveLocal(); });
      await p.reload(); await p.waitForTimeout(500);
      eq(await p.evaluate(() => [S.templates.length, S.tplv === TPL_V]), [8, true], 'older account gets the 7 built-in templates at load');
      await p.evaluate(() => { S.templates = S.templates.filter(t => t.id !== 'tpl-busy2'); saveLocal(); });
      await p.reload(); await p.waitForTimeout(500);
      eq(await p.evaluate(() => S.templates.some(t => t.id === 'tpl-busy2')), false, 'a deleted one stays deleted after reload');
      await p.evaluate(() => { closeSheet(); ACT.newmeso(); npStart('tpl-ppl6'); ACT.mesocreate(); closeSheet(); });
      eq(await p.evaluate(() => [meso().days.length, curSession().exs.length > 0]), [6, true], 'a plan made from a built-in works');
      await ctx.close(); }

    // ---- the screen stays awake for 2 minutes after the rest timer's Go; the pill's stop lets go at once ----
    { const { ctx, p } = await fresh();
      await p.evaluate(() => { window.WL = { req: 0, rel: 0 };
        Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { WL.req++; return { release: async () => { WL.rel++; }, addEventListener() {} }; } } });
        S.prefs.sound = false; S.prefs.rest = { on: true, secs: 60 }; restStart('x'); });
      await p.waitForTimeout(100);
      await p.evaluate(() => { REST.end = Date.now() + 300; });
      await p.waitForTimeout(800);
      eq(await p.evaluate(() => [REST.end, WL.req, WL.rel, !!REST.wl, !!REST.wlT]), [0, 1, 0, true, true], 'after Go: timer done, screen lock still held for 2 minutes');
      await p.evaluate(() => restStart('x')); await p.waitForTimeout(100);
      eq(await p.evaluate(() => [WL.req, WL.rel, !!REST.wlT]), [1, 0, false], 'a new rest keeps the same lock');
      await p.evaluate(() => ACT.reststop());
      eq(await p.evaluate(() => [WL.rel, !!REST.wl]), [1, false], 'stopping with the pill lets the screen sleep again');
      await ctx.close(); }

    // ---- library upgrade from an older device copy (the hip thrust case) ----
    { const { ctx, p } = await fresh();
      await p.evaluate(() => {
        const mh = S.exercises.find(e => e.name === 'Machine Hip Thrust'); mh.load = 'side'; mh.bar = 0;
        const s = curSession(); s.exs.push({ exId: mh.id, side: false, bar: 0, base: 1, planned: 1, joint: null, note: '', sets: [{ w: 70, pw: 70, r: 11, pr: 11 }] }); commit(s);
        S.libv = 7; saveLocal();
      });
      await p.reload(); await p.waitForTimeout(500);
      const r = await p.evaluate(() => { const mh = S.exercises.find(e => e.name === 'Machine Hip Thrust'), x = curSession().exs.find(y => y.exId === mh.id);
        return [x.side, x.bar, x.sets[0].w, [...document.querySelectorAll('.shr')].map(e => e.textContent).includes('Plates: 45 + 25')]; });
      eq(r, [true, 0, 70, true], 'old device copy upgrades: saved workout re-read as one end, 70 kept, plate line shown');
      await ctx.close(); }
  } catch (e) { fail++; console.log('FAIL crashed:', e.message); }

  eq(errs, [], 'no page errors');
  await browser.close(); srv.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
