/*
  就業者管理表の「行の色」（自分だけに反映）の判定。画面を使わない部分だけを切り出してある（テスト：tests/rowcolor.test.js）。
  保存先と画面は js/app.js（ログインしたメールアドレスごとに、このブラウザへ保存。他の人の画面は変わらない）。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  const R = (TK.rowColor = {});

  /** 選べる色（薄い色だけ。数色）。bg は css/style.css の .rc-○○ と同じ色にそろえる */
  R.PALETTE = [
    { k: 'pink', label: 'ピンク', bg: '#FDE6EA' },
    { k: 'orange', label: 'オレンジ', bg: '#FDEBD3' },
    { k: 'green', label: 'グリーン', bg: '#E2F3DF' },
    { k: 'blue', label: 'ブルー', bg: '#E0ECFA' },
    { k: 'purple', label: 'パープル', bg: '#ECE5F7' }
  ];
  R.valid = function (k) { return R.PALETTE.some(function (p) { return p.k === k; }); };
  R.bg = function (k) { const p = R.PALETTE.filter(function (x) { return x.k === k; })[0]; return p ? p.bg : ''; };

  /** 保存されていた値を、{ 就業者ID: 色 } だけに整える（壊れた値・知らない色は捨てる） */
  R.clean = function (m) {
    const out = Object.create(null);   // __proto__ などの特殊な名前でも壊れないように
    if (m && typeof m === 'object' && !Array.isArray(m)) {
      Object.keys(m).forEach(function (id) { if (id && R.valid(m[id])) out[id] = m[id]; });
    }
    return out;
  };
  /** 1人の色を変えた新しい一覧を返す（元は変えない）。色が空・知らない色なら、その人の色を外す */
  R.set = function (m, id, k) {
    const out = R.clean(m);
    if (!id) return out;
    if (R.valid(k)) out[id] = k; else delete out[id];
    return out;
  };
  /** 行に付ける class（色なしは空） */
  R.cls = function (m, id) { return m && Object.prototype.hasOwnProperty.call(m, id) && R.valid(m[id]) ? 'rc-' + m[id] : ''; };
})();
