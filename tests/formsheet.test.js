// 「下絵の用紙に書き込んで出す」：下絵の範囲だけが紙いっぱいに出て、◯×・楽器・文字が乗ることを確かめるテスト
// 使い方：アプリのフォルダでサーバーを立ててから（例：npx http-server -p 8765 .）
//   node tests/formsheet.test.js [http://localhost:8765/index.html]
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const URL = process.argv[2] || 'http://localhost:8765/index.html';

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL);
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('stagesetting.helped', '1'); });
  await p.reload();
  await p.waitForTimeout(800);
  let ng = 0;
  const check = (ok, msg) => { if (!ok) ng++; console.log((ok ? 'OK ' : 'NG ') + msg); };
  // 白い 4×3 の画像を下絵に（舞台より広く）
  const r = await p.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 40; c.height = 30; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 40, 30);
    const d = JSON.parse(JSON.stringify(SS.state.doc));
    d.underlay = { src: c.toDataURL('image/png'), x: -400, y: -300, w: 4000, h: 3000, rot: 0, opacity: 0.5 };
    d.items.push({ type: 'text', x: 500, y: -200, w: 300, h: 50, rot: 0, label: '団体名テスト', fontSize: 40 }, { type: 'wadaiko', x: 300, y: 600, rot: 0, label: '☆和太鼓' });
    SS.app.load(d);
    const f = SS.render.formSheet(SS.state.doc, SS.state.doc.options);
    return { landscape: f.landscape, vb: (f.svg.match(/viewBox="([^"]+)"/) || [])[1], img: f.svg.includes('<image'), mono: f.svg.includes('class="mono"'), text: f.svg.includes('団体名テスト'), star: f.svg.includes('☆和太鼓'), circles: (f.svg.match(/<circle/g) || []).length, players: SS.state.doc.items.filter(i => i.type === 'player').length };
  });
  check(r.vb === '-400 -300 4000 3000', `用紙の範囲は下絵の範囲だけ（${r.vb}）`);
  check(r.landscape, '横長の下絵は A4 横');
  check(r.img && r.mono, '下絵の画像の上に、白黒の図');
  check(r.text, '文字（団体名など）も書き込まれる');
  check(r.star, '楽器の名前（☆和太鼓）も出る');
  check(r.circles >= r.players, `人は◯で書かれる（◯${r.circles}・人${r.players}）`);
  // 書き出すの画面から PNG を作れる
  await p.click('#btnOut'); await p.waitForTimeout(300);
  await p.click('#outForm'); await p.waitForTimeout(200);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#formPng')]);
  check(!!dl, "「📝 下絵の用紙に書き込んで出す」から PNG を保存できる");
  // 下絵がないときはボタンを出さない
  await p.keyboard.press('Escape');
  await p.evaluate(() => { const d = JSON.parse(JSON.stringify(SS.state.doc)); d.underlay = null; SS.app.load(d); });
  await p.click('#btnOut'); await p.waitForTimeout(300);
  check(!(await p.$('#outForm')), '下絵がないときは、このボタンは出ない');
  check(!errs.length, 'エラーなし' + (errs.length ? '：' + errs.join(' / ') : ''));
  await b.close();
  console.log(ng ? `NG ${ng}件` : 'すべて OK');
  process.exit(ng ? 1 : 0);
})();
