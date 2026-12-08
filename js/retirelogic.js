/*
  退職者の一覧・退職可能性リストの集計と絞り込み（画面に依存しない部分）。画面は js/pages/retire.js。テスト：tests/retire.test.js
  どちらの一覧も、月・日付（期間）・国籍・日本人CS・外国人CS・企業・分野などで絞り込める（セグメント）。
  日付の基準：退職者＝退職日／退職可能性リスト＝「退職可能性を入れた日」または「退職予定日」を選べる。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  const R = (TK.retLogic = {});

  const D8 = function (v) { return /^\d{4}\/\d{2}\/\d{2}$/.test(String(v || '')) ? String(v) : ''; };
  const trim = function (v) { return String(v == null ? '' : v).trim(); };
  const slash = function (v) { return String(v || '').trim().replace(/-/g, '/'); };
  R.RISKS = ['高', '中', '低', '要観察'];
  R.UNASSIGNED = '未割当';
  const RANK = { '高': 0, '中': 1, '要観察': 2, '低': 3 };   // リストの並び（危ない順）

  /** 在籍期間（月数）。勤務開始日〜終了日の満月数。どちらか無い・終了が開始より前は null */
  R.tenureMonths = function (startD, endD) {
    const s = D8(startD), e = D8(endD);
    if (!s || !e || e < s) return null;
    return (Number(e.slice(0, 4)) - Number(s.slice(0, 4))) * 12 + (Number(e.slice(5, 7)) - Number(s.slice(5, 7))) - (Number(e.slice(8, 10)) < Number(s.slice(8, 10)) ? 1 : 0);
  };

  const base = function (w) {
    return { w: w, id: w.id, name: w.n, co: trim(w.co), nat: trim(w.nat), ind: trim(w.ind), cs: trim(w.cs), coord: trim(w.coord), startD: D8(w.startD), caution: trim(w.caution) };
  };
  /** 退職者の一覧（退職済）。退職日の新しい順（退職日が空は最後）。d＝退職日 */
  R.retired = function (ws) {
    return (ws || []).filter(function (w) { return w.st === '退職済'; }).map(function (w) {
      const it = base(w); it.d = D8(w.retD); it.tenure = R.tenureMonths(w.startD, w.retD);
      it.go2 = trim(w.go2) === '2号変更'; it.tj = trim(w.tjSt); it.tjCo = trim(w.tjCo);
      return it;
    }).sort(function (a, b) { return (b.d || '').localeCompare(a.d || '') || String(a.name).localeCompare(String(b.name), 'ja'); });
  };
  /** 退職可能性のある人（退職済でなく、退職可能性が 高・中・低・要観察 のいずれか）。高→中→要観察→低、同じなら入力日の新しい順。riskD＝入力日／planD＝退職予定日（退職日が基準日より後） */
  R.risky = function (ws, today) {
    const t = String(today || '');
    return (ws || []).filter(function (w) { return w.st !== '退職済' && R.RISKS.indexOf(trim(w.risk)) >= 0; }).map(function (w) {
      const it = base(w); it.risk = trim(w.risk); it.riskD = D8(w.riskD);
      it.planD = D8(w.retD) && (!t || D8(w.retD) > t) ? D8(w.retD) : '';
      it.st = w.st; it.vExp = D8(w.vExp);
      return it;
    }).sort(function (a, b) { return RANK[a.risk] - RANK[b.risk] || (b.riskD || '').localeCompare(a.riskD || '') || String(a.name).localeCompare(String(b.name), 'ja'); });
  };

  /**
    絞り込み。f：{ basis（日付の項目名。既定 d）, ym（'YYYY/MM'）, from・to（日付。'YYYY-MM-DD' でも可）, nat, ind, cs（日本人CS）, coord（外国人CS。「未割当」は担当が空）, co, risk, q }
    日付・月を指定したときは、その日付が空の人は出さない。空の項目は絞らない
  */
  R.filter = function (items, f) {
    f = f || {};
    const key = f.basis || 'd', ym = slash(f.ym), from = slash(f.from), to = slash(f.to);
    const q = trim(f.q).normalize('NFKC').replace(/[\s\u3000]/g, '').toLowerCase();
    return items.filter(function (it) {
      const d = it[key] || '';
      if ((ym || from || to) && !d) return false;
      if (ym && d.slice(0, 7) !== ym) return false;
      if (from && d < from) return false;
      if (to && d > to) return false;
      if (f.nat && it.nat !== f.nat) return false;
      if (f.ind && it.ind !== f.ind) return false;
      if (f.cs && it.cs !== f.cs) return false;
      if (f.coord && (f.coord === R.UNASSIGNED ? it.coord !== '' : it.coord !== f.coord)) return false;
      if (f.co && it.co !== f.co) return false;
      if (f.risk && it.risk !== f.risk) return false;
      if (q && [it.name, it.co, it.id, it.caution, it.tjCo].join(' ').normalize('NFKC').replace(/[\s\u3000]/g, '').toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  };
  /** 月の候補（'YYYY/MM'。新しい順）。日付の項目 key（既定 d） */
  R.months = function (items, key) {
    const s = {}; items.forEach(function (it) { const d = it[key || 'd'] || ''; if (d) s[d.slice(0, 7)] = 1; });
    return Object.keys(s).sort().reverse();
  };
  /** 絞り込みの候補（空を除く・五十音順）。coord のときは、担当が空の人がいれば「未割当」も出す */
  R.options = function (items, key) {
    const s = {}; let blank = false;
    items.forEach(function (it) { if (it[key]) s[it[key]] = 1; else blank = true; });
    const out = Object.keys(s).sort(function (a, b) { return a.localeCompare(b, 'ja'); });
    if (key === 'coord' && blank) out.push(R.UNASSIGNED);
    return out;
  };
  /** 数のまとめ。退職者：{ n, go2, real（2号変更を除く）, avg（平均在籍月数・小数1桁。分からなければ null）, within3（在籍3か月未満） } */
  R.summaryRetired = function (items) {
    const t = items.map(function (it) { return it.tenure; }).filter(function (x) { return x != null; });
    const go2 = items.filter(function (it) { return it.go2; }).length;
    return { n: items.length, go2: go2, real: items.length - go2, avg: t.length ? Math.round(t.reduce(function (a, b) { return a + b; }, 0) / t.length * 10) / 10 : null, within3: t.filter(function (x) { return x < 3; }).length };
  };
  /** 退職可能性リストのまとめ：{ n, 高, 中, 低, 要観察 } */
  R.summaryRisk = function (items) {
    const o = { n: items.length }; R.RISKS.forEach(function (r) { o[r] = items.filter(function (it) { return it.risk === r; }).length; });
    return o;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = R;
})();
