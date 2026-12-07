/*
  表の並べ替え・絞り込み（画面に依存しない部分）。画面側は js/tabletools.js。テスト：tests/table.test.js
  すべての表（一覧）に共通で使う：見出しを押すと並べ替え（昇順→降順→元の順）、表の上の検索・列での絞り込み（セグメント）。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  const T = (TK.tbLogic = {});

  const nf = function (s) { return String(s == null ? '' : s).normalize('NFKC').replace(/[\s\u3000]+/g, ' ').trim(); };
  T.norm = nf;
  /** セルの文字 → 並べ替えの値。{ e:空, n:数（日付・数・割合・「3名」など）, s:文字 } */
  T.parse = function (text) {
    const t = nf(text);
    if (t === '' || /^[—–\-－]+$/.test(t)) return { e: true };
    let m = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/.exec(t);
    if (m) return { n: Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]) };
    m = /^([-+]?\d[\d,]*(?:\.\d+)?)\s*(?:%|名|件|社|日|か月|ヶ月|人|回)?$/.exec(t);
    if (m) return { n: Number(m[1].replace(/,/g, '')) };
    return { s: t.toLowerCase() };
  };
  const cmp = function (a, b) {
    if (a.n != null && b.n != null) return a.n - b.n;
    if (a.n != null) return -1;          // 数・日付 → 文字の順
    if (b.n != null) return 1;
    return String(a.s).localeCompare(String(b.s), 'ja', { numeric: true });
  };
  /** 列の値（文字の配列）→ 並べ替えた後の元の位置の並び。dir：1＝昇順／-1＝降順。空欄は昇順でも降順でも最後。同じ値は元の順 */
  T.order = function (values, dir) {
    const d = dir < 0 ? -1 : 1, p = values.map(T.parse);
    return values.map(function (_, i) { return i; }).sort(function (x, y) {
      const ex = !!p[x].e, ey = !!p[y].e;
      if (ex && ey) return x - y;
      if (ex) return 1;
      if (ey) return -1;
      return cmp(p[x], p[y]) * d || x - y;
    });
  };
  /** 絞り込み。rows＝行ごとのセルの文字の配列、f＝{ q:検索語, col:列番号（-1＝なし）, val:その列の値 }。返す値：行ごとの true（出す）/ false */
  T.filter = function (rows, f) {
    f = f || {};
    const q = nf(f.q).replace(/ /g, '').toLowerCase(), col = f.col == null ? -1 : Number(f.col), val = nf(f.val);
    return rows.map(function (r) {
      if (q && !r.some(function (c) { return nf(c).replace(/ /g, '').toLowerCase().indexOf(q) >= 0; })) return false;
      if (col >= 0 && val !== '' && nf(r[col]) !== val) return false;
      return true;
    });
  };
  /** 列の値の候補（空を除く・重複なし・並べ替え済み）。多すぎる（max超え）ときは null（選択式にしない） */
  T.distinct = function (values, max) {
    const set = {};
    values.forEach(function (v) { const t = nf(v); if (t && !/^[—–\-－]+$/.test(t)) set[t] = 1; });
    const out = Object.keys(set).sort(function (a, b) { return cmp(T.parse(a), T.parse(b)); });
    return out.length > (max || 40) ? null : out;
  };
  /** 並べ替えの状態を次へ：なし → 昇順 → 降順 → なし（別の列を押したら、その列の昇順） */
  T.next = function (cur, col) {
    if (!cur || cur.col !== col) return { col: col, dir: 1 };
    return cur.dir === 1 ? { col: col, dir: -1 } : { col: -1, dir: 1 };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = T;
})();
