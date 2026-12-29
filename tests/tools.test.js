// 図面を写すときに使う道具のテスト
// - ◠ 弧に等間隔：選んだ人が、指揮者から同じ距離・等しい角度で並び、指揮者の方を向く
// - ／ 線の上に等間隔：いちばん離れた2つを両はしに、斜めの線の上に等間隔
// - 🔤 端から順にパート名：「Cl×2, Ob, Fl×2」が下手から順に入る。人数が合わないときは知らせる
// - ✏️ 舞台の形をなぞる：下絵の上で角をタップすると、その形の舞台になる（人・下絵もいっしょにずれる）
// - 印刷・PDF：「列ごとのいす・譜面台の数」を入れられる
// 使い方：アプリのフォルダでサーバーを立ててから（例：npx http-server -p 8765 .）
//   node tests/tools.test.js [http://localhost:8765/index.html]
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const URL = process.argv[2] || 'http://localhost:8765/index.html';

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  let ng = 0;
  const check = (ok, msg) => { if (!ok) ng++; console.log((ok ? 'OK ' : 'NG ') + msg); };
  await p.goto(URL);
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('stagesetting.helped', '1'); });
  await p.reload(); await p.waitForTimeout(800);
  const load = d => p.evaluate(d => SS.app.load(d), d).then(() => p.waitForTimeout(400));
  const act = async (name, ids) => { await p.evaluate(ids => SS.app.select(ids), ids); await p.evaluate(n => document.querySelector(`[data-act="${n}"]`).click(), name); await p.waitForTimeout(250); };
  const items = () => p.evaluate(() => JSON.parse(JSON.stringify(SS.app.doc().items)));

  // 1) 弧に等間隔
  const pl = (id, x, y, label) => ({ id, type: 'player', label: label || 'Cl', x, y, rot: 0 });
  await load({ version: 1, stage: { w: 1400, d: 1000, shape: 'rect' }, opts: {}, items: [
    { id: 'pod', type: 'podium', x: 700, y: 900, rot: 180 },
    pl('a', 450, 820), pl('b', 560, 640), pl('c', 700, 610), pl('d', 820, 700), pl('e', 960, 860),
  ] });
  await act('arcRow', ['a', 'b', 'c', 'd', 'e']);
  let its = await items();
  const c = await p.evaluate(() => SS.app.conductor());
  const ps = its.filter(i => i.type === 'player');
  const rs = ps.map(i => Math.hypot(i.x - c.x, i.y - c.y)), angs = ps.map(i => Math.atan2(i.x - c.x, c.y - i.y)).sort((a, b) => a - b);
  const gaps = angs.slice(1).map((a, i) => a - angs[i]);
  check(Math.max(...rs) - Math.min(...rs) < 1, `弧に並べると指揮者から同じ距離（${rs.map(Math.round)}）`);
  check(Math.max(...gaps) - Math.min(...gaps) < 0.002, '角度が等間隔');
  const facing = ps.every(i => { const a = (i.rot * Math.PI) / 180, fx = -Math.sin(a), fy = Math.cos(a), vx = c.x - i.x, vy = c.y - i.y, L = Math.hypot(vx, vy); return (fx * vx + fy * vy) / L > 0.99; });
  check(facing, 'みんな指揮者の方を向く');

  // 2) 端から順にパート名
  await p.evaluate(() => SS.app.select(['a', 'b', 'c', 'd', 'e']));
  await p.evaluate(() => document.querySelector('[data-act="labelSeq"]').click()); await p.waitForTimeout(200);
  await p.fill('#lsText', 'Cl×2, Ob, Fl×3');
  check(/多い/.test(await p.textContent('#lsInfo')), '人数より多いと知らせる');
  await p.fill('#lsText', 'Cl×2, Ob, Fl×2');
  check(/ぴったり/.test(await p.textContent('#lsInfo')), '人数ぴったりと知らせる');
  await p.click('#lsOk'); await p.waitForTimeout(200);
  its = await items();
  const order = its.filter(i => i.type === 'player').sort((a, b) => Math.atan2(a.x - c.x, c.y - a.y) - Math.atan2(b.x - c.x, c.y - b.y)).map(i => i.label);
  check(order.join(',') === 'Cl,Cl,Ob,Fl,Fl', `下手から順に入る（${order}）`);

  // 3) 線の上に等間隔（斜め）
  await load({ version: 1, stage: { w: 1400, d: 1000, shape: 'rect' }, opts: {}, items: [
    pl('t1', 1100, 300, 'Tuba'), pl('t2', 1150, 420, 'Tuba'), pl('t3', 1110, 470, 'Tuba'), pl('t4', 1200, 700, 'Tuba'),
  ] });
  await act('lineRow', ['t1', 't2', 't3', 't4']);
  its = await items();
  const L = ['t1', 't2', 't3', 't4'].map(id => its.find(i => i.id === id));
  const d1 = Math.hypot(L[1].x - L[0].x, L[1].y - L[0].y), d2 = Math.hypot(L[2].x - L[1].x, L[2].y - L[1].y), d3 = Math.hypot(L[3].x - L[2].x, L[3].y - L[2].y);
  const cross = Math.abs((L[2].x - L[0].x) * (L[3].y - L[0].y) - (L[2].y - L[0].y) * (L[3].x - L[0].x));
  check(Math.abs(d1 - d2) < 1 && Math.abs(d2 - d3) < 1, `等間隔（${[d1, d2, d3].map(Math.round)}cm）`);
  check(cross < 200, '一直線に並ぶ');
  check(L[0].x === 1100 && L[0].y === 300 && L[3].x === 1200 && L[3].y === 700, '両はしは動かない');

  // 4) 舞台の形をなぞる
  await p.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 400; c.height = 300; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 400, 300);
    SS.app.load({ version: 1, stage: { w: 1400, d: 1000, shape: 'rect' }, opts: {}, items: [{ id: 'x1', type: 'player', label: 'Fl', x: 700, y: 500, rot: 0 }],
      underlay: { src: c.toDataURL('image/jpeg'), x: 0, y: 0, w: 1400, h: 1000, rot: 0, opacity: 0.5, pxW: 400, pxH: 300, cmPerPx: 0 } });
  });
  await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector('[data-pick="outline"]').click()); await p.waitForTimeout(200);
  check(await p.evaluate(() => !document.getElementById('pickHint').hidden && /角/.test(document.getElementById('pickHintText').textContent)), '「舞台の形をなぞる」で角のタップを待つ');
  const toScreen = (x, y) => p.evaluate(([x, y]) => { const svg = document.getElementById('canvas'); const m = svg.getScreenCTM(); const g = document.getElementById('layerItems'); const mm = (g && g.getScreenCTM()) || m; const pt = svg.createSVGPoint(); pt.x = x; pt.y = y; const q = pt.matrixTransform(mm); return [q.x, q.y]; }, [x, y]);
  for (const [x, y] of [[300, 100], [1100, 100], [1300, 900], [100, 900]]) { const s = await toScreen(x, y); await p.mouse.click(s[0], s[1]); await p.waitForTimeout(120); }
  check(await p.evaluate(() => !document.getElementById('pickDone').hidden), '3つ以上で「できた」が出る');
  const s0 = await toScreen(300, 100); await p.mouse.click(s0[0], s0[1]); await p.waitForTimeout(300);
  const st = await p.evaluate(() => { const d = SS.app.doc(); return { st: d.stage, u: { x: d.underlay.x, y: d.underlay.y }, pl: d.items.find(i => i.id === 'x1') }; });
  check(st.st.shape === 'poly' && st.st.pts.length === 4, `最初の点を押すと完成：角4つの舞台（${JSON.stringify(st.st.pts)}）`);
  check(Math.abs(st.st.w - 1200) < 15 && Math.abs(st.st.d - 800) < 15, `幅12m・奥行8mになる（${st.st.w}×${st.st.d}）`);
  check(Math.abs(st.u.x + 100) < 15 && Math.abs(st.pl.x - 600) < 15 && Math.abs(st.pl.y - 400) < 15, '下絵と人も、いっしょにずれる');

  // 5) 空き席（いす＋譜面台）：奏者から見て右どなりに1組、いっしょに動く。いす・譜面台の数に入る
  await load({ version: 1, stage: { w: 1400, d: 1000, shape: 'rect' }, opts: {}, items: [{ id: 'pod', type: 'podium', x: 700, y: 900, rot: 180 }, pl('s1', 700, 500, 'Hr')] });
  const n0 = await p.evaluate(() => SS.equipmentSummary(SS.app.doc().items).filter(e => e.key === 'chair' || e.key === 'stand').map(e => e.n));
  await p.evaluate(() => SS.app.select(['s1'])); await p.waitForTimeout(200);
  await p.click('#propSeatR'); await p.waitForTimeout(200);
  its = await items();
  const ch = its.find(i => i.type === 'chair'), sd = its.find(i => i.type === 'stand'), s1 = its.find(i => i.id === 's1');
  check(ch && sd && ch.grp && ch.grp === sd.grp, '空き席：いすと譜面台が1組で置かれ、いっしょに動く');
  check(ch && ch.x < s1.x - 60 && Math.abs(ch.y - s1.y) < 1, `奏者から見て右どなり（客席を向いた人なので舞台の左側）に置かれる（x の差 ${ch && Math.round(ch.x - s1.x)}）`);
  check(sd && sd.y > ch.y, '譜面台は、いすの前');
  const n1 = await p.evaluate(() => SS.equipmentSummary(SS.app.doc().items).filter(e => e.key === 'chair' || e.key === 'stand').map(e => e.n));
  check(n1[0] === n0[0] + 1 && n1[1] === n0[1] + 1, `いすと譜面台の数が1つずつ増える（${n0} → ${n1}）`);

  // 6) 列ごとのいす・譜面台
  const svg = await p.evaluate(() => SS.render.fullSVG(SS.app.doc(), {}, SS.app.conductor(), { rows: true }));
  const txt = typeof svg === 'string' ? svg : svg.svg;
  check(/列ごとのいす・譜面台/.test(txt) && /いす\d+・譜面台\d+/.test(txt), '印刷に「列ごとのいす・譜面台」が入る');

  // 7) 客席の人の足もとに花道を敷く：花道の上の人は「舞台の外」ではなく「花道」に数え、縁の警告に出ない
  await load({ version: 1, stage: { w: 1400, d: 1000, shape: 'rect' }, opts: {}, items: [{ id: 'pod', type: 'podium', x: 700, y: 900, rot: 180 }, pl('b1', 60, 1100, 'Tp'), pl('b2', 70, 1180, 'Tp'), pl('b3', 80, 1260, 'Tp')] });
  await p.evaluate(() => SS.app.select(['b1', 'b2', 'b3'])); await p.waitForTimeout(200);
  check(!!(await p.$('#propRunway')), '舞台の外の人を選ぶと「足もとに花道を敷く」が出る');
  await p.click('#propRunway'); await p.waitForTimeout(200);
  const rw = await p.evaluate(() => { const d = SS.app.doc(), r = d.items.find(i => i.type === 'runway'); return { r, on: ['b1', 'b2', 'b3'].every(id => SS.onRunway(d.items, d.items.find(i => i.id === id))), fc: SS.render.formCounts(d), w: SS.checks(d).map(w => w.kind) }; });
  check(rw.r && rw.on, `3人とも花道の上に乗る（${JSON.stringify(rw.r)}）`);
  check(rw.r && rw.r.y - rw.r.h / 2 < 1000, '花道は舞台の縁までつながる');
  check(rw.fc.runway && rw.fc.runway.c === 3 && !rw.fc.off, '数は「花道」に入る');
  check(!rw.w.includes('edge'), '花道の人は縁の警告に出ない');

  // 8) 打楽器奏者の譜面台は、自分の楽器の上にかかっても重なりにしない（ほかの楽器とは重なりにする）
  await load({ version: 1, stage: { w: 1400, d: 1000, shape: 'rect' }, opts: {}, items: [{ id: 'pod', type: 'podium', x: 700, y: 900, rot: 180 },
    { id: 'pp', type: 'player', label: 'Perc', x: 300, y: 300, rot: 0, grp: 'g1' }, { id: 'mx', type: 'xylo', x: 300, y: 370, rot: 0, grp: 'g1' }] });
  let ov = await p.evaluate(() => SS.checks(SS.app.doc()).filter(w => w.kind === 'overlap').length);
  check(ov === 0, '打楽器奏者の譜面台と自分の楽器は、重なりにしない');
  await p.evaluate(() => { const d = SS.app.doc(); d.items.push({ id: 'm2', type: 'vib', x: 340, y: 390, rot: 0 }); });
  ov = await p.evaluate(() => SS.checks(SS.app.doc()).filter(w => w.kind === 'overlap').length);
  check(ov === 1, '楽器どうしが重なれば、重なりに出る');

  // 9) 舞台袖・舞台裏：設定でつけると灰色の床と「下手袖」「上手袖」が出る。ホールの一覧に形があれば入る
  await load({ version: 1, stage: { w: 1400, d: 1000, bw: 1000, shape: 'shell' }, opts: {}, items: [] });
  await p.evaluate(() => { const c = document.getElementById('stageHouse'); c.checked = true; c.dispatchEvent(new Event('change')); }); await p.waitForTimeout(300);
  const hs = await p.evaluate(() => ({ h: SS.app.doc().stage.house, svg: document.getElementById('canvas').innerHTML, w: document.getElementById('houseWing').value }));
  check(hs.h && hs.h.pts.length === 4 && /下手袖/.test(hs.svg) && /上手袖/.test(hs.svg), '袖・舞台裏を表示すると、下手袖・上手袖が出る');
  check(hs.w === '4', `袖の幅は、はじめ4m（${hs.w}）`);
  await p.evaluate(() => { const e = document.getElementById('houseWing'); e.value = '6'; e.dispatchEvent(new Event('change')); }); await p.waitForTimeout(200);
  const hx = await p.evaluate(() => Math.min(...SS.app.doc().stage.house.pts.map(v => v[0])));
  check(hx === -600, `袖の幅を6mにすると、左の壁が舞台の6m外（${hx}）`);
  await p.evaluate(() => { const c = document.getElementById('stageHouse'); c.checked = false; c.dispatchEvent(new Event('change')); }); await p.waitForTimeout(200);
  check(!(await p.evaluate(() => /下手袖/.test(document.getElementById('canvas').innerHTML))), '表示を消すと出なくなる');
  const kw = await p.evaluate(() => { const h = SS.HALLS.find(h => /カルッツ/.test(h.name)); return !!h.house; });
  check(kw, 'カルッツかわさきには、袖・舞台裏の形が入っている');

  // 10) 「重なりだけ直す」：重なった小さい物だけを近くの空いた所へずらし、ほかは動かさない。客席の人は「自動で直す」でも動かさない
  await load({ version: 1, stage: { w: 1400, d: 1000, shape: 'rect' }, opts: {}, items: [{ id: 'pod', type: 'podium', x: 700, y: 900, rot: 180 },
    pl('f1', 700, 600, 'Fl'), pl('f2', 800, 600, 'Fl'),
    { id: 'mx', type: 'marimba43', x: 300, y: 400, rot: 0 }, { id: 'tb', type: 'table', x: 330, y: 420, rot: 0 },
    pl('bd', 60, 1150, 'Tp')] });
  const pos = () => p.evaluate(() => Object.fromEntries(SS.app.doc().items.map(i => [i.id, [Math.round(i.x), Math.round(i.y)]])));
  const p0 = await pos();
  await p.evaluate(() => { const c = document.getElementById('warnChip'); if (!c.hidden) c.click(); }); await p.waitForTimeout(300);
  check(!!(await p.$('#warnFixOv')), '重なりがあると「重なりだけ直す」が出る');
  await p.evaluate(() => document.getElementById('warnFixOv').click()); await p.waitForTimeout(300);
  const p1 = await pos();
  const movedIds = Object.keys(p0).filter(k => p0[k][0] !== p1[k][0] || p0[k][1] !== p1[k][1]);
  const ovLeft = await p.evaluate(() => SS.checks(SS.app.doc()).filter(w => w.kind === 'overlap').length);
  check(ovLeft === 0 && movedIds.join() === 'tb', `重なりが消え、動いたのは小物台だけ（${movedIds}）`);
  check(Math.hypot(p1.tb[0] - p0.tb[0], p1.tb[1] - p0.tb[1]) < 150, '小物台は近くへ少しだけ動く');
  // 「自動で直す」でも、客席の人（バンダ）は動かさない
  await p.evaluate(() => { const d = SS.app.doc(); d.items.find(i => i.id === 'tb').x = 330; d.items.find(i => i.id === 'tb').y = 420; d.items.find(i => i.id === 'f2').x = 720; });
  await p.evaluate(() => SS.app.load(JSON.parse(JSON.stringify(SS.app.doc())))); await p.waitForTimeout(300);
  await p.evaluate(() => { const c = document.getElementById('warnChip'); if (document.getElementById('warnList').hidden) c.click(); }); await p.waitForTimeout(300);
  await p.evaluate(() => document.getElementById('warnFix').click()); await p.waitForTimeout(500);
  const p2 = await pos();
  check(p2.bd[0] === p0.bd[0] && p2.bd[1] === p0.bd[1], '「自動で直す」でも、客席のバンダは動かない');

  // 11) 図の椅子をタップして人を置く：パート名を入れて、続けてタップ。タップした所にそのまま置き、指揮者の方を向く
  await p.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 400; c.height = 300; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 400, 300);
    SS.app.load({ version: 1, stage: { w: 1400, d: 1000, shape: 'rect' }, opts: {}, items: [{ id: 'pod', type: 'podium', x: 700, y: 900, rot: 180 }],
      underlay: { src: c.toDataURL('image/jpeg'), x: 0, y: 0, w: 1400, h: 1000, rot: 0, opacity: 0.5, pxW: 400, pxH: 300, cmPerPx: 0 } });
  });
  await p.waitForTimeout(400);
  await p.evaluate(() => document.getElementById('btnSeatTap').click()); await p.waitForTimeout(200);
  check(await p.evaluate(() => !document.getElementById('seatLabelWrap').hidden), 'タップで置くモードで、パート名の欄が出る');
  await p.fill('#seatLabel', 'Cl');
  for (const [x, y] of [[400, 600], [500, 520], [600, 480]]) { const s0 = await toScreen(x, y); await p.mouse.click(s0[0], s0[1]); await p.waitForTimeout(150); }
  await p.fill('#seatLabel', 'Fl');
  { const s0 = await toScreen(900, 500); await p.mouse.click(s0[0], s0[1]); await p.waitForTimeout(150); }
  const tp = await p.evaluate(() => SS.app.doc().items.filter(i => i.type === 'player').map(i => ({ l: i.label, x: Math.round(i.x), y: Math.round(i.y), r: i.rot })));
  check(tp.length === 4 && tp.filter(t => t.l === 'Cl').length === 3 && tp[3].l === 'Fl', `続けて4人置ける（Cl 3人・Fl 1人：${JSON.stringify(tp)}）`);
  check(tp.every((t, i) => Math.abs(t.x - [400, 500, 600, 900][i]) < 6 && Math.abs(t.y - [600, 520, 480, 500][i]) < 6), 'タップした所にそのまま置く');
  check(tp[0].r < -10 && tp[3].r > 10, '指揮者の方を向く');
  await p.evaluate(() => document.getElementById('placeCancel').click()); await p.waitForTimeout(150);
  check(await p.evaluate(() => document.getElementById('placeHint').hidden), '「やめる」で終わる');

  // 12) この場所のまま、楽器の方を向いてくっつける
  await load({ version: 1, stage: { w: 1400, d: 1000, shape: 'rect' }, opts: {}, items: [{ id: 'pod', type: 'podium', x: 700, y: 900, rot: 180 },
    { id: 'pp', type: 'player', label: 'Perc', x: 300, y: 300, rot: 180 }, { id: 'mr', type: 'marimba43', x: 400, y: 300, rot: 0 }] });
  await p.evaluate(() => SS.app.select(['pp', 'mr'])); await p.waitForTimeout(200);
  check(!!(await p.$('#propFaceIns')), '奏者と楽器を選ぶと「楽器の方を向いてくっつける」が出る');
  await p.click('#propFaceIns'); await p.waitForTimeout(200);
  const fi = await p.evaluate(() => { const d = SS.app.doc(); return { pp: d.items.find(i => i.id === 'pp'), mr: d.items.find(i => i.id === 'mr') }; });
  check(fi.pp.x === 300 && fi.pp.y === 300, '奏者の場所は変わらない');
  check(Math.abs(fi.pp.rot + 90) < 1, `奏者は右（楽器の方）を向く（${fi.pp.rot}）`);
  check(fi.pp.grp && fi.pp.grp === fi.mr.grp && Math.abs(fi.mr.rot + 90) < 1, '楽器といっしょに動き、鍵盤は奏者の方を向く');

  check(!errs.length, 'エラーなし ' + errs.join(' / '));
  console.log(ng ? `NG ${ng}件` : 'すべて OK');
  await b.close();
  process.exit(ng ? 1 : 0);
})();
