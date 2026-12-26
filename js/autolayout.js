/* 編成（パートごとの人数）から、自動で配置を作る */
window.SS = window.SS || {};

(function (SS) {
  const A = {};
  const G = () => SS.geo;
  const R = () => SS.render;
  // 舞台の左右のはし。上手・下手の出入り口（ホールの設備・部品）の前 1.2m は使わない（扉の高さ ±1m の所は、そのぶん内側に）
  // A.ctxItems：いまの配置図の物（部品の出入り口を見るため。かんたん編成で並べるときに app.js が入れる）
  const xRangeD = (stage, y) => {
    const [l, r] = R().xRange(stage, y);
    const ds = SS.doorZones ? SS.doorZones(stage, A.ctxItems).filter(d => d.side !== 'B') : [];
    let a = l, b = r;
    ds.forEach(d => { if (y + 100 > d.zone.y0 && y - 100 < d.zone.y1) { if (d.side === 'L') a = Math.max(a, d.zone.x1 + 5); else b = Math.min(b, d.zone.x0 - 5); } });
    return [a, b];
  };
  // ピアノと奏者：鍵盤を下手に向け（rot 90）、奏者は鍵盤の前（下手側）に座って上手（指揮者・バンド）の方を向く。
  // 蓋の開く曲線の側（奏者の右手側）が客席を向く
  const pianoAt = (px, py) => {
    const C = SS.CATALOG.piano;
    return [{ type: 'piano', x: px, y: py, rot: 90 }, { type: 'player', label: 'Pf', x: px - C.h / 2 - 38, y: py, rot: -90 }];
  };
  const rep = (label, n) => Array.from({ length: Math.max(0, n | 0) }, () => label);

  // ---------------------------------------------------------------- ひな壇（平台＋箱馬）
  // 1寸 = 3.03cm。平台の厚み 4寸(12.1cm)。箱馬 6寸×1尺×1尺7寸（向きで高さが変わる）
  SS.RISER_HEIGHTS = [
    { v: 12.1, name: '4寸（約12cm）', how: '平台を床にじか置き' },
    { v: 21.2, name: '7寸（約21cm）', how: '3寸の足（角材・半箱馬）＋平台' },
    { v: 30.3, name: '1尺（約30cm）', how: '箱馬を6寸の向き＋平台' },
    { v: 42.4, name: '1尺4寸（約42cm）', how: '箱馬を1尺の向き＋平台' },
    { v: 63.6, name: '2尺1寸（約64cm）', how: '箱馬を1尺7寸の向き（または中足）＋平台' },
    { v: 84.8, name: '2尺8寸（約85cm）', how: '高足（開き足）＋平台' },
  ];
  // ひな壇の番号（組み図・部材の表で使う）。段（step）が重ならなければ段の数字、重なるときは前から A, B, C…
  SS.hinaNumbers = function (items) {
    // 四角い迫り（ホールの設備）は、ひな壇とは別に「迫り1・迫り2…」
    const rl = items.filter(it => it.type === 'hina' && it.lift && it.lift.rect);
    const hs = items.filter(it => it.type === 'hina' && !(it.lift && it.lift.rect));
    const allLift = hs.length && hs.every(h => h.lift);
    const steps = hs.map(h => h.step).filter(v => v || (allLift && v === 0));
    const map = new Map();
    // 迫りの段は、左右に分かれた同じ段（両はしだけ上げる）があるので、同じ番号でもよい。中央（step 0）は「中央」
    if (steps.length === hs.length && (new Set(steps).size === steps.length || allLift)) hs.forEach(h => map.set(h, h.step === 0 ? '中央' : String(h.step)));
    else hs.slice().sort((a, b) => b.y - a.y || a.x - b.x).forEach((h, i) => map.set(h, i < 26 ? String.fromCharCode(65 + i) : 'Z' + (i - 25)));
    rl.forEach((t, k) => map.set(t, 'R' + (rl.length > 1 ? k + 1 : '')));
    return map;
  };

  // よく使われる段の高さ（7寸ずつ上がる）
  const STD_STEPS = [21.2, 42.4, 63.6, 84.8];
  SS.PANELS = {
    '36': { name: '3×6尺（サブロク）', w: 182, d: 91 },
    '46': { name: '4×6尺（ヨンロク）', w: 182, d: 121 },
    '66': { name: '6×6尺（ロクロク）', w: 182, d: 182 },
  };
  // 平台1枚の、置いたときの大きさ（w：横、d：奥行）。横置き＝6尺が横、縦置き＝6尺が奥行
  SS.panelSize = function (o) {
    const pn = SS.PANELS[(o && o.panel) || '36'] || SS.PANELS['36'];
    return o && o.orient === 'v' ? { w: pn.d, d: pn.w } : { w: pn.w, d: pn.d };
  };
  // ひな壇1段の組み方（よく使う型）
  SS.HINA_TYPES = [
    { id: '36h2', panel: '36', orient: 'h', deep: 2, name: '3×6 横・2列', hint: '3×6尺を横向き（6尺が横）に、奥へ2枚。いちばん一般的' },
    { id: '36v1', panel: '36', orient: 'v', deep: 1, name: '3×6 縦', hint: '3×6尺を縦向き（6尺が奥行）に。幅を91cm刻みで調整できる' },
    { id: '46h1', panel: '46', orient: 'h', deep: 1, name: '4×6 横', hint: '4×6尺を横向きに1枚。狭い舞台・オーケストラの管楽器' },
    { id: '46v1', panel: '46', orient: 'v', deep: 1, name: '4×6 縦', hint: '4×6尺を縦向きに。幅121cm刻み' },
    { id: '66', panel: '66', orient: 'h', deep: 1, name: '6×6', hint: '6×6尺（ロクロク）を1枚' },
    { id: '46h2', panel: '46', orient: 'h', deep: 2, name: '4×6 横・2列', hint: '4×6尺を横向きに奥へ2枚。ホルンのボックス・打楽器' },
    { id: '36h3', panel: '36', orient: 'h', deep: 3, name: '3×6 横・3列', hint: '3×6尺を横向きに奥へ3枚。打楽器の段' },
  ];
  SS.hinaTypeDepth = t => SS.panelSize(t).d * t.deep;
  // 段ごとの平台の置き方（H.types[i] に型の id。決めていない段は、ひな壇全体の置き方）
  SS.tierHina = function (H, i) {
    const t = H && H.types && H.types[i] ? SS.HINA_TYPES.find(x => x.id === H.types[i]) : null;
    return t ? Object.assign({}, H, { panel: t.panel, orient: t.orient, deep: t.deep }) : H;
  };
  SS.hinaTypeOf = o => SS.HINA_TYPES.find(t => t.panel === (o.panel || '36') && t.orient === (o.orient || 'h') && t.deep === (o.deep || 1)) || null;
  // 型の小さな図（平台の並びと寸法）
  SS.hinaTypeSVG = function (t) {
    const P = SS.panelSize(t), across = Math.max(2, Math.round(364 / P.w));
    const W = P.w * across, D = P.d * t.deep, k = 64 / Math.max(W, 273);
    let s = `<svg viewBox="-4 -4 ${W * k + 8} ${273 * k + 8}" width="${W * k + 8}" height="${273 * k + 8}" aria-hidden="true">`;
    for (let i = 0; i < across; i++) for (let j = 0; j < t.deep; j++) s += `<rect x="${i * P.w * k}" y="${(273 - D) * k + j * P.d * k}" width="${P.w * k}" height="${P.d * k}" fill="#ead9bb" stroke="#8a6d3b" stroke-width="1.2"/>`;
    return s + '</svg>';
  };
  SS.heightName = v => { const h = SS.RISER_HEIGHTS.find(x => Math.abs(x.v - v) < 0.6); return h ? h.name : `${Math.round(v)}cm`; };
  SS.heightHow = v => { const h = SS.RISER_HEIGHTS.find(x => Math.abs(x.v - v) < 0.6); return h ? h.how : ''; };

  // ---------------------------------------------------------------- 弧（円形）のひな壇
  // it.curve：前のふちの半径（cm）。円の中心は段の前（客席側・指揮者の方）。w＝前のふちの弧の長さ、h＝奥行
  // 部品の中の座標（向き rot を回す前）で、円の中心は (0, curve + h/2)
  SS.hinaArc = function (it) {
    if (!it || it.type !== 'hina' || !(+it.curve > 0)) return null;
    const R = +it.curve, h = it.h || 182;
    return { R, h, th: Math.min(Math.PI * 1.6, (it.w || 728) / R), cy: R + h / 2 };
  };
  // ---------------------------------------------------------------- ホールの円形の迫りでできた段（ミューザなど）
  // it.lift：{ poly（外形の点・図の座標）, cx, cyIn, rIn, cyOut, rOut, fIn, fOut, j0, j1 }。平台は使わない。
  //   内側の弧（中心 (cx, cyIn)・半径 rIn）と外側の弧（rOut）にはさまれた U字の帯。弧の下の端からは、まっすぐ前へ
  //   fIn・fOut（前の帯の前のふちの奥行）まで下りる。外側が舞台の奥の壁までのときは rOut＝奥の壁まで
  SS.hinaLift = it => (it && it.type === 'hina' && it.lift && Array.isArray(it.lift.poly) && it.lift.poly.length > 2 ? it.lift : null);
  SS.hinaShaped = it => !!(SS.hinaArc(it) || SS.hinaLift(it));
  // 帯の中の位置を、真ん中の線からの「弧に沿った長さ s」と「半径 r」で表す（足の所は、まっすぐ下りた長さを足す）
  SS.liftUD = function (L, x, y) {
    const cy = (L.cyIn + L.cyOut) / 2, dx = x - L.cx;
    if (y <= cy) { const r = Math.hypot(dx, cy - y) || 1; return { s: Math.atan2(dx, cy - y) * r, r }; }
    const r = Math.abs(dx) || 1;
    return { s: Math.sign(dx || 1) * (r * Math.PI / 2 + (y - cy)), r };
  };
  SS.liftXY = function (L, s, r) {
    const cy = (L.cyIn + L.cyOut) / 2, q = Math.abs(s) / r, sg = Math.sign(s || 1);
    if (q <= Math.PI / 2) return { x: L.cx + sg * r * Math.sin(q), y: cy - r * Math.cos(q) };
    return { x: L.cx + sg * r, y: cy + (Math.abs(s) - (r * Math.PI) / 2) };
  };
  // 半径 r の所で、真ん中から端までの長さ（足の下の端まで）
  SS.liftHalf = function (L, r) {
    if (L.phi != null && L.phi < Math.PI / 2 - 0.01) return L.phi * r; // 一部だけ上げた迫り：弧の角度 phi まで
    const cy = (L.cyIn + L.cyOut) / 2, t = L.rOut > L.rIn ? Math.max(0, Math.min(1, (r - L.rIn) / (L.rOut - L.rIn))) : 0;
    const f = L.fIn + (L.fOut - L.fIn) * t;
    return (r * Math.PI) / 2 + Math.max(0, f - cy);
  };
  // 点から多角形のふちまでの距離
  const segDist = (px, py, a, b) => { const vx = b[0] - a[0], vy = b[1] - a[1], l2 = vx * vx + vy * vy || 1; const t = Math.max(0, Math.min(1, ((px - a[0]) * vx + (py - a[1]) * vy) / l2)); return Math.hypot(px - a[0] - t * vx, py - a[1] - t * vy); };
  SS.polyEdgeDist = (px, py, pts) => pts.reduce((m, a, i) => Math.min(m, segDist(px, py, a, pts[(i + 1) % pts.length])), Infinity);
  // 舞台の円形の迫り（ホールの設備）から、弧の並び（中心の奥行・半径・足の下の端）を作る
  SS.ringGeom = function (stage) {
    const g = SS.fixtureGeom ? SS.fixtureGeom(stage).rings : null;
    if (!g || !g.arcs || g.arcs.length < 2) return null;
    const band = g.band;
    const front = u => (band ? band.front[0] + ((u - band.uIn) / (band.uOut - band.uIn)) * (band.front[1] - band.front[0]) : null);
    const arcs = g.arcs.slice().sort((a, b) => a[1] - b[1]).map(([cy, r]) => ({ cy, r, end: band ? Math.max(cy, front(r)) : cy }));
    return { cx: g.cx, arcs };
  };
  // 弧 a の内側か（U字：中心より奥は円、中心より前は左右のまっすぐの線の内側）
  const uDist = (cx, a, x, y) => (y <= a.cy ? Math.hypot(x - cx, y - a.cy) : Math.abs(x - cx));
  SS.ringBandOf = function (rg, x, y) { let b = -1; rg.arcs.forEach((a, j) => { if (uDist(rg.cx, a, x, y) >= a.r) b = j; }); return b; };
  // j0〜j1 の帯（j の帯＝弧 j と弧 j+1 のあいだ。いちばん外の帯は舞台の奥の壁まで）の外形
  SS.ringBandPoly = function (stage, rg, j0, j1, phi) {
    const cx = rg.cx, A = rg.arcs[j0], B = rg.arcs[j1 + 1] || null, pts = [];
    if (phi != null && phi < Math.PI / 2 - 0.01) {
      // 一部だけ上げる：真ん中から左右に角度 phi まで（図面の放射状の区切りのように）
      const N = Math.max(4, Math.ceil((phi * 2 * 180) / Math.PI / 4));
      const onArc = (a, t) => [cx + a.r * Math.sin(t), a.cy - a.r * Math.cos(t)];
      for (let i = 0; i <= N; i++) pts.push(onArc(A, -phi + (2 * phi * i) / N));
      if (B) for (let i = N; i >= 0; i--) pts.push(onArc(B, -phi + (2 * phi * i) / N));
      else {
        // 奥の壁まで：中心からの線（角度 ±phi）が舞台のふちに当たる所と、そのあいだの舞台の角
        const sp = SS.render.stagePoly(stage), ang = q => Math.atan2(q[0] - cx, A.cy - q[1]);
        const hit = t => {
          const dx = Math.sin(t), dy = -Math.cos(t);
          let best = null;
          sp.forEach((a, i) => {
            const b = sp[(i + 1) % sp.length], ex = b[0] - a[0], ey = b[1] - a[1], den = dx * ey - dy * ex;
            if (Math.abs(den) < 1e-9) return;
            const u = ((a[0] - cx) * ey - (a[1] - A.cy) * ex) / den, v = ((a[0] - cx) * dy - (a[1] - A.cy) * dx) / den;
            if (u > 0 && v >= 0 && v <= 1 && (!best || u > best)) best = u;
          });
          return [cx + dx * (best || A.r), A.cy + dy * (best || A.r)];
        };
        pts.push(hit(phi));
        sp.filter(q => q[1] < A.cy && Math.abs(ang(q)) < phi).sort((p, q) => ang(q) - ang(p)).forEach(q => pts.push([q[0], q[1]]));
        pts.push(hit(-phi));
      }
      return pts.map(p => [Math.round(p[0]), Math.round(p[1])]);
    }
    const uArc = (a, from, to, step) => { for (let d = from; step > 0 ? d <= to : d >= to; d += step) { const t = (d * Math.PI) / 180; pts.push([cx - a.r * Math.cos(t), a.cy - a.r * Math.sin(t)]); } };
    pts.push([cx - A.r, A.end]);
    uArc(A, 0, 180, 4);
    pts.push([cx + A.r, A.end]);
    if (B) {
      pts.push([cx + B.r, B.end]);
      uArc(B, 180, 0, -4);
      pts.push([cx - B.r, B.end]);
    } else {
      // 奥の壁まで：右の足の下の端の高さで舞台の右のふちへ、舞台の角を奥へ回って、左のふちへ
      const yc = A.end, [xl, xr] = SS.render.xRange(stage, yc);
      pts.push([xr, yc]);
      SS.render.stagePoly(stage).filter(p => p[1] < yc - 1).sort((p, q) => Math.atan2(yc - p[1], p[0] - cx) - Math.atan2(yc - q[1], q[0] - cx)).forEach(p => pts.push([p[0], p[1]]));
      pts.push([xl, yc]);
    }
    return pts.map(p => [Math.round(p[0]), Math.round(p[1])]);
  };

  // 帯の一部（角度 t0〜t1。真ん中が0、右が＋。±90°より先は、U字の足にそって前へ下りる）の外形
  SS.ringBandRange = function (rg, j, t0, t1, j1) {
    const cx = rg.cx, A = rg.arcs[j], B = rg.arcs[(j1 != null ? j1 : j) + 1], pts = [];
    const tEnd = a => Math.PI / 2 + Math.max(0, a.end - a.cy) / a.r;
    const at = (a, t) => { const q = Math.abs(t), sg = Math.sign(t || 1); return q <= Math.PI / 2 ? [cx + a.r * Math.sin(t), a.cy - a.r * Math.cos(t)] : [cx + sg * a.r, a.cy + (q - Math.PI / 2) * a.r]; };
    const walk = (a, from, to) => {
      const lo = Math.max(-tEnd(a), Math.min(from, to)), hi = Math.min(tEnd(a), Math.max(from, to));
      const n = Math.max(2, Math.ceil(((hi - lo) * 180) / Math.PI / 4)), out = [];
      for (let i = 0; i <= n; i++) out.push(at(a, lo + ((hi - lo) * i) / n));
      return from <= to ? out : out.reverse();
    };
    walk(A, t0, t1).forEach(p => pts.push(p));
    walk(B, t1, t0).forEach(p => pts.push(p));
    return pts.map(p => [Math.round(p[0]), Math.round(p[1])]);
  };

  // 平台1枚ずつの位置（部品の中の座標）。行 row は前から、列 col は下手から
  // まっすぐの段は格子。弧の段は、各列の平台の前の角が円にのるように、平台を扇に並べる
  SS.hinaPanels = function (it) {
    if (SS.hinaLift(it)) return [];
    const P = SS.panelSize(it), a = SS.hinaArc(it), out = [];
    const w = it.w || 728, h = it.h || 182;
    if (!a) {
      const across = Math.max(1, Math.round(w / P.w)), deep = Math.max(1, Math.round(h / P.d));
      const cw = w / across, cd = h / deep;
      for (let j = 0; j < deep; j++) for (let i = 0; i < across; i++) out.push({ x: -w / 2 + (i + 0.5) * cw, y: h / 2 - (j + 0.5) * cd, rot: 0, w: cw, d: cd, row: j, col: i });
      return out;
    }
    const deep = Math.max(1, Math.round(h / P.d));
    for (let j = 0; j < deep; j++) {
      const rf = a.R + j * P.d, dl = 2 * Math.asin(Math.min(1, P.w / 2 / rf));
      const n = Math.max(1, Math.floor(a.th / dl + 0.25));
      const dist = rf * Math.cos(dl / 2) + P.d / 2;
      for (let i = 0; i < n; i++) {
        const ph = -((n - 1) * dl) / 2 + i * dl;
        out.push({ x: dist * Math.sin(ph), y: a.cy - dist * Math.cos(ph), rot: (ph * 180) / Math.PI, w: P.w, d: P.d, row: j, col: i });
      }
    }
    return out;
  };
  // 部品の中の座標で、段の外形（弧の段は扇形）
  SS.hinaOutline = function (it) {
    const lf = SS.hinaLift(it);
    if (lf) return lf.poly.map(p => [p[0] - it.x, p[1] - it.y]);
    const a = SS.hinaArc(it), w = it.w || 728, h = it.h || 182;
    if (!a) return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
    // 平台の角をつないだ形（うしろの角のあいだの三角のすき間も段に含める）
    const ps = SS.hinaPanels(it), rows = Math.max(...ps.map(q => q.row));
    const corner = (q, sx, sy) => { const t = (q.rot * Math.PI) / 180, lx = (sx * q.w) / 2, ly = (sy * q.d) / 2; return [q.x + lx * Math.cos(t) - ly * Math.sin(t), q.y + lx * Math.sin(t) + ly * Math.cos(t)]; };
    const back = ps.filter(q => q.row === rows), front = ps.filter(q => q.row === 0).reverse();
    const pts = [];
    back.forEach(q => pts.push(corner(q, -1, -1), corner(q, 1, -1)));
    front.forEach(q => pts.push(corner(q, 1, 1), corner(q, -1, 1)));
    return pts;
  };
  const inPoly = (x, y, pts) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  // 部品の中の座標での外枠 { x0, x1, y0, y1 }
  SS.hinaBounds = function (it) {
    const o = SS.hinaOutline(it);
    return { x0: Math.min(...o.map(p => p[0])), x1: Math.max(...o.map(p => p[0])), y0: Math.min(...o.map(p => p[1])), y1: Math.max(...o.map(p => p[1])) };
  };
  // 点（図の座標）が段の上か。m：ふちの余裕（cm）
  SS.hinaContains = function (it, px, py, m) {
    m = m || 0;
    const lf = SS.hinaLift(it);
    if (lf) {
      // 迫りの段：外形の中か。m＞0 はふちから m まで外も、m＜0 はふちから -m より内側だけ
      const inside = inPoly(px, py, lf.poly);
      if (!m) return inside;
      const d = SS.polyEdgeDist(px, py, lf.poly);
      return m > 0 ? inside || d <= m : inside && d >= -m;
    }
    const a = SS.hinaArc(it), dx = px - it.x, dy = py - it.y;
    // まっすぐな段：外接円より遠い点は、向きを計算するまでもなく外（結果は同じで速い）
    if (!a) { const hw = (it.w || 728) / 2 + Math.max(m, 0), hh = (it.h || 182) / 2 + Math.max(m, 0); if (dx * dx + dy * dy > hw * hw + hh * hh) return false; }
    const t = -((it.rot || 0) * Math.PI) / 180;
    const lx = dx * Math.cos(t) - dy * Math.sin(t), ly = dx * Math.sin(t) + dy * Math.cos(t);
    if (!a) return Math.abs(lx) <= (it.w || 728) / 2 + m && Math.abs(ly) <= (it.h || 182) / 2 + m;
    // 扇形の外形の中か（m の余裕は、中心から外へ／内へ・左右へ広げて近似。m がマイナスなら縁から m だけ内側）
    const inside = inPoly(lx, ly, SS.hinaOutline(it));
    if (inside && m >= 0) return true;
    if (!m || (m < 0 && !inside)) return false;
    const r = Math.hypot(lx, a.cy - ly), ang = Math.atan2(lx, a.cy - ly);
    return r >= a.R - m && r <= a.R + a.h + m && Math.abs(ang) <= a.th / 2 + m / r;
  };

  // ひな壇1段に使う部材の数（目安）
  SS.hinaMaterials = function (it) {
    if (SS.hinaLift(it)) return { panels: 0, panelName: 'ホールの迫り', across: 0, deep: 0, legs: 0, legName: '', lift: true };
    const pn = SS.PANELS[it.panel || '36'], P = SS.panelSize(it);
    if (SS.hinaArc(it)) {
      // 弧の段：平台は1枚ずつ扇に並ぶので、足は1枚ごとに6か所（四隅と長い辺の真ん中）の目安
      const ps = SS.hinaPanels(it), v = it.hgt || 21.2;
      const across = Math.max(...ps.map(p => p.col)) + 1, deep = Math.max(...ps.map(p => p.row)) + 1;
      const legs = v > 13 ? ps.length * 6 : 0;
      const legName = v <= 13 ? '' : v < 25 ? '3寸の足（角材）' : v < 35 ? '箱馬（6寸の向き）' : v < 50 ? '箱馬（1尺の向き）' : v < 70 ? '箱馬（1尺7寸の向き）' : '高足（開き足）';
      return { panels: ps.length, panelName: pn.name + (it.orient === 'v' && it.panel !== '66' ? '・縦置き' : ''), across, deep, legs, legName, arc: true };
    }
    const across = Math.max(1, Math.round((it.w || 182) / P.w));
    const deep = Math.max(1, Math.round((it.h || 182) / P.d));
    const panels = across * deep;
    const v = it.hgt || 21.2;
    let legs = 0, legName = '';
    if (v > 13) {
      // 平台の前と後ろの辺に、つなぎ目ごとに足を置く（目安）
      legs = (deep + 1) * (across * 2 + 1);
      legName = v < 25 ? '3寸の足（角材）' : v < 35 ? '箱馬（6寸の向き）' : v < 50 ? '箱馬（1尺の向き）' : v < 70 ? '箱馬（1尺7寸の向き）' : '高足（開き足）';
    }
    return { panels, panelName: pn.name + (it.orient === 'v' && it.panel !== '66' ? '・縦置き' : ''), across, deep, legs, legName };
  };

  // ひな壇の部材の表（組み図・編成表で共通。平台の番号は組み図の番号と同じ）
  SS.hinaSummary = function (items) {
    const hno = SS.hinaNumbers(items);
    // ホールの迫りでできた段は、平台・足が要らないので部材の表に入れない
    const rows = items.filter(it => it.type === 'hina' && !SS.hinaLift(it)).map(it => {
      const m = SS.hinaMaterials(it), no = hno.get(it);
      return Object.assign({ it, no, hgt: it.hgt || 21.2, w: it.w, h: it.h, label: it.perc ? `打楽器の段（${no}）` : /^\d+$/.test(no) ? `${no}段目` : `ひな壇${no}`, first: `${no}-1`, last: `${no}-${m.panels}` }, m);
    }).sort((a, b) => a.no.localeCompare(b.no, 'ja', { numeric: true }));
    const pan = {}, leg = {};
    rows.forEach(r => { pan[r.panelName] = (pan[r.panelName] || 0) + r.panels; if (r.legs) leg[r.legName] = (leg[r.legName] || 0) + r.legs; });
    return { rows, pan, leg, stairs: items.filter(it => it.type === 'stairs').length };
  };

  // 編成の種類と、パートの初期人数
  A.ENSEMBLES = {
    band: {
      name: '吹奏楽',
      parts: [
        ['Picc', 1], ['Fl', 4], ['Ob', 2], ['Fg', 1], ['Es.Cl', 0], ['Cl1', 3], ['Cl2', 3], ['Cl3', 3], ['B.Cl', 1],
        ['A.Sx', 2], ['T.Sx', 1], ['B.Sx', 1], ['Hr', 4], ['Tp', 4], ['Tb', 3], ['B.Tb', 1], ['Euph', 2], ['Tuba', 2], ['St.B', 1],
        ['Perc', 5], ['Hp', 0], ['Pf', 0],
      ],
    },
    orch: {
      name: 'オーケストラ',
      parts: [
        ['Vn1', 12], ['Vn2', 10], ['Va', 8], ['Vc', 6], ['Cb', 4],
        ['Picc', 0], ['Fl', 2], ['Ob', 2], ['E.H.', 0], ['Cl', 2], ['B.Cl', 0], ['Fg', 2], ['C.Fg', 0],
        ['Hr', 4], ['Tp', 2], ['Tb', 3], ['Tuba', 1], ['Timp', 1], ['Perc', 2], ['Hp', 0], ['Pf', 0],
      ],
    },
    strings: {
      name: '弦楽合奏',
      parts: [['Vn1', 6], ['Vn2', 5], ['Va', 4], ['Vc', 4], ['Cb', 2]],
    },
    // ブリティッシュ・スタイルのブラスバンド（金管とパーカッションだけ。コルネットは9＋ソプラノ1）
    brass: {
      name: 'ブラスバンド',
      parts: [
        ['SopCnt', 1], ['SoloCnt', 4], ['RepCnt', 1], ['2ndCnt', 2], ['3rdCnt', 2], ['Flh', 1],
        ['SoloHn', 1], ['1stHn', 1], ['2ndHn', 1], ['Bar1', 1], ['Bar2', 1], ['Tb1', 1], ['Tb2', 1], ['B.Tb', 1],
        ['Euph', 2], ['EbBass', 2], ['BbBass', 2], ['Perc', 3],
      ],
    },
    // ビッグバンド（サックス5・トロンボーン4・トランペット4・リズム隊）
    bigband: {
      name: 'ビッグバンド',
      parts: [
        ['A.Sx1', 1], ['A.Sx2', 1], ['T.Sx1', 1], ['T.Sx2', 1], ['B.Sx', 1],
        ['Tb1', 1], ['Tb2', 1], ['Tb3', 1], ['B.Tb', 1], ['Tp1', 1], ['Tp2', 1], ['Tp3', 1], ['Tp4', 1],
        ['Pf', 1], ['Gt', 1], ['Bass', 1], ['Drs', 1], ['Vib', 0],
      ],
    },
    // 合唱（混声4部。女声・男声合唱は、使わないパートを0人に）
    choir: {
      name: '合唱',
      parts: [['S', 12], ['A', 12], ['T', 8], ['B', 8], ['Pf', 1]],
    },
  };

  // 舞台奥の通路（反射板と、ひな壇・楽器のあいだに空ける幅 cm）。ステージの設定で変えられる
  A.DEFAULT_AISLE = 60;
  A.DEFAULT_PODIUM_GAP = 100;
  A.podiumGapOf = stage => (stage && stage.podiumGap != null && isFinite(+stage.podiumGap) ? Math.max(0, +stage.podiumGap) : A.DEFAULT_PODIUM_GAP);
  A.podiumYOf = stage => Math.round(R().frontAt(stage, stage.w / 2) - A.podiumGapOf(stage) - 38);
  A.aisleOf = stage => (stage && stage.backAisle != null && isFinite(+stage.backAisle) ? Math.max(0, +stage.backAisle) : A.DEFAULT_AISLE);
  // 反射板の位置（ホールの設備で入れたとき）から通路を取る。図の奥のふちから、段・楽器を置いてよい所までの距離
  const backLimit = stage => A.aisleOf(stage) + (stage && stage.fixtures && stage.fixtures.shell != null && isFinite(+stage.fixtures.shell) ? Math.max(0, +stage.fixtures.shell) : 0);
  let AISLE = A.DEFAULT_AISLE; // いま並べているステージの、奥のふちから空ける幅

  A.defaultState = function (type) {
    const e = A.ENSEMBLES[type || 'band'];
    const counts = {};
    e.parts.forEach(([k, n]) => { counts[k] = n; });
    return {
      type: type || 'band', counts, antiphonal: false, percInst: true, hornBox: false, percPlace: type === 'orch' ? 'timpTop' : 'back', lowOuter: type === 'band', layout: type === 'choir' ? 'satb' : 'std',
      hina: type === 'orch' ? { steps: 3, panel: '46', orient: 'h', deep: 1 } : type === 'strings' || type === 'brass' ? { steps: 0, panel: '36', orient: 'h', deep: 2 }
        : type === 'choir' ? { steps: 3, panel: '36', orient: 'h', deep: 1 } : { steps: 2, panel: '36', orient: 'h', deep: 2 },
    };
  };

  // 吹奏楽の並び方（前の列から。1列の中は 下手→上手）
  // 床の列は扇形、ひな壇の列はまっすぐ。うしろの列から順にひな壇に乗る
  A.BAND_LAYOUTS = {
    std: {
      name: '標準（Fl・Cl前列／Hr・低音 1段目／Tp・Tb 2段目）',
      rows: [
        ['Picc', 'Fl', 'Ob', 'Es.Cl', 'Cl1'],
        ['A.Sx', 'T.Sx', 'B.Sx', 'Fg', 'Cl2', 'Cl3', 'B.Cl'],
        ['Hr', 'Euph', 'Tuba', 'St.B'],
        ['Tp', 'Tb', 'B.Tb'],
      ],
    },
    clLeft: {
      name: 'Cl下手・Sax上手（Clを1stバイオリンの位置に）',
      rows: [
        ['Es.Cl', 'Cl1', 'Picc', 'Fl', 'Ob'],
        ['Cl2', 'Cl3', 'B.Cl', 'Fg', 'A.Sx', 'T.Sx', 'B.Sx'],
        ['Hr', 'Euph', 'Tuba', 'St.B'],
        ['Tp', 'Tb', 'B.Tb'],
      ],
    },
    classic: {
      name: '昔ながら（Sax・Hr 2列目／Tb・低音 1段目／Tp 最上段）',
      rows: [
        ['Picc', 'Fl', 'Es.Cl', 'Cl1'],
        ['A.Sx', 'T.Sx', 'B.Sx', 'Ob', 'Fg', 'Cl2', 'Cl3', 'B.Cl'],
        ['Hr', 'Tb', 'B.Tb', 'Euph', 'Tuba', 'St.B'],
        ['Tp'],
      ],
    },
    tier3: {
      name: '3段のひな壇を使う（1段目：Hr・低音／2段目：Tb／3段目：Tp）',
      noLowOuter: true,
      rows: [
        ['Picc', 'Fl', 'Ob', 'Es.Cl', 'Cl1'],
        ['A.Sx', 'T.Sx', 'B.Sx', 'Fg', 'Cl2', 'Cl3', 'B.Cl'],
        ['Hr', 'Euph', 'Tuba', 'St.B'],
        ['Tb', 'B.Tb'],
        ['Tp'],
      ],
    },
    tpShift: {
      name: '標準・トランペットをホルンの真後ろからずらす（2段目：Tb → Tp の順）',
      rows: [
        ['Picc', 'Fl', 'Ob', 'Es.Cl', 'Cl1'],
        ['A.Sx', 'T.Sx', 'B.Sx', 'Fg', 'Cl2', 'Cl3', 'B.Cl'],
        ['Hr', 'Euph', 'Tuba', 'St.B'],
        ['Tb', 'B.Tb', 'Tp'],
      ],
    },
    lowTb: {
      name: '標準・低音をトロンボーンの近くに（1段目の上手寄りに Euph・Tuba・弦バス）',
      noLowOuter: true,
      rows: [
        ['Picc', 'Fl', 'Ob', 'Es.Cl', 'Cl1'],
        ['A.Sx', 'T.Sx', 'B.Sx', 'Fg', 'Cl2', 'Cl3', 'B.Cl'],
        ['Hr', 'Euph', 'Tuba', 'St.B'],
        ['Tp', 'Tb', 'B.Tb'],
      ],
    },
    german: {
      name: 'ドイツ式（Cl下手・Fl/Ob中央・Sax上手、後ろにTp｜Tuba｜Tb）',
      rows: [
        ['Es.Cl', 'Cl1', 'Picc', 'Fl', 'Ob'],
        ['Cl2', 'Cl3', 'B.Cl', 'Hr', 'Euph', 'Fg', 'A.Sx', 'T.Sx', 'B.Sx'],
        ['Tp', 'Tuba', 'St.B', 'Tb', 'B.Tb'],
      ],
    },
  };
  // ブラスバンドの並び方（前の列から。1列の中は 下手→上手＝指揮者から見て左→右）
  // 列は「台形のコの字」：指揮者の左の腕（下手）→ 奥の辺 → 右の腕（上手）の順に並ぶ。腕は客席の方へ少しひらく
  // 前の列：ソロ・コルネット → フリューゲル → テナーホルン → バリトン → ユーフォニアム
  // 後ろの列：ソプラノ → レピアノ・2nd・3rd コルネット → ベース（真ん中） → バストロンボーン → トロンボーン
  A.BRASS_LAYOUTS = {
    std: {
      name: '標準・台形のコの字（前の列の端に首席ソロ・コルネット、ソプラノは後ろの列）',
      rows: [
        ['SoloCnt', 'Flh', 'SoloHn', '1stHn', '2ndHn', 'Bar2', 'Bar1', 'Euph'],
        ['RepCnt', 'SopCnt', '2ndCnt', '3rdCnt', 'BbBass', 'EbBass', 'B.Tb', 'Tb2', 'Tb1'],
      ],
    },
    sopEnd: {
      name: 'コの字・ソプラノを後ろの列の端に（これまでの標準）',
      rows: [
        ['SoloCnt', 'Flh', 'SoloHn', '1stHn', '2ndHn', 'Bar2', 'Bar1', 'Euph'],
        ['SopCnt', 'RepCnt', '2ndCnt', '3rdCnt', 'BbBass', 'EbBass', 'B.Tb', 'Tb2', 'Tb1'],
      ],
    },
    hornsIn: {
      name: 'コの字・ホルン・フリューゲルを内側に（前：コルネット・ユーフォ／中：ホルン・バリトン）',
      rows: [
        ['SoloCnt', 'Euph'],
        ['Flh', 'SoloHn', '1stHn', '2ndHn', 'Bar2', 'Bar1'],
        ['SopCnt', 'RepCnt', '2ndCnt', '3rdCnt', 'BbBass', 'EbBass', 'B.Tb', 'Tb2', 'Tb1'],
      ],
    },
    arc: {
      name: '扇形（吹奏楽のような弧。前：コルネット・ホルン・バリトン・ユーフォ／後ろ：コルネット・ベース・トロンボーン）',
      arc: true,
      rows: [
        ['SoloCnt', 'Flh', 'SoloHn', '1stHn', '2ndHn', 'Bar2', 'Bar1', 'Euph'],
        ['SopCnt', 'RepCnt', '2ndCnt', '3rdCnt', 'BbBass', 'EbBass', 'B.Tb', 'Tb2', 'Tb1'],
      ],
    },
  };
  // 合唱の並び方
  A.CHOIR_LAYOUTS = {
    satb: { name: 'S・A・T・B を下手から（パートごとに縦のかたまり）' },
    womenFront: { name: '女声が前・男声が後ろ（前：S・A／後ろ：T・B）' },
    stba: { name: 'S・T・B・A（外声を外側に）' },
  };
  A.layoutsOf = type => (type === 'brass' ? A.BRASS_LAYOUTS : type === 'choir' ? A.CHOIR_LAYOUTS : A.BAND_LAYOUTS);
  // いまの並び方。「パートのかたまり」で並べかえたときは layout: 'custom'（列の中身は customRows、コの字などの形は customBase の並び方のまま）
  A.CUSTOM_NAME = '自分で並べかえた順';
  A.layOf = function (st) {
    const L = st.type === 'brass' ? A.BRASS_LAYOUTS : A.BAND_LAYOUTS;
    if (st.layout === 'custom' && Array.isArray(st.customRows) && st.customRows.length) return Object.assign({}, L[st.customBase] || L.std, { name: A.CUSTOM_NAME, rows: st.customRows });
    return L[st.layout] || L.std;
  };
  const bandRows = st => A.layOf(st).rows;

  // ---------------------------------------------------------------- 打楽器の整列
  const TIMP = ['timp32', 'timp29', 'timp26', 'timp23', 'timp'];
  const PERC_TYPES = new Set([...TIMP, 'marimba', 'marimba43', 'xylo', 'vib', 'glock', 'chimes', 'bd', 'sd', 'cym', 'tam', 'drums', 'table']);
  // 舞台の左→右の並び順（下手：鍵盤、上手：ティンパニ）
  const STATION_ORDER = ['marimba', 'marimba43', 'xylo', 'vib', 'glock', 'chimes', 'tam', 'bd', 'cym', 'sd', 'table', 'drums', 'timp'];
  A.PERC_TYPES = PERC_TYPES;

  // 大太鼓は奏者の右手側の横に置く（胴の直径が前後＝奏者から見て縦長、ヘッドは奏者の方＝横を向く）。
  // 奏者は指揮者の方を向いたまま、横のヘッドをたたく。奏者から見た大太鼓の真ん中の位置 [左右, 前]
  const BD_SIDE = it => { const C = SS.CATALOG, w = it.w || C[it.type].w, h = it.h || C[it.type].h; return [-(w / 2 + 30), h / 2 - 30]; };
  A.BD_SIDE = BD_SIDE;
  function timpPositions(px, py, sizes) {
    const k = sizes.length, R0 = 112;
    return sizes.map((t, i) => {
      const th = (k === 1 ? 0 : 66 - (132 * i) / (k - 1)) * Math.PI / 180;
      return { x: px + R0 * Math.sin(th), y: py + R0 * Math.cos(th) };
    });
  }

  /**
   * 打楽器（楽器と奏者）を舞台奥の帯に整列する。items を直接動かす。
   * zone: { yTop } 帯のいちばん奥。戻り値：使った奥行（cm）
   */
  A.arrangePerc = function (items, stage, zone) {
    const C = SS.CATALOG;
    const inst = items.filter(it => PERC_TYPES.has(it.type));
    const pl = items.filter(it => it.type === 'player' && SS.partGroup(it.label).id === 'perc');
    if (!inst.length && !pl.length) return 0;
    const timps = inst.filter(it => TIMP.includes(it.type)).sort((a, b) => (b.w || C[b.type].w) - (a.w || C[a.type].w));
    const others = inst.filter(it => !TIMP.includes(it.type));
    const stations = [];
    if (timps.length) stations.push({ kind: 'timp', items: timps, order: STATION_ORDER.indexOf('timp') });
    others.forEach(it => stations.push({ kind: it.type, items: [it], order: STATION_ORDER.indexOf(it.type) === -1 ? 50 : STATION_ORDER.indexOf(it.type) }));
    stations.sort((a, b) => a.order - b.order);
    // 奏者の割り当て（Timp という名前の人はティンパニへ）
    const free = pl.slice();
    const timpSt = stations.find(s => s.kind === 'timp');
    if (timpSt) {
      const i = free.findIndex(p => /^tim/i.test(p.label || ''));
      if (i >= 0) timpSt.player = free.splice(i, 1)[0];
    }
    stations.forEach(s => { if (!s.player && free.length) s.player = free.shift(); });
    free.forEach(p => stations.push({ kind: 'stand', items: [], player: p, order: 99 }));
    // 楽器どうしのすき間。1列に入りきらないときは、2列にする前に少しつめて（楽器の間 14cm）1列に入るか試す
    let pad = 28;
    const width = s => s.kind === 'timp' ? (s.items.length > 1 ? 2 * 112 * Math.sin(66 * Math.PI / 180) : 0) + (C[s.items[0].type].w) + pad - 8
      : s.kind === 'stand' ? 75 : s.kind === 'bd' ? -BD_SIDE(s.items[0])[0] + (s.items[0].w || C.bd.w) / 2 + 25 + pad : (s.items[0].w || C[s.items[0].type].w) + pad;
    const depthOf = s => s.kind === 'timp' ? 230 : s.kind === 'stand' ? 90 : s.kind === 'bd' ? 38 + Math.max(BD_SIDE(s.items[0])[1] + (s.items[0].h || C.bd.h) / 2, 64 + 12) + 38 : (s.items[0].h || C[s.items[0].type].h) + 100;
    // 行に分ける（入りきらなければ手前にもう1行）
    const rows = [];
    let cur = [], used = 0;
    const rowY = r => zone.yTop + (r === 0 ? 0 : rows.slice(0, r).reduce((a, row) => a + Math.max(...row.map(depthOf)) + 20, 0));
    // 左右の端は数値でも、奥行 y ごとに変わる関数でもよい（台形の舞台・ひな壇や扇形の横）
    const fz = v => (typeof v === 'function' ? v : () => v);
    const zr = y => (zone.x0 != null ? [Math.max(fz(zone.x0)(y), fz(zone.x0)(y + 150)), Math.min(fz(zone.x1)(y), fz(zone.x1)(y + 150))] : xRangeD(stage, y + 60));
    {
      const [l0, r0] = zr(rowY(0));
      const avail0 = r0 - l0 - (zone.x0 != null ? 0 : 40);
      const sum = () => stations.reduce((a2, q) => a2 + width(q), 0);
      if (sum() > avail0) { pad = 14; if (sum() > avail0) pad = 28; }
    }
    stations.forEach(s => {
      const [l, rr] = zr(rowY(rows.length));
      const avail = rr - l - (zone.x0 != null ? 0 : 40);
      if (cur.length && used + width(s) > avail) { rows.push(cur); cur = []; used = 0; }
      cur.push(s); used += width(s);
    });
    if (cur.length) rows.push(cur);
    let total = 0;
    rows.forEach((row, ri) => {
      const y0 = rowY(ri);
      const [l, rr] = zr(y0);
      const tw = row.reduce((a, s) => a + width(s), 0);
      const pad = zone.x0 != null ? 0 : 40;
      const gapX = Math.max(0, Math.min(40, (rr - l - pad - tw) / Math.max(1, row.length)));
      let x = (l + rr) / 2 - (tw + gapX * (row.length - 1)) / 2;
      row.forEach(s => {
        const w = width(s);
        const cx = x + w / 2;
        if (s.kind === 'timp') {
          const py = y0 + 35;
          timpPositions(cx, py, s.items.map(t => t.type)).forEach((p, i) => { Object.assign(s.items[i], { x: p.x, y: p.y, rot: 0 }); });
          if (s.player) Object.assign(s.player, { x: cx, y: py, rot: 0 });
        } else if (s.kind === 'stand') {
          Object.assign(s.player, { x: cx, y: y0 + 40, rot: 0 });
        } else if (s.kind === 'bd') {
          // 大太鼓：奏者の右手側の横（奏者の正面は譜面台）
          const it = s.items[0], [ox, oy] = BD_SIDE(it), px = cx + (-ox + (it.w || C.bd.w) / 2 - 25) / 2;
          const py = y0 + 62 - 24;
          Object.assign(it, { x: px + ox, y: py + oy, rot: 0 });
          if (s.player) Object.assign(s.player, { x: px, y: py, rot: 0 });
          else Object.assign(it, { x: cx, y: py + oy });
        } else {
          const it = s.items[0];
          const h = it.h || C[it.type].h;
          Object.assign(it, { x: cx, y: y0 + 62 + h / 2, rot: 0 });
          if (s.player) Object.assign(s.player, { x: cx, y: y0 + 62 - 24, rot: 0 });
        }
        x += w + gapX;
      });
      total = y0 - zone.yTop + Math.max(...row.map(depthOf));
    });
    // 横に置いた打楽器の奏者は指揮者の方を向く
    if (zone.faceTo) stations.forEach(s => { if (s.player && s.kind !== 'timp') s.player.rot = G().faceAngle(s.player, zone.faceTo); });
    return total;
  };

  // よける点：奏者はいす（半径23）と譜面台（約64cm前・半径25）、そのほかの物は外接円
  const avoidOf = list => {
    const out = [];
    list.forEach(o => {
      if (o.type === 'player') {
        out.push({ x: o.x, y: o.y, r: 25 });
        const a = ((o.rot || 0) * Math.PI) / 180;
        out.push({ x: o.x - Math.sin(a) * 64, y: o.y + Math.cos(a) * 64, r: 25 });
      } else if (!SS.isPlatform(o)) {
        const C = SS.CATALOG[o.type] || {};
        out.push({ x: o.x, y: o.y, r: Math.max(o.w || C.w || 40, o.h || C.h || 40) / 2 });
      }
    });
    return out;
  };

  /**
   * 吹奏楽の「打楽器は下手」（奏者の目線の並べ方）
   * - ティンパニ：ひな壇の1段目の横（下手側）の床に、正面（客席）を向けて。低い太鼓が奏者の左（インターナショナル式）
   * - 鍵盤（前の列）：床の扇形のすぐ外側に、前（客席寄り）から グロッケン → シロフォン → ヴィブラフォン → マリンバ → チャイム（背の高いチャイムは端）。
   *   奏者は指揮者を見ながら、共鳴管の音が客席へ届くよう、客席の方へ少しひらく
   * - 太鼓類（すぐ後ろの列）：鍵盤の後ろに、バンドの真ん中に近い方（奥）から 大太鼓 → シンバル → 小太鼓 → 小物台（大太鼓とシンバルは同じリズムが多いのでとなりに）
   * - 奏者は自分の楽器のすぐ後ろ。楽器と奏者は「くっついて」いっしょに動く（grp）
   * opt: { c 指揮者, Rin 扇形の外の半径＋すき間, allowed(p, r), avoid [{x,y,r}], timpAt {x,y}（ティンパニの置き場所の候補） }
   * 置けたら true（items を動かす）
   */
  const EDGE_CLEAR = 100; // 舞台の前の縁から空ける（cm）
  A.EDGE_CLEAR = EDGE_CLEAR;
  const KEYS_ORDER = ['glock', 'xylo', 'vib', 'marimba43', 'marimba', 'chimes'];
  const DRUM_ORDER = ['bd', 'cym', 'sd', 'tam', 'table', 'drums'];
  let grpSeq = 0;
  const newGrp = () => 'g' + Date.now().toString(36) + (grpSeq++).toString(36);
  // 持ち場（楽器と、それを演奏する奏者）を作る。Timp という名前の人はティンパニへ
  function percStations(items) {
    const C = SS.CATALOG;
    const inst = items.filter(it => PERC_TYPES.has(it.type));
    const pl = items.filter(it => it.type === 'player' && SS.partGroup(it.label).id === 'perc');
    const timps = inst.filter(it => TIMP.includes(it.type)).sort((a, b) => (b.w || C[b.type].w) - (a.w || C[a.type].w));
    const st = [];
    if (timps.length) st.push({ kind: 'timp', items: timps });
    inst.filter(it => !TIMP.includes(it.type)).forEach(it => st.push({ kind: it.type, items: [it] }));
    const free = pl.slice();
    const ts = st.find(q => q.kind === 'timp');
    if (ts) { const i = free.findIndex(p => /^tim/i.test(p.label || '')); if (i >= 0) ts.player = free.splice(i, 1)[0]; }
    // 鍵盤 → 太鼓類 の順に、奏者を割り当てる
    const rank = q => { const k = KEYS_ORDER.indexOf(q.kind), d = DRUM_ORDER.indexOf(q.kind); return k >= 0 ? k : d >= 0 ? 10 + d : 30; };
    st.slice().sort((a, b) => rank(a) - rank(b)).forEach(q => { if (!q.player && free.length) q.player = free.shift(); });
    free.forEach(p => st.push({ kind: 'stand', items: [], player: p }));
    return st;
  }
  // 楽器と奏者をひとまとまりに（grp が同じものは、図の上でいっしょに動く）。
  // 置いた位置から決める：打楽器の奏者ごとに、いちばん近い持ち場（ティンパニはひと組）を 1.7m 以内で1つ
  A.groupStations = function (items) {
    const C = SS.CATALOG;
    const inst = items.filter(it => PERC_TYPES.has(it.type));
    const pl = items.filter(it => it.type === 'player' && SS.partGroup(it.label).id === 'perc');
    inst.concat(pl).forEach(it => { delete it.grp; });
    const st = [];
    inst.filter(it => TIMP.includes(it.type)).forEach(t => {
      const g = st.find(q => q.timp && q.items.some(o => Math.hypot(o.x - t.x, o.y - t.y) < 200));
      if (g) g.items.push(t); else st.push({ timp: true, items: [t] });
    });
    inst.filter(it => !TIMP.includes(it.type)).forEach(it => st.push({ items: [it] }));
    st.forEach(q => { q.x = q.items.reduce((a, o) => a + o.x, 0) / q.items.length; q.y = q.items.reduce((a, o) => a + o.y, 0) / q.items.length; });
    const pairs = [];
    pl.forEach(p => st.forEach(q => {
      const d = Math.hypot(p.x - q.x, p.y - q.y) - (q.timp && /^tim/i.test(p.label || '') ? 60 : 0);
      const reach = q.timp ? 200 : Math.max(C[q.items[0].type].w || 60, C[q.items[0].type].h || 60) / 2 + 110;
      if (d < reach) pairs.push([d, p, q]);
    }));
    pairs.sort((a, b) => a[0] - b[0]);
    const usedP = new Set(), usedQ = new Set();
    pairs.forEach(([, p, q]) => {
      if (usedP.has(p) || usedQ.has(q)) return;
      usedP.add(p); usedQ.add(q);
      const g = newGrp();
      q.items.concat([p]).forEach(m => { m.grp = g; });
    });
  };
  // 打楽器奏者の譜面台：自分の楽器（同じまとまり）の向こう側で、楽器にかからないいちばん近い所（奏者の正面）。
  // 楽器ごしに楽譜と指揮者が同じ向きに見える。奏者から見た位置を it.standAt [左右, 前] cm に入れる（楽器がなければ消す）
  A.percStands = function (items) {
    const C = SS.CATALOG, tiers = items.filter(it => it.type === 'hina');
    items.filter(it => it.type === 'player' && SS.instrumentKind(it.label) === 'perc').forEach(p => {
      const own = p.grp ? items.filter(o => o !== p && o.grp === p.grp && PERC_TYPES.has(o.type)) : [];
      if (!own.length) { delete p.standAt; return; }
      const a = ((p.rot || 0) * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
      const world = (lx, ly) => ({ x: p.x + lx * ca - ly * sa, y: p.y + lx * sa + ly * ca });
      // 奏者と同じ高さの所（段の上の人は同じ段の、縁から10cm以上内側。床の人は段にかからない所）
      const myTier = tiers.filter(t => SS.hinaContains(t, p.x, p.y, 0)).sort((u, v) => (v.hgt || 0) - (u.hgt || 0))[0] || null;
      const level = (lx, ly) => {
        const q = world(lx, ly);
        if (myTier) return SS.hinaContains(myTier, q.x, q.y, -10) && !tiers.some(t => t !== myTier && (t.hgt || 0) > (myTier.hgt || 0) && SS.hinaContains(t, q.x, q.y, 10));
        return !tiers.some(t => SS.hinaContains(t, q.x, q.y, 10));
      };
      // 楽器を奏者から見た座標の四角に（向きのちがいも考える）
      const boxes = own.map(o => {
        const dx = o.x - p.x, dy = o.y - p.y, lx = dx * ca + dy * sa, ly = -dx * sa + dy * ca;
        const w = o.w || C[o.type].w, h = o.h || C[o.type].h, r = (((o.rot || 0) - (p.rot || 0)) * Math.PI) / 180;
        const hw = (Math.abs(w * Math.cos(r)) + Math.abs(h * Math.sin(r))) / 2, hh = (Math.abs(w * Math.sin(r)) + Math.abs(h * Math.cos(r))) / 2;
        return { x0: lx - hw, x1: lx + hw, y0: ly - hh, y1: ly + hh };
      });
      const cands = [];
      // ティンパニ：譜面台は太鼓より高いので、太鼓と太鼓のすき間（真ん中に近い所）に立てる
      const drums = own.filter(o => TIMP.includes(o.type)).map(o => {
        const dx = o.x - p.x, dy = o.y - p.y;
        return { x: dx * ca + dy * sa, y: -dx * sa + dy * ca, r: (o.w || C[o.type].w) / 2 };
      });
      if (drums.length) {
        for (let k = 0; k <= 10; k++) for (const sg of k ? [1, -1] : [1]) for (let R = 96; R <= 140; R += 2) {
          const th = (sg * k * 6 * Math.PI) / 180, x = R * Math.sin(th), y = R * Math.cos(th);
          // 譜面台の足もと（半径12cm）が、太鼓の縁に深くかからない所（⚠ 確認の「重なり」と同じ見方）
          if (drums.every(dm => Math.hypot(dm.x - x, dm.y - y) >= dm.r + 5)) cands.push([Math.round(x), Math.round(y)]);
        }
      }
      // 楽器の向こう側で、楽器にかからないいちばん近い所（奏者の正面）。机（幅50cm）と脚が楽器にかからないように
      const hit = (x, d) => boxes.some(b => b.x0 < x + 27 && b.x1 > x - 27 && b.y0 < d + 14 && b.y1 > d - 14);
      // 奏者と楽器のあいだ（たたく所）には置かない：いちばん手前の楽器の縁より向こうから探す
      const near = Math.min(...boxes.filter(b => b.y1 > 0 && b.x0 < 27 && b.x1 > -27).map(b => b.y0));
      let d = isFinite(near) ? Math.max(40, Math.round(near) + 12) : 64; // 前に楽器がなければ、ふつうの譜面台と同じ 64cm
      while (d < 320 && hit(0, d)) d += 4;
      const front = [0, d];
      cands.push(front);
      // それで段から落ちるときは、楽器の横（奏者の少し前）
      const xr = Math.max(...boxes.map(b => b.x1)), xl = Math.min(...boxes.map(b => b.x0));
      [40, 64, 20].forEach(ly => { [[Math.round(xr + 32), ly], [Math.round(xl - 32), ly]].forEach(c => { if (!hit(c[0], c[1])) cands.push(c); }); });
      // どこも段から落ちるときは、ティンパニはすき間、ほかは楽器の向こう側
      p.standAt = cands.find(c => level(c[0], c[1])) || cands[0] || front;
    });
  };
  A.arrangePercSide = function (items, stage, c, Rin, allowed, avoid, opt) {
    opt = opt || {};
    const C = SS.CATALOG;
    const st = percStations(items);
    if (!st.length) return true;
    // 持ち場の形（奏者を原点、楽器の方を +y とした向き）
    const shape = q => {
      if (q.kind === 'timp') return { w: (q.items.length > 1 ? 2 * 112 * Math.sin(66 * Math.PI / 180) : 0) + C[q.items[0].type].w + 20, front: 112 + 45, back: 35 };
      if (q.kind === 'stand') return { w: 75, front: 75, back: 35 };
      const it = q.items[0], w = it.w || C[it.type].w, h = it.h || C[it.type].h;
      if (q.kind === 'bd') { const [ox, oy] = BD_SIDE(it); return { w: 2 * (-ox + w / 2) + 26, front: Math.max(64 + 12, oy + h / 2), back: 35 }; }
      return { w: w + 26, front: 24 + h, back: 35 };
    };
    // P：奏者の位置、rot：奏者の向き（楽器はその前）
    const placeAt = (q, P, rot) => {
      const a = (rot * Math.PI) / 180;
      const W = (lx, ly) => ({ x: P.x + lx * Math.cos(a) - ly * Math.sin(a), y: P.y + lx * Math.sin(a) + ly * Math.cos(a) });
      const out = [];
      if (q.player) out.push([q.player, { x: P.x, y: P.y, rot }]);
      if (q.kind === 'timp') timpPositions(0, 0, q.items.map(it => it.type)).forEach((p, i) => out.push([q.items[i], Object.assign(W(p.x, p.y), { rot })]));
      else if (q.kind === 'bd') { const it = q.items[0], [ox, oy] = BD_SIDE(it); out.push([it, Object.assign(W(ox, oy), { rot })]); }
      else if (q.kind !== 'stand') { const it = q.items[0], h = it.h || C[it.type].h; out.push([it, Object.assign(W(0, 24 + h / 2), { rot })]); }
      return out;
    };
    const fits = list => list.every(([it, p]) => {
      const hw = it.type === 'player' ? 25 : (it.w || C[it.type].w) / 2, hh = it.type === 'player' ? 25 : (it.h || C[it.type].h) / 2;
      const r = Math.max(hw, hh);
      // 舞台の前の縁から1m以内には置かない（客席に落ちない・前の人の通り道）
      if (it.type === 'player') return R().insideStage(stage, Object.assign({}, it, p), 30) && R().frontAt(stage, p.x) - p.y >= EDGE_CLEAR + 25 && allowed(p, r + 10) && !(avoid && avoid.some(o => Math.hypot(o.x - p.x, o.y - p.y) < o.r + 50));
      const a = ((p.rot || 0) * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
      if (avoid && avoid.some(o => { const dx = o.x - p.x, dy = o.y - p.y, lx = dx * ca + dy * sa, ly = -dx * sa + dy * ca; return Math.hypot(Math.max(0, Math.abs(lx) - hw), Math.max(0, Math.abs(ly) - hh)) < o.r + 25; })) return false;
      const corners = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => ({ x: p.x + x * ca - y * sa, y: p.y + x * sa + y * ca }));
      return corners.every(q => R().insideStage(stage, q, 6) && R().frontAt(stage, q.x) - q.y >= EDGE_CLEAR) && allowed(p, r);
    });
    const done = [];
    const clash = list => list.some(([it, p]) => done.some(([o, q]) => {
      const ra = it.type === 'player' ? 25 : Math.max(it.w || C[it.type].w, it.h || C[it.type].h) / 2;
      const rb = o.type === 'player' ? 25 : Math.max(o.w || C[o.type].w, o.h || C[o.type].h) / 2;
      return Math.hypot(p.x - q.x, p.y - q.y) < (ra + rb) * 0.82 + 8;
    }));
    // 1) ティンパニ：ひな壇1段目の横に正面向き（置けなければ、太鼓類の列のいちばん奥）
    const timp = st.find(q => q.kind === 'timp');
    let timpDone = false;
    if (timp && opt.timpAt) {
      const sh = shape(timp);
      for (let k = 0; k < 16 && !timpDone; k++) {
        // 少しずつ下手・前へずらして探す
        const P = { x: opt.timpAt.x - (k % 4) * 30, y: opt.timpAt.y - sh.front / 2 + Math.floor(k / 4) * 40 };
        const cand = placeAt(timp, P, 0);
        if (fits(cand) && !clash(cand)) { done.push(...cand); timpDone = true; }
      }
    }
    // 2) 弧に沿って並べる（dir 1：前から奥へ、-1：奥から前へ）。keysTilt：客席の方へ少しひらく角度（度）
    const T0 = -110 * Math.PI / 180, T1 = -25 * Math.PI / 180;
    const faceOf = (P, tilt) => G().faceAngle(P, c) + tilt;
    const lay = (list, ring0, dir, tilt0) => {
      const tiltOf = q => (typeof tilt0 === 'function' ? tilt0(q) : tilt0);
      let ring = ring0, ringDepth = 0, t = dir > 0 ? T0 : T1, maxDepth = 0;
      for (const q of list) {
        const sh = shape(q);
        let ok = null;
        for (let guard = 0; guard < 600 && !ok; guard++) {
          const Rp = ring + sh.front, Rm = ring + sh.front / 2, half = sh.w / 2 / Rm;
          if (dir > 0 ? t + 2 * half > T1 : t - 2 * half < T0) { ring += Math.max(ringDepth, 150) + 30; ringDepth = 0; t = dir > 0 ? T0 : T1; if (ring > Rin + 800) return -1; continue; }
          const P = G().fromPolar(Rp, t + dir * half, c);
          const cand = placeAt(q, P, faceOf(P, tiltOf(q)));
          if (fits(cand) && !clash(cand)) { ok = cand; t += dir * (2 * half + 18 / Rm); ringDepth = Math.max(ringDepth, sh.front + sh.back); maxDepth = Math.max(maxDepth, ring - ring0 + sh.front + sh.back); } else t += dir * 4 / Rm;
        }
        if (!ok) return -1;
        done.push(...ok);
      }
      return maxDepth;
    };
    const ord = (q, list) => { const i = list.indexOf(q.kind); return i < 0 ? 99 : i; };
    if (opt.mode === 'orch') {
      // オーケストラ：舞台の奥（ティンパニ・金管の近く）から、大太鼓 → 小太鼓 → シンバル → 小物 → 鍵盤 の順に、
      // 弦の扇形の外側を下手の前の方へまわりこむように並べる（鍵盤は客席へ少しひらく）
      const seq = st.filter(q => !(q === timp && timpDone)).sort((a, b) => {
        const r = q => (q.kind === 'timp' ? -1 : DRUM_ORDER.includes(q.kind) ? DRUM_ORDER.indexOf(q.kind) : KEYS_ORDER.includes(q.kind) ? 10 + KEYS_ORDER.indexOf(q.kind) : 30);
        return r(a) - r(b);
      });
      if (lay(seq, Rin, -1, q => (KEYS_ORDER.includes(q.kind) ? 12 : 0)) < 0) return false;
      done.forEach(([it, p]) => Object.assign(it, p));
      A.groupStations(items);
      return true;
    }
    const keys = st.filter(q => KEYS_ORDER.includes(q.kind)).sort((a, b) => ord(a, KEYS_ORDER) - ord(b, KEYS_ORDER));
    const drums = st.filter(q => !KEYS_ORDER.includes(q.kind) && !(q === timp && timpDone)).sort((a, b) => (a.kind === 'timp' ? -1 : b.kind === 'timp' ? 1 : ord(a, DRUM_ORDER) - ord(b, DRUM_ORDER)));
    // 鍵盤：前の列（指揮者の方から、客席の方へ 12° ひらく。下手にいるので向きの角度を 0°＝客席 へ近づける）
    const kd = keys.length ? lay(keys, Rin, 1, 12) : 0;
    if (kd < 0) return false;
    // 太鼓類：鍵盤のすぐ後ろの列に、奥（バンドの真ん中に近い方）から
    const dd = drums.length ? lay(drums, keys.length ? Rin + kd + 10 : Rin, -1, 0) : 0;
    if (dd < 0) return false;
    done.forEach(([it, p]) => Object.assign(it, p));
    A.groupStations(items);
    return true;
  };

  // 人数から打楽器の楽器を用意する（奏者1人に1つの持ち場）
  const PERC_STATIONS_BAND = ['timp', 'sd', 'bd', 'marimba', 'glock', 'xylo', 'chimes', 'vib'];
  const PERC_STATIONS_ORCH = ['bd', 'sd', 'glock', 'xylo', 'chimes', 'marimba', 'cym'];
  // かんたん編成で、打楽器の楽器を1つずつ増やしたり減らしたりできる（st.percKit）。決めていなければ、人数から自動で
  A.PERC_KIT = [['timp', 'ティンパニ'], ['bd', '大太鼓'], ['sd', '小太鼓'], ['cym', 'シンバル'], ['tam', 'タムタム'], ['glock', 'グロッケン'], ['xylo', 'シロフォン'], ['vib', 'ヴィブラフォン'], ['marimba', 'マリンバ'], ['chimes', 'チャイム'], ['table', '小物台'], ['drums', 'ドラムセット']];
  A.autoPercKit = function (st) {
    const n = st.counts || {}, P = n.Perc || 0, kit = {};
    const list = st.type === 'orch' ? (n.Timp ? ['timp'] : []).concat(PERC_STATIONS_ORCH.slice(0, Math.min(P, 7))) : PERC_STATIONS_BAND.slice(0, Math.min(P, 8));
    A.PERC_KIT.forEach(([k]) => { kit[k] = 0; });
    list.forEach(k => { kit[k] = (kit[k] || 0) + 1; });
    return kit;
  };
  A.percKitOf = st => Object.assign(A.autoPercKit(st), st.percKit || {});
  // 楽器の一覧（ティンパニは組の数、ほかは台数）→ percItems へ
  function kitList(st) {
    const kit = A.percKitOf(st), out = [];
    A.PERC_KIT.forEach(([k]) => { if (k !== 'timp') for (let i = 0; i < (kit[k] || 0); i++) out.push(k); });
    return { timp: Math.min(1, kit.timp || 0), stations: out };
  }
  function percItems(timpN, stations, players) {
    const out = [];
    if (timpN) {
      (timpN >= 4 ? ['timp32', 'timp29', 'timp26', 'timp23'] : ['timp29', 'timp26', 'timp23']).forEach(t => out.push({ type: t, x: 0, y: 0, rot: 0 }));
    }
    stations.forEach(s => out.push({ type: s, x: 0, y: 0, rot: 0 }));
    players.forEach(l => out.push({ type: 'player', label: l, x: 0, y: 0, rot: 0 }));
    return out;
  }

  // ---------------------------------------------------------------- 共通の部品
  // 指揮台の位置：指揮台の前のふちから舞台の縁まで podiumGap（はじめは1m）空ける。指揮台の奥行は76cm
  const podiumY = stage => A.podiumYOf(stage);
  // ひな壇の前の列：段の前のふちから奏者（椅子の真ん中）まで。譜面台（約64cm前）も段の上に乗るように
  const ROW_FRONT = 76;
  // その列の楽器の譜面台（弦バスは約78cm前）まで段に乗るよう、列ごとに前のふちからの距離を決める
  const rowFront = labels => Math.max(ROW_FRONT, ...labels.map(l => (typeof l === 'string' && SS.standOffset ? SS.standOffset({ label: l }, { figure: true })[1] + 14 : 0)));
  const inside = (stage, it, m) => R().insideStage(stage, it, m);

  // 1列をまっすぐに並べる（ひな壇の上）。幅に入らなければ間隔を詰める
  function lineRow(labels, y, cx, spacing, maxW) {
    const n = labels.length;
    let sp = spacing;
    if (n > 1 && (n - 1) * sp > maxW) sp = Math.max(58, maxW / (n - 1));
    const w = (n - 1) * sp;
    return labels.map((l, i) => ({ type: 'player', label: l, x: cx - w / 2 + i * sp, y, rot: 0 }));
  }

  // ホルンのボックス：先頭の人数の半分を前、残りをその後ろに
  function expandHornBox(items, c, back) {
    const out = [];
    items.forEach(it => {
      if (it.label !== 'Hr#box') { out.push(it); return; }
      out.push(Object.assign({}, it, { label: 'Hr' }));
      if (it.pair) {
        let dx = it.x - c.x, dy = it.y - c.y;
        if (it.straight) { dx = 0; dy = -1; }
        const L = Math.hypot(dx, dy) || 1;
        out.push(Object.assign({}, it, { label: 'Hr', x: it.x + (dx / L) * back, y: it.y + (dy / L) * back }));
      }
    });
    return out;
  }
  function hornSlots(labels, on) {
    if (!on) return labels;
    const n = labels.filter(l => l === 'Hr').length;
    if (n < 3) return labels;
    const slots = Math.ceil(n / 2);
    const out = [];
    let placed = false;
    labels.forEach(l => {
      if (l !== 'Hr') { out.push(l); return; }
      if (placed) return;
      placed = true;
      for (let i = 0; i < slots; i++) out.push({ box: true, pair: i < Math.floor(n / 2) });
    });
    return out;
  }

  // 打楽器を「最上段」「下手」「舞台奥」に振り分ける
  const TOP_KINDS = new Set([...TIMP, 'marimba', 'marimba43', 'xylo', 'vib', 'glock', 'chimes']);
  function splitPerc(list, place) {
    const res = { top: [], left: [], back: [] };
    if (!list.length) return res;
    if (place === 'timpTop') {
      // ティンパニ（と Timp の人）は最上段の中央、ほかの打楽器は下手
      list.forEach(it => ((TIMP.includes(it.type) || (it.type === 'player' && /^tim/i.test(it.label || ''))) ? res.top : res.left).push(it));
      return res;
    }
    if (place !== 'both') { res[place === 'top' ? 'top' : place === 'left' ? 'left' : 'back'] = list.slice(); return res; }
    const inst = list.filter(it => it.type !== 'player');
    const pl = list.filter(it => it.type === 'player');
    const topI = inst.filter(it => TOP_KINDS.has(it.type)), leftI = inst.filter(it => !TOP_KINDS.has(it.type));
    // 持ち場の数だけ奏者を割り当てる（ティンパニの人は上へ）
    const topStations = (topI.some(it => TIMP.includes(it.type)) ? 1 : 0) + topI.filter(it => !TIMP.includes(it.type)).length;
    const ordered = pl.slice().sort((a, b) => (/^tim/i.test(b.label) ? 1 : 0) - (/^tim/i.test(a.label) ? 1 : 0));
    res.top = topI.concat(ordered.slice(0, topStations));
    res.left = leftI.concat(ordered.slice(topStations));
    return res;
  }
  // 打楽器の必要な幅（1行に並べたとき）
  function percWidth(list) {
    const C = SS.CATALOG;
    let w = 0, timp = false;
    list.forEach(it => {
      if (it.type === 'player') return;
      if (TIMP.includes(it.type)) { timp = true; return; }
      w += (it.w || C[it.type].w) + 28;
    });
    if (timp) w += 300;
    const players = list.filter(it => it.type === 'player').length;
    const stations = list.filter(it => it.type !== 'player' && !TIMP.includes(it.type)).length + (timp ? 1 : 0);
    w += Math.max(0, players - stations) * 75;
    return w;
  }
  const cloneList = list => list.map(it => Object.assign({}, it));

  // 打楽器をのせる平台の段（打楽器のまわりを平台の枚数単位で囲む）
  // 前は最上段にくっつけ、うしろは反射板とのあいだに通路（AISLE）を残す
  function percPlatform(list, stage, H, hgt, yLimit, step, D) {
    const C = SS.CATALOG, P = SS.panelSize(H);
    let x0 = Infinity, x1 = -Infinity;
    list.forEach(it => {
      const w = it.type === 'player' ? 50 : (it.w || C[it.type].w);
      x0 = Math.min(x0, it.x - w / 2); x1 = Math.max(x1, it.x + w / 2);
    });
    const cx = (x0 + x1) / 2;
    // 段の奥から前までのどこでも舞台（と出入り口の前）からはみ出さない幅
    const rs = [Math.max(0, AISLE), yLimit - D, yLimit - D / 2, yLimit].map(y => xRangeD(stage, y));
    const bl = Math.max(...rs.map(r => r[0])), br = Math.min(...rs.map(r => r[1]));
    let W = Math.ceil((x1 - x0 + 40) / P.w) * P.w;
    W = Math.min(W, Math.floor((br - bl) / P.w) * P.w);
    const x = Math.max(bl + W / 2, Math.min(br - W / 2, cx));
    return { type: 'hina', x, y: yLimit - D / 2, w: W, h: D, hgt: hgt || 42.4, panel: H.panel || '36', orient: H.orient || 'h', step, rot: 0, perc: true };
  }

  /**
   * ひな壇の段と打楽器をまとめて配置する
   * rows: [{ depth, want, hgt, place(cx, yFront, depth, W) → items }]（前の段から）
   * すべての段は同じ横幅にそろえる
   */
  function tiersAndPerc(stage, yFront0, rows, H, percList, place, floor) {
    const pn = SS.panelSize(H);
    const upW = v => Math.ceil(v / pn.w) * pn.w;
    const parts = splitPerc(percList, place);
    // 最上段に1列で並びきらない打楽器は、下手（または舞台奥）へ回す
    if (parts.top.length) {
      const [bl, br] = xRangeD(stage, 0);
      const leftW = place === 'top' ? 0 : Math.max(330, Math.min(400, stage.w * 0.2)) + 35;
      const maxTop = Math.floor((br - bl - leftW - 20) / pn.w) * pn.w - 40;
      const dest = place === 'top' ? parts.back : parts.left;
      while (percWidth(parts.top) > maxTop) {
        const inst = parts.top.filter(it => it.type !== 'player' && !TIMP.includes(it.type));
        if (!inst.length) break;
        const mv = inst[inst.length - 1];
        parts.top.splice(parts.top.indexOf(mv), 1);
        dest.push(mv);
        const pl = parts.top.filter(it => it.type === 'player' && !/^tim/i.test(it.label));
        if (pl.length) { parts.top.splice(parts.top.indexOf(pl[pl.length - 1]), 1); dest.push(pl[pl.length - 1]); }
      }
    }
    const out = { tiers: [], items: [], leftRect: null, backDepth: 0, yBack: yFront0 };
    // 下手の打楽器（客席から見て左）
    // まず、ひな壇は真ん中のまま、その左と、床の扇形の左に並べてみる
    let beside = false;
    // 吹奏楽：まず扇形のすぐ外側・下手に、前から弧に沿って指揮者の方を向けて並べる
    if (parts.left.length && floor && floor.side) {
      const W0 = upW(Math.max(364, ...rows.map(r => r.want), parts.top.length ? percWidth(parts.top) + 40 : 0));
      const tierL = stage.w / 2 - W0 / 2 - 35;
      const trial = cloneList(parts.left);
      // ティンパニは、ひな壇の1段目の横（下手側）に正面向きで
      const t1 = rows[0];
      const timpAt = t1 && t1.hgt ? { x: tierL - 170, y: yFront0 - (t1.need ? t1.need(W0) : t1.depth) / 2 } : null;
      // オーケストラで、ティンパニを最上段に上げるときは、段の横に運び上げる通路（1.3m）を空けておく
      const lane = floor.timpTier ? 140 : 0;
      const ok = A.arrangePercSide(trial, stage, floor.c, floor.R + 75, (p, r) => p.x + r <= (p.y - r < yFront0 + 30 ? tierL - lane : 1e4) && p.y - r > AISLE, avoidOf(floor.pts || []), { timpAt: floor.mode === 'orch' ? null : timpAt, mode: floor.mode });
      if (ok) {
        trial.forEach((t2, i) => Object.assign(parts.left[i], { x: t2.x, y: t2.y, rot: t2.rot }));
        const C0 = SS.CATALOG;
        const bb = parts.left.reduce((b, it) => {
          const r = it.type === 'player' ? 25 : Math.max(it.w || C0[it.type].w, it.h || C0[it.type].h) / 2;
          return { x0: Math.min(b.x0, it.x - r), x1: Math.max(b.x1, it.x + r), y0: Math.min(b.y0, it.y - r), y1: Math.max(b.y1, it.y + r) };
        }, { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 });
        out.leftRect = { x0: bb.x0 - 10, x1: bb.x1 + 10, y0: bb.y0, y1: bb.y1 + 10, beside: true, side: true };
        out.items.push(...parts.left);
        out.leftItems = parts.left;
        beside = true;
      }
    }
    if (parts.left.length && floor && !beside) {
      const W0 = upW(Math.max(364, ...rows.map(r => r.want), parts.top.length ? percWidth(parts.top) + 40 : 0));
      const tierL = stage.w / 2 - W0 / 2 - 35;
      const arcL = y => { const Rr = floor.R + 55, dy = floor.c.y - y; return dy >= Rr ? floor.c.x + 1e4 : floor.c.x - Math.sqrt(Rr * Rr - dy * dy); };
      const zone = {
        yTop: AISLE,
        x0: y => xRangeD(stage, Math.max(0, y))[0] + 18,
        x1: y => Math.min(y < yFront0 + 30 ? tierL : 1e4, arcL(y) - 30, stage.w / 2 - 120),
        faceTo: floor.c,
      };
      if (zone.x1(60) - zone.x0(60) >= 250) {
        const trial = cloneList(parts.left);
        A.arrangePerc(trial, stage, zone);
        const C = SS.CATALOG;
        const ok = trial.every(it => {
          const hw = it.type === 'player' ? 25 : (it.w || C[it.type].w) / 2, hh = it.type === 'player' ? 25 : (it.h || C[it.type].h) / 2;
          return it.x + hw <= zone.x1(it.y - hh) + 12 && it.x + hw <= zone.x1(it.y + hh) + 12 && it.x - hw >= xRangeD(stage, Math.max(0, it.y))[0] && it.y + hh < (floor.yMax || floor.c.y - 40);
        });
        if (ok) {
          trial.forEach((t, i) => Object.assign(parts.left[i], { x: t.x, y: t.y, rot: t.rot }));
          const C2 = SS.CATALOG;
          const bb = parts.left.reduce((b, it) => {
            const hw = it.type === 'player' ? 25 : (it.w || C2[it.type].w) / 2, hh = it.type === 'player' ? 25 : (it.h || C2[it.type].h) / 2;
            return { x0: Math.min(b.x0, it.x - hw), x1: Math.max(b.x1, it.x + hw), y0: Math.min(b.y0, it.y - hh), y1: Math.max(b.y1, it.y + hh) };
          }, { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 });
          out.leftRect = { x0: bb.x0 - 10, x1: bb.x1 + 10, y0: 0, y1: bb.y1 + 10, beside: true };
          out.items.push(...parts.left);
          out.leftItems = parts.left;
          beside = true;
        }
      }
    }
    if (parts.left.length && !beside) {
      const [xl] = xRangeD(stage, 30);
      const bw = Math.max(330, Math.min(400, stage.w * 0.2));
      const zone = { yTop: AISLE, x0: xl + 15, x1: xl + 15 + bw };
      const dep = A.arrangePerc(parts.left, stage, zone);
      out.leftRect = { x0: zone.x0 - 10, x1: zone.x1 + 10, y0: 0, y1: AISLE + dep + 10 };
      out.items.push(...parts.left);
    }
    const hasTopPerc = parts.top.length > 0;
    if (!rows.length && !hasTopPerc) {
      if (parts.back.length) {
        // 段がないとき（ブラスバンドなど）：舞台の奥の壁ぎわではなく、バンドのすぐ後ろに
        const dep = A.arrangePerc(cloneList(parts.back), stage, { yTop: 0 });
        out.backDepth = A.arrangePerc(parts.back, stage, { yTop: Math.max(AISLE, yFront0 - dep - 20) });
        out.items.push(...parts.back);
      }
      return out;
    }
    // 段の横幅（いちばん広い列に合わせ、平台の枚数単位）
    let W = upW(Math.max(364, ...rows.map(r => r.want), hasTopPerc ? percWidth(parts.top) + 40 : 0));
    // 会場で幅が決まっているひな壇（H.fixW cm）：その幅のまま
    if (H.fixW > 0) W = +H.fixW;
    let percD = 0, cx = stage.w / 2;
    for (let pass = 0; pass < 3; pass++) {
      if (hasTopPerc) {
        const dry = cloneList(parts.top);
        const d0 = A.arrangePerc(dry, stage, { yTop: 0, x0: 0, x1: W - 30 });
        percD = Math.ceil((d0 + 25) / pn.d) * pn.d;
      }
      const total = rows.reduce((a, r) => a + (r.need ? r.need(Math.min(W, 2000)) : r.depth), 0) + percD;
      const yBack = yFront0 - total;
      let [xl, xr] = xRangeD(stage, Math.max(0, yBack, AISLE));
      if (out.leftRect && !out.leftRect.beside && yBack < out.leftRect.y1) xl = Math.max(xl, out.leftRect.x1 + 10);
      // ティンパニを最上段に上げるときは、段の下手の横に運び上げる通路を残す
      if (floor && floor.timpTier) xl += 140;
      const Wmax = Math.max(pn.w * 2, Math.floor((xr - xl - 20) / pn.w) * pn.w);
      cx = Math.max(xl + 10 + Math.min(W, Wmax) / 2, Math.min(stage.w / 2, xr - 10 - Math.min(W, Wmax) / 2));
      if (W <= Wmax || H.fixW > 0) break;
      W = Wmax;
    }
    let yFront = yFront0;
    const std = [21.2, 42.4, 63.6, 84.8];
    rows.forEach((r, i) => {
      const d = r.need ? r.need(W) : r.depth;
      if (r.hgt) out.tiers.push({ type: 'hina', x: cx, y: yFront - d / 2, w: W, h: d, hgt: r.hgt, panel: r.panel || H.panel || '36', orient: r.orient || H.orient || 'h', step: i + 1, rot: 0 });
      out.items.push(...r.place(cx, yFront, d, W));
      yFront -= d;
    });
    if (hasTopPerc) {
      const i = rows.length;
      const hgt = (H.heights && H.heights[i]) || std[Math.min(i, 3)];
      const Hp = SS.tierHina(H, i);
      out.tiers.push({ type: 'hina', x: cx, y: yFront - percD / 2, w: W, h: percD, hgt, panel: Hp.panel || '36', orient: Hp.orient || 'h', step: i + 1, rot: 0 });
      A.arrangePerc(parts.top, stage, { yTop: yFront - percD + 12, x0: cx - W / 2 + 15, x1: cx + W / 2 - 15 });
      out.items.push(...parts.top);
      yFront -= percD;
    }
    out.yBack = yFront;
    if (parts.back.length) {
      if (out.tiers.length) {
        // ひな壇があるときは、奥の打楽器も床に落ちないよう、最上段にくっつけた「打楽器の段」に乗せる
        // 段のうしろ（反射板側）には通路を残す。入りきらないときは「ぶつかる」として、詰めた並べ方を探す
        const P = SS.panelSize(H);
        // 打楽器の段に乗る幅（舞台の奥はせまいので、段の奥から前までのどこでも入る幅。平台の枚数単位）の中に並べる。
        // 入りきらないときは段の上で2列にする（マリンバなどが段からはみ出さないように）
        const rs = [AISLE, (AISLE + yFront) / 2, yFront].map(y => xRangeD(stage, y));
        const bl = Math.max(...rs.map(r => r[0])), br = Math.min(...rs.map(r => r[1]));
        const Wmax = Math.floor((br - bl) / P.w) * P.w, zx0 = (bl + br) / 2 - Wmax / 2 + 20, zx1 = (bl + br) / 2 + Wmax / 2 - 20;
        const dep = A.arrangePerc(cloneList(parts.back), stage, { yTop: 0, x0: zx0, x1: zx1 });
        // 立って演奏する人のうしろに、段の上で 55cm のゆとりを残す（段のいちばん後ろに立たない）。奥行が足りなければ、ゆとりなし
        const SAFE = 55;
        let D = Math.ceil((dep + 20 + SAFE) / P.d) * P.d;
        let safe = SAFE;
        if (D > yFront - AISLE) { D = Math.ceil((dep + 20) / P.d) * P.d; safe = 0; }
        const room = yFront - AISLE;
        if (D > room) { out.percCramped = true; D = Math.max(P.d, Math.floor(room / P.d) * P.d); }
        out.backDepth = A.arrangePerc(parts.back, stage, { yTop: yFront - D + 10 + safe, x0: zx0, x1: zx1 });
        const top = Math.max(...out.tiers.map(t => t.hgt || 0));
        const next = [21.2, 42.4, 63.6, 84.8].find(v => v > top + 1) || top; // 最上段より1段高く
        out.tiers.push(percPlatform(parts.back, stage, H, next, yFront, out.tiers.length + 1, D));
      } else {
        out.backDepth = A.arrangePerc(parts.back, stage, { yTop: AISLE });
      }
      out.items.push(...parts.back);
    }
    return out;
  }

  // ---------------------------------------------------------------- 吹奏楽
  // 上手の外側の弧に置く低音グループ（内側→外側の順。弦バスがいちばん外）
  const LOW_GROUP = ['B.Cl', 'Euph', 'Tuba', 'St.B'];
  A.LOW_GROUP = LOW_GROUP;

  // 台形のコの字（ブラスバンド）：指揮者 c を基準に、奥の辺は R だけ後ろ、腕は客席の方へひらく。
  // 下手の腕の前のはし → 奥の左の角 → 奥の右の角 → 上手の腕の前のはし（R を 1 としたときの形）
  const U_PTS = [[-0.95, -0.18], [-0.55, -1], [0.55, -1], [0.95, -0.18]];
  const U_LEN = U_PTS.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - U_PTS[i][0], p[1] - U_PTS[i][1]), 0);
  function uRow(n, R, sp, c) {
    const L = U_LEN * R;
    const step = n > 1 ? Math.min(Math.max(sp, L / (n - 1)), sp * 1.5) : 0;
    let s = (L - step * (n - 1)) / 2;
    const out = [];
    for (let i = 0; i < n; i++, s += step) {
      let k = 0, t = s / R;
      while (k < U_PTS.length - 2) { const seg = Math.hypot(U_PTS[k + 1][0] - U_PTS[k][0], U_PTS[k + 1][1] - U_PTS[k][1]); if (t <= seg) break; t -= seg; k++; }
      const [a, b] = [U_PTS[k], U_PTS[k + 1]], seg = Math.hypot(b[0] - a[0], b[1] - a[1]), f = Math.min(1, t / seg);
      const p = { x: c.x + R * (a[0] + (b[0] - a[0]) * f), y: c.y + R * (a[1] + (b[1] - a[1]) * f) };
      out.push({ x: p.x, y: p.y, rot: G().faceAngle(p, c) });
    }
    return out;
  }
  // 人数から、コの字がちょうど入る R
  const uNeed = (n, sp) => (n > 1 ? ((n - 1) * sp) / U_LEN : 0);

  function band(st, stage, tune, lowFallback) {
    const n = st.counts;
    const lowOn = st.lowOuter && !lowFallback && !(st.type === 'band' && A.layOf(st).noLowOuter);
    const c = { x: stage.w / 2, y: podiumY(stage) };
    const H = st.hina || { steps: 0 };
    const pn = SS.panelSize(H);
    const tierD = pn.d * (H.deep || 1);
    const place = st.percPlace || 'back';
    const lowLabels = lowOn ? LOW_GROUP.flatMap(p => rep(p, n[p])) : [];
    let rows = bandRows(st).map(r => r.filter(p => !(lowOn && LOW_GROUP.includes(p))).flatMap(p => rep(p, n[p]))).filter(r => r.length);
    const K = Math.min(H.steps || 0, Math.max(0, rows.length - 1));
    const floorRows = rows.slice(0, rows.length - K);
    const tierRows = rows.slice(rows.length - K);
    const items = [];
    const sp = tune.spacing, gap = tune.gap, r0 = tune.r0;
    // 床の扇形
    let R0 = r0;
    // 列の中身は { v: ラベル, c: 前の列からはみ出してきたか }
    const uShape = st.type === 'brass' && !A.layOf(st).arc;
    const queue = uShape ? [] : floorRows.map(r => hornSlots(r, st.hornBox).map(v => ({ v, c: false })));
    let maxR = r0 - gap;
    if (uShape) {
      // ブラスバンド：1列を1つのコの字に（はみ出させない。人数が多い列は、コの字を大きくする）
      floorRows.forEach((labels, i) => {
        R0 = Math.max(i ? maxR + gap : r0, uNeed(labels.length, sp));
        uRow(labels.length, R0, sp, c).forEach((p, j) => items.push({ type: 'player', label: labels[j], x: p.x, y: p.y, rot: p.rot }));
        maxR = R0;
      });
    }
    while (queue.length) {
      let row = queue.shift();
      if (!row.length) continue;
      const cap = Math.max(2, Math.floor((Math.PI * tune.span * R0) / sp) + 1);
      // 最後の列が少しだけあふれるときは、間隔を少し詰めて1列に収める（1人だけの列を作らない）
      const capTight = Math.floor((Math.PI * 0.99 * R0) / (sp * 0.9)) + 1;
      let spRow = sp;
      if (row.length > cap && !queue.length && row.length <= capTight) {
        spRow = Math.min(sp, (Math.PI * 0.99 * R0) / (row.length - 1));
      } else if (row.length > cap) {
        // 入りきらない分は、真ん中に近い人から1つ後ろの列の真ん中へ（下手・上手の位置関係を保つ）
        // 前の列から来た人は動かさない（同じ人たちがどんどん後ろへ押し出されないように）
        const mid = (row.length - 1) / 2;
        const near = (a, b) => Math.abs(a - mid) - Math.abs(b - mid);
        const idx = row.map((e, i) => i);
        const order = idx.filter(i => !row[i].c).sort(near).concat(idx.filter(i => row[i].c).sort(near));
        const out = new Set(order.slice(0, row.length - cap));
        const rest = row.filter((e, i) => out.has(i)).map(e => ({ v: e.v, c: true }));
        row = row.filter((e, i) => !out.has(i));
        if (queue.length) { const q = queue[0], m = Math.floor(q.length / 2); queue[0] = q.slice(0, m).concat(rest, q.slice(m)); } else queue.push(rest);
      }
      const labels = row.map(e => e.v);
      const pts = G().generate([labels.length], { shape: 'arc', r0: R0, gap: 0, spacing: spRow }, c);
      let hasBox = false;
      pts.forEach((p, i) => {
        const l = labels[i];
        if (typeof l === 'object') { hasBox = true; items.push({ type: 'player', label: 'Hr#box', pair: l.pair, x: p.x, y: p.y, rot: p.rot }); }
        else items.push({ type: 'player', label: l, x: p.x, y: p.y, rot: p.rot });
      });
      maxR = R0 + (hasBox ? 75 : 0);
      R0 += gap + (hasBox ? 75 : 0);
    }
    // ひな壇の列（まっすぐ）
    const std = [21.2, 42.4, 63.6, 84.8];
    const rowSpecs = tierRows.map((row0, ti) => {
      const row = hornSlots(row0, st.hornBox);
      const hasBox = row.some(l => typeof l === 'object');
      // この段の平台の置き方（段ごとに変えられる）
      const Ht = SS.tierHina(H, ti), pt = SS.panelSize(Ht), tD = pt.d * (Ht.deep || 1);
      const depth = hasBox ? Math.max(tD, 182 + pt.d) : tD;
      const cap = W => Math.max(2, Math.floor((W - 70) / 70) + 1);
      return {
        depth, want: row.length * sp + 60, panel: Ht.panel, orient: Ht.orient,
        // 横幅に入りきらない列は、段の上で2列にする
        need: W => (row.length > cap(W) && !hasBox ? Math.max(depth, Math.ceil(205 / pt.d) * pt.d) : depth),
        hgt: (H.heights && H.heights[ti]) || std[Math.min(ti, 3)],
        place: (cx, yFront, d, W) => {
          const labels = row.map(l => (typeof l === 'object' ? 'Hr#box' : l));
          const mark = (list, off) => list.map((p, i) => { const l = row[i + off]; if (typeof l === 'object') { p.pair = l.pair; p.straight = true; } return p; });
          if (row.length > cap(W) && !hasBox) {
            const half = Math.ceil(row.length / 2);
            return mark(lineRow(labels.slice(0, half), yFront - ROW_FRONT, cx, sp, W - 70), 0)
              .concat(mark(lineRow(labels.slice(half), yFront - ROW_FRONT - 100, cx, sp, W - 70), half));
          }
          const yRow = hasBox ? yFront - ROW_FRONT : yFront - Math.max(rowFront(labels), d / 2 - 12);
          return mark(lineRow(labels, yRow, cx, sp, W - 70), 0);
        },
      };
    });
    // 打楽器
    const P = n.Perc || 0;
    let perc = [];
    if (P) {
      const kl = st.percInst ? kitList(st) : { timp: 0, stations: [] };
      const hasTimp = !!kl.timp;
      perc = percItems(hasTimp ? 4 : 0, kl.stations, rep('Perc', P).map((l, i) => (hasTimp && i === 0 ? 'Timp' : l)));
    }
    // ひな壇の場所が会場で決まっているとき（H.atBack）：いちばん上の段の奥が、奥の通路の前にくるように
    const yTiers = H.atBack && rowSpecs.length ? backLimit(stage) + rowSpecs.reduce((a, r) => a + (r.need ? r.need(H.fixW > 0 ? +H.fixW : 2000) : r.depth), 0) : c.y - maxR - tune.clear;
    const tp = tiersAndPerc(stage, yTiers, rowSpecs, H, perc, place, { c, R: uShape ? maxR * 1.15 : maxR, yMax: c.y - 40 - (n.Pf ? 230 : 0) - (n.Hp ? 140 : 0), side: !n.Pf && !n.Hp, pts: items.slice() });
    items.push(...tp.items);
    // 低音グループ：いちばん外側の床の弧の、さらに外側（上手側）に並べる
    if (lowLabels.length) {
      // 1本の弧で置けなければ、2本の弧（内側：B.Cl・Euph／外側：Tuba・弦バス）にして短くする
      const arc = (labels, Rl, t0) => {
        const pts = [];
        let t = t0 || 1.48;
        for (let i = labels.length - 1; i >= 0; i--) {
          const p = G().fromPolar(Rl, t, c);
          pts.unshift({ type: 'player', label: labels[i], x: p.x, y: p.y, rot: G().faceAngle(p, c) });
          t -= sp / Rl;
        }
        return pts;
      };
      // 低音どうし（椅子と、前にいる人の譜面台）が重ならないかも ⚠ 確認と同じ見方で調べる
      const clashes = pts => SS.checks ? SS.checks({ stage, items: pts.concat(items.filter(o => o.type === 'player' && pts.some(p => Math.hypot(o.x - p.x, o.y - p.y) < 160))) }).some(w => w.kind === 'overlap') : false;
      const blocked = pts => pts.some(p => !inside(stage, p, 30) || tp.tiers.some(h => Math.abs(p.x - h.x) < h.w / 2 + 40 && Math.abs(p.y - h.y) < h.h / 2 + 40) ||
        tp.items.some(o => o.type !== 'player' && Math.hypot(o.x - p.x, o.y - p.y) < 90) ||
        items.some(o => o.type === 'player' && Math.hypot(o.x - p.x, o.y - p.y) < 60)) || clashes(pts);
      const Rl = maxR + gap;
      let pts = arc(lowLabels, Rl);
      if (blocked(pts) && lowLabels.length > 2) {
        // 2本の弧：外側の弧は半人分ずらして、前の人の椅子の間に譜面台がくるように
        const k = Math.ceil(lowLabels.length / 2), Ri = Rl - gap * 0.15, Ro = Rl + gap * 0.75;
        const tries = [1.48 - (sp * 0.5) / Ro, 1.48 + (sp * 0.5) / Ro, 1.48];
        for (const t0 of tries) { pts = arc(lowLabels.slice(0, k), Ri).concat(arc(lowLabels.slice(k), Ro, t0)); if (!blocked(pts)) break; }
      }
      // ひな壇や打楽器とぶつかる・舞台からはみ出すときは、ふつうの列に戻す
      if (blocked(pts)) return band(st, stage, tune, true);
      items.push(...pts);
    }
    // ハープ・ピアノは舞台の左右（前寄り）
    // ピアノ・ハープは下手（客席から見て左）の、扇形の外側。ピアノは鍵盤を下手に向け、奏者は指揮者の方を向く。
    // 大屋根は客席側に開く
    let yL = c.y - 60;
    const xOut = c.x - maxR - 70;
    rep('Pf', n.Pf).forEach(() => {
      const C = SS.CATALOG.piano;
      const [xl] = xRangeD(stage, yL - C.w / 2);
      const px = Math.max(xl + 80 + C.h / 2, xOut - C.h / 2);
      items.push(...pianoAt(px, yL - C.w / 2).map(it => Object.assign(it, { pfSide: 1 })));
      yL -= C.w + 40;
    });
    rep('Hp', n.Hp).forEach(() => {
      const [xl] = xRangeD(stage, yL - 50);
      const hx = Math.max(xl + 110, xOut - 40);
      items.push({ type: 'harp', x: hx, y: yL - 50, rot: 90 }, { type: 'player', label: 'Hp', x: hx - 70, y: yL - 50, rot: -90 });
      yL -= 130;
    });
    // ピアノを上手に（会場の決まりで上手のとき）：下手に置いたピアノと奏者を、指揮者の線で左右反対へ
    if (st.pfSide === 'R') items.forEach(it => { if (it.pfSide) { it.x = 2 * c.x - it.x; it.rot = -(it.rot || 0); delete it.pfSide; } });
    const out = tp.tiers.concat(expandHornBox(items, c, 72));
    // ひな壇を奥の壁ぎわ（奥の通路の前）に（会場でひな壇の場所が決まっているとき）：段と、段の上の人・物をいっしょに
    if (H.atBack && tp.tiers.length) {
      const top = Math.min(...tp.tiers.map(t => t.y - t.h / 2));
      const dy = backLimit(stage) - top;
      if (Math.abs(dy) > 1) {
        const on = it => tp.tiers.some(t => Math.abs(it.x - t.x) <= t.w / 2 && Math.abs(it.y - t.y) <= t.h / 2);
        out.filter(it => it.type === 'hina' || on(it)).forEach(it => { it.y += dy; });
      }
    }
    return { items: out, c, overlap: overlapCheck(tp, out), lowFallback: !!(st.lowOuter && lowFallback) };
  }

  // 打楽器と他の奏者・ひな壇がぶつかっていないか
  function overlapCheck(tp, all) {
    if (tp.percCramped) return true;
    if (tp.backDepth && tp.yBack < AISLE + tp.backDepth + 10) return true;
    if (tp.yBack < AISLE - 1) return true;
    // 扇形の外側に指揮者の方を向けて並べたとき（side）は、向きを考えた重なりを ⚠ 確認と同じ見方で調べるので、ここでは見ない
    if (tp.leftRect && tp.leftRect.side) {
      // 何もしない
    } else if (tp.leftRect && tp.leftRect.beside) {
      // 横に並べたときは、1つずつ他の奏者・ひな壇とぶつからないか確かめる
      const C = SS.CATALOG;
      const percSet = new Set(tp.leftItems);
      const others = all.filter(it => !percSet.has(it) && (it.type === 'player' || it.type === 'hina'));
      const hit = tp.leftItems.some(p => {
        const hw = p.type === 'player' ? 25 : (p.w || C[p.type].w) / 2, hh = p.type === 'player' ? 25 : (p.h || C[p.type].h) / 2;
        return others.some(o => {
          const ow = o.type === 'hina' ? o.w / 2 : 26, oh = o.type === 'hina' ? o.h / 2 : 26;
          return Math.abs(p.x - o.x) < hw + ow + 5 && Math.abs(p.y - o.y) < hh + oh + 5;
        });
      });
      if (hit) return true;
    } else if (tp.leftRect) {
      const r = tp.leftRect;
      const percSet = new Set(tp.items);
      const hit = all.some(it => !percSet.has(it) && (it.type === 'player' || it.type === 'hina') && (() => {
        const hw = it.type === 'hina' ? it.w / 2 : 28, hh = it.type === 'hina' ? it.h / 2 : 28;
        return it.x + hw > r.x0 && it.x - hw < r.x1 && it.y + hh > r.y0 && it.y - hh < r.y1;
      })());
      if (hit) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- ビッグバンド
  // 前の列：サックス（下手から T1・A2・A1・T2・Bari。リードのA1が真ん中、ソロのT1がリズム隊の近く、Bariは上手）
  // 2列目：トロンボーン（1段目の台。Tb2・Tb1・Tb3・B.Tb）／3列目：トランペット（2段目の台。Tp2・Tp1・Tp3・Tp4）
  // リズム隊は下手にまとめる：ピアノが前、ギター、ベースとドラムは奥でおたがいの手と顔が見えるように。管のリードは縦にそろえる
  const SAX_ORDER = ['T.Sx1', 'A.Sx2', 'A.Sx1', 'T.Sx2', 'B.Sx'];
  const TB_ORDER = ['Tb2', 'Tb1', 'Tb3', 'B.Tb'];
  const TP_ORDER = ['Tp2', 'Tp1', 'Tp3', 'Tp4'];
  function bigBand(st, stage, tune) {
    const n = st.counts, H = st.hina || { steps: 2 };
    const f = tune.spacing / 80; // ゆったり・つめる
    const row = order => order.flatMap(k => rep(k, n[k]));
    const sax = row(SAX_ORDER), tb = row(TB_ORDER), tp = row(TP_ORDER);
    const items = [], tiers = [];
    const front = R().frontAt(stage, stage.w / 2);
    const sp = { sax: 82 * f, tb: 90 * f, tp: 80 * f };
    const D = 182; // 台の奥行（3×6尺を横に2列）
    // 管の横幅と、リズム隊（下手）の幅
    const Ww = Math.max((sax.length - 1) * sp.sax, (tb.length - 1) * sp.tb, (tp.length - 1) * sp.tp) + 140;
    const rhythmW = n.Pf || n.Drs || n.Bass || n.Gt ? 500 : 0;
    const [xl, xr] = xRangeD(stage, front - 300);
    const total = Ww + rhythmW + 40;
    const x0 = Math.max(xl + 30, (xl + xr) / 2 - total / 2); // リズム隊の左はし
    const cx = Math.min(xr - 30 - Ww / 2, x0 + rhythmW + 40 + Ww / 2); // 管の真ん中
    // 前の列（床）：サックス。舞台の前のふちから約2.3m
    const ySax = front - 230;
    // 台：1段目（トロンボーン）・2段目（トランペット）。段がないときは床に1.3mずつ
    const fe1 = ySax - 45, onT1 = H.steps >= 1, onT2 = H.steps >= 2;
    const W = Math.max(364, Math.ceil(Ww / 182) * 182);
    const std = [21.2, 42.4];
    let yTb, yTp;
    if (onT1) { tiers.push({ type: 'hina', x: cx, y: fe1 - D / 2, w: W, h: D, hgt: (H.heights && H.heights[0]) || std[0], panel: '36', orient: 'h', deep: 2, step: 1, rot: 0 }); yTb = fe1 - Math.max(rowFront(tb), D / 2 - 12); } else yTb = ySax - 130 * f;
    const fe2 = onT1 ? fe1 - D : yTb - 45;
    if (onT2) { tiers.push({ type: 'hina', x: cx, y: fe2 - D / 2, w: W, h: D, hgt: (H.heights && H.heights[1]) || std[1], panel: '36', orient: 'h', deep: 2, step: 2, rot: 0 }); yTp = fe2 - Math.max(rowFront(tp), D / 2 - 12); } else yTp = (onT1 ? fe2 : yTb) - 110 * f;
    const line = (labels, y, spc) => labels.map((l, i) => ({ type: 'player', label: l, x: cx + (i - (labels.length - 1) / 2) * spc, y, rot: 0 }));
    items.push(...line(sax, ySax, sp.sax), ...line(tb, yTb, sp.tb), ...line(tp, yTp, sp.tp));
    // リズム隊（下手にまとめる）。管のすぐ下手どなりに：
    // ・ドラム：トロンボーンの台の下手どなり。奏者はセットの後ろに座り、客席と管の方を向く（リードTp・Tbが見え、ベースが右手側に）
    // ・ベース：ドラムの右手側（下手）の少し前。ドラマーの右手（ライド）とたがいに見える
    // ・ギター：サックスの列の下手どなりの少し前（アンプは下手どなり）
    // ・ピアノ：いちばん前の下手。ピアニストは下手側に座り、バンドの方を向く
    // 楽器と、その後ろ（向きの反対側）に奏者。rot：奏者の向き（0＝客席）
    const station = (type, label, x, y, rot, back) => {
      const a = (rot * Math.PI) / 180;
      const out = type ? [{ type, x, y, rot }] : [];
      out.push({ type: 'player', label, x: x + Math.sin(a) * back, y: y - Math.cos(a) * back, rot });
      return out;
    };
    const behind = (x, y, rot, d) => { const a = (rot * Math.PI) / 180; return { x: x + Math.sin(a) * d, y: y - Math.cos(a) * d }; };
    const hornL = Math.min(cx - W / 2, cx - Ww / 2 + 40); // 管（台）の下手のはし
    const kit = { x: hornL - 125, y: onT1 ? fe1 - 70 : ySax - 150 };
    if (n.Drs) items.push(...station('drums', 'Drs', kit.x, kit.y, -20, 85));
    const bs = { x: kit.x - 175, y: kit.y + 20 };
    if (n.Bass) { const a = behind(bs.x, bs.y, -30, 75); items.push(...station(null, 'Bass', bs.x, bs.y, -30, 0), { type: 'amp', x: a.x, y: a.y, rot: -30 }); }
    const gt = { x: hornL - 35, y: ySax + 50 };
    if (n.Gt) items.push(...station(null, 'Gt', gt.x, gt.y, -35, 0), { type: 'amp', x: gt.x - 80, y: gt.y + 20, rot: -35 });
    if (n.Pf) { const [pl] = xRangeD(stage, ySax + 40); const px = Math.max(pl + 180, Math.min(x0 + 190, gt.x - 250)); items.push(...pianoAt(px, ySax + 40)); } // 舞台の前の縁から1m以上
    rep('Vib', n.Vib).forEach((l, i) => items.push({ type: 'vib', x: cx + Ww / 2 + 100, y: yTb + 20 + i * 140, rot: 90 }, { type: 'player', label: l, x: cx + Ww / 2 + 170, y: yTb + 20 + i * 140, rot: 90 }));
    // バンド全体（リズム隊＋管）が客席の真ん中から見てかたよらないよう、全体の左右のまん中を舞台の中央へ（舞台からはみ出さない範囲で）
    {
      const all = tiers.concat(items), bs = all.map(it => SS.itemAABB(it, {}));
      const gx0 = Math.min(...bs.map(b => b.x0)) - 20, gx1 = Math.max(...bs.map(b => b.x1)) + 20;
      const gy0 = Math.min(...bs.map(b => b.y0)), gy1 = Math.max(...bs.map(b => b.y1));
      const rs = [gy0, (gy0 + gy1) / 2, gy1].map(y => xRangeD(stage, y));
      const lim0 = Math.max(...rs.map(r => r[0])) + 30, lim1 = Math.min(...rs.map(r => r[1])) - 30;
      let dx = stage.w / 2 - (gx0 + gx1) / 2;
      dx = Math.max(lim0 - gx0, Math.min(lim1 - gx1, dx));
      if (Math.abs(dx) > 1 && lim1 - lim0 >= gx1 - gx0) all.forEach(it => { it.x += dx; });
    }
    // 前のふちが弧の舞台では、下手のピアノが縁に近くなる：ピアノ・ベース（とアンプ）を、縁から1m以上になるまで奥へ
    {
      const pf = items.find(it => it.type === 'piano');
      if (pf) {
        const b = SS.itemAABB(pf, {});
        const need = EDGE_CLEAR + 4 - (Math.min(R().frontAt(stage, b.x0), R().frontAt(stage, b.x1)) - b.y1);
        if (need > 0) items.filter(it => it === pf || it.label === 'Pf' || it.label === 'Bass' || (it.type === 'amp' && Math.abs(it.x - pf.x) < 300 && it.y < pf.y)).forEach(it => { it.y -= need; });
      }
    }
    const over = tiers.some(t => t.y - t.h / 2 < AISLE - 1) || items.some(it => it.y < AISLE);
    return { items: tiers.concat(items), c: { x: stage.w / 2, y: front + 200 }, overlap: over };
  }

  // ---------------------------------------------------------------- 合唱
  // 立って歌う。前の列は床、うしろの列はひな壇（合唱用の山台）に1段1列。うしろの列は半人分ずらして、前の人の頭のあいだから顔が見えるように。
  // 並び方：S・A・T・B を下手から（パートごとに縦のかたまり）／女声が前・男声が後ろ／S・T・B・A
  const VOICE_ORDER = { satb: ['S', 'A', 'T', 'B'], stba: ['S', 'T', 'B', 'A'], womenFront: ['S', 'A', 'T', 'B'] };
  function choir(st, stage, tune) {
    const n = st.counts, H = st.hina || { steps: 3 };
    const c = { x: stage.w / 2, y: podiumY(stage) };
    const sp = Math.round(58 * (tune.spacing / 80)); // となりとの間隔（肩幅＋少し）
    const order = VOICE_ORDER[st.layout] || VOICE_ORDER.satb;
    const voices = order.flatMap(v => rep(v, n[v]));
    const N = voices.length;
    const items = [], tiers = [];
    if (!N) return { items: [{ type: 'podium', x: c.x, y: c.y, rot: 0 }], c, overlap: false };
    const pn = SS.panelSize(H), D = Math.max(pn.d * (H.deep || 1), 76);
    const rowsN = Math.max(1, Math.min((H.steps || 0) + 1, Math.ceil(N / 2)));
    // 列の割り当て：列ごとの人数はだいたい同じ。パートは縦のかたまりになるように、列ごとに同じ順番で分ける
    const perRow = Math.ceil(N / rowsN);
    const rows = Array.from({ length: rowsN }, () => []);
    const assign = (list, rs) => {
      // list を rs 本の列に、パートの割合を保って分ける（前の列から）
      const cnt = {}; list.forEach(v => { cnt[v] = (cnt[v] || 0) + 1; });
      const kinds = Object.keys(cnt).sort((a, b) => order.indexOf(a) - order.indexOf(b));
      rs.forEach((r, ri) => kinds.forEach(k => { const share = Math.floor(cnt[k] / rs.length) + (ri < cnt[k] % rs.length ? 1 : 0); for (let i = 0; i < share; i++) r.push(k); }));
    };
    if (st.layout === 'womenFront') {
      const women = voices.filter(v => v === 'S' || v === 'A'), men = voices.filter(v => v === 'T' || v === 'B');
      const rw = !men.length ? rowsN : !women.length ? 0 : Math.max(1, Math.min(rowsN - 1, Math.round((rowsN * women.length) / N)));
      assign(women, rows.slice(0, rw));
      assign(men, rows.slice(rw));
    } else assign(voices, rows);
    void perRow;
    // 前の列（床）は指揮者から約1.9m。うしろの列は段ごとに1列（段の前のふちは、前の列の人の約60cm後ろ）
    const yFront = c.y - 190;
    const maxLen = Math.max(...rows.map(r => r.length));
    const W = Math.ceil(((maxLen - 1) * sp + sp + 80) / pn.w) * pn.w;
    const std = [21.2, 42.4, 63.6, 84.8];
    let feNext = yFront - 60;
    rows.forEach((r, ri) => {
      let yr = yFront;
      if (ri > 0) {
        // この段の平台の置き方（段ごとに変えられる）
        const Ht = SS.tierHina(H, ri - 1), ptc = SS.panelSize(Ht);
        const D = Math.max(ptc.d * (Ht.deep || 1), 76), pn = ptc;
        const fe = feNext, yc = fe - D / 2;
        feNext -= D;
        const hgt = (H.heights && H.heights[ri - 1]) || std[Math.min(ri - 1, 3)];
        // いちばん後ろの高い段（40cm以上）は、平台を1列足して、立つ人のうしろに段を残す（後ろに落ちないように。奥行が足りればだけ）
        const extra = ri === rowsN - 1 && hgt >= 40 && fe - D - pn.d >= AISLE + 5 ? pn.d : 0;
        tiers.push({ type: 'hina', x: c.x, y: fe - (D + extra) / 2, w: W, h: D + extra, hgt, panel: Ht.panel || '36', orient: Ht.orient || 'h', step: ri, rot: 0 });
        yr = yc;
      }
      const off = ri % 2 ? sp / 2 : 0;
      r.forEach((v, i) => items.push({ type: 'player', label: v, x: c.x + (i - (r.length - 1) / 2) * sp + off, y: yr, rot: 0 }));
    });
    // 指揮者の方を向く（まっすぐな列でも、端の人は少し内向きに）
    items.forEach(it => { const a = G().faceAngle(it, c); it.rot = Math.max(-25, Math.min(25, a)); });
    if (n.Pf) {
      // ピアノは下手の前。ピアニストは鍵盤の前（ピアノの下手側）に座り、上手（指揮者・合唱）の方を向く
      const [xl] = xRangeD(stage, c.y);
      const px = Math.max(xl + 250, c.x - (maxLen * sp) / 2 - 150);
      items.push(...pianoAt(px, c.y - 40));
    }
    items.push({ type: 'podium', x: c.x, y: c.y, rot: 0 });
    const over = tiers.some(t => t.y - t.h / 2 < AISLE - 1);
    return { items: tiers.concat(items), c, overlap: over };
  }

  // ---------------------------------------------------------------- オーケストラ・弦楽
  // 1列 m 人を、2人ずつの組（譜面台1本）に。組の2人は少し近く、組と組のあいだは少し広く（平均は sp のまま）
  // 戻り値 [[列の真ん中からの距離, 組の番号(1〜)], …]
  function deskRow(m, sp, pair) {
    const g1 = Math.min(sp, pair || 64), g2 = 2 * sp - g1, out = [];
    let x = 0;
    for (let i = 0; i < m; i++) { if (i) x += i % 2 ? g1 : g2; out.push([x, Math.floor(i / 2) + 1]); }
    return out.map(([v, d]) => [v - x / 2, d]);
  }

  // 弦の後ろの奏者を平台に乗せる（mode：'cb' コントラバスだけ／'back' コントラバスと、各パートのいちばん後ろの列）。
  // プルト（2人で1本の譜面台）ごとに1枚、指揮者の方へ向けて置く（扇の外側では斜めになる）。高さは7寸（約21cm）。
  // コントラバス：2人なら 6×6尺（正方形）、1人なら 3×6尺。後ろの列の Vn・Va・Vc：4×6尺。いす・楽器・譜面台が乗るように、少し前へ出す
  function stringRisers(items, c, mode) {
    const out = [];
    const desks = new Map();
    items.filter(it => it.type === 'player' && it.desk).forEach(it => { if (!desks.has(it.desk)) desks.set(it.desk, []); desks.get(it.desk).push(it); });
    const dist = it => Math.hypot(it.x - c.x, it.y - c.y);
    // 各パートのいちばん後ろの列（指揮者からいちばん遠い半径の人たち）
    const backRing = {};
    ['Vn1', 'Vn2', 'Va', 'Vc'].forEach(k => {
      const ps = items.filter(it => it.type === 'player' && it.label === k);
      if (ps.length < 4) return; // 1列しかないパートは乗せない
      const far = Math.max(...ps.map(dist));
      backRing[k] = far;
    });
    desks.forEach((ps, key) => {
      const k = ps[0].label;
      const cb = k === 'Cb';
      if (!cb && !(mode === 'back' && backRing[k] != null && ps.every(p => dist(p) > backRing[k] - 30))) return;
      const mx = ps.reduce((a, p) => a + p.x, 0) / ps.length, my = ps.reduce((a, p) => a + p.y, 0) / ps.length;
      const rot = G().faceAngle({ x: mx, y: my }, c), a = (rot * Math.PI) / 180;
      const type = cb ? (ps.length > 1 ? 'riser66' : 'riser') : 'riser46';
      const C = SS.CATALOG[type];
      // 3×6尺は、長い方を前後に（1人と楽器・譜面台が乗る）
      const long = type === 'riser';
      const w = long ? C.h : C.w, h = long ? C.w : C.h;
      const fwd = cb ? h / 2 - 32 : h / 2 - 30; // いすの後ろのはし（約-25cm）が乗るところまで前へ
      out.push({ type, x: mx - Math.sin(a) * fwd, y: my + Math.cos(a) * fwd, rot, w, h, hgt: 21.2, strRiser: true });
    });
    return out;
  }
  function orch(st, stage, tune) {
    const n = st.counts;
    const c = { x: stage.w / 2, y: podiumY(stage) };
    const anti = st.antiphonal;
    let order = anti ? ['Vn1', 'Vc', 'Va', 'Vn2'] : ['Vn1', 'Vn2', 'Va', 'Vc'];
    if (st._mirror) order = order.slice().reverse(); // 打楽器を上手にするとき（あとで左右反転する）
    const gapDeg = 6; // パートの境目のすき間（Vn1・Vn2・Va・Vc のかたまりが見て分かるように）
    // 扇を左右に広げるとき（tune.span が1より大きい）は、180°より少し広く使う
    const fan = 180 * Math.max(1, tune.span);
    const avail = fan - gapDeg * (order.length - 1);
    const sumN = order.reduce((a, kk) => a + (n[kk] || 0), 0) || 1;
    let t = -fan / 2;
    const items = [];
    let maxR = 200;
    const secRange = {}, secR = {};
    const rad = d => (d * Math.PI) / 180;
    const spS = tune.spacing, gapR = Math.max(100, tune.gap * 0.9);
    // 広い舞台では、扇を横長（だ円）にして左右の空いた所も使う（ex：横に何倍のばすか）。弧に沿った長さで間隔をそろえる
    const ex = tune.ex || 1;
    const pol = (R, a) => ({ x: c.x + R * Math.sin(a) * ex, y: c.y - R * Math.cos(a) });
    const speed = a => Math.sqrt(ex * ex * Math.cos(a) ** 2 + Math.sin(a) ** 2);
    // 角度 a から弧に沿って dist だけ進んだ所の角度
    const stepAng = (a, dist, R) => {
      if (ex === 1) return a + dist / R;
      const d = Math.sign(dist), h = 0.002;
      let left = Math.abs(dist);
      while (left > 0) { const ds = R * speed(a + d * h / 2) * h; if (ds >= left) return a + d * h * (left / ds); left -= ds; a += d * h; }
      return a;
    };
    const arcLen = (a0, a1, R) => { if (ex === 1) return (a1 - a0) * R; let L = 0; const k = 24, h = (a1 - a0) / k; for (let i = 0; i < k; i++) L += R * speed(a0 + (i + 0.5) * h) * h; return L; };
    // 列の数を決めるときの、扇全体での平均ののび
    const fAvg = arcLen(-rad(84), rad(84), 1) / rad(168);
    // パートごとの扇形（角度の範囲）は、人数に比例して最初に決めて、どの列（リング）でも同じにする。
    // 前のリングから順に、各パートの扇の中に「真ん中から」座る（2人で1本の譜面台なので、なるべく偶数）。
    // こうすると、パートの境目が指揮者から放射状にまっすぐ通り、Vn1・Vn2・Va・Vc のかたまりがくずれない
    const secs = order.filter(k => (n[k] || 0) > 0).map(k => ({ k, left: n[k], desk: 0, a0: Infinity, a1: -Infinity }));
    const sumS = secs.reduce((a2, q) => a2 + n[q.k], 0) || 1;
    const GAPA = rad(gapDeg);
    // 扇に入る人数（となりのパートの端の人とは、1人分の間隔をあける）。4人以上の列は偶数に（2人で1本）
    const seatsIn = (w, R, left, L) => { let m = Math.min(left, Math.max(1, Math.floor(((L == null ? w * R * fAvg : L) + GAPA * R) / spS))); if (m > 3 && m % 2 && m < left) m--; return m; };
    const fits = (w, K, cnt) => { let left = cnt; for (let r = 0; r < K && left > 0; r++) left -= seatsIn(w, tune.r0 + r * gapR, left); return left <= 0; };
    // いちばん少ない列の数で全員が入るように、パートごとに要る角度を求め、余った角度は人数の割合で分ける
    const FAN = rad(fan) - GAPA * (secs.length - 1);
    let need = null;
    for (let K = 1; K <= 14 && !need; K++) {
      const ws = secs.map(q => { let lo = 0, hi = FAN; if (!fits(hi, K, n[q.k])) return Infinity; for (let it = 0; it < 30; it++) { const md = (lo + hi) / 2; if (fits(md, K, n[q.k])) hi = md; else lo = md; } return hi; });
      if (ws.reduce((a2, v) => a2 + v, 0) <= FAN) need = ws;
    }
    if (!need) need = secs.map(q => (FAN * n[q.k]) / sumS);
    const spare = Math.max(0, FAN - need.reduce((a2, v) => a2 + v, 0));
    let w0 = -rad(fan) / 2;
    secs.forEach((q, i) => { const w = need[i] + (spare * n[q.k]) / sumS; q.w0 = w0; q.w1 = w0 + w; w0 += w + GAPA; });
    for (let ring = 0; ring < 14 && secs.some(q => q.left > 0); ring++) {
      const R = tune.r0 + ring * gapR;
      secs.forEach(q => {
        if (q.left <= 0) return;
        const m = seatsIn(q.w1 - q.w0, R, q.left, ex === 1 ? null : arcLen(Math.max(q.w0, -rad(84)), Math.min(q.w1, rad(84)), R));
        const mid = (q.w0 + q.w1) / 2;
        // いちばん外のパート（下手の Vn1・上手の Vc など）は、客席側のはしから順に座る（1プルトが指揮者のすぐ横。どのリングも同じはしからそろう）。
        // 内側のパートは扇の真ん中から
        const qi = secs.indexOf(q), from = qi === 0 && secs.length > 1 ? -1 : qi === secs.length - 1 && secs.length > 1 ? 1 : 0;
        // プルト（2人で1本の譜面台）ごとに、弧に沿って同じ間隔で置く。2人は同じ向き（プルトの真ん中から指揮者の方）
        const desks = Math.ceil(m / 2), deskW = 2 * spS, pair = Math.min(70, spS * 0.88);
        // はしは 84° まで（扇を 180° より広げたときも、舞台の前の縁に近づきすぎない）
        const e0 = Math.max(q.w0, -rad(84)), e1 = Math.min(q.w1, rad(84));
        const dir = from > 0 ? -1 : 1;
        // 使う弧の長さ：人数×間隔（最後が1人のプルトは1人分だけ）
        const used = m * spS;
        const start = from < 0 ? stepAng(e0, deskW / 2, R) : from > 0 ? stepAng(e1, -deskW / 2, R) : stepAng(mid, -(used / 2 - deskW / 2), R);
        // 表（プルトの客席側の席）が先
        const outer = from !== 0 ? dir : mid < 0 ? 1 : -1;
        for (let k = 0; k < desks; k++) {
          const two = m - k * 2 >= 2;
          // 1人だけのプルトは、前のプルトに詰めて（となりのパートにはみ出さない）
          const ac = stepAng(start, dir * (k * deskW - (two ? 0 : (deskW - spS) / 2)), R);
          const pc = pol(R, ac), rot = G().faceAngle(pc, c);
          const offs = two ? [-outer * pair / 2, outer * pair / 2] : [0];
          offs.forEach(o => {
            const a = stepAng(ac, o, R);
            const p = pol(R, a);
            items.push({ type: 'player', label: q.k, x: p.x, y: p.y, rot, desk: `${q.k}-${q.desk + k + 1}` });
            q.a0 = Math.min(q.a0, (a * 180) / Math.PI); q.a1 = Math.max(q.a1, (a * 180) / Math.PI);
          });
        }
        q.desk += Math.ceil(m / 2);
        q.left -= m;
        secR[q.k] = R;
        maxR = Math.max(maxR, R);
      });
    }
    secs.forEach(q => { secRange[q.k] = [q.a0, q.a1]; });
    void t; void avail; void sumN;
    if (n.Cb) {
      // コントラバスはチェロの後ろ（上手寄り）に、90cm 間隔で
      // 打楽器を上手にするとき（左右を入れかえて並べる）は、角度も入れかえて、ふだんと同じ計算にする
      const flip = st._mirror ? -1 : 1;
      const vr = secRange.Vc ? (flip < 0 ? [-secRange.Vc[1], -secRange.Vc[0]] : secRange.Vc) : [60, 88];
      const midD = Math.min((vr[0] + vr[1]) / 2 - 4, 66);
      // その方向（チェロの角度の範囲の少し外まで）で、いちばん後ろにいる弦の人より後ろに
      const inDir = it => { const a = (flip * Math.atan2((it.x - c.x) / ex, c.y - it.y) * 180) / Math.PI; return a >= vr[0] - 12 && a <= vr[1] + 12; };
      const behind = Math.max(secR.Vc || 0, ...items.filter(inDir).map(it => Math.hypot((it.x - c.x) / ex, it.y - c.y)));
      // コントラバスの譜面台は約78cm前にあるので、前の列（チェロ）から25cm多めに離す
      let left = n.Cb, R = (behind || maxR) + gapR + 25, cbDesk = 0;
      while (left > 0) {
        // なるべく1列に（列が増えると、管楽器のひな壇が奥へ下がる）。チェロの後ろから、扇の端までの範囲で並べる
        const maxW = Math.max(vr[1] - vr[0] + 10, 70);
        const cap = Math.max(1, Math.floor((rad(maxW) * R) / 95) + 1);
        const m = Math.min(left, cap);
        const half = ((m - 1) * 95) / 2 / R, edge = rad(Math.min(fan / 2 + 4, 88)); // 88°まで（舞台の前の縁から1m以上はなす）
        // チェロが下手側（対向配置）のときは、下手の外側へ寄せる（真ん中の奥に来ると、ひな壇が奥へ下がる）
        const mid = midD >= 0 ? Math.min(rad(midD), edge - half) : -edge + half;
        deskRow(m, 95, 84).forEach(([off, dn]) => {
          const p = pol(R, flip * stepAng(mid, off, R));
          items.push({ type: 'player', label: 'Cb', x: p.x, y: p.y, rot: G().faceAngle(p, c), desk: `Cb-${cbDesk + dn}` });
        });
        cbDesk += Math.ceil(m / 2);
        maxR = Math.max(maxR, R);
        left -= m; R += gapR;
      }
    }
    // 管楽器（ひな壇の上にまっすぐ）
    const H = st.hina || { steps: 0 };
    const pn = SS.panelSize(H);
    const tierD = Math.max(121, pn.d * (H.deep || 1));
    const std = [21.2, 42.4, 63.6, 84.8];
    const sp = tune.spacing + 4;
    const rowsW = [
      [...rep('Picc', n.Picc), ...rep('Fl', n.Fl), ...rep('Ob', n.Ob), ...rep('E.H.', n['E.H.'])],
      [...rep('Cl', n.Cl), ...rep('B.Cl', n['B.Cl']), ...rep('Fg', n.Fg), ...rep('C.Fg', n['C.Fg'])],
    ].filter(r => r.length).map(r => (st._mirror ? r.slice().reverse() : r));
    const tierHD = i => { const Ht = SS.tierHina(H, i); return { d: Math.max(121, SS.panelSize(Ht).d * (Ht.deep || 1)), panel: Ht.panel, orient: Ht.orient }; };
    const specs = rowsW.map((row, i) => ({
      depth: tierHD(i).d, panel: tierHD(i).panel, orient: tierHD(i).orient, want: row.length * sp + 60,
      hgt: H.steps > i ? ((H.heights && H.heights[i]) || std[i]) : 0,
      place: (cx, yFront, d, W) => lineRow(row, yFront - Math.max(rowFront(row), d / 2 - 8), cx, sp, W - 70),
    }));
    const hrN = n.Hr || 0;
    const brass = [...rep('Tp', n.Tp), ...rep('Tb', n.Tb), ...rep('Tuba', n.Tuba)];
    // ティンパニ・打楽器
    const P = n.Perc || 0;
    let perc = [];
    if (n.Timp || P) {
      const kl = st.percInst ? kitList(st) : { timp: n.Timp ? 1 : 0, stations: [] };
      perc = percItems(kl.timp ? 4 : 0, kl.stations, [...rep('Timp', n.Timp ? 1 : 0), ...rep('Perc', P)]);
    }
    // 「ティンパニは最上段の中央」：いちばん高い段（金管の段）の真ん中、Hr と Tp のあいだの奥に置く。ほかの打楽器は下手
    const timpOnTop = st.percPlace === 'timpTop' && n.Timp && (hrN || brass.length) && H.steps > specs.length;
    let timpSet = [];
    if (timpOnTop) {
      timpSet = perc.filter(it => TIMP.includes(it.type) || (it.type === 'player' && /^tim/i.test(it.label || '')));
      perc = perc.filter(it => !timpSet.includes(it));
    }
    // 小さい打楽器（大太鼓・小太鼓・シンバル・小物台・タムタム・グロッケン）は、ティンパニのとなり（最上段）にまとめる。
    // 弦のすぐ横の床には置かない。大きい鍵盤（マリンバなど）だけ、段の下手の横へ
    let topPerc = [];
    if (timpOnTop) {
      const SMALL = new Set(['bd', 'sd', 'cym', 'table', 'tam', 'glock']);
      const small = perc.filter(it => SMALL.has(it.type));
      const pls = perc.filter(it => it.type === 'player').slice(0, small.length);
      topPerc = small.concat(pls);
      perc = perc.filter(it => !topPerc.includes(it));
    }
    const TW = timpOnTop ? 330 + topPerc.filter(it => it.type !== 'player').reduce((a2, it) => a2 + (it.w || SS.CATALOG[it.type].w) + 48, 0) : 0;
    if (hrN || brass.length) {
      const i = specs.length;
      const box = st.hornBox && hrN >= 3;
      const hrSlots = box ? Math.ceil(hrN / 2) : hrN;
      const wh = hrSlots * sp, wb = brass.length * sp, mid = timpOnTop ? TW : 90;
      specs.push({
        // ティンパニの段は 3×6尺を横2列（奥行182cm）：ティンパニ4台と奏者が入る
        depth: timpOnTop ? Math.max(tierHD(i).d, 182) : box ? Math.max(tierHD(i).d, ROW_FRONT + 80 + 45) : tierHD(i).d,
        panel: timpOnTop && tierHD(i).d < 182 ? '36' : tierHD(i).panel, orient: timpOnTop && tierHD(i).d < 182 ? 'h' : tierHD(i).orient,
        want: wh + mid + wb + 60,
        hgt: H.steps > i ? ((H.heights && H.heights[i]) || std[Math.min(i, 3)]) : 0,
        place: (cx, yFront, d, W) => {
          const out = [];
          const yRow = box ? yFront - ROW_FRONT : yFront - Math.max(ROW_FRONT, d / 2 - 8);
          // 段の幅に入りきらないときは、奏者の間隔を詰める（段からはみ出さないように）
          const room = (W || 1e9) - 60;
          // それでも入らないときは、ホルンを前後2列（ボックス）にする（段の奥行が足りるときだけ）
          const box2 = box || (hrN >= 3 && hrN * sp + mid + wb > room && d >= ROW_FRONT + 80 + 26);
          const hrS = box2 ? Math.ceil(hrN / 2) : hrN, slots = hrS + brass.length;
          const sp2 = slots && (hrS + brass.length) * sp + mid > room ? Math.max(62, (room - mid) / slots) : sp;
          const wh2 = hrS * sp2, wb2 = brass.length * sp2;
          const x0 = cx - (wh2 + mid + wb2) / 2;
          for (let k = 0; k < hrS; k++) {
            out.push({ type: 'player', label: 'Hr', x: x0 + sp2 / 2 + k * sp2, y: box2 && !box ? yFront - ROW_FRONT : yRow, rot: 0 });
            // 後ろの列は半人分ずらす（後ろの人の譜面台が、前の人の椅子のあいだにくるように）
            if (box2 && k < Math.floor(hrN / 2)) out.push({ type: 'player', label: 'Hr', x: x0 + sp2 / 2 + k * sp2 + (box ? 0 : sp2 / 2), y: (box2 && !box ? yFront - ROW_FRONT : yRow) - 80, rot: 0 });
          }
          brass.forEach((l, k) => out.push({ type: 'player', label: l, x: x0 + wh2 + mid + sp2 / 2 + k * sp2, y: yRow, rot: 0 }));
          if (timpOnTop) {
            const zc = x0 + wh2 + TW / 2;
            // ティンパニ（座って演奏）は段の奥。となりの小さい打楽器（立って演奏）は、うしろに 45cm のゆとりを残して少し前に
            const tw = 330;
            A.arrangePerc(timpSet, stage, { yTop: yFront - d + 12, x0: zc + TW / 2 - tw, x1: zc + TW / 2 });
            if (topPerc.length) A.arrangePerc(topPerc, stage, { yTop: yFront - d + 12 + 45, x0: zc - TW / 2, x1: zc + TW / 2 - tw });
            out.push(...timpSet, ...topPerc);
          }
          // 打楽器を上手にするとき（あとで全体を左右反転する）は、段の上も左右を入れかえておく
          if (st._mirror) out.forEach(o => { o.x = 2 * cx - o.x; if (o.type !== 'player') o.rot = -(o.rot || 0); });
          return out;
        },
      });
    }
    // ひな壇の前のふちは、弦のいちばん奥の人（いすの後ろ 約25cm）から clear だけ離す
    // （上手の横にいるコントラバスは、奥までは来ないので数えない）
    const yStr = items.length ? Math.min(...items.map(it => it.y)) - 25 : c.y - maxR;
    // 打楽器を横に置くときの目安の半径（だ円のときは、いちばん遠い弦の人まで）
    const Rfar = Math.max(maxR, ...items.map(it => Math.hypot(it.x - c.x, it.y - c.y)));
    const tp = tiersAndPerc(stage, yStr - tune.clear, specs, H, perc, timpOnTop ? 'left' : st.percPlace || 'back', { c, R: ex === 1 ? maxR : Rfar, side: !n.Hp && !n.Pf, mode: 'orch', pts: items.slice(), timpTier: !!(timpOnTop && timpSet.length) });
    items.push(...tp.items);
    rep('Hp', n.Hp).forEach((l, i) => {
      // 奏者は指揮者の方を向き、ハープはその前（響板の上が奏者側）
      const p = pol(maxR + 40, -1.25 + i * 0.22);
      const r = G().faceAngle(p, c), a = r * Math.PI / 180;
      items.push({ type: 'player', label: 'Hp', x: p.x, y: p.y, rot: r }, { type: 'harp', x: p.x - Math.sin(a) * 70, y: p.y + Math.cos(a) * 70, rot: r + 180 });
    });
    rep('Pf', n.Pf).forEach(() => { const p = pol(maxR + 120, -0.85); items.push(...pianoAt(p.x, p.y)); });
    if (st.strRiser) items.push(...stringRisers(items, c, st.strRiser));
    const all = tp.tiers.concat(items);
    return { items: all, c, overlap: overlapCheck(tp, all) };
  }

  // 今の配置図の打楽器を、指定の場所に並べ直す（「打楽器を整列」ボタン）
  // opt.side：吹奏楽の「下手」（扇形の外側に、前から指揮者の方を向けて）
  A.arrangePercIn = function (items, stage, place, opt) {
    if (place === 'right') {
      // 上手：左右を入れかえて「下手」に並べ、元に戻す
      items.forEach(it => mirrorItem(it, stage.w));
      try { return A.arrangePercIn(items, mirrorStage(stage), 'left', opt); } finally { items.forEach(it => mirrorItem(it, stage.w)); }
    }
    AISLE = backLimit(stage);
    const list = items.filter(it => PERC_TYPES.has(it.type) || (it.type === 'player' && SS.partGroup(it.label).id === 'perc'));
    if (!list.length) return false;
    const parts = splitPerc(list, place);
    // 吹奏楽の「下手」：床の扇形のすぐ外側に、前から指揮者の方を向けて並べる（入らなければ、これまでどおり奥の角に）
    const pod = items.find(it => it.type === 'podium');
    if (parts.left.length && pod && opt && opt.side) {
      const c = { x: pod.x, y: pod.y };
      const tiers = items.filter(SS.isPlatform);
      const onTier = p => tiers.some(h => (SS.hinaContains ? SS.hinaContains(h, p.x, p.y, 0) : Math.abs(p.x - h.x) < (h.w || 0) / 2 && Math.abs(p.y - h.y) < (h.h || 0) / 2));
      const pset = new Set(parts.left);
      const floorPl = items.filter(it => it.type === 'player' && !pset.has(it) && SS.partGroup(it.label).id !== 'perc' && !onTier(it) && it.x < c.x);
      const Rf = floorPl.reduce((m, it) => Math.max(m, Math.hypot(it.x - c.x, it.y - c.y)), 200);
      const others = items.filter(it => !pset.has(it) && !tiers.includes(it) && it.type !== 'podium');
      const trial = cloneList(parts.left);
      const t1 = items.filter(it => it.type === 'hina').sort((a, b) => (a.hgt || 0) - (b.hgt || 0) || b.y - a.y)[0];
      const timpAt = t1 ? { x: t1.x - (t1.w || 0) / 2 - 190, y: t1.y } : null;
      const ok = A.arrangePercSide(trial, stage, c, Rf + 75, (p, r) => p.y - r > AISLE &&
        !tiers.some(h => Math.abs(p.x - h.x) < (h.w || 0) / 2 + r && Math.abs(p.y - h.y) < (h.h || 0) / 2 + r), avoidOf(others), { timpAt });
      if (ok) { trial.forEach((t, i) => Object.assign(parts.left[i], { x: t.x, y: t.y, rot: t.rot })); parts.left = []; }
    }
    if (parts.left.length) {
      const [xl] = xRangeD(stage, 30);
      const bw = Math.max(330, Math.min(400, stage.w * 0.2));
      A.arrangePerc(parts.left, stage, { yTop: AISLE, x0: xl + 15, x1: xl + 15 + bw });
    }
    if (parts.top.length) {
      // いちばん高い（同じ高さなら奥の）ひな壇の上へ
      const hs = items.filter(it => it.type === 'hina').sort((a, b) => (b.hgt || 0) - (a.hgt || 0) || a.y - b.y);
      const t0 = hs[0];
      if (t0) A.arrangePerc(parts.top, stage, { yTop: t0.y - t0.h / 2 + 12, x0: t0.x - t0.w / 2 + 15, x1: t0.x + t0.w / 2 - 15 });
      else A.arrangePerc(parts.top, stage, { yTop: AISLE });
    }
    if (parts.back.length) A.arrangePerc(parts.back, stage, { yTop: AISLE });
    A.groupStations(list);
    return true;
  };

  // 何回か詰めながら、ステージに収まる並べ方を探す
  const TUNES = [
    { spacing: 82, gap: 125, r0: 205, span: 0.92, clear: 70 },
    { spacing: 80, gap: 115, r0: 195, span: 0.95, clear: 60 },
    // 扇形を左右に広げて（180°より少し広く）、舞台の左右の空いた所も使う
    { spacing: 80, gap: 112, r0: 190, span: 1.08, clear: 55 },
    { spacing: 78, gap: 108, r0: 185, span: 1.14, clear: 50 },
    { spacing: 77, gap: 108, r0: 185, span: 0.97, clear: 50 },
    { spacing: 74, gap: 102, r0: 175, span: 0.98, clear: 45 },
    // オーケストラ：弦の扇を横長（だ円）にして、広い舞台の左右も使う
    { spacing: 80, gap: 112, r0: 190, span: 1, clear: 50, ex: 1.3 },
    { spacing: 78, gap: 108, r0: 185, span: 1, clear: 50, ex: 1.5 },
    // ここから先は、ひな壇の奥行を 4×6尺1枚（121cm）まで詰める
    { spacing: 82, gap: 118, r0: 195, span: 1.1, clear: 50, slim: true },
    { spacing: 80, gap: 112, r0: 190, span: 1.14, clear: 45, slim: true },
    { spacing: 77, gap: 108, r0: 185, span: 0.97, clear: 45, slim: true },
    { spacing: 72, gap: 98, r0: 168, span: 0.99, clear: 40, slim: true },
    { spacing: 68, gap: 94, r0: 160, span: 0.99, clear: 35, slim: true },
  ];

  // 弧（円形）のひな壇：まっすぐに並べた段を、指揮者を中心にした弧に曲げる。
  // 段の上の人・楽器も、指揮者からの距離と、列の中の間隔（弧の長さ）を保ったまま弧にのせ、指揮者の方を向ける。
  // 舞台からはみ出す段・床の人とぶつかる段は、まっすぐのままにする（戻り値 true）
  function bendTiers(items, c, stage) {
    const tiers = items.filter(it => it.type === 'hina');
    const onTier = new Map();
    items.forEach(it => {
      if (it.type === 'hina') return;
      let best = null;
      tiers.forEach(t => { if (SS.hinaContains(t, it.x, it.y) && (!best || (t.hgt || 0) > (best.hgt || 0))) best = t; });
      if (best) onTier.set(it, best);
    });
    const floor = items.filter(it => it.type !== 'hina' && !onTier.has(it));
    let fallback = false;
    // 弧の中心：ふつうは指揮者。幅の広い段が急な弧（約63°より大きい）にならないよう、必要なら中心を客席側へずらす（どの段も同じ中心）
    const TH = 1.1;
    const yc = Math.max(c.y, ...tiers.filter(t => !Math.abs(t.rot || 0)).map(t => t.y + t.h / 2 + t.w / TH));
    // 前の段から順に。曲げられない段があったら、それより奥の段もまっすぐのまま（曲げた段の両はしが前の段に重ならないように）
    let stop = false;
    tiers.slice().sort((p, q) => (q.y + q.h / 2) - (p.y + p.h / 2)).forEach(t => {
      const Rf = Math.round(yc - (t.y + t.h / 2));
      if (stop) return;
      const no = () => { stop = true; if (!t.perc) fallback = true; };
      if (Rf < 150 || Math.abs(t.rot || 0) > 1) { no(); return; }
      const trial = Object.assign({}, t, { curve: Rf });
      const cx = t.x;
      const outline = SS.hinaOutline(trial).map(([lx, ly]) => ({ x: t.x + lx, y: t.y + ly }));
      if (!outline.every(p => R().insideStage(stage, p, 5)) || floor.some(f => SS.hinaContains(trial, f.x, f.y, 30))) { no(); return; }
      t.curve = Rf;
      onTier.forEach((tt, it) => {
        if (tt !== t) return;
        const r = yc - it.y, a = (it.x - cx) / r;
        it.x = cx + r * Math.sin(a); it.y = yc - r * Math.cos(a);
        // 奏者は指揮者の方を向く。楽器は弧に合わせて回す
        it.rot = it.type === 'player' ? G().faceAngle(it, c) : (it.rot || 0) + (a * 180) / Math.PI;
      });
    });
    return fallback;
  }

  // ホールの円形の迫りを、ぜんぶ段にする（ミューザなど）。
  // 点線の帯（同じ中心のU字の帯と、いちばん外の奥の壁までの所）をすべて上げ、前から順に高くする（高さはホールの設備 rings.hgts で変えられる）。
  // 並べ方：ひな壇なしで指揮者を中心に扇に並べた列を、指揮者を迫りの中心に立たせて並べ直す。
  // 迫りの内側（床）に入る列はそのまま、それより奥の列は、前から順に1つの帯に1列ずつ（帯の奥のふちから40cm）。
  // 角度（指揮者から見た向き）はそのままなので、奥の列ほど横に広がり、重ならない。打楽器などのまとまりは形のまま動かす
  const RING_HGT = [21.2, 42.4, 63.6, 84.8, 106];
  A.RING_HGT = RING_HGT;
  const RING_PHI = Math.PI / 3; // 「まん中だけ」「両はしだけ」の分かれ目（真ん中から左右60°）
  // せりの上げ方の型（帯ごとの高さ・上げる所）
  A.RING_PRESETS = [
    { id: 'steps', name: '階段（ぜんぶ）', hgts: [21.2, 42.4, 63.6, 84.8, 106], parts: [] },
    { id: 'gentle', name: 'ゆるい階段', hgts: [10, 21.2, 31.8, 42.4, 53], parts: [] },
    { id: 'back', name: '奥だけ上げる', hgts: [0, 0, 21.2, 42.4, 63.6], parts: [] },
    { id: 'center', name: 'まん中だけ', hgts: [21.2, 42.4, 63.6, 84.8, 106], parts: ['center', 'center', 'center', 'center', 'center'] },
    { id: 'sides', name: '両はしだけ', hgts: [21.2, 42.4, 63.6, 84.8, 106], parts: ['sides', 'sides', 'sides', 'sides', 'all'] },
    { id: 'flat', name: '平ら（上げない）', hgts: [0, 0, 0, 0, 0], parts: [] },
  ];
  // 円形の迫りの段（帯ごとに、高さ rings.hgts[j]・上げる所 rings.parts[j]：all ぜんぶ／center まん中だけ／sides 両はしだけ）
  A.ringHgt = function (stage, j) {
    const rgs = (stage.fixtures && stage.fixtures.rings) || {}, hgts = rgs.hgts || [];
    return hgts[j] != null ? +hgts[j] : RING_HGT[Math.min(j, RING_HGT.length - 1)];
  };
  // merges：[[j0, j1], …] まとめて1つの段にする帯（打楽器などがまたがるとき）。いちばん前の帯の高さにそろえる（どれも「ぜんぶ」のときだけ）
  A.ringTiers = function (stage, merges) {
    const rg = SS.ringGeom(stage);
    if (!rg) return [];
    const nB = rg.arcs.length, aisle = A.aisleOf ? A.aisleOf(stage) : 60;
    const rgs = (stage.fixtures && stage.fixtures.rings) || {}, parts = rgs.parts || [];
    const tiers = [];
    // 高さを決めていないとき（型のまま）は、まとめた帯を1段と数えて、前から順に高くする（段の差が大きくならないように）
    const custom = Array.isArray(rgs.hgts) && rgs.hgts.length > 0;
    let level = 0;
    const hgtAt = j => (custom ? A.ringHgt(stage, j) : RING_HGT[Math.min(level, RING_HGT.length - 1)]);
    const mergeOf = j => (merges || []).find(m => j >= m[0] && j <= m[1] && Array.from({ length: m[1] - m[0] + 1 }, (_, k) => (parts[m[0] + k] || 'all') === (parts[m[0]] || 'all') && A.ringHgt(stage, m[0] + k) > 0).every(Boolean)) || null;
    // 中央（いちばん内側の弧の内側）：高さ rings.center（はじめは上げない）
    if (+rgs.center > 0) {
      const A0 = rg.arcs[0], tE = Math.PI / 2 + Math.max(0, A0.end - A0.cy) / A0.r, poly = [];
      for (let i = 0; i <= 48; i++) { const t = -tE + (2 * tE * i) / 48, q = Math.abs(t), sg = Math.sign(t || 1); poly.push(q <= Math.PI / 2 ? [rg.cx + A0.r * Math.sin(t), A0.cy - A0.r * Math.cos(t)] : [rg.cx + sg * A0.r, A0.cy + (q - Math.PI / 2) * A0.r]); }
      const pr = poly.map(p => [Math.round(p[0]), Math.round(p[1])]), xs = pr.map(q => q[0]), ys = pr.map(q => q[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      tiers.push({ type: 'hina', step: 0, hgt: +rgs.center, rot: 0, auto: true, x: Math.round((x0 + x1) / 2), y: Math.round((y0 + y1) / 2), w: x1 - x0, h: y1 - y0,
        lift: { poly: pr, cx: rg.cx, cyIn: A0.cy, rIn: 0, cyOut: A0.cy, rOut: A0.r, fIn: A0.end, fOut: A0.end, j0: -1, j1: -1, center: true } });
    }
    for (let j = 0; j < nB; j++) {
      const m = mergeOf(j);
      if (m && j > m[0]) continue; // まとめた帯の2つ目以降
      const part = parts[j] || 'all';
      if (!(A.ringHgt(stage, j) > 0) || part === 'none') continue;
      const hgt = hgtAt(j);
      level++;
      if (m) {
        const B1 = rg.arcs[m[1] + 1] || null, A0 = rg.arcs[m[0]], Al = rg.arcs[m[1]];
        const polys = !B1 ? [SS.ringBandPoly(stage, rg, m[0], m[1], part === 'center' ? RING_PHI : null)]
          : part === 'center' ? [SS.ringBandRange(rg, m[0], -RING_PHI, RING_PHI, m[1])]
          : part === 'sides' ? [SS.ringBandRange(rg, m[0], -9, -RING_PHI, m[1]), SS.ringBandRange(rg, m[0], RING_PHI, 9, m[1])]
          : [SS.ringBandPoly(stage, rg, m[0], m[1], null)];
        polys.forEach(poly => {
          const xs = poly.map(q => q[0]), ys = poly.map(q => q[1]);
          const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
          const L = { poly, cx: rg.cx, cyIn: A0.cy, rIn: A0.r, cyOut: B1 ? B1.cy : Al.cy, rOut: B1 ? B1.r : Al.cy - aisle, fIn: A0.end, fOut: B1 ? B1.end : Al.end, j0: m[0], j1: m[1], merged: true };
          if (part === 'center') L.phi = RING_PHI;
          if (part !== 'all') L.part = part;
          tiers.push({ type: 'hina', step: j + 1, hgt, rot: 0, auto: true, x: Math.round((x0 + x1) / 2), y: Math.round((y0 + y1) / 2), w: Math.round(x1 - x0), h: Math.round(y1 - y0), lift: L });
        });
        continue;
      }
      const A0 = rg.arcs[j], B0 = rg.arcs[j + 1] || null;
      // いちばん外（奥の壁まで）は「ぜんぶ」か「まん中だけ」
      const polys = !B0 ? [SS.ringBandPoly(stage, rg, j, j, part === 'center' ? RING_PHI : null)]
        : part === 'center' ? [SS.ringBandRange(rg, j, -RING_PHI, RING_PHI)]
        : part === 'sides' ? [SS.ringBandRange(rg, j, -9, -RING_PHI), SS.ringBandRange(rg, j, RING_PHI, 9)]
        : [SS.ringBandPoly(stage, rg, j, j, null)];
      polys.forEach(poly => {
        const xs = poly.map(q => q[0]), ys = poly.map(q => q[1]);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        const L = { poly, cx: rg.cx, cyIn: A0.cy, rIn: A0.r, cyOut: B0 ? B0.cy : A0.cy, rOut: B0 ? B0.r : A0.cy - aisle, fIn: A0.end, fOut: B0 ? B0.end : A0.end, j0: j, j1: j };
        if (part === 'center') L.phi = RING_PHI;
        if (part !== 'all') L.part = part;
        tiers.push({ type: 'hina', step: j + 1, hgt, rot: 0, auto: true, x: Math.round((x0 + x1) / 2), y: Math.round((y0 + y1) / 2), w: Math.round(x1 - x0), h: Math.round(y1 - y0), lift: L });
      });
    }
    return tiers;
  };
  // 四角い迫り（ホールの設備の「迫り」に高さを入れたもの）を段にする。どのホールでも
  A.rectLiftTiers = function (stage) {
    const g = SS.fixtureGeom ? SS.fixtureGeom(stage) : null;
    if (!g) return [];
    return g.lifts.filter(l => l.hgt > 0).map(l => {
      const poly = [[l.x0, l.y0], [l.x1, l.y0], [l.x1, l.y1], [l.x0, l.y1]].map(p => [Math.round(p[0]), Math.round(p[1])]);
      return { type: 'hina', hgt: l.hgt, rot: 0, auto: true, x: Math.round((l.x0 + l.x1) / 2), y: Math.round((l.y0 + l.y1) / 2), w: Math.round(l.x1 - l.x0), h: Math.round(l.y1 - l.y0), lift: { poly, rect: true, idx: l.idx, name: l.name || '' } };
    });
  };
  // line＝true：合唱・ビッグバンドのように横一直線の列（ひな壇ありで並べた列を、段ごと・床は前後の位置で列にし、
  //   横の間隔をそのまま帯の弧に沿った長さにする）。false：扇に並べた列（指揮者からの距離で列にし、向きはそのまま）
  function ringStage(r, stage, line) {
    const rg = SS.ringGeom(stage);
    if (!rg) return false;
    const oldTiers = r.items.filter(it => it.type === 'hina');
    const items = r.items.filter(it => it.type !== 'hina'), c0 = r.c, nB = rg.arcs.length;
    const C = { x: rg.cx, y: Math.round(rg.arcs.reduce((a, q) => a + q.cy, 0) / nB) };
    const aisle = A.aisleOf ? A.aisleOf(stage) : 60;
    const polar = it => ({ rho: Math.hypot(it.x - c0.x, it.y - c0.y), th: Math.atan2(it.x - c0.x, c0.y - it.y) });
    // 動かす単位：奏者1人ずつ・打楽器などのまとまり（grp）ごと・そのほかの物1つずつ。横の幅（cm）も
    const units = [], inGrp = new Map();
    items.forEach(it => { if (it.grp != null) { if (!inGrp.has(it.grp)) inGrp.set(it.grp, []); inGrp.get(it.grp).push(it); } });
    inGrp.forEach(list => {
      const rep = list.find(it => it.type === 'player') || list[0];
      const ext = Math.max(...list.map(it => Math.hypot(it.x - rep.x, it.y - rep.y) + Math.max(SS.itemSize(it, {}).w, SS.itemSize(it, {}).h) / 2));
      units.push(Object.assign({ members: list, rep, w: Math.max(80, ext * 2) }, polar(rep)));
    });
    items.forEach(it => { if (it.grp == null) units.push(Object.assign({ members: [it], rep: it, w: it.type === 'player' ? 75 : Math.max(60, SS.itemSize(it, {}).w) }, polar(it))); });
    // 列（指揮者からの距離が45cm以内なら同じ列）
    const rows = [];
    const isKept = u => u.members.length > 1 || u.rep.type !== 'player' || (u.rep.type === 'player' && items.some(o => o.type !== 'player' && o.type !== 'stand' && o.type !== 'podium' && Math.hypot(o.x - u.rep.x, o.y - u.rep.y) < 160)); // 楽器と、ピアノ・打楽器などを弾く人
    if (!line) {
      // 楽器（打楽器など）は列に入れず、まとめて形のまま動かす（ティンパニの組が別の帯にまたがらないように）
      units.forEach(u => { if (isKept(u)) { u.R = u.rho; u.cy = C.y; u.keep = true; } });
      const rowU = units.filter(u => !u.keep).sort((a, b) => a.rho - b.rho);
      rowU.forEach(u => { const l = rows[rows.length - 1]; if (l && u.rho - l.max < 45) { l.max = u.rho; l.us.push(u); } else rows.push({ max: u.rho, us: [u] }); });
    } else {
      // 横一直線の列：段の上の人は段ごと、床の人は前後の位置（45cm以内）で列に。前の列から
      const tierOf = u => oldTiers.filter(t => SS.hinaContains(t, u.rep.x, u.rep.y)).sort((a, b) => (b.hgt || 0) - (a.hgt || 0))[0] || null;
      const floor = [], byTier = new Map();
      // ピアノなど、楽器といっしょのまとまり・楽器だけの物は列に数えず、指揮者からの向き・距離のまま（迫りの中心のまわりに）
      units.forEach(u => {
        u.s = u.rep.x - c0.x;
        if (isKept(u)) { u.R = u.rho; u.cy = C.y; u.keep = true; return; }
        const t = tierOf(u); if (t) { if (!byTier.has(t)) byTier.set(t, []); byTier.get(t).push(u); } else floor.push(u);
      });
      floor.sort((a, b) => b.rep.y - a.rep.y).forEach(u => { const l = rows[rows.length - 1]; if (l && !l.tier && l.y - u.rep.y < 45) { l.y = u.rep.y; l.us.push(u); } else rows.push({ y: u.rep.y, us: [u] }); });
      [...byTier.keys()].sort((a, b) => (b.y + b.h / 2) - (a.y + a.h / 2)).forEach(t => {
        // 段の上に何列もあるときは、前後の位置で分ける
        byTier.get(t).sort((a, b) => b.rep.y - a.rep.y).forEach(u => { const l = rows[rows.length - 1]; if (l && l.tier === t && l.y - u.rep.y < 45) { l.y = u.rep.y; l.us.push(u); } else rows.push({ tier: t, y: u.rep.y, us: [u] }); });
      });
    }
    // 座る線：帯ごとに1本（帯の奥のふちから40cm）。いちばん外（奥の壁まで）は、入るだけ110cmごとに
    const floorMax = rg.arcs[0].r - 35, lines = [];
    const nFloor = 0; // 横一直線の列も、迫りの内側（床）では弧がきつすぎるので、帯にだけ座る
    // （2人で1本の譜面台は前に出るので、帯の前のふちから95cm以上）
    for (let j = 0; j < nB - 1; j++) lines.push(Math.min(rg.arcs[j + 1].r - 30, Math.max(rg.arcs[j + 1].r - 40, rg.arcs[j].r + 95)));
    const last = rg.arcs[nB - 1];
    for (let R = last.r + 95; R <= last.cy - aisle - 30 || R === last.r + 95; R += 110) lines.push(R);
    const lineR = i => (i < lines.length ? lines[i] : lines[lines.length - 1] + 110 * (i - lines.length + 1));
    // 線ごとの中心の奥行（帯の内と外の弧の中心のあいだ。弧ごとに中心が少しちがうので）
    const lineCY = i => { const j = i - nFloor; return j < 0 ? C.y : j < nB - 1 ? (rg.arcs[j].cy + rg.arcs[j + 1].cy) / 2 : rg.arcs[nB - 1].cy; };
    const angOf = (u, R) => (line ? u.s / R : u.th);
    const occ = []; // 線ごとに、もう座った単位（角度・幅）
    const fits = (i, us) => {
      const R = lineR(i);
      // 横一直線の列：弧（と左右の足）に入りきる長さか
      if (line && Math.max(...us.map(u => Math.abs(u.s) + u.w / 2)) > R * Math.PI / 2 + 60) return false;
      return us.every(u => (occ[i] || []).every(o => Math.abs(angOf(u, R) - angOf(o, lineR(i))) * R >= (u.w + o.w) / 2 + 10));
    };
    let cur = 0, over = false, floorDone = false;
    rows.forEach(row => {
      // 迫りの内側（床）に入る列は、そのままの距離で（迫りの中心のまわりに）
      if (!line && !floorDone && row.us.every(u => u.rho <= floorMax)) { row.us.forEach(u => { u.R = u.rho; u.cy = C.y; }); return; }
      floorDone = true;
      // 前の列と同じ帯でも、左右で離れていてぶつからなければ同じ帯に。ぶつかるなら次の帯へ
      let i = cur;
      while (!fits(i, row.us) && i < lines.length + 10) i++;
      if (i >= lines.length) over = true;
      row.us.forEach(u => { u.R = lineR(i); u.cy = lineCY(i); u.th = angOf(u, u.R); (occ[i] = occ[i] || []).push(u); });
      cur = line ? i + 1 : i; // 横一直線の列は、1つの線に1列

    });
    // そのままの距離で置く物（ピアノ・ドラムなど）が帯のふちにかかるときは、ふちの内側（前）へ
    // （内側・外側のうち、ほかの物とぶつからない方へ）
    const posOf = (u, R) => ({ x: C.x + R * Math.sin(u.th), y: u.cy - R * Math.cos(u.th) });
    // 単位の外枠（今の位置から dx・dy 動かしたとき）。奏者は譜面台のぶん前にも広げる
    const boxOf = (u, dx, dy) => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      u.members.forEach(it => { const b = SS.itemAABB(it, {}); x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0); x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1); });
      if (u.rep.type === 'player' && u.members.length === 1) { x0 -= 10; x1 += 10; y0 -= 10; y1 += 60; }
      return { x0: x0 + dx, y0: y0 + dy, x1: x1 + dx, y1: y1 + dy };
    };
    const boxHit = (a, b, m) => a.x0 < b.x1 - m && b.x0 < a.x1 - m && a.y0 < b.y1 - m && b.y0 < a.y1 - m;
    const shiftOf = (u, R, dy) => { const p = posOf(u, R); return { dx: p.x - u.rep.x, dy: p.y + (dy || 0) - u.rep.y }; };
    // 外枠がまたぐ帯（いちばん内側〜外側の帯の番号。床は -1）。外枠の4つの角と中心の、迫りの中心からの距離で
    const spanOf = b => {
      const ds = [[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1], [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]].map(([x, y]) => (y <= C.y ? Math.hypot(x - C.x, y - C.y) : Math.abs(x - C.x)));
      const lo = Math.min(...ds) + 4, hi = Math.max(...ds) - 4;
      const bandAt = d => { let k = -1; rg.arcs.forEach((q, j) => { if (d >= q.r) k = j; }); return k; };
      return [bandAt(lo), bandAt(Math.max(lo, hi))];
    };
    // 段の高さの変わり目をまたぐ数（床と帯のあいだ・高さのちがう帯のあいだ。まとめられる帯どうしは 0.5）
    const straddles = b => { const [a, c] = spanOf(b); if (a === c) return 0; if (a < 0) return 1; return (c - a) * 0.3; };
    // ピアノ・ドラムなどは形を保つため、まとめて同じだけ前後にずらす（ふちにかかる数＋ぶつかる数がいちばん少ない所）
    const kept = units.filter(u => u.keep), rest = units.filter(u => !u.keep && u.R != null);
    let keptTarget = 0; // 列のすぐ後ろの帯
    if (kept.length) {
      const score = d => kept.reduce((n, u) => {
        const bu = boxOf(u, 0, d);
        const edge = straddles(bu);
        const hit = rest.filter(o => { const sh = shiftOf(o, o.R, 0); return boxHit(bu, boxOf(o, sh.dx, sh.dy), 8); }).length;
        return n + edge + hit * 2;
      }, 0) + Math.abs(d) / 1000;
      // 空いた帯を詰める：列のいちばん奥の帯のすぐ後ろの帯まで、まとめて前へ寄せる（あいだに人のいない帯を残さない）
      const lastRowBand = Math.max(-1, ...rest.map(o => SS.ringBandOf(rg, posOf(o, o.R).x, posOf(o, o.R).y)));
      const target = Math.min(nB - 1, lastRowBand + 1);
      keptTarget = target;
      const keptR = Math.min(...kept.map(u => u.rho));
      const tIn = rg.arcs[target].r, tOut = target < nB - 1 ? rg.arcs[target + 1].r : rg.arcs[target].cy - aisle;
      const dTarget = keptR > tOut ? keptR - (tIn + tOut) / 2 : 0; // 図では y が大きいほど客席側（中心へ寄せる＝＋）
      // 列のすぐ後ろの帯を空けたままにしない（空く帯1つにつき 1）
      const emptyPen = d => { const front = Math.min(...kept.map(u => spanOf(boxOf(u, 0, d))[0])); return Math.max(0, front - target); };
      const sc2 = d => score(d) + Math.abs(d - dTarget) / 600 + emptyPen(d);
      let best = 0, bs = sc2(0);
      for (let d = -150; d <= Math.max(150, dTarget + 100); d += 10) { const v = sc2(d); if (v < bs) { bs = v; best = d; } }
      kept.forEach(u => { u.R = u.rho; u.dy = best; }); // 形を保つため、前後へ同じだけ平行に動かす
      // それでも帯のふちにかかる1人の奏者（ベースなど）は、その人だけ少し前後へ
      kept.filter(u => u.rep.type === 'player' && u.members.length === 1).forEach(u => {
        const at = d => { const p0 = posOf(u, u.rho); return { x: p0.x, y: p0.y + d }; };
        const bad = d => { const bu = boxOf(u, 0, d); return straddles(bu) + units.filter(o => o !== u && o.R != null).filter(o => { const sh = shiftOf(o, o.R, o.dy); return boxHit(bu, boxOf(o, sh.dx, sh.dy), 8); }).length * 2; };
        let bd = u.dy, bb = bad(u.dy);
        for (const off of [10, -10, 20, -20, 30, -30, 45, -45, 60, -60, 80, -80]) { if (bb === 0) break; const v = bad(u.dy + off); if (v < bb) { bb = v; bd = u.dy + off; } }
        u.dy = bd;
      });
    }
    // 置く：指揮者から見た向きはそのまま、迫りの中心からの距離 R に。まとまりは形のまま、代表の奏者と同じだけ動かす
    units.forEach(u => {
      // 弧の横の端（90°）より先は、U字の足にそって前へ
      const a = Math.abs(u.th), sg = Math.sign(u.th || 1);
      const nx = a <= Math.PI / 2 ? C.x + u.R * Math.sin(u.th) : C.x + sg * u.R, ny = a <= Math.PI / 2 ? u.cy - u.R * Math.cos(u.th) : u.cy + (a - Math.PI / 2) * u.R;
      const dx = nx - u.rep.x, dy = ny + (u.dy || 0) - u.rep.y;
      u.members.forEach(it => { it.x += dx; it.y += dy; });
    });
    items.forEach(it => { if (it.type === 'player') it.rot = G().faceAngle(it, C); });
    // 楽器などが2つ以上の帯にまたがるときは、その帯をまとめて1つの段（同じ高さ）にする
    const merges = [];
    units.filter(u => u.keep).forEach(u => {
      const [a, c] = spanOf(boxOf(u, 0, 0));
      if (a < 0 || c <= a) return;
      const hit = merges.find(m => !(c < m[0] || a > m[1]));
      if (hit) { hit[0] = Math.min(hit[0], a); hit[1] = Math.max(hit[1], c); } else merges.push([a, c]);
    });
    // 列のすぐ後ろに人のいない帯が残るときは、その帯も楽器の段にまとめる（段と段のあいだに空の段を作らない）
    if (kept.length) {
      const frontKept = Math.min(...kept.map(u => spanOf(boxOf(u, 0, 0))[0]));
      if (frontKept > keptTarget) {
        const hit = merges.find(m => !(frontKept < m[0] || keptTarget > m[1]));
        if (hit) hit[0] = Math.min(hit[0], keptTarget); else merges.push([keptTarget, frontKept]);
      }
    }
    // 重なる範囲はひとつに
    merges.sort((a, b) => a[0] - b[0]);
    for (let i = merges.length - 1; i > 0; i--) if (merges[i][0] <= merges[i - 1][1]) { merges[i - 1][1] = Math.max(merges[i - 1][1], merges[i][1]); merges.splice(i, 1); }
    r.ringMerges = merges;
    // 帯を段に（帯ごとの高さ・上げる所は、ホールの設備に覚えてある）
    const tiers = A.ringTiers(stage, merges);
    r.items = tiers.concat(items);
    r.c = C;
    return over;
  }

  // 首席の印（★）：2人以上いるパートで、指揮者にいちばん近い席。オーケストラの Vn1 は 1プルトの表（客席側）をコンサートマスター（★CM）に
  function markLeads(items, c, type) {
    const ps = items.filter(it => it.type === 'player' && it.label);
    ps.forEach(it => { delete it.lead; });
    const by = {};
    ps.forEach(it => { (by[it.label] = by[it.label] || []).push(it); });
    Object.keys(by).forEach(l => {
      const list = by[l];
      if (list.length < 2 || /^perc$/i.test(l)) return;
      const d = it => Math.hypot(it.x - c.x, it.y - c.y);
      const sorted = list.slice().sort((a, b) => d(a) - d(b));
      if ((type === 'orch' || type === 'strings') && /^vn\s*1$/i.test(l)) {
        // 1プルト（指揮者にいちばん近い2人）のうち、客席に近い方（表）
        const desk = sorted.slice(0, 2).sort((a, b) => b.y - a.y);
        desk[0].lead = 'cm';
        return;
      }
      // コントラバス：客席側・前の方（チェロに近い側）の人／ブラスバンドのソロ・コルネット：最前列のいちばん端（下手の外側・前）の人
      if (/^cb$/i.test(l) || (type === 'brass' && /^solocnt$/i.test(l))) { list.slice().sort((a, b) => b.y - a.y)[0].lead = 'p'; return; }
      sorted[0].lead = 'p';
    });
  }

  // 舞台の前の縁から1m以内に来た人・楽器（とそのまとまり）を、足りない分だけ奥へ（指揮台・マイク・モニターはそのまま）
  function keepFromEdge(items, stage) {
    const skip = new Set(['podium', 'hina', ...SS.RISERS, 'stairs', 'mic', 'micTall', 'monitor', 'text']);
    const needOf = it => { const b = SS.itemAABB(it, {}); const fr = Math.min(R().frontAt(stage, b.x0), R().frontAt(stage, b.x1), R().frontAt(stage, (b.x0 + b.x1) / 2)); return EDGE_CLEAR + 2 - (fr - b.y1); };
    // ティンパニは1台ずつ動かすと重なるので、近くの太鼓と奏者をまとめて同じだけ動かす
    const tset = new Set();
    items.filter(it => TIMP.includes(it.type)).forEach(t0 => {
      if (tset.has(t0)) return;
      const g = items.filter(o => TIMP.includes(o.type) && Math.hypot(o.x - t0.x, o.y - t0.y) < 260);
      const pl = items.filter(o => o.type === 'player' && /^tim/i.test(o.label || '') && g.some(t => Math.hypot(o.x - t.x, o.y - t.y) < 200));
      g.concat(pl).forEach(o => tset.add(o));
      const need = Math.max(...g.map(needOf));
      if (need > 0) g.concat(pl).forEach(o => { o.y -= need; });
    });
    items.forEach(it => {
      if (skip.has(it.type) || tset.has(it)) return;
      const b = SS.itemAABB(it, {});
      const fr = Math.min(R().frontAt(stage, b.x0), R().frontAt(stage, b.x1), R().frontAt(stage, (b.x0 + b.x1) / 2));
      const need = EDGE_CLEAR + 2 - (fr - b.y1);
      if (need > 0) {
        const mates = it.grp ? items.filter(o => o !== it && o.grp === it.grp) : it.type === 'piano' || it.type === 'pianoFull' ? items.filter(o => o.type === 'player' && o.label === 'Pf' && Math.hypot(o.x - it.x, o.y - it.y) < 200) : [];
        [it, ...mates].forEach(o => { o.y -= need; });
      }
    });
  }

  function clashCount(items, stage, c, aisle) {
    if (!SS.checks) return 0;
    const ws = SS.checks({ stage, items: items.concat([{ type: 'podium', x: c.x, y: c.y, rot: 0 }]) });
    return ws.filter(w => w.kind === 'overlap' || w.kind === 'tieredge' || w.kind === 'loadin' || w.kind === 'door' || w.kind === 'edge' || w.kind === 'rail' || w.kind === 'offedge' || w.kind === 'platform' || w.kind === 'gap' || (aisle && w.kind === 'aisle')).reduce((a, w) => a + (w.kind === 'loadin' || w.kind === 'rail' ? 1 : w.spots.length), 0);
  }

  // 左右を入れかえる（「打楽器は上手」のときに使う）
  const mirrorItem = (it, W) => { it.x = W - it.x; it.rot = -(it.rot || 0); if (Math.abs(it.rot) < 1e-9) it.rot = 0; return it; };
  function mirrorStage(stage) {
    const s2 = JSON.parse(JSON.stringify(stage)), f = s2.fixtures;
    if (f) {
      (f.doors || []).forEach(d => { d.side = d.side === 'L' ? 'R' : d.side === 'R' ? 'L' : d.side; });
      if (f.hanamichi && f.hanamichi.x != null) f.hanamichi.x = s2.w - f.hanamichi.x;
      (f.lifts || []).forEach(l => { if (l.x != null) l.x = s2.w - l.x - (+l.w || 0); });
    }
    // 図面の形：角の点も左右を入れかえる（円形の迫りは真ん中の線の上なので、そのまま）
    if (Array.isArray(s2.pts)) s2.pts = s2.pts.map(p => [s2.w - p[0], p[1]]).reverse();
    return s2;
  }
  A.build = function (st, stage) {
    // 円形の迫りがあるホール（ミューザ）は、ひな壇の平台を使わず、迫りの帯をぜんぶ段にする
    // （「ひな壇の形」で「まっすぐ」「弧」を選んだとき・「ひな壇 なし」のときは、ふつうの並べ方）
    // （段数は使わない。上げない帯は「せりの上げ方」で高さ0に）
    if (!st._ring && st.hina && st.hina.lift !== false && !st.hina.curve && SS.ringGeom(stage)) {
      // 扇に並べる編成は、ひな壇なしで並べてから帯にのせる（合唱・ビッグバンドは、ひな壇ありの列のまま）
      st = Object.assign({}, st, { _ring: true, hina: Object.assign({}, st.hina, st.type === 'choir' || st.type === 'bigband' ? {} : { steps: 0 }) });
    }
    // 打楽器を上手に：左右を入れかえた並び方で「下手」として並べ、最後に全体を左右反転する（パートの並びはそのまま、打楽器だけ上手に）
    if (st.percPlace === 'right' && !st._mirror) {
      const W = stage.w, ctx0 = A.ctxItems;
      A.ctxItems = ctx0 ? ctx0.map(o => mirrorItem(Object.assign({}, o), W)) : ctx0;
      const s2 = Object.assign({}, st, { percPlace: 'left', _mirror: true });
      if (st.type === 'band' || st.type === 'brass') {
        s2.layout = 'custom';
        s2.customBase = st.layout === 'custom' ? st.customBase : st.layout;
        s2.customRows = A.layOf(st).rows.map(r => r.slice().reverse());
      }
      let r;
      try { r = A.build(s2, mirrorStage(stage)); } finally { A.ctxItems = ctx0; }
      r.items.forEach(it => mirrorItem(it, W));
      if (r.c) r.c = { x: W - r.c.x, y: r.c.y };
      if (r.percMoved === 'left') r.percMoved = 'right';
      return stampSeats(r);
    }
    const r = buildInner(st, stage);
    if (r && r.items) { A.groupStations(r.items); keepPercFromStrings(r, stage); A.percStands(r.items); }
    return stampSeats(r);
  };
  // 自動の席（ax・ay・ar）を覚えさせる：あとで、手で動かした所（パートごと動かした など）を見分けるため
  function stampSeats(r) {
    if (r && r.items) r.items.forEach(it => { it.ax = Math.round(it.x); it.ay = Math.round(it.y); it.ar = Math.round(it.rot || 0); });
    return r;
  }
  // 打楽器（床に置く物）を、弦楽器のすぐ横（2m以内）には置かない。舞台がせまくて入りきらないときも。
  // まとまり（楽器と奏者）ごとに、いちばん近い空いている床（ひな壇にかからず、弦から2m以上、奥の通路の外）へ動かす。
  // 舞台の上にどうしても場所がないときは、下手のそでに置いて offstage の印を付ける（「入りきりません」の案内に出す）
  const STRINGS_RE = /^(vn\s*1|vn\s*2|va|vc|cb)$/i;
  function keepPercFromStrings(r, stage) {
    const items = r.items;
    const strings = items.filter(it => it.type === 'player' && STRINGS_RE.test(it.label || ''));
    if (!strings.length) return;
    const tiers = items.filter(it => it.type === 'hina');
    const tierBoxes = tiers.map(t => SS.itemAABB(t, {}));
    const onTier = it => tiers.some(t => SS.hinaContains(t, it.x, it.y, 5));
    const nearStr = q => strings.some(s => Math.hypot(s.x - q.x, s.y - q.y) < 200);
    const bad = items.filter(it => A.PERC_TYPES.has(it.type) && !onTier(it) && nearStr(it));
    if (!bad.length) return;
    const groups = [], seen = new Set();
    bad.forEach(it => {
      if (seen.has(it)) return;
      const g = it.grp ? items.filter(o => o.grp === it.grp) : [it];
      g.forEach(o => seen.add(o));
      groups.push(g);
    });
    const hit = (a, b, m) => a.x0 < b.x1 + m && a.x1 > b.x0 - m && a.y0 < b.y1 + m && a.y1 > b.y0 - m;
    const boxAt = (o, dx, dy) => { const b = SS.itemAABB(o, {}); return { x0: b.x0 + dx, x1: b.x1 + dx, y0: b.y0 + dy, y1: b.y1 + dy }; };
    let wingX = -60;
    groups.forEach(g => {
      const others = items.filter(o => !g.includes(o) && o.type !== 'hina' && o.type !== 'text' && !o.offstage);
      const otherBoxes = others.map(o => SS.itemAABB(o, {}));
      const ok = (dx, dy) => g.every(o => {
        const q = { x: o.x + dx, y: o.y + dy }, b = boxAt(o, dx, dy);
        if (!inside(stage, q, o.type === 'player' ? 28 : 20) || b.y0 < AISLE) return false;
        if (b.y1 > Math.min(R().frontAt(stage, b.x0), R().frontAt(stage, b.x1)) - EDGE_CLEAR - 2) return false; // 舞台の前の縁から1m以上
        if (tierBoxes.some(tb => hit(b, tb, 5))) return false;
        if (nearStr(q)) return false;
        return !otherBoxes.some(ob => hit(b, ob, 4));
      });
      let best = null;
      const STEP = 25;
      for (let dy = -stage.d; dy <= stage.d; dy += STEP) {
        for (let dx = -stage.w; dx <= stage.w; dx += STEP) {
          const dd = Math.hypot(dx, dy);
          if (best && dd >= best.dd) continue;
          if (ok(dx, dy)) best = { dx, dy, dd };
        }
      }
      if (best) { g.forEach(o => { o.x += best.dx; o.y += best.dy; }); return; }
      // 舞台に場所がない：下手のそでへ（弦から2m以上はなす）
      const bx = g.map(o => SS.itemAABB(o, {}));
      const x1 = Math.max(...bx.map(b => b.x1)), x0 = Math.min(...bx.map(b => b.x0)), y0 = Math.min(...bx.map(b => b.y0)), y1 = Math.max(...bx.map(b => b.y1));
      const minStrX = Math.min(...strings.map(s => s.x));
      const dx = Math.min(wingX, minStrX - 230) - x1, dy = stage.d * 0.4 - (y0 + y1) / 2;
      g.forEach(o => { o.x += dx; o.y += dy; o.offstage = true; });
      wingX -= x1 - x0 + 40;
      r.offstage = (r.offstage || 0) + g.filter(o => o.type !== 'player').length;
    });
  }
  function buildInner(st, stage) {
    AISLE = backLimit(stage);
    const f = st.type === 'band' || st.type === 'brass' ? band : st.type === 'bigband' ? bigBand : st.type === 'choir' ? choir : orch;
    const s2 = st.type === 'strings' ? Object.assign({}, st, { percInst: false, counts: Object.assign({}, st.counts) }) : st;
    let best = null;
    // となりとの間隔：ゆったり＝1割広い並べ方から試す（入らなければ、ふつうの並べ方へ）／つめる＝1割近くつめた並べ方だけ
    const scaleTune = (t, f) => Object.assign({}, t, { spacing: Math.round(t.spacing * f), gap: Math.round(t.gap * f), r0: Math.round(t.r0 * f), scaled: f });
    const TU = TUNES.filter(t => !t.ex || (f === orch && !st._ring)); // だ円の扇はオーケストラ・弦楽だけ（円形の迫りのホールでは円のまま）
    const tunes = st.space === 'wide' ? TU.map(t => scaleTune(t, 1.1)).concat(TU) : st.space === 'tight' ? TU.map(t => scaleTune(t, 0.92)) : TU;
    for (const tune of tunes) {
      let s3 = s2;
      // 奥行が足りないときの詰めた並べ方：奥行121cmより深い段（段ごとの置き方もふくむ）は 4×6尺1枚に
      const deepT = id => { const t = SS.HINA_TYPES.find(x => x.id === id); return t && SS.hinaTypeDepth(t) > 121; };
      if (tune.slim && s2.hina && !(s2.hina.fixW > 0) && ((SS.panelSize(s2.hina).d * (s2.hina.deep || 1)) > 121 || (s2.hina.types || []).some(deepT))) {
        const types = (s2.hina.types || []).map(id => (deepT(id) ? '46h1' : id));
        const deepAll = (SS.panelSize(s2.hina).d * (s2.hina.deep || 1)) > 121;
        s3 = Object.assign({}, s2, { hina: Object.assign({}, s2.hina, deepAll ? { panel: '46', orient: 'h', deep: 1 } : {}, types.length ? { types } : {}) });
      }
      const r = f(s3, stage, tune);
      keepFromEdge(r.items, stage);
      A.groupStations(r.items); A.percStands(r.items); // 打楽器奏者の譜面台も入れて、重なりを数える
      const outside = r.items.filter(it => it.type === 'player' && !inside(stage, it, 28)).length;
      const hinaOut = r.items.filter(it => it.type === 'hina' && !it.perc && it.y - it.h / 2 < AISLE - 1).length;
      // 椅子・譜面台・楽器の重なり、ひな壇の縁にかかる人（⚠ 確認と同じ見方）
      const clash = clashCount(r.items, stage, r.c, st.type === 'brass'); // ブラスバンド（コの字）は奥の通路もみる
      const score = outside * 10 + hinaOut * 10 + (r.overlap ? 5 : 0) + clash * 2 + (tune.slim ? 1 : 0);
      r.slim = !!(tune.slim && s3 !== s2);
      r.tune = tune;
      if (A.debug) A.debug.push({ tune, outside, hinaOut, overlap: r.overlap, clash, score, items: r.items });
      // ゆったり：同じ点数なら、間隔の広いほうを
      if (!best || score < best.score || (st.space === 'wide' && score === best.score && tune.spacing > best.tune.spacing)) best = Object.assign(r, { score, outside });
      if (score === 0) break;
    }
    // それでも入らないときは、打楽器の場所を変えて試す（最上段 → 最上段＋下手 → 下手）
    if (best.score > 1 && ['band', 'orch', 'brass'].includes(st.type) && !st._retry) {
      let alt = null;
      for (const pl of st.type === 'orch' ? ['timpTop', 'left', 'back', 'both'] : ['back', 'both', 'left']) {
        if (pl === st.percPlace) continue;
        const r2 = A.build(Object.assign({}, st, { percPlace: pl, _retry: true }), stage);
        r2.percMoved = pl;
        if (r2.fits) return r2; // 入った最初の場所を使う
        if (!alt || r2.score < alt.score) alt = r2;
      }
      if (alt && alt.score < best.score) return alt;
    }
    const r = best;
    // 円形の迫りがあるホール：迫りの帯をぜんぶ段にして、列を帯にのせる（A.build で ひな壇なしにして並べてある）
    if (st._ring && !r.bent) { r.ringFallback = ringStage(r, stage, st.type === 'choir' || st.type === 'bigband'); r.bent = true; }
    // 高さを入れた四角い迫りは、そのまま段に（並べ方はそのまま。上にいる人・物は、その高さの段の上）
    const rl = A.rectLiftTiers(stage);
    if (rl.length) r.items = rl.concat(r.items);
    if (st.hina && st.hina.curve && !r.bent) { r.curveFallback = bendTiers(r.items, r.c, stage); r.bent = true; }
    markLeads(r.items, r.c, st.type);
    // 指揮台（ビッグバンドは指揮者なし、合唱は自分で置く）
    if (st.type !== 'bigband' && st.type !== 'choir') r.items.push({ type: 'podium', x: r.c.x, y: r.c.y, rot: 0 });
    // それでもはみ出したものはステージの内側に寄せる（ピアノと奏者は、いっしょに同じだけ動かす：奏者が鍵盤の前からずれないように）
    const clampD = it => { const sz = SS.itemSize(it, {}); const m = it.type === 'player' ? 28 : Math.min(sz.w, sz.h) / 2 + 5; const q = R().clampToStage(stage, it, m); return { x: q.x - it.x, y: q.y - it.y }; };
    const paired = new Set();
    r.items.filter(it => it.type === 'piano' || it.type === 'pianoFull').forEach(pi => {
      const pf = r.items.filter(o => o.type === 'player' && o.label === 'Pf' && !paired.has(o) && Math.hypot(o.x - pi.x, o.y - pi.y) < 200)[0];
      if (!pf) return;
      const a = clampD(pi), b = clampD(pf), big = (u, v) => (Math.abs(u) > Math.abs(v) ? u : v);
      const dx = big(a.x, b.x), dy = big(a.y, b.y);
      [pi, pf].forEach(o => { o.x += dx; o.y += dy; paired.add(o); });
    });
    r.items.forEach(it => {
      it.auto = true;
      delete it.pair; delete it.straight;
      const sz = SS.itemSize(it, {});
      const m = it.type === 'player' ? 28 : Math.min(sz.w, sz.h) / 2 + 5;
      if (it.type !== 'hina' && !paired.has(it)) Object.assign(it, R().clampToStage(stage, it, m));
      it.x = Math.round(it.x); it.y = Math.round(it.y);
    });
    r.fits = r.score <= 1;
    return r;
  };

  SS.auto = A;
})(window.SS);
