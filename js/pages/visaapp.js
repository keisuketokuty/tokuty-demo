/*
  ビザ申請管理ページ。ビザを申請する担当者が使う。表は2つ：
    内定後／就業者 のタブで切り替える（ユーザー指示 2026-12-08）。どちらも企業名の横に業種。2号のリストに入っている人は出さない。
    内定後＝新規入社のため、登録されたらすぐ表示（就業前の人）。就業者＝ビザ期限が今日から4か月後以前になったら表示。
    申請予定VISA：内定後は何もしない／就業者は、現在のVISAで自動（特定活動（建設・工業製品製造）＝入れずに薄い赤／特定活動（その他）＝特定技能／特定技能＝特定技能更新）。ルールは js/visaapplogic.js の planOf
  列（ユーザー指示 2026-12-08）：就業者名・企業名・企業情報（未・済 自動）・本人書類（未・済）・現在のVISA・VISA期限・申請予定VISA・担当者（トクティースタッフから選ぶ）・雇用条件書（未・企業待ち・本人待ち・済）・建設計画（未・済 ＋ 添付リンク）・不足（企業）・不足（就業者）・メモ（全員で共有）
  ステータス（ビザ申請状況）の列・絞り込みは外した（就業者管理表の「ビザ申請状況」は残す）。
  入力は、就業者管理表と同じ項目（本人書類・申請するビザ種別・ビザ作成担当・雇用条件書（状況）・建設計画・不足・ビザ申請メモ）に保存する。判定は js/visaapplogic.js
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  TK.pages = TK.pages || {};
  const P = (TK.pages.visaapp = {});
  const h = TK.h, V = TK.vaLogic, C = TK.coLogic, SL = TK.slackLogic;
  const SHOW = 100;

  let D = null, companies = {};
  const S = { tab: 'pre', q: '', staff: '', all: false, lim1: SHOW, lim2: SHOW, att: '', pop: null, sp: null, busy: false };

  const WP = function () { return TK.pages.workers; };
  const findW = function (id) { return D.workers.filter(function (w) { return w.id === id; })[0]; };
  const opt = function (list, cur, blank) {
    return (blank ? '<option value="">' + blank + '</option>' : '') + list.map(function (x) { return '<option' + (x === cur ? ' selected' : '') + '>' + h(x) + '</option>'; }).join('');
  };

  /** 企業ごとの情報（PFの企業情報）。企業一覧と同じ集計から取る */
  function build() {
    const all = TK.api.companies.all();
    companies = {};
    C.summarize(D.workers, D.today, { masters: D.companies || {}, recs: all }).forEach(function (r) { companies[r.name] = C.merge(r, all[r.name]); });
  }

  /** 複数行の入力欄（枠から出ると保存。他の人にも見える共有の項目） */
  function memo(w, k, label) {
    return '<textarea data-vp="memo" data-k="' + k + '" data-id="' + h(w.id) + '" rows="2" aria-label="' + h(label) + '" placeholder="' + h(label) + '" style="width:190px;border:1px solid #CFCEC8;border-radius:5px;padding:4px 6px;font:inherit;font-size:12px;resize:vertical">' + h(w[k] || '') + '</textarea>';
  }

  /** Slack投稿の欄（就業者の表だけ）：投稿済／保留（申請予定VISAに色が付いている間）／投稿待ち（押すと内容を確認） */
  function slackCell(w) {
    const st = SL.stateOf(w);
    if (st === 'posted') return '<span class="tag2">投稿済</span>' + (w.slackD ? ' <span class="dim" style="font-size:12px">' + h(w.slackD) + '</span>' : '') + ' <button class="lk" data-vp="spv" data-id="' + h(w.id) + '" style="font-size:12px">内容</button>';
    if (st === 'held') return '<b class="warn" title="申請予定VISAに色が付いている間は投稿しません。申請予定VISAを入れると投稿待ちになります">保留</b> <span class="dim" style="font-size:12px">申請予定VISA待ち</span>';
    if (st === 'nokind') return '<span class="dim" title="申請予定VISAが技能変更・技能更新でないため、文面がありません">—</span>';
    return '<span class="ot" style="background:#FFF3D6;color:#7A5A00">投稿待ち</span> <button class="lk" data-vp="spv" data-id="' + h(w.id) + '" style="font-size:12px">投稿内容</button>';
  }

  function row(w, kind) {
    const info = V.infoState(companies[w.co]), cs = V.consState(w);
    const staff = V.staffOptions(TK.STAFF, w.vmk);
    const att = S.att === w.id;
    const plan = kind === 'cur' ? V.planOf(w) : { kind: '' }, auto = plan.kind && !(w._ed && w._ed.vNew), red = plan.kind === 'red' && !String(w.vNew || '').trim();
    const link = att
      ? '<span style="display:inline-flex;gap:4px;align-items:center"><input data-vp="url" data-id="' + h(w.id) + '" value="' + h(w.conUrl || '') + '" placeholder="書類のURL（Googleドライブ等）" autocomplete="off" style="width:210px;height:28px;border:1px solid #CFCEC8;border-radius:5px;padding:0 6px">' +
        '<button class="btn sm" data-vp="urlsave" data-id="' + h(w.id) + '">保存</button><button class="lk" data-vp="urlcancel" style="font-size:12px">やめる</button></span>'
      : (/^https?:\/\//.test(w.conUrl || '') ? '<a href="' + h(w.conUrl) + '" target="_blank" rel="noopener noreferrer">開く</a> <button class="lk" data-vp="att" data-id="' + h(w.id) + '" style="font-size:12px">変更</button>'
        : '<button class="lk" data-vp="att" data-id="' + h(w.id) + '" style="font-size:12px">＋添付</button>');
    return '<tr>' +
      '<td><button class="lk" data-a="mw" data-v="' + h(w.id) + '">' + h(w.n) + '</button></td>' +
      '<td>' + (w.co ? '<button class="lk" data-a="mc" data-v="' + h(w.co) + '">' + h(w.co) + '</button>' : '<span class="dim">—</span>') + '</td>' +
      '<td>' + (w.ind ? h(w.ind) : '<span class="dim">—</span>') + '</td>' +
      '<td><button class="lk" data-vp="info" data-id="' + h(w.id) + '" title="企業情報の内訳を見る" style="text-decoration:none">' + (info === '済' ? '<span class="tag2">済</span>' : '<b class="warn">未</b>') + '</button></td>' +
      '<td><select data-vp="doc" data-id="' + h(w.id) + '" aria-label="本人書類">' + opt(V.DOCS, V.docState(w)) + '</select></td>' +
      '<td>' + WP().fmtVal(w, 'vNow') + '</td>' +
      '<td>' + WP().fmtVal(w, 'vExp') + ' <span style="margin-left:4px">' + WP().fmtVal(w, 'vLeft') + '</span></td>' +
      '<td' + (red ? ' style="background:#FBE3E3" title="特定活動（建設分野・工業製品製造業）：申請予定VISAは自動では入れません（要検討）"' : '') + '><input data-vp="vnew" data-id="' + h(w.id) + '" list="va-vnew" value="' + h(w.vNew || '') + '" placeholder="申請予定VISA" aria-label="申請予定VISA" autocomplete="off" style="width:150px;height:28px;border:1px solid #CFCEC8;border-radius:5px;padding:0 6px' + (red ? ';background:#FBE3E3' : '') + '">' + (auto && plan.value ? ' <span class="ot" title="現在のVISAから自動で入っています（直すこともできます）">自動</span>' : '') + '</td>' +
      (kind === 'cur' ? '<td style="white-space:nowrap">' + slackCell(w) + '</td>' : '') +
      '<td><select data-vp="vmk" data-id="' + h(w.id) + '" aria-label="担当者">' + opt(staff, w.vmk, '（未設定）') + '</select></td>' +
      '<td><select data-vp="emp" data-id="' + h(w.id) + '" aria-label="雇用条件書">' + opt(V.EMPS, V.empState(w)) + '</select></td>' +
      '<td style="white-space:nowrap"><select data-vp="con" data-id="' + h(w.id) + '" aria-label="建設計画">' + opt(V.CONS, cs) + '</select> ' + link + '</td>' +
      '<td>' + memo(w, 'missCo', '不足（企業）') + '</td><td>' + memo(w, 'missW', '不足（就業者）') + '</td><td>' + memo(w, 'vMemo', 'メモ（全員で共有）') + '</td></tr>';
  }

  /** 申請予定VISAの候補：いま入っている値（重複なし。自由に入力もできる） */
  function vnewList() {
    const s = {}; D.workers.forEach(function (w) { const v = String(w.vNew || '').trim(); if (v) s[v] = 1; });
    return Object.keys(s).sort(function (a, b) { return a.localeCompare(b, 'ja'); }).map(function (v) { return '<option value="' + h(v) + '">'; }).join('');
  }

  function tableCard(title, sub, list, limKey, kind) {
    const sorted = V.sortByExp(V.filter(list, S)), shown = sorted.slice(0, S[limKey]);
    return '<section class="card" style="margin-top:12px"><div class="hd"><h2>' + h(title) + '（' + sorted.length + '名' + (sorted.length !== list.length ? ' ／ 全' + list.length + '名' : '') + '）</h2><span class="crumb">' + h(sub) + '</span></div>' +
      '<div class="scroll tb" style="max-height:560px"><table class="lt"><thead><tr><th>就業者名</th><th>企業名</th><th>業種</th><th>企業情報 <span class="ot">自動</span></th><th>本人書類</th><th>現在のVISA</th><th>VISA期限</th><th>申請予定VISA</th>' + (kind === 'cur' ? '<th>Slack投稿</th>' : '') + '<th>担当者</th><th>雇用条件書</th><th>建設計画</th><th>不足（企業）</th><th>不足（就業者）</th><th>メモ（全員で共有）</th></tr></thead><tbody>' +
      (shown.length ? shown.map(function (w) { return row(w, kind); }).join('') : '<tr><td colspan="' + (kind === 'cur' ? 15 : 14) + '" class="dim" style="padding:22px;text-align:center">該当する就業者はいません</td></tr>') + '</tbody></table></div>' +
      (sorted.length > shown.length ? '<div style="padding:12px 16px"><button class="btn ol" data-vp="more" data-v="' + limKey + '">さらに' + SHOW + '件表示（残り' + (sorted.length - shown.length) + '件）</button></div>' : '') + '</section>';
  }

  /** 就業者の表の上：Slack投稿待ちの人数と、まとめて投稿するボタン */
  function slackBar(list) {
    const n = list.filter(function (w) { return SL.stateOf(w) === 'pending'; }).length, held = list.filter(function (w) { return SL.stateOf(w) === 'held'; }).length;
    return '<div class="note" style="margin-top:10px;display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center"><b>Slack投稿（本人書類回収依頼）</b>' +
      '<span>投稿待ち <b>' + n + '</b>件</span><span>保留（申請予定VISAに色が付いている） <b>' + held + '</b>件</span>' +
      '<button class="btn" data-vp="spall"' + (n ? '' : ' disabled') + '>投稿待ちをすべて投稿</button>' +
      '<span class="crumb">投稿したら「投稿済」になります。投稿されていない人は、次の日にまとめて投稿します。色が外れた（申請予定VISAが入った）人は、そのあと投稿します。</span></div>';
  }

  function tables() {
    const g = V.groups(D.workers, { all: S.all, today: D.today });
    const pill = function (id, label, n) { return '<button class="pill' + (S.tab === id ? ' on' : '') + '" data-vp="tab" data-v="' + id + '">' + label + '（' + n + '名）</button>'; };
    return '<div class="pills" style="margin:16px 0 4px">' + pill('pre', '内定後', V.filter(g.pre, S).length) + pill('cur', '就業者', V.filter(g.cur, S).length) + '</div>' +
      (S.tab === 'cur' ? slackBar(g.cur) : '') +
      (S.tab === 'cur'
        ? tableCard('就業者の方', 'ビザ期限が' + V.SHOW_MONTHS + 'か月以内（' + (V.addMonths(D.today, V.SHOW_MONTHS) || '') + 'まで。期限切れも含む）の在籍中の人。' + (S.all ? '現在のビザの種類は問いません。' : '現在のビザが特定活動・特定技能の人。') + 'ビザ期限の早い順', g.cur, 'lim2', 'cur')
        : tableCard('内定後の方', '転職、または海外から新規で入社する未就業者（登録されたらすぐに表示。ビザ期限の早い順）', g.pre, 'lim1', 'pre'));
  }

  /** 企業情報の内訳（モーダル） */
  function spModal() {
    const w = S.sp ? findW(S.sp) : null; if (!w) return '';
    const m = SL.build(w, { today: D.today, cfg: TK.VISA_SLACK, csList: TK.CS_LIST });
    const posted = SL.posted(w), pre = function (t) { return '<pre style="white-space:pre-wrap;background:#F6F6F3;border:1px solid #E6E5E0;border-radius:8px;padding:10px 12px;font:inherit;font-size:13px;line-height:1.6;margin:6px 0 14px;max-height:230px;overflow:auto">' + h(t) + '</pre>'; };
    return '<div class="vmodal" data-vp="spbg"><div class="vbox" role="dialog" aria-label="Slack投稿の内容" style="max-width:640px">' +
      '<div style="display:flex;align-items:center;gap:12px;margin-bottom:10px"><button class="lk" data-vp="spclose" aria-label="閉じる" style="font-size:22px;text-decoration:none">×</button><b style="flex:1;text-align:center;font-size:16px">Slack投稿の内容（' + h(w.n) + '）</b><span style="width:22px"></span></div>' +
      (m ? '<div class="crumb">投稿先チャンネル：' + h(m.channel) + '　／　' + (m.kind === 'change' ? '技能変更' : '技能更新') + '　／　' + (posted ? '投稿済（' + h(w.slackD || '') + '）' : '未投稿') + '</div>' +
        '<div style="margin-top:10px"><b>① 本人書類回収依頼</b></div>' + pre(m.main) + '<div><b>② 続けて投稿（①のスレッド）</b></div>' + pre(m.follow) +
        '<div class="crumb" style="margin-bottom:12px">※ @名前 のままのメンションは、SlackのIDを設定するまで通知になりません（js/config.js の VISA_SLACK）。</div>'
        : '<div class="note">申請予定VISAが技能変更・技能更新でないため、文面がありません。</div>') +
      '<div style="display:flex;gap:10px;flex-wrap:wrap">' + (m ? '<button class="btn ol" data-vp="spcopy" data-id="' + h(w.id) + '">文面をコピー</button>' : '') +
      (m && !posted ? '<button class="btn" data-vp="sppost" data-id="' + h(w.id) + '">Slackに投稿</button><button class="btn ol" data-vp="spdone" data-id="' + h(w.id) + '">手で投稿したので「投稿済にする」</button>' : '') +
      (posted ? '<button class="btn ol" data-vp="spundo" data-id="' + h(w.id) + '">投稿済を取り消す</button>' : '') +
      '<button class="btn ol" data-vp="spclose" style="margin-left:auto">閉じる</button></div></div></div>';
  }
  function modal() {
    if (S.sp) return spModal();
    if (!S.pop) return '';
    const w = findW(S.pop), co = w ? companies[w.co] : null;
    if (!w) return '';
    const items = V.infoItems(co);
    return '<div class="vmodal" data-vp="bg"><div class="vbox" role="dialog" aria-label="企業情報の状況">' +
      '<div style="display:flex;align-items:center;gap:12px;margin-bottom:14px"><button class="lk" data-vp="close" aria-label="閉じる" style="font-size:22px;text-decoration:none">×</button><b style="flex:1;text-align:center;font-size:16px">企業情報の状況</b><span style="width:22px"></span></div>' +
      '<div style="margin:10px 0">雇用主：' + h(w.co) + '</div><div style="margin:10px 0 16px">候補者：' + h(w.n) + '</div>' +
      items.map(function (x) { return '<div style="display:flex;align-items:center;gap:10px;padding:5px 0">' + (x.ok ? '<span class="tag2">済</span>' : '<b class="warn" style="border:1px solid #E0B0B0;border-radius:4px;padding:1px 6px">未</b>') + '<span>' + h(x.label) + '</span></div>'; }).join('') +
      '<div class="crumb" style="margin:14px 0 18px;line-height:1.7">企業情報は、トクティーPFの企業情報の項目がすべて入っていれば「済」になります（自動）。PFの「雇用主の提出書類」の状況が取れるようになったら、そちらに合わせます。</div>' +
      '<div style="display:flex;gap:12px"><button class="btn ol" data-vp="close" style="flex:1">閉じる</button><button class="btn" data-a="mc" data-v="' + h(w.co) + '" data-vp="close" style="flex:1">企業の詳細を確認</button></div></div></div>';
  }

  P.page = function (data) {
    D = data; build();
    const staff = V.staffOptions(TK.STAFF, '');
    return '<div class="top"><div><div class="crumb">ビザ</div><h1>ビザ申請管理</h1></div></div>' +
      '<div class="note">ビザを申請する担当者向けのページです。<b>本人書類・申請予定VISA・担当者・雇用条件書・建設計画・不足・メモ</b>は、ここで入力・選ぶと保存されます（就業者管理表・就業者詳細の同じ名前の項目と同じものです）。<b>メモ</b>は全員で共有する項目です（いまはこのブラウザのみ。クラウドDBにつなぐと全員に共有されます）。' +
      '<b>内定後</b>は登録されたらすぐ、<b>就業者</b>はビザ期限が4か月以内になったら表に出ます（2号のリストに入っている人は出しません）。就業者の<b>申請予定VISA</b>は、現在のVISAから自動で入ります（特定活動（その他）→特定技能／特定技能→特定技能更新。特定活動（建設分野・工業製品製造業）は自動では入れず、薄い赤で目印）。<b>企業情報</b>は、PFの企業情報が揃っているかで自動で「未・済」になります（押すと内訳）。建設計画の「＋添付」は、書類のリンクを貼ります（ファイルそのものの添付は、Googleドライブをつなぐときに対応します）。</div>' +
      '<div class="card" style="padding:12px 16px;display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;margin-top:16px">' +
      '<label class="fld" style="flex-direction:row;align-items:center;gap:6px">検索<input data-vp="q" value="' + h(S.q) + '" placeholder="就業者名・企業名" autocomplete="off" style="height:32px;width:220px;border:1px solid #D6D5CF;border-radius:6px;padding:0 9px"></label>' +
      '<label class="fld" style="flex-direction:row;align-items:center;gap:6px">担当者<select data-vp="fstaff"><option value="">すべて</option><option' + (S.staff === V.NONE ? ' selected' : '') + ' value="' + h(V.NONE) + '">' + h(V.NONE) + '</option>' + staff.map(function (n) { return '<option' + (S.staff === n ? ' selected' : '') + '>' + h(n) + '</option>'; }).join('') + '</select></label>' +
      '<label class="chk"><input type="checkbox" data-vp="all"' + (S.all ? ' checked' : '') + '>就業者の表に、現在のビザが特定活動・特定技能以外の人も出す（ビザ期限4か月以内）</label></div>' +
      '<datalist id="va-vnew">' + vnewList() + '</datalist><div id="va-tbl">' + tables() + '</div>' + '<div id="va-modal">' + modal() + '</div>';
  }

  /* ---- 操作（data-vp の要素だけを扱う） ---- */
  const set = function (id, html) { const e = document.getElementById(id); if (e) e.innerHTML = html; };
  const redoTables = function () { set('va-tbl', tables()); };
  function save(w, k, v) {                    // 就業者管理表と同じ保存（手入力した項目として残る）
    w[k] = v; if (!w.manual) { w._ed = w._ed || {}; w._ed[k] = true; }
    TK.prep([w], D.today);
    TK.api.saveCell(w, k, v);
  }

  document.addEventListener('click', function (e) {
    const t = e.target.closest && e.target.closest('[data-vp]');
    if (!t || !D) return;
    const a = t.dataset.vp, w = t.dataset.id ? findW(t.dataset.id) : null;
    if (a === 'spv' && w) { S.sp = w.id; set('va-modal', modal()); return; }
    if (a === 'spclose' || (a === 'spbg' && e.target === t)) { S.sp = null; set('va-modal', ''); return; }
    if (a === 'spcopy' && w) { copyText(w); return; }
    if (a === 'sppost' && w) { postOne(w).then(function () { set('va-modal', modal()); redoTables(); }); return; }
    if (a === 'spdone' && w) { markPosted(w, true); set('va-modal', modal()); redoTables(); TK.toast('投稿済にしました'); return; }
    if (a === 'spundo' && w) { markPosted(w, false); set('va-modal', modal()); redoTables(); TK.toast('投稿済を取り消しました'); return; }
    if (a === 'spall') { postAll(); return; }
    if (a === 'bg') { if (e.target === t) { S.pop = null; set('va-modal', ''); } return; }
    if (a === 'close') { S.pop = null; set('va-modal', ''); return; }       // 「企業の詳細を確認」も、閉じてから企業ページへ移る
    if (a === 'info' && w) { S.pop = w.id; set('va-modal', modal()); return; }
    if (a === 'tab') { S.tab = t.dataset.v; S.att = ''; redoTables(); return; }
    if (a === 'more') { S[t.dataset.v] += SHOW; redoTables(); return; }
    if (a === 'att' && w) { S.att = w.id; redoTables(); const i = document.querySelector('input[data-vp="url"]'); if (i) i.focus(); return; }
    if (a === 'urlcancel') { S.att = ''; redoTables(); return; }
    if (a === 'urlsave' && w) { saveUrl(w); return; }
  });
  /* ---- Slack投稿 ---- */
  function markPosted(w, on) { save(w, 'slackSt', on ? SL.POSTED : ''); save(w, 'slackD', on ? D.today : ''); }
  /** 1人分を投稿する。送れた（ok）ときだけ「投稿済」にする */
  function postOne(w) {
    const m = SL.build(w, { today: D.today, cfg: TK.VISA_SLACK, csList: TK.CS_LIST });
    if (!m) { TK.toast('文面がありません'); return Promise.resolve(false); }
    return Promise.resolve(TK.api.slack.post({ channel: m.channel, main: m.main, follow: m.follow })).then(function (r) {
      if (r && r.ok) { markPosted(w, true); TK.toast('Slackに投稿しました'); return true; }
      TK.toast((r && r.reason) || '投稿できませんでした'); return false;
    });
  }
  function postAll() {
    if (S.busy) return;
    const list = SL.pending(D.workers, D.today); if (!list.length) { TK.toast('投稿待ちはありません'); return; }
    S.busy = true;
    list.reduce(function (p, w) { return p.then(function (ok) { return ok === false ? false : postOne(w); }); }, Promise.resolve(true)).then(function () { S.busy = false; redoTables(); });
  }
  function copyText(w) {
    const m = SL.build(w, { today: D.today, cfg: TK.VISA_SLACK, csList: TK.CS_LIST }); if (!m) return;
    const t = m.main + '\n\n――――――――――（ここから、①のスレッドに続けて投稿）――――――――――\n\n' + m.follow;
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { TK.toast('文面をコピーしました'); }, function () { TK.toast('コピーできませんでした。内容を選んでコピーしてください'); });
    else TK.toast('コピーできませんでした。内容を選んでコピーしてください');
  }

  function saveUrl(w) {
    const i = document.querySelector('input[data-vp="url"][data-id="' + w.id + '"]');
    const v = i ? i.value : '';
    if (!V.validLink(v)) { TK.toast('http:// または https:// で始まるURLを入力してください（空にすると外れます）'); return; }
    save(w, 'conUrl', V.cleanLink(v)); S.att = ''; redoTables(); TK.toast(V.cleanLink(v) ? '添付リンクを保存しました' : '添付リンクを外しました');
  }
  document.addEventListener('keydown', function (e) {
    if (!D) return;
    if (e.key === 'Escape' && (S.pop || S.sp)) { S.pop = null; S.sp = null; set('va-modal', ''); return; }
    const t = e.target;
    if (e.key === 'Enter' && t.dataset && t.dataset.vp === 'url') { e.preventDefault(); const w = findW(t.dataset.id); if (w) saveUrl(w); }
  });
  document.addEventListener('input', function (e) {
    const t = e.target;
    if (t.dataset && t.dataset.vp === 'q') { S.q = t.value; S.lim1 = S.lim2 = SHOW; redoTables(); }
  });
  document.addEventListener('change', function (e) {
    const t = e.target, a = t.dataset && t.dataset.vp;
    if (!a || !D) return;
    if (a === 'fstaff') { S.staff = t.value; S.lim1 = S.lim2 = SHOW; redoTables(); return; }
    if (a === 'all') { S.all = t.checked; S.lim2 = SHOW; redoTables(); return; }
    const w = t.dataset.id ? findW(t.dataset.id) : null;
    if (!w) return;
    if (a === 'doc') { save(w, 'docSt', t.value); TK.toast('本人書類を保存しました'); }
    else if (a === 'emp') { save(w, 'empSt', t.value); TK.toast('雇用条件書を保存しました'); }
    else if (a === 'vnew') { save(w, 'vNew', t.value.trim()); TK.toast('申請予定VISAを保存しました'); redoTables(); }   // 色・Slack投稿の状態も変わるので描き直す
    else if (a === 'memo') { const k = t.dataset.k; if (['missCo', 'missW', 'vMemo'].indexOf(k) >= 0) { save(w, k, t.value); TK.toast('保存しました'); } }
    else if (a === 'vmk') { save(w, 'vmk', t.value); TK.toast('担当者を保存しました'); }
    else if (a === 'con') { save(w, 'conSt', t.value); TK.toast('建設計画を保存しました'); }
  });
})();
