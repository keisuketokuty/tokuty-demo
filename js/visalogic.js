/*
  VISAチェックの判定ロジック（画面に依存しない。node でテストできる：tests/visa.test.js）。
  入力 d は「書類から読み取った内容」。いまは人が画面で入れる（AI連携後は、AIの読み取り結果が入る）。
  判定ルールの出どころ：ユーザー指示（2026-12-07）。★の判定は暫定で、入管庁の最新の案内で最終確認すること。

  d の形（'ok'＝問題なし・添付あり、'ng'＝不備・添付なし、''＝未確認）
    name    : 画面に入力した就業者名
    today   : 基準日 YYYY/MM/DD
    worker  : 管理表の就業者 { n, vExp, vNow } または null
    card    : { front, back, name, expiry, status }          在留カード（表面・裏面の添付／氏名／期限／在留資格）
    photo   : { diff, head, bangs, real, sharp }              顔写真（在留カードと別／頭が上まで／前髪が目にかからない／合成でない／ボケていない）
    apply   : ''|'renew'|'change'                              申請の種類（更新申請／変更申請）
    jan1    : 'japan' | 'abroad'                               該当年1月1日に日本にいたか
    stamp   : ''|'ok'|'ng'                                     上陸スタンプ（1月1日に日本にいなかった場合）
    cur     : { wh, tax, pay }                                 当年度分の源泉徴収票・課税証明書・納税証明書
    prev    : { wh, tax, pay }                                 前年度分（同じ形）
        wh  : { present, year, amount }                        源泉徴収票（添付・年度・支払金額）
        tax : { kind('課税'|'非課税'|''), cert, year, income } 課税／非課税証明書（種類・添付・年度・収入）
        pay : { present, unpaid, due }                         納税証明書（添付・未納額・未納の納期限）
    health  : { present, place('japan'|'abroad'|''), date, xray, ecg, blood, basic }

  書類の年度のルール（ユーザー指示 2026-12-07）
    - 年度は毎年7月に切り替わる。基本は「当年度」と「前年度」の2年分。
    - 更新申請：1年分（当年度分）でよい。変更申請：2年分が望ましいが、1年分でも可（前年度分がなくても不備にしない。参考として知らせる）。
    - 前年度分は任意。ただし一部でも提出されていれば（添付ありのものがあれば）、当年度分と同じ基準で確認する。
    - 年度Yの課税証明書は前年（Y-1年）の所得、源泉徴収票は Y-1年分。例：2026年12月 → 当年度＝2026年度（源泉徴収票は2025年分）、前年度＝2025年度（2024年分）。
    - 未納は表示する。ただし、納期限がまだ来ていないものだけなら表示しない（参考に出す）。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  const V = (TK.visaLogic = {});

  const p2 = function (n) { return ('0' + n).slice(-2); };
  const blank = function (x) { return x === '' || x == null; };
  const num = function (x) { if (blank(x)) return null; const n = Number(String(x).replace(/[,，円\s]/g, '')); return isFinite(n) ? n : null; };
  const yen = function (n) { return Number(n).toLocaleString('ja-JP') + '円'; };
  const nfkc = function (s) { return String(s == null ? '' : s).normalize('NFKC'); };

  /** YYYY/MM/DD の n か月前後（月末は、その月の末日に収める）。日付でなければ null */
  V.addMonths = function (ymd, n) {
    const m = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(ymd || '');
    if (!m) return null;
    const y = Number(m[1]), mo = Number(m[2]) - 1 + n, d = Number(m[3]);
    const first = new Date(y, mo, 1), last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    return first.getFullYear() + '/' + p2(first.getMonth() + 1) + '/' + p2(Math.min(d, last));
  };

  /** 次回VISA申請の目安日 ＝ ビザ期限の3か月前（月末は、その月の末日に収める）。期限が日付でなければ '' */
  V.nextApply = function (vExp) { return V.addMonths(String(vExp || '').trim(), -3) || ''; };

  /** 入力欄の日付（YYYY-MM-DD も可）を YYYY/MM/DD にそろえる。日付でなければ '' */
  V.normDate = function (s) {
    const t = nfkc(s).trim().replace(/-/g, '/');
    const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(t);
    if (!m) return '';
    const x = m[1] + '/' + p2(m[2]) + '/' + p2(m[3]);
    return TK.parse(x) && TK.fmtYMD(TK.parse(x)) === x ? x : '';
  };

  /** 当年度（西暦）。年度は毎年7月に切り替わる：7月〜12月はその年、1月〜6月は前の年 */
  V.fiscalYear = function (today) {
    const y = Number(String(today).slice(0, 4)), m = Number(String(today).slice(5, 7));
    return m >= 7 ? y : y - 1;
  };
  /** 源泉徴収票で必要な年：年度Yのとき Y-1 年分（当年度は fiscalYear-1、前年度は fiscalYear-2） */
  V.expectedYear = function (today) { return V.fiscalYear(today) - 1; };

  /** 年の読み取り：「2025」「2025年」「令和7年」「令和元年」→ 西暦。読めなければ null */
  V.parseYear = function (s) {
    const t = nfkc(s).replace(/\s/g, '');
    if (!t) return null;
    let m = /令和(\d+|元)/.exec(t);
    if (m) return 2018 + (m[1] === '元' ? 1 : Number(m[1]));
    m = /(\d{4})/.exec(t);
    return m ? Number(m[1]) : null;
  };

  /** 在留資格の比較用の形：「特定技能1号」「特定技能（国内）」→「特定技能」 */
  V.statusKey = function (s) { return nfkc(s).replace(/[（(][^）)]*[）)]/g, '').replace(/[\s0-9号]/g, '').toLowerCase(); };
  V.statusMatch = function (a, b) {
    const x = V.statusKey(a), y = V.statusKey(b);
    return !!x && !!y && (x === y || x.indexOf(y) >= 0 || y.indexOf(x) >= 0);
  };

  /** 空の入力 */
  const blankYear = function () {
    return { wh: { present: '', year: '', amount: '' }, tax: { kind: '', cert: '', year: '', income: '' }, pay: { present: '', unpaid: '', due: '' } };
  };
  V.blank = function (name, today, worker) {
    return {
      name: name || '', today: today || '', worker: worker || null, apply: '',
      card: { front: '', back: '', name: '', expiry: '', status: '' },
      photo: { diff: '', head: '', bangs: '', real: '', sharp: '' },
      jan1: 'japan', stamp: '',
      cur: blankYear(), prev: blankYear(),
      health: { present: '', place: '', date: '', xray: '', ecg: '', blood: '', basic: '' }
    };
  };

  /**
    判定する。返す形：{ issues:[{ cat, text, unknown }], notes:[参考の文章], ok }
      notes は不備ではない参考情報（貼り付け用の文章には入れない）
      unknown:true は「問題があると分かった」のではなく「確認できなかった（記載なし・未入力）」もの。どちらも「改善が必要」として出す
  */
  V.check = function (d) {
    const issues = [];
    const ng = function (cat, text) { issues.push({ cat: cat, text: text, unknown: false }); };
    const un = function (cat, text) { issues.push({ cat: cat, text: text, unknown: true }); };
    // 'ok' 以外：'ng'＝不備、''＝確認できない
    const flag = function (cat, v, ngText, unText) { if (v === 'ng') ng(cat, ngText); else if (v !== 'ok') un(cat, unText); };
    const today = d.today, c = d.card || {}, ph = d.photo || {}, he = d.health || {};
    const M = TK.myLogic;

    /* ① 在留カード */
    flag('在留カード', c.front, '在留カードの表面が添付されていません', '在留カードの表面が添付されているか確認できません');
    flag('在留カード', c.back, '在留カードの裏面が添付されていません', '在留カードの裏面が添付されているか確認できません');
    if (blank(c.name)) un('在留カード', '在留カードの氏名が確認できません');
    else if (M && !M.sameName(c.name, d.name)) ng('在留カード', '在留カードの氏名（' + c.name + '）が、入力された就業者名（' + d.name + '）と一致しません');
    const exp = V.normDate(c.expiry);
    if (blank(c.expiry)) un('在留カード', '在留カードの期限が確認できません');
    else if (!exp) un('在留カード', '在留カードの期限（' + c.expiry + '）の日付の形式が読み取れません');
    else {
      if (today && exp < today) ng('在留カード', '在留カードの期限（' + exp + '）が切れています');
      const w = d.worker;
      if (w && w.vExp && w.vExp !== exp) ng('在留カード', '在留カードの期限（' + exp + '）が、管理表のビザ期限（' + w.vExp + '）と異なります');
    }
    if (blank(c.status)) un('在留カード', '在留資格が確認できません');
    else if (d.worker && d.worker.vNow && !V.statusMatch(c.status, d.worker.vNow)) ng('在留カード', '在留資格（' + c.status + '）が、管理表の現在のビザ種別（' + d.worker.vNow + '）と異なります');

    /* ② 顔写真 */
    flag('顔写真', ph.diff, '顔写真が在留カードの写真と同じです（別に撮った写真が必要です）', '顔写真が在留カードの写真と同じでないか確認できません');
    flag('顔写真', ph.head, '顔写真の頭が上まで入っていません', '顔写真の頭が上まで入っているか確認できません');
    flag('顔写真', ph.bangs, '顔写真で前髪が目にかかっています', '顔写真で前髪が目にかかっていないか確認できません');
    flag('顔写真', ph.real, '顔写真が合成・加工された可能性があります', '顔写真が合成・加工されたものでないか確認できません');
    flag('顔写真', ph.sharp, '顔写真がボケています', '顔写真がボケていないか確認できません');

    /* ③④ 源泉徴収票・課税証明書・納税証明書（当年度分は必須。前年度分は任意だが、一部でも出ていれば同じ基準で確認する） */
    const notes = [], abroad = d.jan1 === 'abroad', fy = V.fiscalYear(today);
    const docs = function (b, lab, year) {
      const wh = b.wh || {}, tax = b.tax || {}, pay = b.pay || {}, expY = year - 1;
      const W = '源泉徴収票', T = '課税・納税証明書';
      let amt = null;
      if (wh.present === 'ng') ng(W, lab + '源泉徴収票が添付されていません');
      else if (wh.present !== 'ok') un(W, lab + '源泉徴収票が添付されているか確認できません');
      else {
        const y = V.parseYear(wh.year);
        if (y == null) un(W, lab + '源泉徴収票の年度（年）が確認できません');
        else if (y !== expY) ng(W, lab + '源泉徴収票の年度（' + y + '年分）が、必要な年度（' + expY + '年分）ではありません');
        amt = num(wh.amount);
        if (amt == null) un(W, lab + '源泉徴収票の支払金額が確認できません');
      }
      if (abroad) return;   // 1月1日に日本にいなかった人は、課税・納税証明書の代わりに上陸スタンプで確認する
      if (tax.kind !== '課税' && tax.kind !== '非課税') { un(T, lab + '課税証明書（または非課税証明書）の種類が確認できません'); return; }
      const label = tax.kind === '課税' ? '課税証明書' : '非課税証明書';
      flag(T, tax.cert, lab + label + 'が添付されていません', lab + label + 'が添付されているか確認できません');
      if (tax.cert === 'ok') {
        const ty = V.parseYear(tax.year);
        if (ty == null) un(T, lab + label + 'の年度が確認できません');
        else if (ty !== year) ng(T, lab + label + 'の年度（' + ty + '年度）が、必要な年度（' + year + '年度）ではありません');
        if (tax.kind === '課税') {
          const inc = num(tax.income);
          if (inc == null) un(T, lab + '課税証明書の収入の金額が確認できません');
          else if (amt != null && inc !== amt) ng(T, lab + '源泉徴収票　' + yen(amt) + '　課税証明書　' + yen(inc) + '　（差額　' + yen(Math.abs(amt - inc)) + '）');
        }
      }
      // 非課税証明書の場合は、納税証明書がなくてもよい（ユーザー指示）
      if (tax.kind === '課税') flag(T, pay.present, lab + '納税証明書が添付されていません', lab + '納税証明書が添付されているか確認できません');
      if (pay.present === 'ok') {
        const u = num(pay.unpaid), due = V.normDate(pay.due);
        if (u == null) un(T, lab + '納税証明書の未納額が確認できません');
        else if (u > 0) {
          // 未納は表示する。ただし納期限がまだ来ていないものだけなら不備にしない（参考に出す）
          if (due && today && due > today) notes.push(lab + '納税証明書に未納（' + yen(u) + '）がありますが、納期限（' + due + '）がまだ来ていないため、不備にしていません');
          else ng(T, lab + '納税証明書に未納があります（未納額 ' + yen(u) + (due ? '・納期限 ' + due + ' が来ています' : '') + '）');
        }
      }
    };
    const touched = function (b) {
      b = b || {};
      return (b.wh || {}).present === 'ok' || (b.tax || {}).cert === 'ok' || (b.pay || {}).present === 'ok';
    };
    docs(d.cur || {}, '【当年度分】', fy);
    if (touched(d.prev)) docs(d.prev, '【前年度分】', fy - 1);
    else if (d.apply === 'change') notes.push('変更申請は、前年度分（' + (fy - 1) + '年度）の書類もそろっていると望ましいです（1年分でも可のため、不備にはしていません）');
    if (abroad) flag('上陸スタンプ', d.stamp, '該当年1月1日に日本にいなかったため、上陸スタンプ（入国日の分かるページ）が必要ですが、添付されていません', '上陸スタンプ（入国日の分かるページ）が添付されているか確認できません');

    /* ⑥⑦ 健康診断 */
    if (he.present === 'ng') ng('健康診断', '健康診断書が添付されていません');
    else if (he.present !== 'ok') un('健康診断', '健康診断書が添付されているか確認できません');
    else {
      const date = V.normDate(he.date);
      if (he.place !== 'japan' && he.place !== 'abroad') un('健康診断', '健康診断の受診場所（日本・海外）が確認できません');
      if (blank(he.date)) un('健康診断', '健康診断の受診日が確認できません');
      else if (!date) un('健康診断', '健康診断の受診日（' + he.date + '）の日付の形式が読み取れません');
      else if (today && date > today) ng('健康診断', '健康診断の受診日（' + date + '）が未来の日付です');
      else if (today && he.place === 'japan' && date < V.addMonths(today, -12)) ng('健康診断', '健康診断の受診日（' + date + '）が1年より前です（日本での受診は1年以内）');
      else if (today && he.place === 'abroad' && date < V.addMonths(today, -3)) ng('健康診断', '健康診断の受診日（' + date + '）が3か月より前です（海外での受診は3か月以内）');
      flag('健康診断', he.xray, '健康診断にX線検査が入っていません', '健康診断にX線検査が入っているか確認できません');
      flag('健康診断', he.ecg, '健康診断に心電図検査が入っていません', '健康診断に心電図検査が入っているか確認できません');
      flag('健康診断', he.blood, '健康診断に血液検査が入っていません', '健康診断に血液検査が入っているか確認できません');
      flag('健康診断', he.basic, '健康診断に基礎検診が入っていません', '健康診断に基礎検診が入っているか確認できません');
    }
    return { issues: issues, notes: notes, ok: issues.length === 0 };
  };

  /** Slack等に貼る文章（ユーザー指定の形式：箇条書き・改善が必要なもののみ） */
  V.reportText = function (issues) {
    return '就業者の提出書類の状況\n' + (issues.length ? issues.map(function (x) { return '・' + x.text; }).join('\n') : '・改善が必要な点はありません');
  };

  /** 動作確認用の架空の読み取り結果（実在の人物の書類ではない）。わざと不備を数か所入れている */
  V.sample = function (name, today, worker) {
    const d = V.blank(name, today, worker), expY = V.expectedYear(today);
    d.card = { front: 'ok', back: 'ng', name: name, expiry: (worker && worker.vExp) || V.addMonths(today, 10), status: '特定技能1号' };
    d.photo = { diff: 'ok', head: 'ok', bangs: 'ng', real: 'ok', sharp: 'ok' };
    d.apply = 'change';
    d.cur.wh = { present: 'ok', year: String(expY - 1), amount: '2400000' };
    d.cur.tax = { kind: '課税', cert: 'ok', year: String(V.fiscalYear(today)), income: '2350000' };
    d.cur.pay = { present: 'ok', unpaid: '12000', due: V.addMonths(today, -1) };
    d.health = { present: 'ok', place: 'japan', date: V.addMonths(today, -14), xray: 'ok', ecg: 'ng', blood: 'ok', basic: 'ok' };
    return d;
  };
})();
