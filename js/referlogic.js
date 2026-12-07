/*
  リファラル・転職支援ページの判定（画面に依存しない部分）。テスト：tests/refer.test.js
  リファラル：ユニークコード（＝就業者ID。入社が決まると発行される）を入れると、その就業者の入社決定の月（内定日の月。無ければ勤務開始日の月）が「紹介月」に自動で入る。
  転職支援：退職者の一覧に、ステータス（弊社対応・他社対応・転職せず（帰国）・その他）・転職先企業・担当者を入れる。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  const R = (TK.referLogic = {});

  const nfkc = function (s) { return String(s == null ? '' : s).normalize('NFKC'); };
  const key = function (s) { return nfkc(s).replace(/[\s　]/g, '').toLowerCase(); };

  /* ================= リファラル ================= */
  /** ユニークコードの正規化（全角・空白・大文字小文字をそろえる） */
  R.normCode = function (s) { return nfkc(s).replace(/[\s　]/g, '').toUpperCase(); };
  /** ユニークコードから就業者を探す。なければ null */
  R.findWorker = function (code, workers) {
    const c = R.normCode(code);
    if (!c) return null;
    return (workers || []).filter(function (w) { return R.normCode(w.id) === c; })[0] || null;
  };
  /** 入社決定の月 'YYYY/MM'（内定日の月。内定日が無ければ勤務開始日の月。どちらも無ければ ''） */
  R.monthOf = function (w) {
    const pick = function (v) { const m = /^(\d{4})\/(\d{2})\/\d{2}$/.exec(String((w && v) || '')); return m ? m[1] + '/' + m[2] : ''; };
    return w ? (pick(w.offD) || pick(w.startD)) : '';
  };
  R.monthLabel = function (ym) { const m = /^(\d{4})\/(\d{2})$/.exec(ym || ''); return m ? m[1] + '年' + Number(m[2]) + '月' : ''; };
  /** 1件を、就業者・紹介月つきの形にする。紹介月は、ユニークコードの就業者から自動で決まる（コードが無い・見つからないときは空） */
  R.resolve = function (rec, workers) {
    const w = R.findWorker(rec && rec.code, workers);
    return { rec: rec, w: w, ym: w ? R.monthOf(w) : '' };
  };
  R.resolveAll = function (recs, workers) { return (recs || []).map(function (r) { return R.resolve(r, workers); }); };

  /** 入力の検査。問題があれば理由、なければ ''。existing＝すでにある一覧、selfId＝編集中の1件のID（自分とは重複扱いにしない） */
  R.validate = function (f, existing, workers, selfId) {
    const code = R.normCode(f && f.code);
    if (!String((f && f.co) || '').trim()) return '紹介企業を選んでください';
    if (!String((f && f.by) || '').trim()) return '紹介者名を入力してください';
    if (code) {
      if (!R.findWorker(code, workers)) return 'このユニークコードの就業者が見つかりません（入社が決まって発行されたコードを入力してください。まだ無いときは空のままにできます）';
      if ((existing || []).some(function (r) { return r.id !== selfId && R.normCode(r.code) === code; })) return 'このユニークコードは、すでに登録されています';
    }
    return '';
  };

  /** 年・月ごとのリファラル数（12個）。数えるのは、紹介月が分かる（コードが有効な）もので、就業者が own（担当の一覧）に入っているもの */
  R.countByMonth = function (resolved, ownIds, year) {
    const out = Array(12).fill(0), y = String(year);
    (resolved || []).forEach(function (r) {
      if (!r.w || !r.ym || r.ym.slice(0, 4) !== y || !ownIds[r.w.id]) return;
      out[Number(r.ym.slice(5, 7)) - 1]++;
    });
    return out;
  };

  /* ================= 転職支援 ================= */
  R.STATUSES = ['弊社対応', '他社対応', '転職せず（帰国）', 'その他'];
  R.NONE = '（未設定）';
  /** 退職者の一覧（退職済）。退職日の新しい順（退職日が空は最後） */
  R.retired = function (workers) {
    return (workers || []).filter(function (w) { return w.st === '退職済'; }).sort(function (a, b) {
      return String(b.retD || '').localeCompare(String(a.retD || '')) || String(a.n).localeCompare(String(b.n), 'ja');
    });
  };
  /** 絞り込み。q＝名前・企業・転職先（一部）／status＝ステータス（R.NONE は未設定）／year＝退職した年（'' は全部） */
  R.filter = function (list, f) {
    const q = key(f && f.q), st = f && f.status, yr = f && f.year;
    return list.filter(function (w) {
      if (q && key(w.n).indexOf(q) < 0 && key(w.co).indexOf(q) < 0 && key(w.tjCo).indexOf(q) < 0) return false;
      if (st && (st === R.NONE ? String(w.tjSt || '').trim() !== '' : String(w.tjSt || '') !== st)) return false;
      if (yr && String(w.retD || '').slice(0, 4) !== String(yr)) return false;
      return true;
    });
  };
  /** ステータスごとの人数（一覧 list の中で）。未設定も数える */
  R.tally = function (list) {
    const o = {}; R.STATUSES.forEach(function (s) { o[s] = 0; }); o[R.NONE] = 0;
    list.forEach(function (w) { const s = String(w.tjSt || '').trim(); if (o[s] != null && s !== R.NONE) o[s]++; else o[R.NONE]++; });
    return o;
  };
  /** 退職日に出てくる年（新しい順）。絞り込みの選択肢用 */
  R.years = function (list) {
    const set = {}; list.forEach(function (w) { const y = String(w.retD || '').slice(0, 4); if (/^\d{4}$/.test(y)) set[y] = 1; });
    return Object.keys(set).sort().reverse();
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = R;
})();
