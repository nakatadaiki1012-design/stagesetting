/* 並べる・整える計算 */
window.SS = window.SS || {};

(function (SS) {
  const G = {};
  const DEG = 180 / Math.PI;

  // 角度: 指揮者から見て真後ろ(舞台奥)が0、左がマイナス、右がプラス（ラジアン）
  G.polar = function (p, c) {
    const dx = p.x - c.x, dy = c.y - p.y;
    return { r: Math.hypot(dx, dy), t: Math.atan2(dx, dy) };
  };
  G.fromPolar = function (r, t, c) {
    return { x: c.x + r * Math.sin(t), y: c.y - r * Math.cos(t) };
  };
  // 回転角（度）: 0 = 客席（下）向き
  G.faceAngle = function (p, target) {
    const dx = target.x - p.x, dy = target.y - p.y;
    if (Math.hypot(dx, dy) < 1) return 0;
    return Math.atan2(-dx, dy) * DEG;
  };

  const mean = a => a.reduce((s, v) => s + v, 0) / (a.length || 1);
  const std = a => { const m = mean(a); return Math.sqrt(mean(a.map(v => (v - m) ** 2))); };
  G.mean = mean;

  // 1次元のクラスタリング（値が近いもの同士を同じ列とみなす）
  G.cluster1D = function (items, key, gap) {
    const sorted = items.slice().sort((a, b) => key(a) - key(b));
    const rows = [];
    let cur = [];
    let last = null;
    for (const it of sorted) {
      const v = key(it);
      if (last !== null && v - last > gap) { rows.push(cur); cur = []; }
      cur.push(it);
      last = v;
    }
    if (cur.length) rows.push(cur);
    return rows;
  };

  // 列の判定（扇形）: 半径でグループ分け
  G.arcRows = function (items, c, gap) {
    return G.cluster1D(items, it => G.polar(it, c).r, gap || 45);
  };
  G.lineRows = function (items, gap) {
    return G.cluster1D(items, it => -it.y, gap || 45); // 前（下）の列から
  };

  /**
   * 1つの列に、同じ横位置（s）に前後2人がいるとき：本当は2つの列なので、前後（r）のいちばん大きなすき間で分ける。
   * （ざっくり置いた図で、列と列が近すぎてつながってしまったとき。そのまま1列にそろえると、2人が同じ所に重なる）
   * rows：列の配列、rk(it)：前後の位置、sk(it, row)：横の位置。minGap：となりとの間隔
   */
  G.splitStacked = function (rows, rk, sk, minGap) {
    const out = [];
    const work = rows.slice();
    while (work.length) {
      const row = work.shift();
      if (row.length < 2) { out.push(row); continue; }
      const ss = row.map(it => sk(it, row)), rs = row.map(rk);
      let stacked = false;
      for (let i = 0; i < row.length && !stacked; i++) for (let j = i + 1; j < row.length; j++) {
        if (Math.abs(ss[i] - ss[j]) < minGap * 0.45 && Math.abs(rs[i] - rs[j]) > 22) { stacked = true; break; }
      }
      if (!stacked) { out.push(row); continue; }
      const sorted = row.map((it, i) => ({ it, r: rs[i] })).sort((a, b) => a.r - b.r);
      let bi = -1, bg = 0;
      for (let i = 1; i < sorted.length; i++) { const g = sorted[i].r - sorted[i - 1].r; if (g > bg) { bg = g; bi = i; } }
      if (bi < 0 || bg < 12) { out.push(row); continue; }
      work.unshift(sorted.slice(0, bi).map(o => o.it), sorted.slice(bi).map(o => o.it));
    }
    const m = r => mean(r.map(rk));
    return out.sort((a, b) => m(a) - m(b));
  };
  const arcS = (c) => (it, row) => { const R = mean(row.map(q => G.polar(q, c).r)); return G.polar(it, c).t * R; };
  // 扇形の列（同じ所に前後2人いる列は分ける）
  G.arcRowsSplit = function (items, c, minGap) {
    return G.splitStacked(G.arcRows(items, c), it => G.polar(it, c).r, arcS(c), minGap || 62);
  };
  // 横一列の列（前の列から）
  G.lineRowsSplit = function (items, minGap) {
    return G.splitStacked(G.lineRows(items), it => -it.y, it => it.x, minGap || 62);
  };
  /**
   * 床の人の列を見つける（扇形か横一列かを見分け、横長の扇はならしてから）。前の列から。戻り値：[[奏者…], …]
   */
  G.floorRows = function (items, c, minGap) {
    if (items.length < 2) return [items.slice()];
    const shape = G.guessShape(items, c);
    if (shape !== 'arc') return G.lineRowsSplit(items, minGap);
    const ex = G.fitEx(items, c);
    const pts = squash(items, c, ex);
    return G.arcRowsSplit(pts, c, minGap).map(r => r.map(q => q.it));
  };

  // 点が多角形の中にあるか（投げ縄選択）
  G.inPolygon = function (p, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  };

  // 扇の横ののび（自動の並べ方は、広い舞台では横長の扇にする）：列がいちばんきれいに分かれる値（1〜1.6）
  const arcErrOf = (items, c) => { const ar = G.arcRows(items, c); return mean(ar.map(r => std(r.map(it => G.polar(it, c).r)))) + ar.length * 2; };
  const squash = (items, c, ex) => items.map(it => ({ x: c.x + (it.x - c.x) / ex, y: it.y, it }));
  G.fitEx = function (items, c) {
    if (items.length < 6) return 1;
    let best = 1, bestE = arcErrOf(items, c);
    for (let ex = 1.1; ex <= 1.61; ex += 0.1) { const e = arcErrOf(squash(items, c, ex), c); if (e < bestE * 0.85) { bestE = e; best = ex; } }
    return best;
  };
  // 扇形っぽいか・直線っぽいか判定
  G.guessShape = function (items, c) {
    if (items.length < 3) return 'arc';
    const ex = G.fitEx(items, c);
    if (ex > 1) items = squash(items, c, ex);
    const ar = G.arcRows(items, c);
    const lr = G.lineRows(items);
    const arcErr = mean(ar.map(r => std(r.map(it => G.polar(it, c).r)))) + ar.length * 2;
    const lineErr = mean(lr.map(r => std(r.map(it => it.y)))) + lr.length * 2;
    return arcErr <= lineErr ? 'arc' : 'line';
  };

  // 席の順番（前の列から、左→右）
  G.seatOrder = function (items, c) {
    const shape = G.guessShape(items, c);
    const rows = shape === 'arc' ? G.arcRows(items, c) : G.lineRows(items);
    const out = [];
    rows.forEach(row => {
      if (shape === 'arc') row.sort((a, b) => G.polar(a, c).t - G.polar(b, c).t);
      else row.sort((a, b) => a.x - b.x);
      out.push(...row);
    });
    return out;
  };

  // 列と列の間隔をそろえる（もともと大体そろっているときだけ）
  function evenRadii(radii) {
    if (radii.length < 3) return radii;
    const gaps = [];
    for (let i = 1; i < radii.length; i++) gaps.push(radii[i] - radii[i - 1]);
    const g = mean(gaps);
    if (std(gaps) > g * 0.35) return radii;
    return radii.map((_, i) => radii[0] + g * i);
  }

  // 1つの列の中で大きくあいている所（パートの切れ目・通路）で分ける
  function segments(vals, minGapV) {
    if (vals.length < 3) return [[0, vals.length - 1]];
    const gaps = [];
    for (let i = 1; i < vals.length; i++) gaps.push(vals[i] - vals[i - 1]);
    const sorted = gaps.slice().sort((a, b) => a - b);
    // ふつうのすき間：小さい方の真ん中（すき間が2つ・4つのとき、大きな切れ目をふつうと見ないように）
    const med = sorted[(sorted.length - 1) >> 1];
    // となりとの間隔の3倍以上あいている所も切れ目（左右に分かれた列を、舞台の真ん中へ集めないように）
    const big = minGapV ? minGapV * 3 : Infinity;
    const segs = [];
    let s = 0;
    for (let i = 1; i < vals.length; i++) {
      if (gaps[i - 1] > med * 1.9 || gaps[i - 1] > big) { segs.push([s, i - 1]); s = i; }
    }
    segs.push([s, vals.length - 1]);
    return segs;
  }

  // 位置 vals(並び済み) を等間隔にする。切れ目は残す。
  function evenOut(vals, center, opt) {
    const segs = segments(vals, opt.minGapV);
    const out = vals.slice();
    const whole = segs.length === 1;
    segs.forEach(([a, b]) => {
      const n = b - a + 1;
      let v0 = vals[a], v1 = vals[b];
      if (whole && opt.symmetric && v0 < center && v1 > center) {
        const s = (Math.abs(center - v0) + Math.abs(v1 - center)) / 2;
        v0 = center - s; v1 = center + s;
      }
      const need = (n - 1) * opt.minGapV;
      if (v1 - v0 < need) { const m = (v0 + v1) / 2; v0 = m - need / 2; v1 = m + need / 2; }
      for (let i = 0; i < n; i++) out[a + i] = n === 1 ? (v0 + v1) / 2 : v0 + ((v1 - v0) * i) / (n - 1);
    });
    return out;
  }

  // 列のばらつき（小さいほどきれいに並んでいる）
  G.rowSpread = function (items, c, shape) {
    const rows = shape === 'arc' ? G.arcRows(items, c) : G.lineRows(items);
    return mean(rows.map(r => std(r.map(it => (shape === 'arc' ? G.polar(it, c).r : it.y)))));
  };

  // 弧のゆるさ：curve 1＝指揮者を中心にした扇形、0 に近づくほど中心を客席側へ遠ざけて、まっすぐに近づける（cm）
  G.arcShift = k => (k >= 0.999 ? 0 : 300 * (1 / Math.max(0.03, k) - 1));

  // 扇形にそろえる。items は指揮者を中心にした扇形の並び（に近いもの）。
  // curve：弧のゆるさ（1＝扇形、0＝まっすぐ）。ゆるくするときは、各列の人がいる辺りを動かさずに半径を大きくする
  G.tidyArc = function (items, c, opt) {
    opt = Object.assign({ symmetric: true, evenRows: true, minGap: 62, face: true, curve: 1 }, opt);
    // 横長の扇：横を縮めて丸い扇としてそろえ、もとの横長にもどす（向きは、もどしてから指揮者へ）
    const ex = opt.ex || (opt.curve >= 0.999 ? G.fitEx(items, c) : 1);
    if (ex > 1) {
      const pts = squash(items, c, ex);
      const n = G.tidyArc(pts, c, Object.assign({}, opt, { ex: 1, face: false, minGap: opt.minGap }));
      pts.forEach(q => { q.it.x = c.x + (q.x - c.x) * ex; q.it.y = q.y; if (opt.face) q.it.rot = G.faceAngle(q.it, c); });
      return n;
    }
    const d1 = G.arcShift(opt.curve);
    // oneRow：選んだ人たちを1列とみなす（同じ所に前後2人いるときだけ分ける）
    const rows = opt.oneRow ? G.splitStacked([items.slice()], it => G.polar(it, c).r, arcS(c), opt.minGap) : opt.noSplit ? G.arcRows(items, c) : G.arcRowsSplit(items, c, opt.minGap);
    // それぞれの列の半径 R と、弧に沿った位置 s
    const info = rows.map(row => {
      const R = Math.max(40, mean(row.map(it => G.polar(it, c).r)));
      const s = row.map(it => Math.atan2(it.x - c.x, c.y - it.y) * R);
      return { row, R, s };
    });
    let radii = info.map(x => x.R);
    if (opt.evenRows) radii = evenRadii(radii);
    info.forEach((x, ri) => {
      const R = Math.max(40, radii[ri]);
      const R1 = R + d1;
      // 動かさない基準の高さ：左右に広がる列は、どの列も扇形の真ん中の 85% の所（列の間隔がほぼ保たれる）。
      // 片側だけの列（上手の低音など）は、その人たちがいる辺り
      const oneSide = x.s.every(v => v > 0) || x.s.every(v => v < 0);
      const sRef = oneSide ? Math.min(R * 1.4, mean(x.s.map(Math.abs))) : R * Math.acos(0.85);
      const yRef = c.y - R * Math.cos(sRef / R);
      const cy = d1 > 0 ? yRef + R1 * Math.cos(sRef / R1) : c.y;
      const pol = x.row.map((it, i) => ({ it, s: x.s[i] })).sort((a, b) => a.s - b.s);
      // 2人で1本の譜面台の組（同じ desk）は、ひとまとまりで等間隔に（2人のあいだは今のまま、55〜80cm）
      const deskOf = p => (p.it.it || p.it).desk;
      const units = [];
      for (let i = 0; i < pol.length; i++) {
        const a = pol[i], b = pol[i + 1];
        if (b && deskOf(a) && deskOf(a) === deskOf(b)) { units.push({ ps: [a, b], s: (a.s + b.s) / 2, h: Math.max(27, Math.min(40, (b.s - a.s) / 2)) }); i++; }
        else units.push({ ps: [a], s: a.s, h: 0 });
      }
      const size = mean(units.map(u => u.ps.length));
      const ss = evenOut(units.map(u => u.s), 0, Object.assign({}, opt, { minGapV: opt.minGap * size }));
      units.forEach((u, i) => u.ps.forEach((p, j) => {
        const th = (ss[i] + (u.ps.length === 2 ? (j ? u.h : -u.h) : 0)) / R1;
        p.it.x = c.x + R1 * Math.sin(th);
        p.it.y = cy - R1 * Math.cos(th);
        if (opt.face) p.it.rot = G.faceAngle(units.length && u.ps.length === 2 ? { x: c.x + R1 * Math.sin(ss[i] / R1), y: cy - R1 * Math.cos(ss[i] / R1) } : p.it, c);
      }));
    });
    return rows.length;
  };

  // 横一列にそろえる
  G.tidyLine = function (items, c, opt) {
    opt = Object.assign({ symmetric: true, evenRows: true, minGap: 62 }, opt);
    const rows = opt.oneRow ? G.splitStacked([items.slice()], it => -it.y, it => it.x, opt.minGap) : opt.noSplit ? G.lineRows(items) : G.lineRowsSplit(items, opt.minGap);
    let ys = rows.map(row => -mean(row.map(it => it.y)));
    if (opt.evenRows) ys = evenRadii(ys);
    rows.forEach((row, ri) => {
      const y = -ys[ri];
      row.sort((a, b) => a.x - b.x);
      const xs = evenOut(row.map(it => it.x), c.x, Object.assign({}, opt, { minGapV: opt.minGap }));
      row.forEach((it, i) => { it.x = xs[i]; it.y = y; it.rot = 0; });
    });
    return rows.length;
  };

  // ---------------------------------------------------------------- ひな壇の上の人を整える
  // 段の中の座標（段の真ん中が原点、+y が段の前）へ／から
  const tierLocal = (t, p) => { const a = -((t.rot || 0) * Math.PI) / 180, dx = p.x - t.x, dy = p.y - t.y; return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) }; };
  const tierWorld = (t, q) => { const a = ((t.rot || 0) * Math.PI) / 180; return { x: t.x + q.x * Math.cos(a) - q.y * Math.sin(a), y: t.y + q.x * Math.sin(a) + q.y * Math.cos(a) }; };
  // vals（並び済み）を等間隔にし、[lo, hi] の中に収める（入りきらないときは間隔を詰める）
  function fitRange(vals, lo, hi, opt) {
    const n = vals.length;
    if (!n) return [];
    if (n === 1) return [Math.max(lo, Math.min(hi, vals[0]))];
    const gap = Math.min(opt.minGap, (hi - lo) / (n - 1));
    let out = evenOut(vals, (lo + hi) / 2, Object.assign({}, opt, { minGapV: gap }));
    const a = out[0], b = out[n - 1];
    if (b - a > hi - lo) out = out.map(v => lo + ((v - a) * (hi - lo)) / (b - a));
    else if (a < lo) out = out.map(v => v + (lo - a));
    else if (b > hi) out = out.map(v => v - (b - hi));
    return out;
  }
  // 列をまとめる：1人だけの列（ふちから乗せた人など）は近い列へ入れる。段の奥行に入る列の数より多ければ、近い列どうしをまとめる
  function mergeRows(rows, key, maxRows) {
    const m = row => mean(row.map(key));
    let changed = true;
    while (changed && rows.length > 1) {
      changed = false;
      const i = rows.findIndex(r => r.length === 1);
      if (i >= 0 && rows.some((r, j) => j !== i && r.length >= 2)) {
        let best = -1;
        rows.forEach((r, j) => { if (j !== i && (best < 0 || Math.abs(m(r) - m(rows[i])) < Math.abs(m(rows[best]) - m(rows[i])))) best = j; });
        rows[best].push(...rows[i]); rows.splice(i, 1); changed = true;
      }
    }
    while (rows.length > maxRows) {
      let bi = 0;
      for (let i = 1; i < rows.length - 1; i++) if (m(rows[i + 1]) - m(rows[i]) < m(rows[bi + 1]) - m(rows[bi])) bi = i;
      rows[bi].push(...rows[bi + 1]); rows.splice(bi + 1, 1);
    }
    return rows.sort((a, b) => m(a) - m(b));
  }

  // 段の前のふちから i 列目（前から）の奏者まで。前の列は譜面台も段に乗るよう76cm、後ろの列は奥のふちから30cm
  function rowDist(i, k, h) {
    const f = Math.max(Math.min(76, h - 30), h / 2 - 12);
    if (k === 1) return f;
    const b = Math.max(f, h - 30);
    return f + ((b - f) * i) / (k - 1);
  }

  /**
   * ひな壇 t の上の奏者 items を、段の上にきちんと並べる（はみ出さない・落ちない）。
   * まっすぐの段：段の向きにまっすぐの列。弧の段：段の弧に沿った列で、指揮者 c の方を向く。
   * 列の数は今の並びから決め、段の奥行の中に等しく割りふる。戻り値：詰めて並べたとき true
   */
  G.tidyOnTier = function (items, t, c, opt) {
    opt = Object.assign({ symmetric: true, minGap: 62 }, opt);
    const EDGE = 32; // 段のふちから椅子の中心まで（椅子の半分＋少し）
    const arc = SS.hinaArc && SS.hinaArc(t);
    let tight = false;
    const lf = SS.hinaLift && SS.hinaLift(t) && !SS.hinaLift(t).rect ? SS.hinaLift(t) : null;
    if (lf) {
      // 迫りの段（U字の帯）：半径で列に分け、帯の弧に沿って等しく並べる
      const dep = Math.min(lf.rOut - lf.rIn, 400);
      const P = items.map(it => Object.assign({ it }, SS.liftUD(lf, it.x, it.y)));
      let rows = mergeRows(G.cluster1D(P, o => o.r, 45), o => o.r, Math.max(1, Math.floor(dep / 70)));
      const k = rows.length;
      rows.forEach((row, i) => {
        const r = lf.rIn + rowDist(i, k, dep);
        const lim = SS.liftHalf(lf, r) - EDGE;
        row.sort((a, b) => a.s - b.s);
        if ((row.length - 1) * opt.minGap > 2 * lim) tight = true;
        const ss = fitRange(row.map(o => o.s * (r / o.r)), -lim, lim, opt);
        row.forEach((o, j) => { const p = SS.liftXY(lf, ss[j], r); o.it.x = p.x; o.it.y = p.y; o.it.rot = G.faceAngle(o.it, c); });
      });
      return tight;
    }
    if (!arc) {
      const L = items.map(it => ({ it, q: tierLocal(t, it) }));
      const h = t.h || 182, w = t.w || 728;
      let rows = mergeRows(G.cluster1D(L, o => -o.q.y, 45), o => -o.q.y, Math.max(1, Math.floor(h / 70))); // 前の列から
      const k = rows.length;
      rows.forEach((row, i) => {
        const y = h / 2 - rowDist(i, k, h);
        row.sort((a, b) => a.q.x - b.q.x);
        if ((row.length - 1) * opt.minGap > w - 2 * EDGE) tight = true;
        const xs = fitRange(row.map(o => o.q.x), -w / 2 + EDGE, w / 2 - EDGE, opt);
        row.forEach((o, j) => { const p = tierWorld(t, { x: xs[j], y }); o.it.x = p.x; o.it.y = p.y; o.it.rot = t.rot || 0; });
      });
      return tight;
    }
    // 弧の段：円の中心 C のまわりの半径と角度で
    const C = tierWorld(t, { x: 0, y: arc.cy });
    const axis = ((t.rot || 0) * Math.PI) / 180; // 段の真ん中の向き
    const P = items.map(it => { const dx = it.x - C.x, dy = C.y - it.y; return { it, r: Math.hypot(dx, dy), a: Math.atan2(dx, dy) - axis }; });
    // （a は段の真ん中からの角度。右回りを＋）
    P.forEach(o => { o.a = Math.atan2(Math.sin(o.a), Math.cos(o.a)); });
    let rows = mergeRows(G.cluster1D(P, o => o.r, 45), o => o.r, Math.max(1, Math.floor(arc.h / 70)));
    const k = rows.length;
    rows.forEach((row, i) => {
      const r = arc.R + rowDist(i, k, arc.h);
      const lim = arc.th / 2 * r - EDGE; // 弧に沿った長さで、真ん中から端まで
      row.sort((a, b) => a.a - b.a);
      if ((row.length - 1) * opt.minGap > 2 * lim) tight = true;
      const ss = fitRange(row.map(o => o.a * r), -lim, lim, opt);
      row.forEach((o, j) => {
        const ang = ss[j] / r + axis;
        o.it.x = C.x + r * Math.sin(ang); o.it.y = C.y - r * Math.cos(ang);
        o.it.rot = G.faceAngle(o.it, c);
      });
    });
    return tight;
  };
  /**
   * ひな壇 t の上の奏者の列（前の列から）。まっすぐの段は段の向きの列、弧の段・迫りの段は弧に沿った列（tidyOnTier と同じ分け方）
   */
  G.tierRows = function (items, t) {
    const lf = SS.hinaLift && SS.hinaLift(t) && !SS.hinaLift(t).rect ? SS.hinaLift(t) : null;
    const arc = !lf && SS.hinaArc && SS.hinaArc(t);
    let key, dep;
    if (lf) { key = it => SS.liftUD(lf, it.x, it.y).r; dep = Math.min(lf.rOut - lf.rIn, 400); }
    else if (arc) { const C = tierWorld(t, { x: 0, y: arc.cy }); key = it => Math.hypot(it.x - C.x, it.y - C.y); dep = arc.h; }
    else { key = it => -tierLocal(t, it).y; dep = t.h || 182; }
    const P = items.map(it => ({ it, k: key(it) }));
    return mergeRows(G.cluster1D(P, o => o.k, 45), o => o.k, Math.max(1, Math.floor(dep / 70))).map(r => r.map(o => o.it));
  };

  // 段のふちから edge より内側へ入れる（打楽器など、列にしない人用）
  G.clampOnTier = function (p, t, edge) {
    const lf = SS.hinaLift && SS.hinaLift(t) && !SS.hinaLift(t).rect ? SS.hinaLift(t) : null;
    if (lf) {
      const u = SS.liftUD(lf, p.x, p.y), r = Math.max(lf.rIn + edge, Math.min(lf.rOut - edge, u.r)), lim = Math.max(0, SS.liftHalf(lf, r) - edge);
      const q = SS.liftXY(lf, Math.max(-lim, Math.min(lim, u.s * (r / u.r))), r);
      p.x = q.x; p.y = q.y;
      return;
    }
    const arc = SS.hinaArc && SS.hinaArc(t);
    if (arc) {
      const C = tierWorld(t, { x: 0, y: arc.cy }), dx = p.x - C.x, dy = C.y - p.y, axis = ((t.rot || 0) * Math.PI) / 180;
      let r = Math.hypot(dx, dy), a = Math.atan2(dx, dy) - axis;
      a = Math.atan2(Math.sin(a), Math.cos(a));
      r = Math.max(arc.R + edge, Math.min(arc.R + arc.h - edge, r));
      const lim = Math.max(0, arc.th / 2 - edge / r);
      a = Math.max(-lim, Math.min(lim, a)) + axis;
      p.x = C.x + r * Math.sin(a); p.y = C.y - r * Math.cos(a);
      return;
    }
    const q = tierLocal(t, p), w = t.w || 728, h = t.h || 182;
    const w2 = tierWorld(t, { x: Math.max(-w / 2 + edge, Math.min(w / 2 - edge, q.x)), y: Math.max(-h / 2 + edge, Math.min(h / 2 - edge, q.y)) });
    p.x = w2.x; p.y = w2.y;
  };
  // 床の人が段にかかっていたら、段から降ろす（いちばん近い前・横のふちの外へ。段の後ろにいる人は後ろへ）
  G.pushOffTier = function (p, t, clear) {
    clear = clear || 30;
    if (!SS.hinaContains(t, p.x, p.y, clear)) return false;
    const lf = SS.hinaLift && SS.hinaLift(t) && !SS.hinaLift(t).rect ? SS.hinaLift(t) : null;
    if (lf) {
      const u = SS.liftUD(lf, p.x, p.y), nr = u.r < (lf.rIn + lf.rOut) / 2 ? Math.max(30, lf.rIn - clear) : lf.rOut + clear;
      const q = SS.liftXY(lf, u.s * (nr / u.r), nr);
      p.x = q.x; p.y = q.y;
      return true;
    }
    const arc = SS.hinaArc && SS.hinaArc(t);
    if (arc) {
      const C = tierWorld(t, { x: 0, y: arc.cy }), dx = p.x - C.x, dy = p.y - C.y, r = Math.hypot(dx, dy) || 1;
      const nr = r < arc.R + arc.h / 2 ? arc.R - clear : arc.R + arc.h + clear;
      const a0 = Math.atan2(dx, -dy) - ((t.rot || 0) * Math.PI) / 180, a = Math.abs(Math.atan2(Math.sin(a0), Math.cos(a0)));
      if (a > arc.th / 2 - 0.02 && Math.abs(r - (arc.R + arc.h / 2)) < arc.h / 2) return false; // 端の横：そのまま
      p.x = C.x + (dx / r) * nr; p.y = C.y + (dy / r) * nr;
      return true;
    }
    const q = tierLocal(t, p), w = t.w || 728, h = t.h || 182;
    const exits = [
      { d: h / 2 + clear - q.y, to: { x: q.x, y: h / 2 + clear } }, // 前へ
      { d: q.x + w / 2 + clear, to: { x: -w / 2 - clear, y: q.y } }, // 下手へ
      { d: w / 2 + clear - q.x, to: { x: w / 2 + clear, y: q.y } }, // 上手へ
    ];
    if (q.y < 0) exits.push({ d: q.y + h / 2 + clear, to: { x: q.x, y: -h / 2 - clear } }); // 後ろ半分の人は後ろへも
    const best = exits.reduce((a, b) => (b.d < a.d ? b : a));
    const w2 = tierWorld(t, best.to);
    p.x = w2.x; p.y = w2.y;
    return true;
  };

  // 重なりを直す（少しずつ押し広げる）
  G.fixOverlap = function (items, minD, fixed) {
    fixed = fixed || [];
    for (let iter = 0; iter < 60; iter++) {
      let moved = false;
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i], b = items[j];
          let dx = b.x - a.x, dy = b.y - a.y;
          let d = Math.hypot(dx, dy);
          if (d < minD) {
            if (d < 0.01) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d = Math.hypot(dx, dy); }
            const push = (minD - d) / 2 + 0.2;
            a.x -= (dx / d) * push; a.y -= (dy / d) * push;
            b.x += (dx / d) * push; b.y += (dy / d) * push;
            moved = true;
          }
        }
      }
      // 動かさない人（fixed）と近すぎる人は、その人だけを離す
      items.forEach(a => fixed.forEach(b => {
        if (a === b) return;
        let dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy);
        if (d >= minD) return;
        if (d < 0.01) { dx = 0; dy = -1; d = 1; }
        const push = minD - d + 0.2;
        a.x += (dx / d) * push; a.y += (dy / d) * push;
        moved = true;
      }));
      if (!moved) break;
    }
  };

  // 扇形・直線の座席を作る
  G.generate = function (rowCounts, opt, c) {
    const out = [];
    rowCounts.forEach((n, ri) => {
      if (!(n > 0)) return;
      const R = opt.r0 + ri * opt.gap;
      if (opt.shape === 'line') {
        const y = c.y - R;
        const w = (n - 1) * opt.spacing;
        for (let i = 0; i < n; i++) out.push({ x: c.x - w / 2 + i * opt.spacing, y, rot: 0, row: ri });
      } else {
        let span = ((n - 1) * opt.spacing) / R;
        const maxSpan = Math.PI * 0.95;
        if (span > maxSpan) span = maxSpan;
        for (let i = 0; i < n; i++) {
          const t = n === 1 ? 0 : -span / 2 + (span * i) / (n - 1);
          const p = G.fromPolar(R, t, c);
          out.push({ x: p.x, y: p.y, rot: G.faceAngle(p, c), row: ri });
        }
      }
    });
    return out;
  };

  // "Fl×4, Ob×2, Cl1" → ['Fl','Fl','Fl','Fl','Ob','Ob','Cl1']
  G.parseSpec = function (text) {
    const out = [];
    String(text || '').split(/[,、，\n\/]+/).forEach(tok => {
      tok = tok.trim();
      if (!tok) return;
      const m = /^(.+?)\s*(?:[×xX*＊]\s*(\d+)|\s(\d+)人?)$/.exec(tok);
      if (m) {
        const n = parseInt(m[2] || m[3], 10);
        for (let i = 0; i < Math.min(n, 200); i++) out.push(m[1].trim());
      } else {
        out.push(tok);
      }
    });
    return out;
  };

  // セクター（扇の一部）に奏者を並べる：テンプレート作成用
  G.sector = function (label, count, t0deg, t1deg, r0, rowGap, perRow, c, spacing) {
    const res = [];
    let left = count, row = 0;
    spacing = spacing || 72;
    while (left > 0 && row < 20) {
      const R = r0 + row * rowGap;
      const t0 = t0deg / DEG, t1 = t1deg / DEG;
      const fit = Math.max(1, Math.floor((Math.abs(t1 - t0) * R) / spacing));
      const n = Math.min(left, perRow || fit, fit);
      for (let i = 0; i < n; i++) {
        const t = n === 1 ? (t0 + t1) / 2 : t0 + ((t1 - t0) * (i + 0.5)) / n;
        const p = G.fromPolar(R, t, c);
        res.push({ type: 'player', label, x: p.x, y: p.y, rot: G.faceAngle(p, c) });
      }
      left -= n; row++;
    }
    return res;
  };

  SS.geo = G;
})(window.SS);
