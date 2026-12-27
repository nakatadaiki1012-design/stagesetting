// 「用紙の型」を確かめるテスト
// - 用紙の上の文字（自動の数・手で書いた文字）を型として覚え、文字を消してから当てはめると、同じ場所・同じ数に戻る
// - 用紙を動かす・大きくしてから当てはめても、用紙の同じ所に入る
// - 同じ用紙（少しずれた・暗いスキャン）は「同じ用紙」と見分け、ちがう図は見分けない（自動で当てはめない）
// - 「枠を押して数を置く」：押した所に「？」が置かれ、数を選ぶと入る。続けて押せる
// - 型をファイルに保存して読み込める形（stagesettingFormTypes）
// 使い方：アプリのフォルダでサーバーを立ててから（例：npx http-server -p 8765 .）
//   node tests/formtype.test.js [http://localhost:8765/index.html]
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

  // テスト用の用紙の画像（枠と文字）を作って、下絵にする
  await p.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 1400; c.height = 1000;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = '#000'; g.lineWidth = 4; g.fillStyle = '#000'; g.font = '40px sans-serif';
    g.strokeRect(40, 40, 1320, 120); [300, 700, 1000].forEach(x => { g.beginPath(); g.moveTo(x, 40); g.lineTo(x, 160); g.stroke(); });
    g.fillText('人数', 720, 110); g.fillText('椅子', 1020, 110);
    g.strokeRect(1000, 300, 360, 400); [400, 500, 600].forEach(y => { g.beginPath(); g.moveTo(1000, y); g.lineTo(1360, y); g.stroke(); });
    g.beginPath(); g.ellipse(500, 600, 400, 250, 0, Math.PI, 0); g.stroke();
    window.__form = c.toDataURL('image/jpeg', 0.9);
    const d = {
      version: 1, stage: { w: 1200, d: 800, shape: 'rect' }, opts: {},
      underlay: { src: window.__form, x: -100, y: -300, w: 1400, h: 1000, rot: 0, opacity: 0.5, pxW: 1400, pxH: 1000, cmPerPx: 0 },
      items: [
        { id: 'pod', type: 'podium', x: 500, y: 600, rot: 180 },
        { id: 'a1', type: 'player', label: 'Fl', x: 400, y: 400, rot: 0 },
        { id: 'a2', type: 'player', label: 'Cl', x: 600, y: 400, rot: 0 },
        { id: 't1', type: 'text', label: '', x: 800, y: -200, fontSize: 50, auto: 'people' },
        { id: 't2', type: 'text', label: '', x: 1100, y: -200, fontSize: 50, auto: 'chairs' },
        { id: 't3', type: 'text', label: '○○高校', x: 300, y: -200, fontSize: 70 },
      ],
    };
    SS.app.load(d);
  });
  await p.waitForTimeout(500);
  const t = await p.evaluate(() => SS.formTypes.remember('テスト用紙'));
  check(t && t.texts.length === 3 && t.texts.filter(x => x.auto).length === 2, `型を覚える：文字3個（自動の数2個）（${t && t.texts.length}）`);
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('stagesetting.formTypes') || '[]').length);
  check(saved === 1, 'ブラウザに型が残る');

  // 文字を消し、用紙を動かして大きくしてから、自動で当てはめる
  const r = await p.evaluate(async () => {
    const D = SS.app.doc();
    D.items = D.items.filter(i => i.type !== 'text');
    const u = D.underlay; u.x += 120; u.y += 40; u.w *= 1.2; u.h *= 1.2;
    await SS.formTypes.autoApply();
    const ts = SS.app.doc().items.filter(i => i.type === 'text');
    const f = i => SS.render.worldToUnderlay(u, i.x, i.y);
    return ts.map(i => ({ auto: i.auto || '', label: i.label, fx: +f(i).fx.toFixed(3), fy: +f(i).fy.toFixed(3), fs: i.fontSize }));
  });
  const ppl = r.find(x => x.auto === 'people'), nm = r.find(x => !x.auto);
  check(r.length === 3, `自動で当てはめると文字が3個に戻る（${r.length}）`);
  check(ppl && ppl.label === '2' && Math.abs(ppl.fx - 900 / 1400) < 0.005 && Math.abs(ppl.fy - 100 / 1000) < 0.005, `人数の枠は用紙の同じ所で、数は2 ${JSON.stringify(ppl)}`);
  check(nm && nm.label === '○○高校' && nm.fs === 84, `手で書いた文字も戻り、用紙に合わせて大きくなる ${JSON.stringify(nm)}`);
  check(await p.evaluate(() => /自動で書き込みました/.test(document.getElementById('toast').textContent)), '自動で書き込んだことを知らせる（元に戻すボタンつき）');

  // 同じ用紙・ちがう図の見分け
  const sims = await p.evaluate(async () => {
    const u = SS.app.doc().underlay, fp0 = await SS.formTypes.fingerprint(u);
    const img = new Image(); await new Promise(r => { img.onload = r; img.src = u.src; });
    const make = fn => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); fn(g, c); return Object.assign({}, u, { src: c.toDataURL('image/jpeg', 0.8) }); };
    const rescan = make((g, c) => { g.filter = 'brightness(0.85) contrast(1.2)'; g.drawImage(img, 8, 8); });
    const other = make((g, c) => { g.strokeStyle = '#000'; g.lineWidth = 6; for (let i = 0; i < 25; i++) g.strokeRect((i * 97) % c.width, (i * 61) % c.height, 260, 180); });
    return { rescan: SS.formTypes.similar(fp0, await SS.formTypes.fingerprint(rescan)), other: SS.formTypes.similar(fp0, await SS.formTypes.fingerprint(other)) };
  });
  check(sims.rescan > 0.85, `少しずれた・暗いスキャンも同じ用紙と見分ける（${sims.rescan.toFixed(3)}）`);
  check(sims.other < 0.6, `ちがう図は同じ用紙と見分けない（${sims.other.toFixed(3)}）`);

  // 枠を押して数を置く
  await p.evaluate(() => SS.formTypes.startAutoPlace());
  check(await p.evaluate(() => !document.getElementById('placeHint').hidden), '「枠を押して数を置く」で、押す場所を待つ');
  const at = await p.evaluate(() => { const r = document.getElementById('canvas').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await p.mouse.click(at[0], at[1]); await p.waitForTimeout(300);
  const sel = await p.evaluate(() => SS.app.selected().map(i => i.type + ':' + i.label));
  check(sel.length === 1 && sel[0] === 'text:？', `押した所に「？」が置かれる（${sel}）`);
  await p.selectOption('#propAuto', 'stands'); await p.waitForTimeout(300);
  const after = await p.evaluate(() => ({ lab: SS.app.doc().items.filter(i => i.auto === 'stands').map(i => i.label), again: !document.getElementById('placeHint').hidden }));
  check(after.lab.length === 1 && after.lab[0] === '2', `数を選ぶと入る（譜面台 ${after.lab}）`);
  check(after.again, '続けて次の枠を押せる');
  await p.click('#placeCancel');
  check(await p.evaluate(() => document.getElementById('placeHint').hidden), '「やめる」で終わる');

  // 型のダイアログが開き、型が並ぶ
  await p.evaluate(() => document.getElementById('btnFormTypes').click()); await p.waitForTimeout(300);
  check(await p.evaluate(() => /テスト用紙/.test(document.getElementById('modalBody').textContent) && !!document.querySelector('[data-ftapply]')), '「用紙の型」に覚えた型が並ぶ');

  check(!errs.length, 'エラーなし ' + errs.join(' / '));
  console.log(ng ? `NG ${ng}件` : 'すべて OK');
  await b.close();
  process.exit(ng ? 1 : 0);
})();
