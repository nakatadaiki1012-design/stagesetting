// 提出用紙の「自動で入れる数」と、奏者の「＋譜面台・＋うしろに椅子・2人を入れ替える」を確かめるテスト
// - 文字に自動の数をつけると、人数・椅子・譜面台・床の列・打楽器の数が入る
// - 譜面台を足す・椅子を足すと、数がひとりでに直る。足した物は奏者といっしょに動く
// - 楽器ごと2人の場所を入れ替えられる。戻すと元に戻る
// 使い方：アプリのフォルダでサーバーを立ててから（例：npx http-server -p 8765 .）
//   node tests/formauto.test.js [http://localhost:8765/index.html]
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

  // 打楽器2人（楽器とまとまり）・床の2列・ひな壇なし の小さな図
  const doc = {
    version: 1, stage: { w: 1200, d: 800, shape: 'rect' }, opts: {},
    items: [
      { id: 'pod', type: 'podium', x: 600, y: 700, rot: 180 },
      { id: 'a1', type: 'player', label: 'Fl', x: 500, y: 500, rot: 180 },
      { id: 'a2', type: 'player', label: 'Cl', x: 700, y: 500, rot: 180 },
      { id: 'b1', type: 'player', label: 'Tp', x: 600, y: 330, rot: 180 },
      { id: 'p1', type: 'player', label: 'Perc', x: 200, y: 300, rot: 180, grp: 'g1' },
      { id: 'm1', type: 'marimba43', x: 200, y: 360, rot: 0, grp: 'g1' },
      { id: 'p2', type: 'player', label: 'Perc', x: 1000, y: 300, rot: 180, grp: 'g2' },
      { id: 'v1', type: 'vib', x: 1000, y: 350, rot: 0, grp: 'g2' },
      { id: 't1', type: 'text', label: '', x: 100, y: -100, auto: 'people' },
      { id: 't2', type: 'text', label: '', x: 200, y: -100, auto: 'chairs' },
      { id: 't3', type: 'text', label: '', x: 300, y: -100, auto: 'stands' },
      { id: 't4', type: 'text', label: '', x: 400, y: -100, auto: 'floor1.c' },
      { id: 't5', type: 'text', label: '', x: 500, y: -100, auto: 'floor2.s' },
      { id: 't6', type: 'text', label: '', x: 600, y: -100, auto: 'perc.s' },
      { id: 't7', type: 'text', label: '', x: 700, y: -100, auto: 'perc.c' },
      { id: 't8', type: 'text', label: 'x', x: 800, y: -100, auto: 'floor5.c' },
    ],
  };
  await p.evaluate(d => SS.app.load(d), doc); await p.waitForTimeout(500);
  const lab = () => p.evaluate(() => Object.fromEntries(SS.app.doc().items.filter(i => i.auto).map(i => [i.auto, i.label])));
  let L = await lab();
  check(L.people === '5' && L.chairs === '3' && L.stands === '5', `合計：人数5・椅子3・譜面台5（${L.people}・${L.chairs}・${L.stands}）`);
  check(L['floor1.c'] === '2' && L['floor2.s'] === '1', `床の列：最前列の椅子2・2列目の譜面台1（${L['floor1.c']}・${L['floor2.s']}）`);
  check(L['perc.s'] === '2' && L['perc.c'] === '0', `打楽器：譜面台2・椅子0（${L['perc.s']}・${L['perc.c']}）`);
  check(L['floor5.c'] === '', 'だれもいない列は空けておく');

  // 選んで ＋譜面台（右に）・＋うしろに椅子
  const choose = async ids => { await p.evaluate(ids => SS.app.select(ids), ids); await p.waitForTimeout(200); };
  await choose(['p1']);
  await p.click('#propStandR'); await p.waitForTimeout(200);
  await p.click('#propChairBack'); await p.waitForTimeout(200);
  L = await lab();
  check(L.stands === '6' && L['perc.s'] === '3' && L['perc.c'] === '1' && L.chairs === '4', `足すと数が直る：譜面台6・打楽器の譜面台3・打楽器の椅子1（${L.stands}・${L['perc.s']}・${L['perc.c']}）`);
  const side = await p.evaluate(() => { const pl = SS.app.doc().items.find(i => i.id === 'p1'); const st = SS.app.doc().items.filter(i => i.type === 'stand')[0]; const ch = SS.app.doc().items.find(i => i.type === 'chair'); return { stG: st.grp === pl.grp, chG: ch.grp === pl.grp, stX: st.x - pl.x, chY: ch.y - pl.y }; });
  // rot 180（奥を向く）の人：右は +x 側、うしろは +y 側
  check(side.stG && side.chG, '足した譜面台・椅子は奏者といっしょに動く');
  check(side.stX > 20, `譜面台は奏者から見て右（x の差 ${Math.round(side.stX)}）`);
  check(side.chY > 40, `椅子は奏者のうしろ（y の差 ${Math.round(side.chY)}）`);

  // 楽器を2つ選んで、2人の場所を入れ替える
  await choose(['m1', 'v1']);
  check(await p.evaluate(() => !!document.getElementById('propSwap')), '楽器を2つ選んでも「2人の場所を入れ替える」が出る');
  await p.click('#propSwap'); await p.waitForTimeout(200);
  const pos = await p.evaluate(() => Object.fromEntries(SS.app.doc().items.filter(i => ['p1', 'p2', 'm1', 'v1'].includes(i.id)).map(i => [i.id, [Math.round(i.x), Math.round(i.y)]])));
  check(pos.p1[0] === 1000 && pos.p2[0] === 200 && pos.m1[0] === 1000 && pos.m1[1] === 360 && pos.v1[0] === 200 && pos.v1[1] === 350, `楽器ごと入れ替わる ${JSON.stringify(pos)}`);
  await p.keyboard.press('Control+z'); await p.waitForTimeout(200);
  const back = await p.evaluate(() => Math.round(SS.app.doc().items.find(i => i.id === 'p1').x));
  check(back === 200, '戻すと元の場所に戻る');

  check(!errs.length, 'エラーなし ' + errs.join(' / '));
  console.log(ng ? `NG ${ng}件` : 'すべて OK');
  await b.close();
  process.exit(ng ? 1 : 0);
})();
