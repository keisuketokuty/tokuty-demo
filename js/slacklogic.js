/*
  ビザ申請管理の「就業者」表 → Slack投稿（本人書類回収依頼）の判定と文面づくり（画面に依存しない部分）。テスト：tests/slack.test.js
  ユーザー指示（2026-12-08）：
    ・就業者の表に出た人を、Slackのチャンネルに投稿する。申請予定VISAに薄い赤の色が付いている間は投稿しない（保留）。色が外れたら投稿する。
    ・投稿したら「Slack投稿」を投稿済にする。次の日、投稿済になっていない人は、すべて投稿する（＝いまの条件で pending を取り直せば、前の日の分も自然に入る）。
    ・文面は、申請予定VISAが「技能変更」か「技能更新」かで違う。メンションは、国籍ごとの一覧・日本人CS・グループ・メンバー。
  ※ 実際の送信は api.js の TK.api.slack.post（いまは仮＝何も送らない）。サーバー側につなぐと、ここで作った文面をそのまま送れる。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  const L = (TK.slackLogic = {});

  const nfkc = function (s) { return String(s == null ? '' : s).normalize('NFKC'); };
  const p2 = function (n) { return ('0' + n).slice(-2); };
  const isDate = function (s) { return /^\d{4}\/\d{2}\/\d{2}$/.test(String(s || '')); };
  const toDate = function (s) { const m = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(String(s || '')); return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null; };
  const fmt = function (d) { return d.getFullYear() + '/' + p2(d.getMonth() + 1) + '/' + p2(d.getDate()); };

  L.POSTED = '投稿済';
  /** 日数を足す（YYYY/MM/DD → YYYY/MM/DD）。日付でなければ '' */
  L.addDays = function (ymd, n) { const d = toDate(ymd); if (!d) return ''; d.setDate(d.getDate() + n); return fmt(d); };
  /** 2つの日付の差（b − a の日数）。どちらかが日付でなければ null */
  L.daysBetween = function (a, b) { const x = toDate(a), y = toDate(b); return x && y ? Math.round((y - x) / 86400000) : null; };

  /**
    回収期限：ビザ期限の30日前。残りが30日を切っている（期限の30日前を過ぎている）場合は14日前。14日を切っている場合は前日。
    ただし前日が今日より前なら今日にする（過去の日付は出さない）。ビザ期限が日付でなければ ''
  */
  L.deadline = function (vExp, today) {
    if (!isDate(vExp) || !isDate(today)) return '';
    const rem = L.daysBetween(today, vExp);
    if (rem >= 30) return L.addDays(vExp, -30);
    if (rem >= 14) return L.addDays(vExp, -14);
    const prev = L.addDays(vExp, -1);
    return prev < today ? today : prev;
  };

  /** 申請予定VISAの種類：'renew'（技能更新）／'change'（技能変更）／''（まだ決まっていない・文面が無い）。「更新」を含めば更新、それ以外で「技能」を含めば変更 */
  L.kindOf = function (w) {
    const v = nfkc(w && w.vNew);
    if (/更新/.test(v)) return 'renew';
    if (/技能/.test(v)) return 'change';
    return '';
  };
  /** 保留：申請予定VISAに薄い赤の色が付いている間（特定活動の建設・工業製品製造で、まだ入っていない）は投稿しない */
  L.held = function (w) {
    const V = TK.vaLogic;
    return !!(V && V.planOf(w).kind === 'red' && !String((w && w.vNew) || '').trim());
  };
  L.posted = function (w) { return String((w && w.slackSt) || '').trim() === L.POSTED; };
  /** 状態：'posted'（投稿済）／'held'（保留）／'nokind'（申請予定VISAに合う文面が無い）／'pending'（投稿待ち） */
  L.stateOf = function (w) {
    if (L.posted(w)) return 'posted';
    if (L.held(w)) return 'held';
    if (!L.kindOf(w)) return 'nokind';
    return 'pending';
  };
  /** 投稿待ちの人（いま就業者の表に出ていて、投稿済でなく、保留でもなく、文面がある人）。毎日これを取り直して全員投稿すれば、前の日の残りも入る */
  L.pending = function (workers, today) {
    const V = TK.vaLogic;
    return V.groups(workers, { today: today }).cur.filter(function (w) { return L.stateOf(w) === 'pending'; });
  };

  /* ---------- メンション ---------- */
  /** 国籍 → 一覧のキー（「ベトナム人」「ベトナム」どちらも可。一覧に無い・空は「その他」） */
  L.natKey = function (nat, map) {
    const n = nfkc(nat).replace(/人$/, '').trim();
    return n && map && map[n] ? n : 'その他';
  };
  /** 1つ分のメンション。id があればSlackの形（S…＝グループ、U/W…＝ユーザー）、無ければ表示名（@名前）のまま */
  L.mention = function (e) {
    const o = typeof e === 'string' ? { label: e, id: '' } : (e || {});
    const id = String(o.id || '').trim();
    if (/^S[A-Z0-9]{8,}$/.test(id)) return '<!subteam^' + id + '>';
    if (/^[UW][A-Z0-9]{8,}$/.test(id)) return '<@' + id + '>';
    return String(o.label || '');
  };
  L.mentionsFor = function (nat, map) { return ((map || {})[L.natKey(nat, map)] || []).map(L.mention).filter(Boolean).join(' '); };
  /** 日本人CSのメンション（名前から確認先の一覧で探す。IDが無い・一覧に無いときは @名前） */
  L.csMention = function (name, csList) {
    const n = String(name || '').trim();
    if (!n) return '（日本人CS未設定）';
    const c = (csList || []).filter(function (x) { return x.name === n; })[0];
    return c && /^[UW][A-Z0-9]{8,}$/.test(c.slack || '') ? '<@' + c.slack + '>' : '@' + n;
  };

  /** 令和の年（2026 → 8） */
  L.reiwa = function (today) { return Number(String(today).slice(0, 4)) - 2018; };

  /* ---------- 文面 ---------- */
  const COND = ['・期間の変更', '・賃金の上昇の確認（最低賃金注意）', '・就業時間の確認', '・変形労働制の場合は、そのカレンダーと合意書', '終了後、こちらに添付していただきますようお願いいたします。'];
  const MEMBER_CHECK = ['・協議会の加盟状況', '・協力確認書の提出状況', '・営業許可書などその他書類', '・健康診断の状況', 'をご確認の上、日本人ＣＳ担当者と相談してください。'];
  const CLOSING = ['以上ご確認いただきましたら、こちらにてご連絡ください。', 'なお、返信がない場合は不備のまま申請いたします。', 'ご認識ください。'];

  /**
    投稿の文面を作る。w＝就業者、ctx＝{ today, cfg（TK.VISA_SLACK＝channel・group・member・nat）, csList（TK.CS_LIST） }
    戻り値：{ kind, main（本人書類回収依頼）, follow（日本人CSへの依頼。main のスレッドに続けて投稿）, channel }。文面が無い（kind が空）ときは null
  */
  L.build = function (w, ctx) {
    const kind = L.kindOf(w);
    if (!kind) return null;
    const c = ctx || {}, cfg = c.cfg || {}, today = c.today || '';
    const r = L.reiwa(today), change = kind === 'change';
    const mem = L.mention({ label: '@メンバー', id: cfg.member }), grp = L.mention({ label: '@グループ', id: cfg.group });
    const cs = L.csMention(w.cs, c.csList);
    const link = String(w.pfUrl || '').trim() || '（トクティーPFのリンクが未登録です）';

    const head = ['【本人書類回収依頼】', L.mentionsFor(w.nat, cfg.nat)];
    if (change) head.unshift('▶VISA期限：' + (w.vExp || ''));
    const status = ['(1) ステータス',
      '・回収期限：' + (L.deadline(w.vExp, today) || '（ビザ期限が未入力です）'),
      '・申請ビザ：' + (change ? '技能変更（活動→技能）' : '技能更新（技能1→技能1）'),
      '・会社名　：' + (w.co || ''),
      '・本人名　：' + (w.n || ''),
      '・リンク　：' + link,
      '・備　考　：課税証明書・納税証明書・源泉徴収票で2年分、年度を合わせてください。'];
    const docs = change
      ? ['(2) 回収をしたい書類(書類名・年度等、具体的な内容)：', '※保存されているものも一部含む',
        '　① R' + (r - 1) + '年度・R' + r + '年度課税納税証明書', '　② R' + (r - 2) + '年R' + (r - 1) + '年源泉徴収票', '　③ 3ヶ月以内の新顔写真（白背景のみ可）',
        '　④ 1年以内の健康診断結果（法定検診ー血液検査、心電図、レントゲン含む）', '　⑤ 在留カード両面写真']
      : ['', '(2) 回収をしたい書類(書類名・年度等、具体的な内容)：', '※保存されているものも一部含む',
        '①R' + (r - 1) + '年度・R' + r + '年度課税納税証明書', '②R' + (r - 2) + '・R' + (r - 1) + '年源泉徴収票', '③3ヶ月以内の新顔写真（白背景のみ可）', '④在留カード両面写真'];
    const notes = ['＊書類回収URL共有お願いいたします', '＊パスポートや資格の書類もすべてアップするように（AIがビザ書類に必要な資料を読み込むため）', '＊納付状況、年（年度）を必ずご確認ください。'];
    const main = head.concat(status, docs, notes).join('\n');

    const first = change
      ? ['お疲れ様です。', cs + 'さん　企業担当者の方にご連絡の上、雇用条件書の確認並びに技能変更用書類の回収をお願いします。', '',
        '雇用条件書は、6か月以上残っている場合はそちらご記入ください。', 'その他以下ご確認ください。']
      : [cs + 'さん　企業担当者の方にご連絡の上以下書類の回収をお願いいたします。',
        '・雇用条件書の残日数をご確認ください。必要に応じて新規作成をお願いします。', '・特定技能外国人の報酬に関する説明書　の回収をお願いします。',
        '雇用条件書は、6か月以上残っている場合はそちらご記入ください。', '', '雇用条件書等は以下ご確認ください。'];
    const follow = [grp].concat(first, COND, ['', mem], MEMBER_CHECK, [''], CLOSING).join('\n');
    return { kind: kind, main: main, follow: follow, channel: cfg.channel || '' };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})();
