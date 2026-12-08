/*
  業務ルール（計算・判定）。
  ※ 判定ルールは暫定。ユーザー確認後に確定する（docs/要件メモ_管理項目.md の未確認事項を参照）。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});

  TK.STATUSES = ['就業前', '在籍中', '退職済'];
  TK.DEFAULT_STATUSES = ['就業前', '在籍中']; // 一覧の初期表示（退職済は隠す）

  /** 在籍状況：退職日が基準日以前 or 退職済の印 → 退職済 / 勤務開始日が基準日より後（未入力含む）→ 就業前 / それ以外 → 在籍中 */
  TK.statusOf = function (w, today) {
    if (w.retFlag === '済' || (w.retD && w.retD <= today)) return '退職済';
    if (!w.startD || w.startD > today) return '就業前';
    return '在籍中';
  };

  /** ビザ期限まで（日）＝ ビザ期限 − 基準日。退職済・期限未入力は空 */
  TK.visaLeftOf = function (w, today) {
    if (w.st === '退職済' || !w.vExp) return '';
    const d = TK.diffDays(today, w.vExp);
    return d == null ? '' : d;
  };

  function dd(a, b) { const d = TK.diffDays(a, b); return d == null ? '' : d; }

  /** 四半期（1〜4）に含まれる月別列のキー。Q1=m01〜m03 … Q4=m10〜m12 */
  TK.quarterMonthKeys = function (q) {
    return [1, 2, 3].map(function (i) { return 'm' + ('0' + ((q - 1) * 3 + i)).slice(-2); });
  };
  /** 就業者面談日の四半期 ＝ PFの値と、その四半期の月別入力のうち最新の日付（YYYY/MM/DD は文字列比較で新旧が分かる） */
  function latestQuarter(w, q) {
    if (!w._qb) w._qb = {};
    if (!(q in w._qb)) w._qb[q] = w['q' + q + 'w'] || '';      // 最初に見たPFの値を控える（月別入力を消したら元に戻せる）
    return TK.quarterMonthKeys(q).reduce(function (best, k) { return w[k] && TK.parse(w[k]) && w[k] > best ? w[k] : best; }, w._qb[q]);
  }

  /** 取得・編集した就業者データに、システム側の計算項目を付け直す（日付を直したら日数も変わる） */
  TK.prep = function (rows, today) {
    rows.forEach(function (w) {
      [1, 2, 3, 4].forEach(function (q) { w['q' + q + 'w'] = latestQuarter(w, q); });
      w.st = TK.statusOf(w, today);
      if (TK.vaLogic && TK.vaLogic.applyPlan) TK.vaLogic.applyPlan(w);   // 在籍中の人の「申請するビザ種別」（ビザ申請管理のルール）
      w.vLeft = TK.visaLeftOf(w, today);
      w.dOffCond = dd(w.offD, w.condD);                 // 内定日 → 雇用条件書確定日
      w.dOffNow = dd(w.offD, today);                    // 内定日 → 本日
      w.dOffApply = dd(w.offD, w.vApplyD);              // 内定日 → ビザ申請日
      w.dApplyGrant = dd(w.vApplyD, w.vGrantD);         // ビザ申請日 → ビザが下りた日
      const sg = dd(w.startD, w.vGrantD);               // 勤務開始日 → ビザが下りた日（開始後に下りた場合のみ）
      w.dStartGrant = typeof sg === 'number' && sg >= 0 ? sg : '';
    });
    return rows;
  };

  /** 入力値の検査。問題があれば理由（文字列）、なければ空。月別の面談日は、その月の日付だけ受け付ける */
  TK.cellError = function (k, v) {
    if (!v || !/^m\d\d$/.test(k)) return '';
    const d = TK.parse(v);
    if (!d) return '';
    return d.getMonth() + 1 === Number(k.slice(1)) ? '' : Number(k.slice(1)) + '月の欄には、' + Number(k.slice(1)) + '月の日付を入力してください';
  };

  /** その項目を入力できるか。PFの項目は、手入力で追加した行（manual）だけ入力できる */
  TK.canEdit = function (w, k) {
    const c = TK.COLMAP[k];
    if (!c || c.own === 'calc') return false;
    if (c.own === 'pf') return w.manual === true;
    return true;
  };
  TK.lockReason = function (w, k) {
    const c = TK.COLMAP[k];
    if (k === 'repLink') return '報告書作成タブで送信すると、最新のリンクが自動で保存されます';
    if (c && /^q\dw$/.test(k)) return '四半期の就業者面談日は、月別の入力欄の最新の日付が自動で入ります';
    if (c && c.own === 'calc') return 'この項目は自動計算のため入力できません';
    if (c && c.own === 'pf' && !w.manual) return 'この項目はPFから取得するため入力できません';
    return '';
  };
})();
