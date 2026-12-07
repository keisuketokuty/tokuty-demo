/* 共通の小さな道具 */
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});

  /** HTMLに埋め込む文字列を安全にする（必ず通す） */
  TK.h = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  const p2 = function (n) { return ('0' + n).slice(-2); };
  TK.p2 = p2;

  /** 日付は「YYYY/MM/DD」の文字列で扱う（スプレッドシートと同じ形式） */
  TK.fmtYMD = function (d) { return d.getFullYear() + '/' + p2(d.getMonth() + 1) + '/' + p2(d.getDate()); };
  TK.today = function () { return TK.fmtYMD(new Date()); };
  TK.parse = function (s) {
    const m = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(s || '');
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
  };
  TK.addDays = function (s, n) { const d = TK.parse(s); d.setDate(d.getDate() + n); return TK.fmtYMD(d); };
  /** b - a の日数（bが後ならプラス）。どちらかが日付でなければ null */
  TK.diffDays = function (a, b) {
    const x = TK.parse(a), y = TK.parse(b);
    return x && y ? Math.round((y - x) / 86400000) : null;
  };

  TK.uniq = function (a) {
    return Array.from(new Set(a.filter(Boolean))).sort(function (x, y) { return String(x).localeCompare(String(y), 'ja'); });
  };

  /** 画面の好み（表示項目など）をこのブラウザにだけ保存する。保存できなくても動く */
  TK.store = {
    get: function (k, def) {
      try { const v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; }
    },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 何もしない */ } }
  };

  TK.toast = function (t) {
    const e = document.getElementById('toast');
    e.textContent = t; e.style.display = 'block';
    clearTimeout(TK.toast.t);
    TK.toast.t = setTimeout(function () { e.style.display = 'none'; }, 2600);
  };
})();
