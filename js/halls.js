/* 神奈川県・東京都のホールのステージ寸法（単位 m）
 *
 * 音響反射板（反響板）を置いたときの「演奏に使える広さ」を使います。
 * 反射板を置くと、舞台は「前が広く奥がせまい台形」になるのがふつうです。
 *   fw: 前の幅（客席側） bw: 奥の幅（正面反射板の幅） d: 奥行
 *   stage: 舞台全体の寸法（参考）
 *   q: 'shell'   = 反射板設置時の寸法が公開されていたもの
 *      'concert' = コンサート専用ホール・コンサート形式の寸法が公開されていたもの
 * 反射板設置時（またはコンサート形式）の寸法が公開されていて、確かめられたホールだけを載せます。
 * 舞台全体の寸法から推定したホール（前は 'est'・'approx'）は、まちがった広さで並べてしまうので外しました。
 * 奥の幅（bw）が公開されていないときは、前の幅×0.72 で推定します（note にそう書きます）。
 * ※本番前に、必ずホールの「反射板設置時の舞台図面」で確認してください。
 *
 * ホールの設備（任意・単位 m）。図面などで確かめた値だけを書きます。分からないものは書かない
 * （書かなかったものは図に描かず、確認もしません。今はどのホールにも入っていません）。
 *   fixtures: {
 *     shell: 0.5,                         反射板の位置（舞台の奥のふちから前へ）
 *     curtain: 1.2,                       緞帳線（舞台の前のふちから奥へ）
 *     proscenium: { y: 0.8, w: 18 },      プロセニアム（前のふちから奥へ・間口）
 *     lifts: [{ x: 4, y: 6, w: 3, h: 2, name: '1番' }],  迫り（下手の端から・奥のふちから・幅・奥行・名前）
 *     pit: { depth: 3, w: 16 },           オーケストラピットのふた（前へ出る長さ・幅。幅を書かなければ舞台の幅）
 *     hanamichi: { x: 2, w: 1.8, len: 15 }, 花道（中心の位置＝下手の端から・幅・長さ）
 *     doors: [{ side: 'L', y: 3, w: 1.8 }], 出入り口（L＝下手・R＝上手、奥のふちから扉の真ん中まで・扉の幅）
 *   }
 */
window.SS = window.SS || {};

(function (SS) {
  const raw = [
    // ---------------- 神奈川県 ----------------
    // ミューザ：ホールの舞台平面図（1:100）から読み取った形。前のふちは中央が平らな浅いV字、奥の左右は斜めの壁。
    //   pts＝角の点（m、奥の下手の角から時計回り）。rings＝円形の迫り。arcs＝[中心の奥行, 半径]の半円で、中心の高さからはまっすぐ前の帯の前のふちまで下りる。
    //   band＝前の帯（舞台の真ん中の線からの距離 uIn〜uOut の所の、奥のふち back・前のふち front の奥行）
    { pref: '神奈川', name: 'ミューザ川崎シンフォニーホール', fw: 20.96, d: 14, shape: 'poly', q: 'plan',
      pts: [[5.72, 0], [15.24, 0], [20.24, 5.94], [20.52, 7.17], [20.96, 13.23], [12.52, 14], [8.44, 14], [0, 13.23], [0.44, 7.17], [0.72, 5.94]],
      fixtures: { rings: { arcs: [[12.01, 4.31], [12.0, 5.57], [12.21, 7.03], [12.28, 8.34], [12.27, 9.84]], band: { uIn: 4.31, uOut: 9.84, back: [10.58, 10.12], front: [12.78, 12.33] } } },
      note: 'ホールの舞台平面図（1:100）から読み取った形・円形の迫り（幅20.96m・奥行14.0m・奥の壁9.52m）', src: 'https://www.kawasaki-sym-hall.jp/about/muza/' },
    { pref: '神奈川', name: '神奈川県立音楽堂', fw: 19.4, bw: 19.4, d: 8.6, q: 'concert', note: 'コンサート専用。奥行7.4m（張り出し舞台使用時8.6m）', src: 'https://www.kanagawa-ongakudo.com/about' },
    { pref: '神奈川', name: 'やまと芸術文化ホール メインホール', fw: 18, d: 11, q: 'shell', note: '音響反射板使用時 最大間口18m・奥行11m（奥の幅は推定）', src: 'https://yamato-bunka.jp/hall/' },
    { pref: '神奈川', name: '鎌倉芸術館 大ホール', fw: 18, d: 13.5, q: 'shell', note: '音響反射板設置時 開口18m・奥行13.5m（鎌倉市の資料。奥の幅は推定）', src: 'https://www.city.kamakura.kanagawa.jp/b-shisetsu/documents/kamagei-gaibuhyoukakekka.pdf' },
    // ハーモニーホール座間：反射板の内側（奥の幅11.7m・プロセニアムまで約9.3m）＋プロセニアムより前の前舞台（中央で約5.0m）。
    //   高校吹奏楽祭の要項の配置図（ひな壇の幅10.8m を目盛りに）と、ホールの舞台図面から読み取った形。指揮台はプロセニアムの線の上
    { pref: '神奈川', name: 'ハーモニーホール座間 大ホール', fw: 20.8, d: 14.3, shape: 'poly', q: 'plan', podiumGap: 5.0,
      pts: [[4.55, 0], [16.25, 0], [19.5, 9.0], [19.3, 9.3], [20.8, 11.1], [20.15, 13.26], [17.5, 13.84], [10.4, 14.33], [3.3, 13.84], [0.65, 13.26], [0, 11.1], [1.5, 9.3], [1.3, 9.0]],
      note: '反射板の内側（奥の幅11.7m・プロセニアムまで約9.3m）と前舞台（約5m）。要項の配置図とホールの舞台図面から読み取り。指揮台はプロセニアムの線の上' },
    // カルッツかわさき：ホールの舞台平面図（1:100）から読み取った、反射板の内側（奥の幅15.4m・プロセニアムまで約9.7m）と、その前の舞台のふち（中央で約1.1m）。
    //   プロセニアムの間口19.8m・舞台の奥行17.5m（反射板を使わないとき）
    { pref: '神奈川', name: 'カルッツかわさき ホール', fw: 19.56, d: 10.8, shape: 'poly', q: 'plan',
      pts: [[2.13, 0], [17.55, 0], [19.56, 9.7], [17.93, 10.8], [1.68, 10.8], [0, 9.7]],
      // 舞台全体（袖・反射板の裏を含む床。幅約30.7m・プロセニアムまで奥行17.5m）
      house: [[-6.27, -7.92], [24.41, -7.92], [24.41, 9.7], [-6.27, 9.7]],
      note: '反射板の内側（奥の幅15.4m・プロセニアムまで約9.7m）と前の舞台のふち。ホールの舞台平面図（1:100）から読み取り' },
    { pref: '神奈川', name: '港南区民文化センター ひまわりの郷', fw: 12.8, bw: 12.8, d: 8.8, q: 'concert', note: 'シューボックス型', src: 'https://himawari-sato.com/facility/hall' },
    // ---------------- 東京都 ----------------
    { pref: '東京', name: '武蔵野市民文化会館 大ホール', fw: 20, bw: 13.5, d: 12.6, q: 'shell', note: '反響板寸法 前幅20m／後幅13.5m／奥行12.6m', src: 'https://www.musashino.or.jp/bunka/1002094/1002099.html' },
    { pref: '東京', name: '調布市グリーンホール 大ホール', fw: 15.8, d: 11, q: 'shell', note: '反響板使用時 間口15.8m・奥行11m（調布市の資料。奥の幅は推定）', src: 'https://www.city.chofu.lg.jp/documents/15913/sankou4.pdf' },
    { pref: '東京', name: '杉並公会堂 大ホール', fw: 19.7, bw: 17, d: 10, q: 'concert', note: 'コンサート形式：幅19.7m（バルコニー部17m）・奥行9.98m', src: 'https://www.suginamikoukaidou.com/rental/lghall-1/' },
    { pref: '東京', name: 'すみだトリフォニーホール 大ホール', fw: 20, bw: 20, d: 13.5, q: 'concert', note: 'コンサート専用のオープンステージ', src: 'https://www.triphony.com/hallguide/hall_b.php' },
    { pref: '東京', name: '三鷹市芸術文化センター 風のホール', fw: 14.6, bw: 14.6, d: 9.6, q: 'concert', note: 'コンサートホール。奥行7.6〜9.6m（昇降床）', src: 'https://mitaka-sportsandculture.or.jp/geibun/info/wind.html' },
  ];

  const r1 = v => Math.round(v * 10) / 10;
  SS.HALLS = raw.map(h => {
    const o = Object.assign({}, h);
    if (o.q === 'est') {
      const [sw, sd] = o.stage;
      o.fw = sw;
      o.bw = r1(sw * 0.68);
      o.d = r1(Math.min(sd, 12.5));
      o.note = `舞台寸法 間口${sw}m×奥行${sd}m から、反射板設置時を推定（要確認）`;
    }
    if (!o.bw) o.bw = r1(o.fw * 0.72);
    return o;
  });
  // ホールの舞台（cm）。ひな形で使う（setHall と同じ形）
  SS.hallStage = function (name) {
    const h = SS.HALLS.find(x => x.name === name);
    if (!h) return null;
    const st = { shape: h.shape || 'shell', w: Math.round(h.fw * 100), bw: Math.round(h.bw * 100), d: Math.round(h.d * 100), hall: h.name };
    if (h.pts) st.pts = h.pts.map(p => [Math.round(p[0] * 100), Math.round(p[1] * 100)]);
    if (h.podiumGap != null) st.podiumGap = Math.round(h.podiumGap * 100);
    if (h.house) st.house = { pts: h.house.map(p => [Math.round(p[0] * 100), Math.round(p[1] * 100)]) };
    return st;
  };
  SS.HALL_Q = { plan: 'ホールの舞台図面から読み取った形', shell: '反射板寸法（公開値）', concert: 'コンサート形式（公開値）', est: '推定値・要確認', approx: '目安（公開寸法なし）・要確認' };
})(window.SS);
