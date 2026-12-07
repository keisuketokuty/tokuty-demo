/*
  ページ：企業一覧・企業詳細（企業の情報を管理する）。
  - 企業は、トクティーPFの就業者データから自動で作る（雇用主名ごと）。画面から企業を追加する操作はない。
  - 一覧：上に 企業数・就業者数・就業予定者数。下に、住所・代表者・TEL・メール・初受け入れ日・人数・協議会・協力確認書などの表。
    人数を押すと、その企業の就業者の一覧（面談状況・リンク）が開く。「在留期限3か月以内」を押すと、在留期限・ビザの種類・申請状況が開く。
  - 詳細（企業名を押す）：PFの企業情報（住所・代表者・TELなど。入力しない）、会社のメール、協力確認書（企業・就業者ごとの日付）、担当者（複数名。書類・メールの送付先に使う）、メモ（全社共有・追記型）、ビザのまとめ。
  - 住所・代表者・TEL・初めて受け入れた日はPFの企業情報（D.companies）から。メール・担当者・メモ・協力確認書の日付はこのシステムで入力し、全社で共有する（TK.api.companies。
    いまは保存先がこのブラウザのみ。クラウドDBに差し替えると全社で共有できる）。
  集計は js/companylogic.js（node でテスト可）。このページは入力中に画面全体を描き直さない（入力が途切れるため）。自分の data-c 属性の操作だけを受け持つ。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  TK.pages = TK.pages || {};
  const P = (TK.pages.companies = {});
  const h = TK.h, C = TK.coLogic;
  const api = function () { return TK.api.companies; };
  const WP = function () { return TK.pages.workers; };

  let D = null, rows = [], emb = false;   // emb：就業者管理表の企業名から開いた表示（企業一覧と同じ内容。「戻る」と就業者名のリンクだけ違う）
  const S = { q: '', ind: '', area: '', sales: '', cs: '', coord: '', council: '', coop: '', coopW: '', info: '', arrears: '', showEmpty: false, risk: false, sort: { k: 'name', d: 1 }, limit: 100, open: false, cur: null, pop: null, coopOpen: false };
  const CF = { name: '', role: '', tel: '', mail: '' };   // 担当者の追加フォームの入力（描き直しても残す）
  const MF = { text: '' };                                  // メモの追加フォームの入力
  const toSlash = function (v) { return String(v || '').replace(/-/g, '/'); }, toDash = function (v) { return String(v || '').replace(/[/]/g, '-'); };
  const me = function () { return TK.auth && TK.auth.user ? TK.auth.user : { email: '', name: '' }; };

  /** 一覧の列：[キー, 表示名, 種類（n＝人数・押すと一覧／c＝加盟・登録の状況／空＝文字）] */
  const COLS = [['name', '企業名'], ['code', 'ユニークコード'], ['infoS', '企業情報', 'c'], ['arrears', '滞納履歴', 'c'], ['caution', '企業留意点'], ['adr', '住所'], ['rep', '代表者'], ['tel', 'TEL'], ['mail', 'メール'], ['firstD', '初めて受け入れた日'],
    ['active', '就業者数', 'n'], ['pre', '就業予定者数', 'n'], ['retY', '当年の退職者数', 'n'], ['retP', '前年までの退職者数', 'n'], ['retPlan', '退職予定者数', 'n'], ['total', '受け入れ累計', 'n'],
    ['exp3', '在留期限3か月以内', 'n'], ['councilS', '協議会', 'c'], ['coopS', '協力確認書（企業）', 'c'], ['coopWS', '協力確認書（就業者）', 'c'], ['contactsN', '担当者', 'n'],
    ['ind', '業種'], ['area', '勤務地'], ['sales', '営業'], ['cs', '担当CS'], ['coord', '外国人CS']];
  const KIND = { active: 'working', pre: 'planned', retY: 'retiredY', retP: 'retiredP', retPlan: 'retPlan', total: 'all', exp3: 'exp3' };      // 人数の列 → 一覧の種類
  const KIND_NAME = { working: '就業者（在籍中）', planned: '就業予定者（就業前）', retired: '退職者', retiredY: '当年の退職者', retiredP: '前年までの退職者', retPlan: '退職予定者', all: '受け入れ累計（これまでの全員）', exp3: '在留期限が3か月以内の就業者', visa: 'ビザの要対応' };
  const FILTERS = [['ind', '業種'], ['area', '勤務地'], ['sales', '営業'], ['cs', '担当CS'], ['coord', '外国人CS']];
  const ST_OPT = [['済', '済'], ['一部', '一部のみ'], ['未', '未']];
  const V = TK.vaLogic;

  const num = function (n, warn) { return n ? (warn ? '<b class="warn">' + n + '</b>' : String(n)) : '<span class="dim">0</span>'; };
  const dash = '<span class="dim">—</span>';
  const mailLink = function (m) { return m ? '<a href="mailto:' + h(m) + '">' + h(m) + '</a>' : dash; };

  /** 加盟・登録の状況の表示。kind＝council（協議会）／coop（協力確認書） */
  function stateTag(st, kind) {
    const lab = kind === 'council' ? { '済': '加盟済', '未': '未加盟' } : { '済': '登録済', '未': '未登録' };
    if (!st || !st.s) return dash;
    if (st.s === '済') return '<span class="tag2">' + lab['済'] + '</span>';
    if (st.s === '未') return '<b class="warn">' + lab['未'] + '</b>';
    return '<b class="warn">一部のみ</b> <span class="dim" style="font-size:11.5px">' + st.n + '/' + st.m + '名</span>';
  }

  /** 滞納履歴の表示（あり・以前あり＝注意の色／なし＝緑の印／不明＝薄く） */
  function arrearsTag(v) {
    if (v === 'あり') return '<b class="warn" style="background:#FDEBD8;padding:1px 8px;border-radius:10px">あり</b>';
    if (v === '以前あり') return '<b class="warn">以前あり</b>';
    if (v === 'なし') return '<span class="tag2">なし</span>';
    return '<span class="dim">不明</span>';
  }

  function cell(r, c) {
    const k = c[0], t = c[2];
    if (k === 'name') return '<button class="lk" data-a="mc" data-v="' + h(r.name) + '">' + h(r.name) + '</button>';
    if (t === 'n') {
      if (k === 'contactsN') return r[k] ? r[k] + '名' : '<span class="dim">未登録</span>';
      const warn = k === 'exp3', n = r[k];
      return n ? '<button class="lk" data-c="pop" data-k="' + KIND[k] + '" data-n="' + h(r.name) + '" title="押すと、この' + h(c[1]) + 'の一覧を開きます">' + (warn ? '<b class="warn">' + n + '</b>' : n) + '</button>' : num(0);
    }
    if (k === 'caution') return r.caution ? '<span class="clamp" title="' + h(r.caution) + '">' + h(r.caution) + '</span>' : dash;
    if (t === 'c') {
      if (k === 'arrears') return arrearsTag(r.arrears);
      if (k === 'infoS') { const miss = V.infoItems(r).filter(function (x) { return !x.ok; }).map(function (x) { return x.label; }); return r.infoS === '済' ? '<span class="tag2">済</span>' : '<b class="warn" title="未入力：' + h(miss.join('、')) + '">未</b> <span class="dim" style="font-size:11.5px">' + h(miss.join('・')) + '</span>'; }
      if (k === 'councilS') return stateTag(r.council, 'council');
      if (k === 'coopWS') return stateTag(r.coopW, 'coop');
      return stateTag(r.coop, 'coop') + (r.coop.date ? ' <span class="dim" style="font-size:11.5px">' + h(r.coop.date) + '</span>' : '');
    }
    if (k === 'mail') return mailLink(r.mail);
    return r[k] ? h(r[k]) : dash;
  }

  /* ---- 人数を押したときの一覧（面談状況・リンク／在留期限・ビザの種類・申請状況） ---- */
  const wLink = function (w) { return '<button class="lk" data-a="' + (emb ? 'w' : 'mw') + '" data-v="' + h(w.id) + '">' + h(w.n || '（名前未入力）') + '</button>'; };
  const F = function (w, k) { return WP().fmtVal(w, k); };
  function mtgThisMonth(w) {
    if (w.st !== '在籍中') return dash;
    const k = 'm' + ('0' + (TK.parse(D.today).getMonth() + 1)).slice(-2);
    return w[k] ? h(w[k]) : '<b class="warn">未実施</b>';
  }
  function popHtml() {
    if (!S.pop || !D) return '';
    const name = S.pop.name, kind = S.pop.kind;
    const ws = D.workers.filter(function (w) { return w.co === name; }), list = C.pick(ws, kind, D.today);
    const visa = kind === 'exp3' || kind === 'visa', gone = kind === 'retired' || kind === 'retiredY' || kind === 'retiredP' || kind === 'retPlan';
    const cols = visa
      ? [['就業者名'], ['在留期限'], ['期限まで'], ['現在のビザ種別'], ['申請するビザ種別'], ['ビザ申請状況']].concat(kind === 'visa' ? [['要対応の内容']] : []).concat([['トクティーPF']])
      : [['就業者名'], ['状況'], ['勤務開始日']].concat(gone ? [['退職日']] : []).concat([['最後の面談日'], ['今月の面談'], ['次回面談予定日'], ['定期面談報告書'], ['トクティーPF']]);
    const row = function (w) {
      const cs = visa
        ? [wLink(w), F(w, 'vExp'), F(w, 'vLeft'), F(w, 'vNow'), F(w, 'vNew'), F(w, 'vSt')].concat(kind === 'visa' ? [h(C.visaReasons(w, D.today).join('／')) || dash] : []).concat([F(w, 'pfUrl')])
        : [wLink(w), h(w.st), F(w, 'startD')].concat(gone ? [F(w, 'retD')] : []).concat([C.lastMtg(w) ? h(C.lastMtg(w)) : dash, mtgThisMonth(w), F(w, 'nextW'), F(w, 'repLink'), F(w, 'pfUrl')]);
      return '<tr class="' + (w.st === '退職済' ? 'grey' : '') + '">' + cs.map(function (x) { return '<td>' + x + '</td>'; }).join('') + '</tr>';
    };
    return '<section class="card" style="margin-top:16px;border:2px solid #1C1C1A"><div class="hd"><h2>' + h(name) + '　' + h(KIND_NAME[kind] || '') + '（' + list.length + '名）</h2>' +
      '<button class="btn ol sm" data-c="popclose">閉じる</button></div>' +
      (list.length ? '<div class="scroll" style="max-height:420px"><table class="lt"><thead><tr>' + cols.map(function (c) { return '<th>' + h(c[0]) + '</th>'; }).join('') + '</tr></thead><tbody>' + list.map(row).join('') + '</tbody></table></div>'
        : '<div class="dim" style="padding:16px">該当する就業者はいません</div>') +
      '<div class="crumb" style="padding:8px 16px;border-top:1px solid #E6E5E0">基準日 ' + h(D.today) + '。就業者名を押すと詳細へ移ります（「戻る」でここに戻ります）。' +
      (visa ? '在留期限は、期限切れを含まない3か月以内です。' : '') + '</div></section>';
  }

  /* ---- 一覧ページ ---- */
  function table() {
    const items = C.query(rows, S), shown = items.slice(0, S.limit);
    const head = COLS.map(function (c, i) {
      const on = S.sort.k === c[0];
      return '<th class="' + (i === 0 ? 'p0' : '') + (c[2] === 'n' ? ' num' : '') + '"><button data-c="sort" data-v="' + c[0] + '">' + h(c[1]) + (on ? (S.sort.d > 0 ? ' ▲' : ' ▼') : '') + '</button></th>';
    }).join('');
    const body = shown.map(function (r) {
      return '<tr>' + COLS.map(function (c, i) { return '<td class="' + (i === 0 ? 'p0' : '') + (c[2] === 'n' ? ' num' : '') + '">' + cell(r, c) + '</td>'; }).join('') + '</tr>';
    }).join('');
    return '<div class="hd"><div><h2>企業の詳細（' + items.length + '社' + (items.length > S.limit ? '・先頭' + S.limit + '社を表示' : '') + '）</h2></div></div>' +
      '<div class="scroll tb" style="max-height:640px"><table class="lt"><thead><tr>' + head + '</tr></thead><tbody>' +
      (shown.length ? body : '<tr><td colspan="' + COLS.length + '" class="dim" style="padding:28px;text-align:center">条件に合う企業がありません</td></tr>') + '</tbody></table></div>' +
      (items.length > S.limit ? '<div style="padding:12px 16px"><button class="btn ol" data-c="more">さらに100社表示（残り' + (items.length - S.limit) + '社）</button></div>' : '');
  }

  function build() {
    const all = api().all();
    const base = C.summarize(D.workers, D.today, { masters: D.companies || {}, recs: all });   // ユニークコードは、法人番号（無ければ企業名）から計算＝全社で同じ値
    rows = base.map(function (r) { const m = C.merge(r, all[r.name]); m.infoS = V.infoState(m); return m; });
  }

  function listPage() {
    const live = rows.filter(function (r) { return r.active + r.pre > 0; });
    const sum = function (k) { return live.reduce(function (s, r) { return s + r[k]; }, 0); };
    const kpi = function (l, v, s) { return '<div class="card kpi"><div class="l">' + l + '</div><div class="v">' + v + '</div><div class="s">' + s + '</div></div>'; };
    const nF = FILTERS.filter(function (f) { return S[f[0]]; }).length + (S.council ? 1 : 0) + (S.coop ? 1 : 0) + (S.coopW ? 1 : 0) + (S.info ? 1 : 0) + (S.arrears ? 1 : 0) + (S.showEmpty ? 1 : 0) + (S.risk ? 1 : 0);
    return '<div class="top"><div><div class="crumb">就業者管理</div><h1>企業一覧</h1></div></div>' +
      '<div class="kpis" style="grid-template-columns:repeat(auto-fill,minmax(210px,1fr))">' +
      kpi('企業数', live.length + '<span style="font-size:14px;font-weight:500">社</span>', '就業者・就業予定者がいる企業（退職者だけの企業を含めると ' + rows.length + '社）') +
      kpi('就業者数', sum('active') + '<span style="font-size:14px;font-weight:500">名</span>', '在籍中') +
      kpi('就業予定者数', sum('pre') + '<span style="font-size:14px;font-weight:500">名</span>', '就業前（勤務開始日が基準日より後）') + '</div>' +
      '<div id="co-pop">' + popHtml() + '</div>' +
      '<section class="card" style="margin-top:16px"><div class="hd"><div class="crumb">企業は、トクティーPFから自動で作られます。企業名を押すと、担当者・協力確認書・メモを管理できます。人数を押すと、就業者の一覧が開きます。</div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
      '<button class="btn ol' + (S.open ? ' on' : '') + '" data-c="filt">絞り込み' + (nF ? '（' + nF + '）' : '') + '</button>' +
      '<label class="fld" style="flex-direction:row;align-items:center;gap:8px">検索<input data-c="q" value="' + h(S.q) + '" placeholder="企業名" style="width:220px" autocomplete="off"></label></div></div>' +
      '<div id="co-filt">' + filters() + '</div><div id="co-tbl">' + table() + '</div>' +
      '<div class="crumb" style="padding:10px 16px;border-top:1px solid #E6E5E0;line-height:1.8">「在留期限3か月以内」は期限切れを含みません。退職済の就業者は数えません。「退職予定」は、退職日が基準日より後の人です。' +
      '「協議会」は、PFの就業者ごとの「済」から企業ごとに判定します（退職していない全員が済＝加盟済、一部の人だけ済＝一部のみ）。' +
      '「協力確認書（企業）」は、企業ページで日付を入れると登録済み（日付なしでも、PFが済なら登録済み）。「協力確認書（就業者）」は、就業者ごとに日付かPFの済があれば登録済みで、退職していない全員が済なら「済」です。基準日 ' + h(D.today) + '。' +
      '住所・代表者・TEL・初めて受け入れた日はPFの企業情報です（ここでは入力しません）。「企業情報」の済・未は、PFの企業情報（法人番号・郵便番号・住所・電話番号・代表者名・代表者役職）がすべて入っていれば済です（暫定の判定）。「ユニークコード」は企業ごとの番号（C-＋英数字8文字）で、法人番号（無ければ企業名）から計算するため、どのPC・誰の画面でも同じ企業は同じコードです。「当年の退職者数」は退職日が今年の人、「前年までの退職者数」はそれ以前（退職日が空の退職者を含む）の人です。企業名の「株式会社」「（株）」などの違いは、検索のときだけ同じとみなします。</div></section>';
  }

  /** 絞り込み欄（「絞り込み」ボタンを押したときだけ出す） */
  function filters() {
    if (!S.open) return '';
    const st = function (k, label) {
      return '<label class="fld">' + label + '<select data-c="f" data-v="' + k + '"><option value="">すべて</option>' + ST_OPT.map(function (o) { return '<option value="' + o[0] + '"' + (S[k] === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>';
    };
    return '<div class="bar">' + FILTERS.map(function (f) {
      return '<label class="fld">' + f[1] + '<select data-c="f" data-v="' + f[0] + '"><option value="">すべて</option>' +
        C.options(rows, f[0]).map(function (x) { return '<option' + (S[f[0]] === x ? ' selected' : '') + '>' + h(x) + '</option>'; }).join('') + '</select></label>';
    }).join('') + st('council', '協議会') + st('coop', '協力確認書（企業）') + st('coopW', '協力確認書（就業者）') +
      '<label class="fld">滞納履歴<select data-c="f" data-v="arrears"><option value="">すべて</option>' + C.ARREARS.map(function (x) { return '<option' + (S.arrears === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></label>' +
      '<label class="fld">企業情報<select data-c="f" data-v="info"><option value="">すべて</option><option' + (S.info === '済' ? ' selected' : '') + '>済</option><option' + (S.info === '未' ? ' selected' : '') + '>未</option></select></label>' +
      '<label class="chk" style="margin-bottom:6px"><input type="checkbox" data-c="risk"' + (S.risk ? ' checked' : '') + '>ビザの要対応（3か月以内・期限切れ・申請中）がある企業だけ</label>' +
      '<label class="chk" style="margin-bottom:6px"><input type="checkbox" data-c="empty"' + (S.showEmpty ? ' checked' : '') + '>在籍中・就業前がいない企業（退職者だけ）も表示</label>' +
      '<button class="lk" data-c="clear" style="margin-bottom:8px;font-size:12px">絞り込みを解除</button></div>';
  }

  /* ---- 詳細ページ ---- */
  const field = function (label, inner, wide) { return '<label class="fld"' + (wide ? ' style="grid-column:1/-1"' : '') + '>' + label + inner + '</label>'; };
  const pfv = function (k, v) { return '<div><div class="k">' + k + ' <span class="ot">PF</span></div><div class="v">' + (String(v || '').trim() ? h(v) : dash) + '</div></div>'; };
  const dateIn = function (attrs, v) { return '<input type="date" ' + attrs + ' value="' + h(toDash(v)) + '" style="width:150px">'; };
  const fmtAt = function (iso) { const d = iso ? new Date(iso) : null; return d && !isNaN(d) ? d.getFullYear() + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + ('0' + d.getDate()).slice(-2) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) : ''; };

  /** 企業の就業者一覧（全員。退職者・退職予定者も含む）。面談状況・ビザ・リンクつき */
  function workerTable(ws) {
    const list = C.pick(ws, 'all', D.today);
    if (!list.length) return '<div class="dim" style="padding:14px 16px">就業者がいません。</div>';
    const head = ['就業者名', '状況', '勤務開始日', '退職日', '在留期限', '期限まで', '現在のビザ種別', 'ビザ申請状況', '最後の面談日', '今月の面談', '次回面談予定日', '定期面談報告書', 'トクティーPF'];
    const row = function (w) {
      const plan = w.st !== '退職済' && w.retD && String(w.retD) > D.today;
      const st = h(w.st) + (plan ? ' <b class="warn" style="font-size:11.5px">退職予定</b>' : '');
      return '<tr class="' + (w.st === '退職済' ? 'grey' : '') + '"><td>' + wLink(w) + '</td><td>' + st + '</td><td>' + F(w, 'startD') + '</td><td>' + F(w, 'retD') + '</td><td>' + F(w, 'vExp') + '</td><td>' + F(w, 'vLeft') + '</td><td>' + F(w, 'vNow') + '</td><td>' + F(w, 'vSt') + '</td>' +
        '<td>' + (C.lastMtg(w) ? h(C.lastMtg(w)) : dash) + '</td><td>' + mtgThisMonth(w) + '</td><td>' + F(w, 'nextW') + '</td><td>' + F(w, 'repLink') + '</td><td>' + F(w, 'pfUrl') + '</td></tr>';
    };
    return '<div class="scroll" style="max-height:520px"><table class="lt"><thead><tr>' + head.map(function (x) { return '<th>' + h(x) + '</th>'; }).join('') + '</tr></thead><tbody>' + list.map(row).join('') + '</tbody></table></div>' +
      '<div class="crumb" style="padding:8px 16px;border-top:1px solid #E6E5E0">就業者名を押すと詳細へ移ります（「戻る」でここに戻ります）。在籍中・就業前・退職済の順です。</div>';
  }

  function detailPage() {
    const r = rows.filter(function (x) { return x.name === S.cur; })[0];
    if (!r) return '<div class="card" style="padding:20px">企業が見つかりません。' + (emb ? '<button class="lk" data-a="back">戻る</button>' : '<button class="lk" data-c="cback">企業一覧へ戻る</button>') + '</div>';
    const ws = D.workers.filter(function (w) { return w.co === r.name; }), rec = api().get(r.name), isAd = TK.myLogic.isAdmin(me().email, TK.ADMINS);
    const miss = function (key) { return ws.filter(function (w) { return w.st !== '退職済' && String(w[key] || '').trim() !== '済'; }).map(function (w) { return w.n; }); };
    const stLine = function (st, kind, key) {
      const m = miss(key);
      return '<div>' + stateTag(st, kind) + '</div>' + (m.length && st.s !== '' ? '<div class="crumb" style="margin-top:4px;line-height:1.6">済でない人：' + h(m.join('、')) + '</div>' : '');
    };
    const ct = r.contacts.map(function (c) {
      const i = function (k, type, w) { return '<input data-c="ct" data-id="' + h(c.id) + '" data-k="' + k + '" type="' + type + '" value="' + h(c[k]) + '" autocomplete="off" style="width:' + w + 'px">'; };
      return '<tr><td>' + i('name', 'text', 150) + '</td><td>' + i('role', 'text', 130) + '</td><td>' + i('tel', 'text', 140) + '</td><td>' + i('mail', 'email', 230) + '</td>' +
        '<td><button class="lk" data-c="ctdel" data-id="' + h(c.id) + '" style="font-size:12px">削除</button></td></tr>';
    }).join('');
    // 協力確認書：就業者ごと（退職していない人。いなければ全員）
    const live = ws.filter(function (w) { return w.st !== '退職済'; }), cw = (live.length ? live : ws).slice().sort(function (a, b) { return String(a.n).localeCompare(String(b.n), 'ja'); });
    const cwRows = cw.map(function (w) {
      const x = C.coopWorker(w, rec);
      return '<tr class="' + (w.st === '退職済' ? 'grey' : '') + '"><td>' + wLink(w) + '</td><td>' + h(w.st) + '</td><td>' + (x.pf ? '済' : '<span class="dim">未</span>') + '</td><td>' + dateIn('data-c="coopw" data-id="' + h(w.id) + '"', x.date) + '</td><td>' + (x.s === '済' ? '<span class="tag2">登録済</span>' : '<b class="warn">未登録</b>') + '</td></tr>';
    }).join('');
    const vis = C.pick(ws, 'visa', D.today);
    const cc = r.coop;
    const memos = r.memos.slice().sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
    const memoHtml = memos.length ? memos.map(function (m) {
      return '<div style="padding:10px 16px;border-bottom:1px solid #E6E5E0"><div class="crumb" style="display:flex;gap:10px;align-items:center"><b>' + h(m.name || m.by || '（書いた人不明）') + '</b><span>' + h(fmtAt(m.at)) + '</span>' +
        (C.canDeleteMemo(m, me().email, isAd) ? '<button class="lk" data-c="memodel" data-id="' + h(m.id) + '" style="font-size:12px;margin-left:auto">削除</button>' : '') + '</div>' +
        '<div style="white-space:pre-wrap;line-height:1.7;margin-top:4px">' + h(m.text) + '</div></div>';
    }).join('') : '<div class="dim" style="padding:12px 16px">まだメモはありません。</div>';
    const sub = function (title, right) { return '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap;padding:12px 16px 4px;border-top:1px solid #E6E5E0"><b>' + title + '</b>' + (right ? '<span class="crumb">' + right + '</span>' : '') + '</div>'; };
    // 見出しの横の人数（（　）の中。押すと、その人たちの一覧が開く）
    const num = function (label, k, n, warn) {
      return label + ' ' + (n ? '<button class="lk" data-c="pop" data-k="' + k + '" data-n="' + h(r.name) + '" style="font-size:14px;font-weight:700' + (warn ? ';color:#B4470A' : '') + '">' + n + '名</button>' : '<span class="dim">0名</span>');
    };
    const nums = '<span class="crumb" style="font-size:14px;color:#2B2A27">（' + [num('就業者', 'working', r.active), num('就業予定者', 'planned', r.pre), num('当年の退職者', 'retiredY', r.retY), num('前年までの退職者', 'retiredP', r.retP), num('退職予定者', 'retPlan', r.retPlan), num('受け入れ累計', 'all', r.total), num('在留期限3か月以内', 'exp3', r.exp3, true)].join('　') + '）</span>';
    const contactsBlock = sub('担当者（' + r.contacts.length + '名）', 'メールアドレスのある人は、種々書類・メールの送付先に選べます（報告書作成タブの「企業アドレス」で選択）') +
      '<div class="ncform" style="border:0;margin:0"><label class="fld">担当者名 <span class="warn">必須</span><input data-c="cf" data-k="name" value="' + h(CF.name) + '" autocomplete="off" style="width:160px"></label>' +
      '<label class="fld">部署・役職<input data-c="cf" data-k="role" value="' + h(CF.role) + '" autocomplete="off" style="width:140px"></label>' +
      '<label class="fld">電話番号<input data-c="cf" data-k="tel" value="' + h(CF.tel) + '" autocomplete="off" style="width:150px"></label>' +
      '<label class="fld">メールアドレス<input data-c="cf" data-k="mail" type="email" value="' + h(CF.mail) + '" autocomplete="off" style="width:240px"></label>' +
      '<button class="btn" data-c="ctadd">担当者を追加</button></div>' +
      (r.contacts.length ? '<div class="scroll"><table class="lt"><thead><tr><th>担当者名</th><th>部署・役職</th><th>電話番号</th><th>メールアドレス</th><th></th></tr></thead><tbody>' + ct + '</tbody></table></div>'
        : '<div class="dim" style="padding:4px 16px 12px">まだ担当者は登録されていません。' + (r.pfCp ? 'PFの「雇用主の担当者名」は「' + h(r.pfCp) + '」です。' : '') + '</div>');
    const councilBlock = sub('協議会', 'PFの就業者ごとの「済」から判定（退職していない人が対象）') +
      '<div class="grid" style="padding-top:8px"><div><div class="k">特定技能協議会の加盟状況</div><div class="v">' + stLine(r.council, 'council', 'council') + '</div></div></div>';
    const coopBlock = sub('協力確認書', '企業と就業者のどちらも、日付を入れられます（入力すると、その場で保存）') +
      '<div class="grid" style="padding-top:8px"><div><div class="k">【企業】協力確認書の提出日</div><div class="v" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">' + dateIn('data-c="coopc"', rec.coopD) +
      (cc.s === '済' ? '<span class="tag2">登録済</span>' : '<b class="warn">' + (cc.s === '一部' ? '一部のみ' : '未登録') + '</b>') + '</div>' +
      '<div class="crumb" style="margin-top:4px;line-height:1.6">' + (rec.coopD ? '' : 'PFの状況：' + (cc.s === '済' ? '済（日付はPFに無いため、ここで入力できます）' : cc.s === '一部' ? '一部の就業者だけ済' : cc.s === '未' ? '未' : '—')) + '</div></div>' +
      '<div><div class="k">【就業者】協力確認書</div><div class="v" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">' + h(r.coopW.n + '/' + r.coopW.m) + '名が登録済み ' +
      '<button class="btn ol sm" data-c="coopshow">' + (S.coopOpen ? '就業者名を隠す' : '就業者名を表示する') + '</button></div></div></div>' +
      (S.coopOpen ? '<div style="padding:0 16px 6px" class="crumb">日付を入れるか、PFが「済」なら登録済みです。</div>' +
        (cw.length ? '<div class="scroll" style="max-height:360px"><table class="lt"><thead><tr><th>就業者名</th><th>状況</th><th>PF（本人）</th><th>提出日</th><th>登録</th></tr></thead><tbody>' + cwRows + '</tbody></table></div>' : '<div class="dim" style="padding:12px 16px">就業者がいません。</div>') : '');
    return '<div>' + (emb ? '<button class="lk" data-a="back">← 戻る</button>' : '<button class="lk" data-c="cback">← 企業一覧へ戻る</button>') + '</div>' +
      '<div class="top"><div><div class="crumb">企業詳細</div><h1>' + h(r.name) + '</h1></div></div>' +
      '<div class="note">この企業は、トクティーPFから自動で作られています。<b>PF</b>の印の項目は、PFの値を表示するだけで、ここでは入力しません。メール・担当者・協力確認書の日付・メモは、このシステムで入力し、<b>全社で共有する情報</b>です。' +
      '<b>いまは保存先がこのブラウザのみ</b>のため、他のPC・他の人の画面には届きません（クラウドDBをつなぐと、入力した内容が全社で共有されます）。</div>' +
      '<section class="card" style="margin-top:16px"><div class="hd" style="gap:4px;flex-wrap:wrap;justify-content:flex-start"><h2>企業情報</h2>' + nums + '</div>' +
      '<div id="co-pop" style="padding:0 16px 12px">' + popHtml() + '</div>' +
      '<div class="grid"><div><div class="k">ユニークコード <span class="ot">自動</span></div><div class="v"><b>' + (r.code ? h(r.code) : dash) + '</b></div></div>' +
      '<div><div class="k">企業情報（PFの項目が揃っているか） <span class="ot">自動</span></div><div class="v">' + (r.infoS === '済' ? '<span class="tag2">済</span>' : '<b class="warn">未</b> <span class="dim" style="font-size:12px">未入力：' + h(V.infoItems(r).filter(function (x) { return !x.ok; }).map(function (x) { return x.label; }).join('・')) + '</span>') + '</div></div>' + pfv('法人番号', r.pfCorpNo) + pfv('郵便番号', r.pfZip) + pfv('住所', r.adr) + pfv('電話番号', r.tel) + pfv('代表者名', r.rep) + pfv('代表者役職', r.pfRepRole) +
      pfv('初めて受け入れた日', r.firstD) +
      '<div><div class="k">業種 / 勤務地</div><div class="v">' + (r.ind ? h(r.ind) : dash) + ' / ' + (r.area ? h(r.area) : dash) + '</div></div>' +
      '<div><div class="k">営業 / 担当CS / 外国人CS</div><div class="v">' + (r.sales ? h(r.sales) : dash) + ' / ' + (r.cs ? h(r.cs) : dash) + ' / ' + (r.coord ? h(r.coord) : dash) + '</div></div>' +
      '<div><div class="k">滞納履歴 <span class="ot">入力・全社共有</span></div><div class="v"><select data-c="info" data-k="arrears" aria-label="滞納履歴">' + C.ARREARS.map(function (x) { return '<option' + (r.arrears === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select> ' + arrearsTag(r.arrears) + '</div></div>' +
      field('企業留意点（自由記述。トラブルの状況・対応の悪さなどを書いて共有）', '<textarea data-c="info" data-k="caution" rows="4" placeholder="例：○月に支払いの遅れあり。連絡は担当者宛に…" style="width:100%;box-sizing:border-box;font:inherit;padding:8px;border:1px solid #CFCEC8;border-radius:8px">' + h(r.caution) + '</textarea>', true) +
      field('メールアドレス（会社の代表。ここで入力・全社共有）', '<input data-c="info" data-k="mail" type="email" value="' + h(r.mail) + '" placeholder="name@example.com" autocomplete="off" style="width:100%">') + '</div>' +
      contactsBlock + councilBlock + coopBlock + '</section>' +
      '<section class="card" style="margin-top:16px"><div class="hd"><h2>就業者一覧（退職者・退職予定者を含む　' + ws.length + '名）</h2><span class="crumb">面談状況・リンクつき</span></div>' + workerTable(ws) + '</section>' +
      '<section class="card" style="margin-top:16px"><div class="hd"><h2>ビザのまとめ</h2><span class="crumb">要対応 ' + vis.length + '名</span></div>' +
      (vis.length ? '<div class="scroll"><table class="lt"><thead><tr><th>就業者名</th><th>在留期限</th><th>期限まで</th><th>現在のビザ種別</th><th>ビザ申請状況</th><th>要対応の内容</th></tr></thead><tbody>' +
        vis.map(function (w) { return '<tr><td>' + wLink(w) + '</td><td>' + F(w, 'vExp') + '</td><td>' + F(w, 'vLeft') + '</td><td>' + F(w, 'vNow') + '</td><td>' + F(w, 'vSt') + '</td><td>' + h(C.visaReasons(w, D.today).join('／')) + '</td></tr>'; }).join('') + '</tbody></table></div>'
        : '<div class="dim" style="padding:14px 16px">ビザの要対応（在留期限3か月以内・期限切れ・申請中・追加資料対応）の就業者はいません。</div>') +
      '<div class="crumb" style="padding:8px 16px;border-top:1px solid #E6E5E0;line-height:1.7">管理表のビザ期限・申請状況から作っています（期限切れを含みます）。</div></section>' +
      '<section class="card" style="margin-top:16px"><div class="hd"><h2>メモ（全社で共有）</h2><span class="crumb">追記型：書いた人と日時が残ります。消せるのは、書いた本人と管理者です</span></div>' +
      '<div style="padding:14px 16px;border-bottom:1px solid #E6E5E0"><textarea data-c="memotext" rows="3" style="width:100%;box-sizing:border-box;font:inherit;padding:10px;border:1px solid #CFCEC8;border-radius:8px" placeholder="この企業についてのメモ（注意点・やりとりの経緯など）">' + h(MF.text) + '</textarea>' +
      '<div style="margin-top:8px"><button class="btn" data-c="memoadd">メモを追加</button></div></div>' + memoHtml + '</section>';
  }

  P.page = function (data) {
    if (emb) { emb = false; S.cur = null; S.pop = null; }   // 就業者管理表から開いた表示のあとで一覧を開いたら、一覧に戻す
    D = data; build();
    return S.cur ? detailPage() : listPage();
  };
  P.open = function (name) { emb = false; S.cur = name; S.pop = null; S.coopOpen = false; };
  P.close = function () { emb = false; S.cur = null; S.pop = null; };
  /** 就業者管理表の企業名を押したときの表示。企業一覧の企業詳細と同じ内容を、就業者管理表の中に出す */
  P.embed = function (data, name) { if (!emb || S.cur !== name) { S.pop = null; S.coopOpen = false; } emb = true; S.cur = name; D = data; build(); return detailPage(); };

  /* ---- 操作 ---- */
  const set = function (id, html) { const e = document.getElementById(id); if (e) e.innerHTML = html; };
  const mailOk = function (m) { return !m || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.trim()); };

  document.addEventListener('input', function (e) {
    const t = e.target, c = t.dataset && t.dataset.c;
    if (!c) return;
    if (c === 'q') { S.q = t.value; S.limit = 100; set('co-tbl', table()); }
    else if (c === 'cf') CF[t.dataset.k] = t.value;
    else if (c === 'memotext') MF.text = t.value;
  });
  document.addEventListener('change', function (e) {
    const t = e.target, c = t.dataset && t.dataset.c;
    if (!c || !D) return;
    if (c === 'f') { S[t.dataset.v] = t.value; }
    else if (c === 'risk') S.risk = t.checked;
    else if (c === 'empty') S.showEmpty = t.checked;
    else if (c === 'coopc' && S.cur) { api().setCoop(S.cur, 'company', toSlash(t.value)); TK.rerender(); TK.toast('保存しました'); return; }
    else if (c === 'coopw' && S.cur) { api().setCoop(S.cur, t.dataset.id, toSlash(t.value)); TK.rerender(); TK.toast('保存しました'); return; }
    else if (c === 'info' && S.cur) {
      const k = t.dataset.k, v = t.value.trim();
      if (k === 'mail' && !mailOk(v)) { TK.toast('メールアドレスの形式が正しくありません'); TK.rerender(); return; }
      if (k === 'arrears' && C.ARREARS.indexOf(v) < 0) { TK.toast('滞納履歴は、あり・以前あり・なし・不明から選んでください'); TK.rerender(); return; }
      api().set(S.cur, (function () { const o = {}; o[k] = v; return o; })());
      TK.toast('保存しました'); return;
    }
    else if (c === 'ct' && S.cur) {
      const k = t.dataset.k, v = t.value.trim();
      if (k === 'name' && !v) { TK.toast('担当者名は空にできません'); TK.rerender(); return; }
      if (k === 'mail' && !mailOk(v)) { TK.toast('メールアドレスの形式が正しくありません'); TK.rerender(); return; }
      api().updateContact(S.cur, t.dataset.id, (function () { const o = {}; o[k] = v; return o; })());
      TK.toast('保存しました'); return;
    }
    else return;
    S.limit = 100; TK.rerender();   // 絞り込みの件数表示（ボタンの数字）も更新するため、画面を描き直す
  });
  document.addEventListener('click', function (e) {
    const t = e.target.closest && e.target.closest('[data-c]');
    if (!t || !D || t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA') return;
    const c = t.dataset.c;
    if (c === 'sort') { const k = t.dataset.v; S.sort = { k: k, d: S.sort.k === k && S.sort.d > 0 ? -1 : 1 }; set('co-tbl', table()); }
    else if (c === 'more') { S.limit += 100; set('co-tbl', table()); }
    else if (c === 'filt') { S.open = !S.open; TK.rerender(); }
    else if (c === 'clear') { FILTERS.forEach(function (f) { S[f[0]] = ''; }); S.council = ''; S.coop = ''; S.coopW = ''; S.info = ''; S.arrears = ''; S.risk = false; S.showEmpty = false; S.limit = 100; TK.rerender(); }
    else if (c === 'pop') {
      const same = S.pop && S.pop.name === t.dataset.n && S.pop.kind === t.dataset.k;
      S.pop = same ? null : { name: t.dataset.n, kind: t.dataset.k };
      set('co-pop', popHtml());
      const el = document.getElementById('co-pop'); if (el && S.pop) el.scrollIntoView({ block: 'nearest' });
    }
    else if (c === 'coopshow') { S.coopOpen = !S.coopOpen; TK.rerender(); }
    else if (c === 'popclose') { S.pop = null; set('co-pop', ''); }
    else if (c === 'cback') { S.cur = null; S.pop = null; window.scrollTo(0, 0); TK.rerender(); }
    else if (c === 'ctadd' && S.cur) {
      const bad = C.validContact(CF);
      if (bad) { TK.toast(bad); return; }
      api().addContact(S.cur, C.makeContact(CF));
      CF.name = ''; CF.role = ''; CF.tel = ''; CF.mail = '';
      TK.rerender(); TK.toast('担当者を追加しました');
    }
    else if (c === 'memoadd' && S.cur) {
      const bad = C.validMemo(MF.text);
      if (bad) { TK.toast(bad); return; }
      const u = me();
      api().addMemo(S.cur, C.makeMemo({ text: MF.text, by: u.email, name: u.name, at: new Date().toISOString() }));
      MF.text = ''; TK.rerender(); TK.toast('メモを追加しました');
    }
    else if (c === 'memodel' && S.cur) {
      const m = (api().get(S.cur).memos || []).filter(function (x) { return x.id === t.dataset.id; })[0], u = me();
      if (m && !C.canDeleteMemo(m, u.email, TK.myLogic.isAdmin(u.email, TK.ADMINS))) { TK.toast('このメモを消せるのは、書いた本人と管理者だけです'); return; }
      if (!confirm('このメモを削除します。よろしいですか？')) return;
      api().removeMemo(S.cur, t.dataset.id); TK.rerender(); TK.toast('削除しました');
    }
    else if (c === 'ctdel' && S.cur) {
      if (!confirm('この担当者を削除します。よろしいですか？')) return;
      api().removeContact(S.cur, t.dataset.id); TK.rerender(); TK.toast('削除しました');
    }
  });
})();
