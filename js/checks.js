/* 安全の確認：舞台奥の通路・上がり段・重い楽器の搬入経路・ホールの設備との重なり
   check(doc) → [{ kind, msg, spots: [{ x0, y0, x1, y1 }] }]（spots は図の上で示す場所。単位 cm） */
window.SS = window.SS || {};

(function (SS) {
  const R = () => SS.render;
  // 形のない書き込み（文字・四角・丸）は、物ではないので確かめない
  const NOT_THING = new Set(['text', 'box', 'circle', 'cable', 'outlet', 'tap', 'runway', 'door']); // 床のケーブル・コンセントも通れるので除く（花道は床の続き）
  const HEAVY = new Set(['marimba', 'marimba43', 'timp32', 'timp29', 'timp26', 'timp23', 'timp', 'piano', 'pianoFull', 'vib', 'chimes', 'xylo', 'tam']);
  const PLATFORM = new Set(['hina', ...SS.RISERS]); // ひな壇と、1枚ずつ置いた平台（種類は catalog の SS.RISERS）
  const STEP_OK = 25; // 1回で上り下りできる高さの差（cm）。平台1段（21.2cm）まで
  const HIGH = 40; // これ以上の高さの段には上がり段が要る
  const PATH_W = 120; // 重い楽器の搬入経路の幅（cm）

  // 物が占める範囲（回転も考えた外枠）
  function box(it) {
    if (it.type === 'hina' && SS.hinaShaped(it)) return SS.itemAABB(it, {});
    const s = SS.itemSize(it, {});
    const a = ((it.rot || 0) * Math.PI) / 180, c = Math.abs(Math.cos(a)), n = Math.abs(Math.sin(a));
    const w = s.w * c + s.h * n, h = s.w * n + s.h * c;
    return { x0: it.x - w / 2, x1: it.x + w / 2, y0: it.y - h / 2, y1: it.y + h / 2 };
  }
  const overlap = (a, b, m) => a.x0 < b.x1 - (m || 0) && b.x0 < a.x1 - (m || 0) && a.y0 < b.y1 - (m || 0) && b.y0 < a.y1 - (m || 0);
  const inBox = (p, b) => p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1;
  const hgtOf = it => it.hgt || 21.2; // 平台1枚（riser）は高さの記録がないので1段分とみなす
  const cm = v => `${Math.round(v)}cm`;

  // 部品の呼び名（警告の文に使う）
  function nameOf(it, hno) {
    if (it.type === 'player') return (it.label || '奏者') + (it.name ? `（${it.name}）` : '');
    if (it.type === 'hina') {
      const n = hno && hno.get(it);
      if (it.lift && it.lift.rect) return '迫り' + String(n || '').replace(/^R/, '');
      const base = it.lift ? '迫り' : 'ひな壇';
      return it.perc ? '打楽器の段' : it.lift && it.lift.center ? '迫りの中央' : n && /^\d+$/.test(n) ? `${base}${n}段目` : `${base}${n || ''}`;
    }
    const c = SS.CATALOG[it.type];
    return (c && c.name) || it.type;
  }
  const names = (list, hno) => {
    const ns = [...new Set(list.map(it => nameOf(it, hno)))];
    return ns.slice(0, 4).join('・') + (ns.length > 4 ? ` ほか${ns.length - 4}` : '');
  };

  // 2つの台（段・上がり段）が、人が通れる幅（45cm）以上くっついているか
  function touching(a, b) {
    const dx = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), dy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
    return (dx >= 45 && dy >= -10) || (dy >= 45 && dx >= -10);
  }

  // いちばん高い台（その上に乗っているもの）
  function platformUnder(p, plats) {
    let best = null;
    plats.forEach(pl => { if ((pl.it.type === 'hina' ? SS.hinaContains(pl.it, p.x, p.y) : inBox(p, pl.b)) && (!best || pl.h > best.h)) best = pl; });
    return best;
  }

  // 舞台の上（ステージの形の内側）か
  function onStage(stage, b) {
    const pts = [[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]];
    return pts.every(([x, y]) => R().insideStage(stage, { x, y }, 0));
  }

  // ホールの設備の位置（cm、図の座標）
  SS.fixtureGeom = function (stage) {
    const fx = stage.fixtures || {};
    const cx = stage.w / 2, front = R().frontAt(stage, cx);
    const num = v => v != null && v !== '' && isFinite(+v);
    const g = {};
    if (num(fx.shell)) g.shell = { y: +fx.shell };
    if (num(fx.curtain)) g.curtain = { y: front - +fx.curtain };
    if (fx.proscenium && num(fx.proscenium.y) && num(fx.proscenium.w)) g.proscenium = { y: front - +fx.proscenium.y, x0: cx - +fx.proscenium.w / 2, x1: cx + +fx.proscenium.w / 2 };
    // 円形の迫り（ホールの図面から）：中心は舞台の真ん中の線の上。arcs＝[中心の奥行, 半径]、band＝前の帯（真ん中からの距離 u で）
    if (fx.rings && Array.isArray(fx.rings.arcs) && fx.rings.arcs.length) {
      const bd = fx.rings.band;
      g.rings = { cx, arcs: fx.rings.arcs.filter(a => num(a[0]) && num(a[1]) && +a[1] > 0).map(a => [+a[0], +a[1]]), band: bd && num(bd.uIn) && num(bd.uOut) && Array.isArray(bd.back) && Array.isArray(bd.front) ? bd : null };
    }
    g.lifts = (fx.lifts || []).map((l, idx) => ({ l, idx })).filter(({ l }) => num(l.x) && num(l.y) && num(l.w) && num(l.h)).map(({ l, idx }) => ({ x0: +l.x, y0: +l.y, x1: +l.x + +l.w, y1: +l.y + +l.h, name: l.name || '', hgt: num(l.hgt) ? +l.hgt : 0, idx }));
    if (fx.pit && num(fx.pit.depth) && +fx.pit.depth > 0) {
      const w = num(fx.pit.w) ? +fx.pit.w : stage.w;
      g.pit = { x0: cx - w / 2, x1: cx + w / 2, y0: R().frontY(stage), y1: R().frontY(stage) + +fx.pit.depth };
    }
    if (fx.hanamichi && num(fx.hanamichi.x) && num(fx.hanamichi.w) && num(fx.hanamichi.len)) {
      const hx = +fx.hanamichi.x, hw = +fx.hanamichi.w;
      g.hanamichi = { x0: hx - hw / 2, x1: hx + hw / 2, y0: R().frontAt(stage, hx), y1: R().frontAt(stage, hx) + +fx.hanamichi.len };
    }
    // 上手・下手の出入り口（扉）：横の壁の、奥のふちから y（扉の中心）・幅 w。扉の前 1.2m は人が出入りするので空けておく
    g.doors = (fx.doors || []).filter(d => (d.side === 'L' || d.side === 'R') && num(d.y) && num(d.w) && +d.w > 0).map(d => {
      const y = +d.y, w = +d.w, [xl, xr] = R().xRange(stage, y), x = d.side === 'L' ? xl : xr;
      return { side: d.side, x, y0: y - w / 2, y1: y + w / 2, zone: d.side === 'L' ? { x0: x, x1: x + DOOR_CLEAR, y0: y - w / 2, y1: y + w / 2 } : { x0: x - DOOR_CLEAR, x1: x, y0: y - w / 2, y1: y + w / 2 } };
    });
    return g;
  };
  const DOOR_CLEAR = 120;

  // 出入り口（部品）の前の、空けておく所（扉の太線をのぞいた四角）。向きを変えた出入り口も
  const DOOR_BAR = 14;
  // 出入り口の前の所（向きどおりの四角の4つの角）
  function doorZonePts(d) {
    const sz = SS.itemSize(d, {}), a = ((d.rot || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    const y0 = -sz.h / 2 + DOOR_BAR, y1 = sz.h / 2, hw = sz.w / 2;
    return [[-hw, y0], [hw, y0], [hw, y1], [-hw, y1]].map(([x, y]) => [d.x + x * c - y * s, d.y + x * s + y * c]);
  }
  // 2つの四角（角の点の並び）が重なるか（分離軸。m cm 以上食い込んだら重なり）
  function polysHit(A, B, m) {
    const axes = [];
    [A, B].forEach(P => P.forEach((p, i) => { const q = P[(i + 1) % P.length]; axes.push([q[1] - p[1], p[0] - q[0]]); }));
    return axes.every(([ax, ay]) => {
      const L = Math.hypot(ax, ay) || 1, pr = P => P.map(p => (p[0] * ax + p[1] * ay) / L);
      const a = pr(A), b = pr(B);
      return Math.min(Math.max(...a), Math.max(...b)) - Math.max(Math.min(...a), Math.min(...b)) > m;
    });
  }
  SS.doorBlocked = function (d, b) {
    return polysHit(doorZonePts(d), [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]], 2);
  };
  // かんたん編成・自動で直す用：出入り口の前の所（図の座標の外枠）と、どちら側か（L 下手・R 上手・B 奥）
  SS.doorZones = function (stage, items) {
    const out = (SS.fixtureGeom(stage).doors || []).map(d => ({ side: d.side, zone: d.zone }));
    (items || []).filter(it => it.type === 'door').forEach(d => {
      const b = SS.itemAABB(d, {}), s = Math.sin(((d.rot || 0) * Math.PI) / 180);
      out.push({ side: Math.abs(s) < 0.7 ? 'B' : (b.x0 + b.x1) / 2 < stage.w / 2 ? 'L' : 'R', zone: b, it: d });
    });
    return out;
  };

  // ひな壇の縁にかかっているかを、いすの実際の形で見る
  // いす：幅45cm、座る所の真ん中から後ろ（背もたれ）へ28cm・前へ20cm（図の人の形と同じ）。立つ人は足もと（半径14cm）
  // 段の上に「はっきり入っている角」と「はっきり外に出ている角」があれば、縁にかかっている（±3cmはゆるす）
  const STANDING_KIND = ['voice', 'perc', 'bass', 'mc'];
  SS.chairCorners = function (p) {
    const kind = SS.instrumentKind ? SS.instrumentKind(p.label) : '';
    const a = ((p.rot || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    const pts = STANDING_KIND.includes(kind) && !/^tim/i.test(p.label || '')
      ? [[-14, 0], [14, 0], [0, -14], [0, 14], [-10, -10], [10, -10], [-10, 10], [10, 10]]
      : [[-22, -27], [22, -27], [22, 19], [-22, 19], [0, -27], [0, 19], [-22, -4], [22, -4]];
    return pts.map(([x, y]) => ({ x: p.x + x * c - y * s, y: p.y + x * s + y * c }));
  };
  SS.tierStraddle = function (p, tiers) {
    const cs = SS.chairCorners(p);
    return tiers.find(t => cs.some(q => SS.hinaContains(t, q.x, q.y, -3)) && cs.some(q => !SS.hinaContains(t, q.x, q.y, 3))) || null;
  };

  // 花道（部品）の上か（向きを変えた花道も）
  SS.onRunway = function (items, p) {
    return (items || []).some(r => {
      if (r.type !== 'runway') return false;
      const s = SS.itemSize(r, {}), a = ((r.rot || 0) * Math.PI) / 180, dx = p.x - r.x, dy = p.y - r.y;
      const lx = dx * Math.cos(a) + dy * Math.sin(a), ly = -dx * Math.sin(a) + dy * Math.cos(a);
      return Math.abs(lx) <= s.w / 2 && Math.abs(ly) <= s.h / 2;
    });
  };

  // 段の印の場所：ふつうは段の外枠。迫りの段（U字の帯）は外枠が舞台いっぱいになるので、帯の真ん中（奥）に小さく
  function spotOf(p) {
    const lf = SS.hinaLift && SS.hinaLift(p.it);
    if (!lf || lf.rect) return p.b;
    const r = lf.center ? 0 : (lf.rIn + Math.min(lf.rOut, lf.rIn + 150)) / 2, cy = (lf.cyIn + lf.cyOut) / 2;
    const x = lf.part === 'sides' ? lf.cx + (p.b.x0 + p.b.x1 > 2 * lf.cx ? 1 : -1) * r : lf.cx, y = lf.part === 'sides' ? cy : cy - r;
    return { x0: x - 70, x1: x + 70, y0: y - 45, y1: y + 45 };
  }
  SS.checks = function (doc) {
    const st = doc.stage, out = [];
    // 花道（部品）は、点を1つ調べるたびに全部の部品から探さず、ここで1回だけ集めておく
    const runways = doc.items.filter(r => r.type === 'runway');
    doc = Object.assign({}, doc, { runways });
    const items = doc.items.filter(it => !NOT_THING.has(it.type));
    const hno = SS.hinaNumbers ? SS.hinaNumbers(doc.items) : new Map();
    const bx = new Map(items.map(it => [it, box(it)]));
    const fg = SS.fixtureGeom(st);
    const backY = fg.shell ? fg.shell.y : 0;

    // ---- 舞台奥の通路（反射板と、段・楽器・奏者のあいだ）
    const aisle = SS.auto && SS.auto.aisleOf ? SS.auto.aisleOf(st) : 60;
    if (aisle > 0) {
      // ホールの迫りでできた段は、舞台そのものなので通路の確認に入れない（上の人・物は確かめる）
      const bad = items.filter(it => { if (SS.hinaLift && SS.hinaLift(it)) return false; const b = bx.get(it); return b.y0 < backY + aisle - 0.5 && b.y1 > backY; });
      if (bad.length) {
        const min = Math.max(0, Math.min(...bad.map(it => bx.get(it).y0 - backY)));
        out.push({ kind: 'aisle', msg: `舞台奥の通路が${cm(aisle)}より狭いところがあります（いちばん狭い所 ${cm(min)}：${names(bad, hno)}）。反射板とのあいだを人が通れるように空けてください`, spots: bad.map(it => bx.get(it)) });
      }
    }

    // ---- 上がり段（高さ40cm以上の段に、上がる道があるか）
    const plats = items.filter(it => PLATFORM.has(it.type)).map(it => ({ it, b: bx.get(it), h: hgtOf(it) }));
    const stairs = items.filter(it => it.type === 'stairs').map(it => bx.get(it));
    const reached = new Set(plats.filter(p => p.h <= STEP_OK || stairs.some(s => touching(s, p.b))));
    let grew = true;
    while (grew) {
      grew = false;
      plats.forEach(p => {
        if (reached.has(p)) return;
        if ([...reached].some(q => Math.abs(q.h - p.h) <= STEP_OK && touching(q.b, p.b))) { reached.add(p); grew = true; }
      });
    }
    const riders = items.filter(it => !PLATFORM.has(it.type) && it.type !== 'stairs');
    const on = new Map(plats.map(p => [p, []]));
    riders.forEach(it => { const p = platformUnder(it, plats); if (p) on.get(p).push(it); });
    plats.forEach(p => {
      if (p.h < HIGH || reached.has(p) || !on.get(p).length) return;
      out.push({ kind: 'stairs', msg: `${nameOf(p.it, hno)}（高さ${cm(p.h)}）に上がる段がありません。「上がり段」を段の横か前に付けるか、1段低い段とつなげてください`, spots: [spotOf(p)] });
    });

    // ---- 重い楽器の搬入経路（段の横・前・後ろに、幅1.2mほど空いた床があるか）
    plats.forEach(p => {
      const heavy = on.get(p).filter(it => HEAVY.has(it.type));
      if (!heavy.length || p.h < 10) return;
      if (SS.hinaLift && SS.hinaLift(p.it)) return; // 迫りは下げて運び込めるので、搬入の通路は要らない
      if (hasPath(p, st, items, bx)) return;
      out.push({ kind: 'loadin', msg: `${names(heavy, hno)}を${nameOf(p.it, hno)}に運び上げる通路（幅1.2mほど）がありません。段の横か前を1.2m以上空けてください`, spots: [p.b].concat(heavy.map(it => bx.get(it))) });
    });

    // ---- 指揮台から舞台の縁まで
    const pod = doc.items.find(it => it.type === 'podium');
    if (pod && SS.auto && SS.auto.podiumGapOf) {
      const need = SS.auto.podiumGapOf(st), pb = bx.get(pod) || box(pod);
      const gap = R().frontAt(st, pod.x) - pb.y1;
      if (gap < need - 1) out.push({ kind: 'podium', msg: `指揮台から舞台の縁まで${(Math.max(0, gap) / 100).toFixed(2)}mしかありません（${(need / 100).toFixed(1)}m以上あけてください）。指揮台を奥へ動かすか、舞台の奥行を確かめてください`, spots: [pb] });
    }

    // ---- 舞台の前の縁に近すぎる（1m以内。指揮台・花道の上・ピットのふたの上と、マイク・モニターは除く）
    {
      const EDGE = 100, AUDIO = new Set(['mic', 'micTall', 'monitor', 'podium', 'stairs']);
      const onExt = it => (fg.pit && inBox(it, fg.pit)) || (fg.hanamichi && inBox(it, fg.hanamichi)) || (doc.runways.length > 0 && SS.onRunway(doc.runways, it));
      const bad = items.filter(it => {
        if (AUDIO.has(it.type) || PLATFORM.has(it.type) || onExt(it) || it.offstage) return false;
        const b = bx.get(it);
        // まるごと舞台の外（客席のバンダ・そで）に置いた物は、わざと置いたものとして数えない
        if ([[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]].every(([x, y]) => !R().insideStage(st, { x, y }, -2))) return false;
        const fr = Math.min(R().frontAt(st, b.x0), R().frontAt(st, b.x1), R().frontAt(st, (b.x0 + b.x1) / 2));
        return fr - b.y1 < EDGE - 1 && b.y1 < fr + 400; // 舞台の外（客席）に置いた物はここでは数えない
      });
      if (bad.length) out.push({ kind: 'edge', msg: `舞台の前の縁から1m以内にあります（客席に落ちないよう、人や楽器は縁から1m以上はなしてください）：${names(bad, hno)}`, spots: bad.map(it => bx.get(it)) });
    }

    // ---- 立って歌う人・演奏する人が、高い段のいちばん後ろにいる（後ろに柵や壁がない）
    {
      const STAND = new Set(['voice', 'perc', 'bass', 'mc']);
      const backY = (fg.shell ? fg.shell.y : 0) + 45; // 反射板・舞台奥の壁のすぐ前なら、後ろは壁
      const bad = [];
      // ティンパニ奏者はふつう高いいすに座るので数えない
      items.filter(it => it.type === 'player' && !/^tim/i.test(it.label || '') && STAND.has(SS.instrumentKind ? SS.instrumentKind(it.label) : '')).forEach(p => {
        const pl = platformUnder(p, plats);
        if (!pl || pl.h < HIGH) return;
        const q = { x: p.x, y: p.y - 55 }; // 55cm 後ろ
        if (q.y < backY) return;
        const behind = plats.some(o => o.h >= pl.h - 5 && (o.it.type === 'hina' ? SS.hinaContains(o.it, q.x, q.y) : inBox(q, o.b)));
        if (!behind) bad.push(p);
      });
      if (bad.length) out.push({ kind: 'rail', msg: `高さ40cm以上の段のいちばん後ろに立つ人がいます。後ろに柵や壁がありません（落ちないよう、柵を付けるか、1列前へ）：${names(bad, hno)}`, spots: bad.map(it => bx.get(it)) });
    }

    // ---- 人や物どうしの重なり（椅子・譜面台・楽器）
    overlaps(doc, items, bx, hno, out);

    // ---- 物理的にありえない置き方
    physical(doc, items, bx, hno, fg, out);

    // ---- ホールの設備との重なり
    const hitList = test => items.filter(it => test(bx.get(it))); // 段・奏者・楽器・上がり段など
    if (fg.shell) {
      const bad = hitList(b => b.y0 < fg.shell.y - 0.5 && b.y1 > 0);
      if (bad.length) out.push({ kind: 'shell', msg: `反射板より奥に出ています：${names(bad, hno)}`, spots: bad.map(it => bx.get(it)) });
    }
    if (fg.curtain) {
      const bad = hitList(b => b.y0 < fg.curtain.y && b.y1 > fg.curtain.y);
      if (bad.length) out.push({ kind: 'curtain', msg: `緞帳線の上にあります（緞帳を下ろすとぶつかります）：${names(bad, hno)}`, spots: bad.map(it => bx.get(it)) });
    }
    if (fg.proscenium) {
      const p = fg.proscenium;
      const bad = hitList(b => b.y0 < p.y + 15 && b.y1 > p.y - 15 && (b.x0 < p.x0 || b.x1 > p.x1));
      if (bad.length) out.push({ kind: 'proscenium', msg: `プロセニアム（舞台の額縁）の壁にかかっています：${names(bad, hno)}`, spots: bad.map(it => bx.get(it)) });
    }
    fg.lifts.forEach((l, i) => {
      if (l.hgt > 0) return; // 上げて段にした迫りは、段として確かめる（ふちにかかる・上がる段）
      const bad = hitList(b => overlap(b, l, 1));
      if (bad.length) out.push({ kind: 'lift', msg: `迫り${l.name ? '「' + l.name + '」' : fg.lifts.length > 1 ? i + 1 : ''}の上にあります（床が動く所・継ぎ目を確認してください）：${names(bad, hno)}`, spots: [l].concat(bad.map(it => bx.get(it))) });
    });
    if (fg.pit) {
      const bad = hitList(b => overlap(b, fg.pit, 1));
      if (bad.length) out.push({ kind: 'pit', msg: `オーケストラピットのふたの上にあります（ふたの耐荷重・すき間を確認してください）：${names(bad, hno)}`, spots: bad.map(it => bx.get(it)) });
    }
    fg.doors.forEach(d => {
      const bad = hitList(b => overlap(b, d.zone, 1));
      if (bad.length) out.push({ kind: 'door', msg: `${d.side === 'L' ? '下手' : '上手'}の出入り口の前（${cm(DOOR_CLEAR)}）がふさがっています（出入りや楽器の運び込みができません）：${names(bad, hno)}`, spots: [d.zone].concat(bad.map(it => bx.get(it))) });
    });
    doc.items.filter(it => it.type === 'door').forEach(d => {
      const bad = items.filter(it => SS.doorBlocked(d, bx.get(it)));
      if (bad.length) out.push({ kind: 'door', msg: `${d.label && d.label !== '出入口' ? '「' + d.label + '」の' : ''}出入り口の前（1.2m）がふさがっています（出入りや楽器の運び込みができません）：${names(bad, hno)}`, spots: [SS.itemAABB(d, {})].concat(bad.map(it => bx.get(it))) });
    });
    if (fg.hanamichi) {
      const bad = hitList(b => overlap(b, fg.hanamichi, 1));
      if (bad.length) out.push({ kind: 'hanamichi', msg: `花道の上にあります：${names(bad, hno)}`, spots: bad.map(it => bx.get(it)) });
    }
    return out;
  };

  // ---- 重なりの確認
  // 奏者の椅子＝半径23cmの丸、譜面台＝支柱と机のまわり半径12cmの丸（2人で1本なら2人の真ん中に1本）、
  // 楽器・台など＝外枠の四角。8cm以上食い込んでいたら「重なり」とする
  const CHAIR = 23, STAND = 12, DEPTH = 8;
  const PLAYS_ITEM = new Set(['perc', 'drs', 'pf', 'hp', 'bass', 'gt']);
  function overlaps(doc, items, bx, hno, out) {
    const ps = items.filter(it => it.type === 'player');
    const pairs = SS.standPairs ? SS.standPairs(doc.items) : new Map();
    const fig = { figure: true };
    const shapes = [];
    const order = new Map(doc.items.map((it, i) => [it, i])), ix = it => (order.has(it) ? order.get(it) : -1);
    ps.forEach(p => {
      const kind = SS.instrumentKind ? SS.instrumentKind(p.label) : '';
      shapes.push({ kind: 'chair', it: p, x: p.x, y: p.y, r: CHAIR, plays: PLAYS_ITEM.has(kind) });
      if (SS.NO_STAND_KINDS.includes(kind)) return; // 打楽器奏者は譜面台あり（1人1本）
      const b = pairs.get(p);
      if (b && ix(b) < ix(p)) return; // 2人で1本：1本だけ
      const s1 = SS.standPoint(p, fig), s2 = b ? SS.standPoint(b, fig) : s1;
      shapes.push({ kind: 'stand', it: p, it2: b || null, x: (s1.x + s2.x) / 2, y: (s1.y + s2.y) / 2, r: STAND, plays: PLAYS_ITEM.has(kind) });
    });
    const things = items.filter(it => it.type !== 'player' && !PLATFORM.has(it.type) && it.type !== 'stairs' && it.type !== 'podium');
    // 丸い楽器（ティンパニ・太鼓・シンバル）は丸で
    const ROUND = new Set(['timp', 'drumhead', 'cym', 'circle']);
    const circOf = t => { const c = SS.CATALOG[t.type] || {}; if (!ROUND.has(c.shape)) return null; const s = SS.itemSize(t, {}); return { x: t.x, y: t.y, r: Math.min(s.w, s.h) / 2 }; };
    const circBox = (c, b) => { const nx = Math.max(b.x0, Math.min(b.x1, c.x)), ny = Math.max(b.y0, Math.min(b.y1, c.y)); return c.r - Math.hypot(c.x - nx, c.y - ny); };
    // 向きを変えた楽器（扇形の外側に指揮者の方を向けて置いたマリンバなど）は、外枠の四角ではなく、向きどおりの四角で見る
    const rectOf = t => { const s = SS.itemSize(t, {}), a = ((t.rot || 0) * Math.PI) / 180; return { x: t.x, y: t.y, hw: s.w / 2, hh: s.h / 2, c: Math.cos(a), s: Math.sin(a) }; };
    const turned = t => Math.abs((((t.rot || 0) % 90) + 90) % 90) > 1;
    const circRect = (c, q) => { const dx = c.x - q.x, dy = c.y - q.y, lx = dx * q.c + dy * q.s, ly = -dx * q.s + dy * q.c; return c.r - Math.hypot(Math.max(0, Math.abs(lx) - q.hw), Math.max(0, Math.abs(ly) - q.hh)); };
    const rectRect = (p, q) => {
      // 分離軸で、いちばん浅い重なりの深さ
      let d = Infinity;
      [[p.c, p.s], [-p.s, p.c], [q.c, q.s], [-q.s, q.c]].forEach(([ax, ay]) => {
        const proj = r => Math.abs(r.hw * (r.c * ax + r.s * ay)) + Math.abs(r.hh * (-r.s * ax + r.c * ay));
        const dist = Math.abs((q.x - p.x) * ax + (q.y - p.y) * ay);
        d = Math.min(d, proj(p) + proj(q) - dist);
      });
      return d;
    };
    const hits = [], who = [];
    // 遠く離れた組は、くわしく調べる前に飛ばす（結果は同じ。速くするため）
    const apart = (a, b) => b.x1 < a.x0 || a.x1 < b.x0 || b.y1 < a.y0 || a.y1 < b.y0;
    const shBox = sh => ({ x0: sh.x - sh.r, x1: sh.x + sh.r, y0: sh.y - sh.r, y1: sh.y + sh.r });
    const shared = (a, c) => a.it === c.it || (c.it2 && a.it === c.it2) || (a.it2 && (a.it2 === c.it || a.it2 === c.it2));
    for (let i = 0; i < shapes.length; i++) for (let j = i + 1; j < shapes.length; j++) {
      const a = shapes[i], c = shapes[j], rr = a.r + c.r;
      if (Math.abs(a.x - c.x) > rr || Math.abs(a.y - c.y) > rr) continue;
      if (shared(a, c)) continue; // 自分の椅子と自分の譜面台
      const depth = rr - Math.hypot(a.x - c.x, a.y - c.y);
      if (depth >= DEPTH) { hits.push({ x0: Math.min(a.x, c.x) - 20, x1: Math.max(a.x, c.x) + 20, y0: Math.min(a.y, c.y) - 20, y1: Math.max(a.y, c.y) + 20 }); who.push(a.it, c.it); }
    }
    const tInfo = new Map(things.map(t => [t, { b: bx.get(t), tc: circOf(t) }]));
    // 奏者が弾く楽器：いっしょにまとめた楽器か、奏者のいちばん近くにある楽器（1.5m以内）
    const ownMemo = new Map();
    const ownInstr = (p, t) => {
      if (p.grp && t.grp === p.grp) return true;
      if (!ownMemo.has(p)) {
        let best = null, bd = 150;
        things.forEach(o => { if (!o.grp || o.grp !== p.grp) { const q = bx.get(o), d = Math.hypot(Math.max(q.x0 - p.x, 0, p.x - q.x1), Math.max(q.y0 - p.y, 0, p.y - q.y1)); if (d < bd && !/^(table|text|box|cable|door|outlet|tap|mic|micTall|monitor)$/.test(o.type)) { bd = d; best = o; } } });
        ownMemo.set(p, best);
      }
      return ownMemo.get(p) === t;
    };
    shapes.forEach(sh => { const sb = shBox(sh); things.forEach(t => {
      // 打楽器・鍵盤・ハープなどの奏者は、自分の楽器のすぐ後ろに立つので、奏者と楽器の重なりは見ない
      if (sh.kind === 'chair' && sh.plays) return;
      // 打楽器奏者の譜面台は、自分の楽器（マリンバ・シロフォンなど）の上に出して使うので、自分の楽器との重なりは見ない
      if (sh.kind === 'stand' && sh.plays && ownInstr(sh.it, t)) return;
      const { b, tc } = tInfo.get(t);
      if (apart(sb, b)) return;
      if (tc ? sh.r + tc.r - Math.hypot(sh.x - tc.x, sh.y - tc.y) >= DEPTH : (turned(t) ? circRect(sh, rectOf(t)) : circBox(sh, b)) >= DEPTH) { hits.push({ x0: Math.min(b.x0, sh.x - sh.r), x1: Math.max(b.x1, sh.x + sh.r), y0: Math.min(b.y0, sh.y - sh.r), y1: Math.max(b.y1, sh.y + sh.r) }); who.push(sh.it, t); }
    }); });
    for (let i = 0; i < things.length; i++) for (let j = i + 1; j < things.length; j++) {
      const a = bx.get(things[i]), c = bx.get(things[j]);
      if (apart(a, c)) continue;
      const ca = tInfo.get(things[i]).tc, cc = tInfo.get(things[j]).tc;
      const ti = turned(things[i]), tj = turned(things[j]);
      const hit = ca && cc ? ca.r + cc.r - Math.hypot(ca.x - cc.x, ca.y - cc.y) >= DEPTH
        : ca || cc ? ((ca ? tj : ti) ? circRect(ca || cc, rectOf(ca ? things[j] : things[i])) : circBox(ca || cc, ca ? c : a)) >= DEPTH
        : ti || tj ? rectRect(rectOf(things[i]), rectOf(things[j])) >= DEPTH
        : Math.min(a.x1, c.x1) - Math.max(a.x0, c.x0) >= DEPTH && Math.min(a.y1, c.y1) - Math.max(a.y0, c.y0) >= DEPTH;
      if (hit) { hits.push({ x0: Math.min(a.x0, c.x0), x1: Math.max(a.x1, c.x1), y0: Math.min(a.y0, c.y0), y1: Math.max(a.y1, c.y1) }); who.push(things[i], things[j]); }
    }
    if (hits.length) out.push({ kind: 'overlap', msg: `人や物が重なっています（${hits.length}か所：${names(who, hno)}）。椅子・譜面台・楽器の間をあけてください`, spots: hits });
    // ひな壇の縁にかかっている椅子・譜面台（段の上と床にまたがっている）
    const tiers = doc.items.filter(it => it.type === 'hina');
    const edge = [];
    const tierOf = (x, y) => tiers.filter(t => SS.hinaContains(t, x, y, 0)).sort((a, b) => (b.hgt || 0) - (a.hgt || 0))[0] || null;
    shapes.forEach(sh => {
      if (sh.kind === 'chair' ? SS.tierStraddle(sh.it, tiers) : tiers.some(t => SS.hinaContains(t, sh.x, sh.y, 8) && !SS.hinaContains(t, sh.x, sh.y, -8))) edge.push(sh);
      // 奏者は段の上なのに、譜面台が段から落ちている（段の前の床に立っている）
      else if (sh.kind === 'stand') { const t = tierOf(sh.it.x, sh.it.y); if (t && tierOf(sh.x, sh.y) !== t && !(sh.it2 && tierOf(sh.it2.x, sh.it2.y) !== t)) edge.push(sh); }
    });
    if (edge.length) out.push({ kind: 'tieredge', msg: `ひな壇の縁にかかっています（${edge.length}か所：${names(edge.map(s => s.it), hno)}${edge.some(s => s.kind === 'stand') ? 'の椅子・譜面台' : ''}）。段の上か床に、きちんと置いてください（「✨きれいに整える」でも直せます）`, spots: edge.map(s => ({ x0: s.x - s.r - 6, x1: s.x + s.r + 6, y0: s.y - s.r - 6, y1: s.y + s.r + 6 })) });
  }

  // 台（ひな壇・平台）の上か。m：ふちの余裕（＋で外まで、−で内側だけ）
  function platContains(it, x, y, m) {
    if (it.type === 'hina') return SS.hinaContains(it, x, y, m);
    const s = SS.itemSize(it, {}), a = -((it.rot || 0) * Math.PI) / 180, dx = x - it.x, dy = y - it.y;
    const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
    return Math.abs(lx) <= s.w / 2 + (m || 0) && Math.abs(ly) <= s.h / 2 + (m || 0);
  }
  // 台の中の点（外枠の中を細かく見て、台の上にある点）
  function platSamples(it, b) {
    const out = [];
    for (let i = 0; i <= 12; i++) for (let j = 0; j <= 6; j++) {
      const x = b.x0 + ((b.x1 - b.x0) * i) / 12, y = b.y0 + ((b.y1 - b.y0) * j) / 6;
      if (platContains(it, x, y, -6)) out.push({ x, y });
    }
    return out;
  }
  // 物の形の点（いすは実際の形、ほかは外枠の角と辺の真ん中）
  function shapePts(it, b) {
    if (it.type === 'player') return SS.chairCorners(it);
    const xm = (b.x0 + b.x1) / 2, ym = (b.y0 + b.y1) / 2;
    return [[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1], [xm, b.y0], [xm, b.y1], [b.x0, ym], [b.x1, ym]].map(([x, y]) => ({ x, y }));
  }
  const AUDIO_FLOOR = new Set(['mic', 'micTall', 'monitor', 'cable', 'outlet', 'tap']);
  function physical(doc, items, bx, hno, fg, out) {
    const st = doc.stage;
    const onExt = q => (fg.pit && inBox(q, fg.pit)) || (fg.hanamichi && inBox(q, fg.hanamichi)) || (doc.runways.length > 0 && SS.onRunway(doc.runways, q));
    // 1) 舞台のふちにまたがっている（一部が床の外。床のない所には置けない）
    //    まるごと舞台の外（そで・客席）に置いた物は、わざと置いたものとして数えない
    const off = items.filter(it => {
      if (AUDIO_FLOOR.has(it.type) || it.offstage || (SS.hinaLift && SS.hinaLift(it))) return false;
      const pts = shapePts(it, bx.get(it));
      if (pts.some(onExt)) return false;
      return pts.some(q => R().insideStage(st, q, 6)) && pts.some(q => !R().insideStage(st, q, -8));
    });
    if (off.length) out.push({ kind: 'offedge', msg: `舞台のふちにかかっていて、一部が床の外に出ています（床のない所には置けません）：${names(off, hno)}`, spots: off.map(it => bx.get(it)) });
    // 2) 台（ひな壇・平台）どうしが重なっている（台は同じ場所に2つ置けない。台の上にまるごと乗せた台はよい）
    const plats = items.filter(it => PLATFORM.has(it.type) && !(SS.hinaLift && SS.hinaLift(it)));
    const smp = new Map(plats.map(it => [it, platSamples(it, bx.get(it))]));
    const clash = [], cspots = [];
    for (let i = 0; i < plats.length; i++) for (let j = i + 1; j < plats.length; j++) {
      const a = plats[i], b = plats[j], ba = bx.get(a), bb = bx.get(b);
      if (!overlap(ba, bb, 6)) continue;
      const ai = smp.get(a).filter(q => platContains(b, q.x, q.y, -6)), bi = smp.get(b).filter(q => platContains(a, q.x, q.y, -6));
      if (!ai.length && !bi.length) continue;
      if ((smp.get(a).length && ai.length === smp.get(a).length) || (smp.get(b).length && bi.length === smp.get(b).length)) continue; // まるごと上に乗せてある
      clash.push(a, b);
      cspots.push({ x0: Math.max(ba.x0, bb.x0), x1: Math.min(ba.x1, bb.x1), y0: Math.max(ba.y0, bb.y0), y1: Math.min(ba.y1, bb.y1) });
    }
    if (clash.length) out.push({ kind: 'platform', msg: `ひな壇・平台どうしが重なっています（${cspots.length}か所：${names(clash, hno)}）。台は同じ場所に2つ置けません。くっつけて並べてください`, spots: cspots });
    // 3) 段と段（台と台）のあいだのすき間：3〜40cm は足がはまる・いすの脚が落ちる（くっつけるか、45cm以上あけて通路に）
    const gaps = [], gspots = [];
    const straight = it => !(it.type === 'hina' && SS.hinaArc && SS.hinaArc(it)) && Math.abs(((((it.rot || 0) % 90) + 90) % 90)) < 1;
    for (let i = 0; i < plats.length; i++) for (let j = i + 1; j < plats.length; j++) {
      const a = plats[i], b = plats[j];
      if (!straight(a) || !straight(b)) continue;
      const A = bx.get(a), B = bx.get(b);
      const gx = Math.max(B.x0 - A.x1, A.x0 - B.x1), gy = Math.max(B.y0 - A.y1, A.y0 - B.y1);
      const ox = Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0), oy = Math.min(A.y1, B.y1) - Math.max(A.y0, B.y0);
      const g = gx > 3 && gx <= 40 && oy >= 45 ? gx : gy > 3 && gy <= 40 && ox >= 45 ? gy : 0;
      if (!g) continue;
      gaps.push(a, b);
      gspots.push(gx > 3 && gx <= 40 && oy >= 45 ? { x0: Math.min(A.x1, B.x1) - 6, x1: Math.max(A.x0, B.x0) + 6, y0: Math.max(A.y0, B.y0), y1: Math.min(A.y1, B.y1) } : { x0: Math.max(A.x0, B.x0), x1: Math.min(A.x1, B.x1), y0: Math.min(A.y1, B.y1) - 6, y1: Math.max(A.y0, B.y0) + 6 });
    }
    if (gaps.length) out.push({ kind: 'gap', msg: `段と段のあいだに、足やいすの脚が落ちるすき間（3〜40cm）があります（${gspots.length}か所：${names(gaps, hno)}）。くっつけるか、45cm以上あけてください`, spots: gspots });
  }

  // 段の4つの辺のどこかに、幅 PATH_W・奥行 PATH_W の空いた床（または同じ高さの段）があるか
  function hasPath(p, stage, all, bx) {
    const b = p.b, W = PATH_W;
    const sides = [
      { len: b.x1 - b.x0, rect: t => ({ x0: b.x0 + t, x1: b.x0 + t + W, y0: b.y1, y1: b.y1 + W }) }, // 前
      { len: b.x1 - b.x0, rect: t => ({ x0: b.x0 + t, x1: b.x0 + t + W, y0: b.y0 - W, y1: b.y0 }) }, // 後ろ
      { len: b.y1 - b.y0, rect: t => ({ x0: b.x0 - W, x1: b.x0, y0: b.y0 + t, y1: b.y0 + t + W }) }, // 下手側
      { len: b.y1 - b.y0, rect: t => ({ x0: b.x1, x1: b.x1 + W, y0: b.y0 + t, y1: b.y0 + t + W }) }, // 上手側
    ];
    const others = all.filter(it => it !== p.it);
    return sides.some(sd => {
      if (sd.len < W) return false;
      for (let t = 0; t <= sd.len - W + 0.1; t += 10) {
        const r = sd.rect(Math.min(t, sd.len - W));
        if (!onStage(stage, r)) continue;
        const blocked = others.some(it => {
          if (!overlap(bx.get(it), r, 1)) return false;
          // 同じ高さの段は、そのまま続く床なので通れる
          if (PLATFORM.has(it.type)) return Math.abs(hgtOf(it) - p.h) > 1;
          return true;
        });
        if (!blocked) return true;
      }
      return false;
    });
  }
})(window.SS);
