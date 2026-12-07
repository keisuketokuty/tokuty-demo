/*
  マイページ。Googleログインのメールアドレスから、登録済みの担当者（外国人CSなど）を判断し、
  その人の担当の就業者・要対応のお知らせ・数字を自動で出す。管理者は全員分を見られる。
  ※ 判定はブラウザ内（authlogic.js の注意書きを参照）。実データを扱う前に、サーバー側の判定に切り替えること。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  TK.pages = TK.pages || {};
  const P = (TK.pages.mypage = {});
  const h = TK.h, ML = TK.myLogic;
  const MAP_KEY = 'tk.mypage.map', LIMIT = 100, SHOW = 8;
  // 手入力の数字・メモは「自分だけ」（ログインしたメールアドレスごとに、このブラウザへ保存。他の人には見えない）
  const NUMS_KEY = 'tk.mypage.nums.v1', MEMO_KEY = 'tk.mypage.memo.v1';
  const nk = function (base) { return base + '.' + (ML.normEmail(S.email) || 'guest'); };
  const loadNums = function () { return ML.cleanNums(TK.store.get(nk(NUMS_KEY), {})); };
  const loadMemos = function () { const a = TK.store.get(nk(MEMO_KEY), []); return Array.isArray(a) ? a : []; };

  let D = null;
  const S = { year: 0, memo: '', email: '', editName: false, role: '', retired: false, limit: LIMIT, open: {}, pick: null, q: '', who: '' };

  /** ログインしたメールアドレス → 担当者名（登録済みの担当者 → 未登録の人が選んでブラウザに保存した名前、の順） */
  function namesOf(email) {
    const st = ML.staffOf(email, TK.STAFF);
    if (st) return st.names.slice();
    const saved = TK.store.get(MAP_KEY, {});
    const v = saved[ML.normEmail(email)];
    return Array.isArray(v) ? v : [];
  }
  const staffOf = function (email) { return ML.staffOf(email, TK.STAFF); };

  const kpi = function (l, v, s, warn) { return '<div class="card kpi"><div class="l">' + l + '</div><div class="v' + (warn && v > 0 ? ' warn' : '') + '">' + v + '</div><div class="s">' + s + '</div></div>'; };
  const person = function (w) { return '<button class="lk" data-a="mw" data-v="' + h(w.id) + '">' + h(w.n) + '</button>'; };

  /** ログイン中のアカウント（大きく表示） */
  function header(names, admin, st) {
    const u = TK.auth.user;
    return '<div class="card" style="padding:18px 22px;display:flex;flex-wrap:wrap;gap:10px 40px;align-items:center">' +
      '<div><div class="crumb">ログイン中のアカウント</div>' +
      '<div style="font-size:28px;font-weight:700;line-height:1.3;margin-top:2px">' + h(u.name) + (admin ? ' <span class="badge b-act" style="font-size:12px;vertical-align:middle">管理者</span>' : '') + (st && st.team ? ' <span class="badge b-pre" style="font-size:12px;vertical-align:middle">' + h(st.team) + '</span>' : '') + '</div>' +
      '<div style="font-size:15px;color:#55544F;margin-top:2px">' + h(S.email) + '</div></div>' +
      '<div><div class="crumb">担当者名（就業者データの担当列の名前）</div><div style="font-size:15px;margin-top:2px"><b>' + (names.length ? names.map(h).join('、') : '未設定') + '</b>' +
      (st ? ' <span class="ot">登録済み</span>' : ' <button class="lk" data-m="editname" style="font-size:12px">変更</button>') + '</div></div></div>';
  }

  function nameForm(names) {
    const cands = ML.candidates(D.workers), cur = S.pick || names, q = S.q.trim().toLowerCase();
    const list = cands.filter(function (c) { return !q || c.toLowerCase().indexOf(q) >= 0; });
    return '<section class="card"><div class="hd"><h2>あなたの担当者名を選んでください</h2></div><div class="rpb">' +
      '<div class="note">就業者データの「担当CS・営業・コーディネーター・ビザ作成担当」の列に出てくる名前から、あなたの名前を選びます（複数選べます）。選んだ内容は、このアカウントとして、このブラウザに保存されます。</div>' +
      '<input data-m="nameq" value="' + h(S.q) + '" placeholder="名前を探す" style="height:34px;width:240px;border:1px solid #D6D5CF;border-radius:6px;padding:0 9px">' +
      '<div class="colgrid">' + list.map(function (c) {
        return '<div class="it"><label><input type="checkbox" data-m="namechk" data-v="' + h(c) + '"' + (cur.indexOf(c) >= 0 ? ' checked' : '') + '><span>' + h(c) + '</span></label></div>';
      }).join('') + (list.length ? '' : '<div class="dim" style="padding:8px">候補がありません</div>') + '</div>' +
      '<div style="display:flex;gap:10px"><button class="btn" data-m="namesave">この名前で表示する</button>' + (names.length ? '<button class="btn ol" data-m="namecancel">やめる</button>' : '') + '</div></div></section>';
  }

  function alertsHtml(own, scope) {
    const gs = ML.alerts(own, D.today), total = gs.filter(function (g) { return g.level !== 'info'; }).reduce(function (a, g) { return a + g.items.length; }, 0);
    const cls = { red: 'b-red', yellow: 'b-hold', info: 'b-pre' };
    return '<section class="card"><div class="hd"><h2>要対応のお知らせ' + (scope ? '（' + h(scope) + '）' : '') + '</h2><span class="crumb">至急・早めの対応：' + total + '件（退職済は除く）</span></div>' +
      gs.map(function (g) {
        const open = S.open[g.key], items = open ? g.items : g.items.slice(0, SHOW);
        return '<div style="padding:12px 16px;border-bottom:1px solid #E6E5E0"><div style="display:flex;gap:10px;align-items:center"><span class="badge ' + cls[g.level] + '">' + g.items.length + '件</span><b>' + h(g.title) + '</b></div>' +
          (g.items.length ? '<ul class="fl" style="margin-top:8px">' + items.map(function (it) {
            return '<li>' + person(it.o.w) + '<span class="dim">　' + h(it.o.w.co) + '　</span>' + h(it.note) + '</li>';
          }).join('') + '</ul>' + (g.items.length > SHOW ? '<button class="lk" data-m="toggle" data-v="' + g.key + '" style="font-size:12px;margin-top:6px">' + (open ? '閉じる' : '残り' + (g.items.length - SHOW) + '件も表示') + '</button>' : '')
            : '<div class="dim" style="margin-top:4px;font-size:12px">該当なし</div>') + '</div>';
      }).join('') + '</section>';
  }

  /** 月別の定期面談（実施した人数）。以前からある表 */
  function statsHtml(st) {
    const mo = Number(D.today.slice(5, 7));
    return '<section class="card"><div class="hd"><h2>月別の定期面談（' + D.today.slice(0, 4) + '年・実施した人数）</h2><span class="crumb">就業者面談日の月別入力が元です</span></div>' +
      '<div class="scroll"><table class="lt"><thead><tr>' + st.monthly.map(function (v, i) { return '<th' + (i + 1 === mo ? ' style="background:#E5ECF8"' : '') + '>' + (i + 1) + '月</th>'; }).join('') + '</tr></thead><tbody><tr>' +
      st.monthly.map(function (v, i) { return '<td' + (i + 1 === mo ? ' style="background:#F3F7FD"' : '') + '>' + (i + 1 > mo ? '<span class="dim">' + v + '</span>' : v) + '</td>'; }).join('') + '</tr></tbody></table></div></section>';
  }

  /** アカウントの下の数字（在籍中・就業前・退職者累計・転職数・リファラル数・退職率・1Q〜4Q面談率）。今年の数字 */
  /** リファラルの登録（リファラルページ）を、担当の就業者ぶんだけ、月ごとに数える */
  function refCounts(own, year) {
    const ids = {}; own.forEach(function (o) { ids[o.w.id] = 1; });
    return TK.referLogic.countByMonth(TK.referLogic.resolveAll(TK.api.referrals.all(), D.workers), ids, year);
  }
  function numbersHtml(own, scopeKey) {
    const st = ML.stats(own, D.today), year = Number(D.today.slice(0, 4)), rr = ML.retireRate(own), qs = ML.quarterRates(own, D.today, year);
    const tbl = ML.monthlyTable(own, D.today, year, { ref: refCounts(own, year) });
    const sumOf = function (k) { return tbl.reduce(function (a, r) { return a + (r[k] || 0); }, 0); };
    return '<div class="kpis" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">' +
      kpi('在籍中', st.active, '就業中の人数') + kpi('就業前', st.pre, '内定〜就業開始まで') +
      kpi('退職者累計', rr.gone, '受け入れ累計 ' + rr.total + '名') +
      kpi('転職数', sumOf('tjAct'), year + '年・転職支援（弊社対応）の合計') +
      kpi('リファラル数', sumOf('refAct'), year + '年・リファラルの登録の合計') +
      kpi('退職率', rr.rate == null ? '—' : rr.rate + '%', '退職者累計 ÷ 受け入れ累計') +
      qs.map(function (q) { return kpi(q.q + 'Q面談率', q.rate == null ? '—' : q.rate + '%', q.rate == null && !q.target ? '対象なし' : q.rate == null ? 'まだ始まっていません' : '実施 ' + q.done + ' ／ 対象 ' + q.target + '名'); }).join('') + '</div>';
  }

  /** 月別の表（縦軸：就業者数・退職・リファラル数・転職支援数、横軸：月）。目標・リファラル・転職支援の実数は手入力（自分だけに保存） */
  const TROWS = [
    ['就業者数', '就業中', 'work'], ['', '就業前', 'pre'],
    ['退職', '目標', 'retGoal', 1], ['', '退職数', 'retN'], ['', '退職予定', 'retPlan'], ['', '3か月以内退職', 'r3'], ['', '6か月以内退職', 'r6'], ['', '1年以内退職', 'r12'],
    ['リファラル数', '目標', 'refGoal', 1], ['', '実数', 'refAct'],
    ['転職支援数', '目標', 'tjGoal', 1], ['', '実数', 'tjAct']
  ];
  function tableHtml(own, scopeKey) {
    const today = Number(D.today.slice(0, 4)), year = S.year || today, mo = Number(D.today.slice(5, 7));
    const t = ML.monthlyTable(own, D.today, year, { ref: refCounts(own, year) }), nums = ML.getNums(loadNums(), scopeKey, year), cur = function (m) { return year === today && m === mo; };
    const span = {};
    TROWS.forEach(function (r, i) { if (r[0]) { let n = 1; while (TROWS[i + n] && !TROWS[i + n][0]) n++; span[i] = n; } });
    const body = TROWS.map(function (r, i) {
      const key = r[2], manual = !!r[3], tds = [];
      let sum = 0;
      for (let m = 1; m <= 12; m++) {
        const bg = cur(m) ? ' style="background:#F3F7FD"' : '';
        if (manual) {
          const v = nums[key][m - 1]; sum += typeof v === 'number' ? v : 0;
          tds.push('<td' + bg + '><input data-m="num" data-k="' + key + '" data-mo="' + m + '" value="' + (v === '' ? '' : v) + '" inputmode="numeric" autocomplete="off" aria-label="' + h(r[0] || '') + h(r[1]) + ' ' + m + '月" style="width:52px;height:28px;text-align:right;border:1px solid #D6D5CF;border-radius:5px;padding:0 6px"></td>');
        } else {
          const v = t[m - 1][key]; sum += (key === 'work' || key === 'pre') ? 0 : v;
          tds.push('<td' + bg + ' style="text-align:right">' + (t[m - 1].future ? '<span class="dim">' + v + '</span>' : v) + '</td>');
        }
      }
      const total = (key === 'work' || key === 'pre') ? '<span class="dim">—</span>' : '<b>' + sum + '</b>';
      return '<tr>' + (r[0] ? '<td rowspan="' + span[i] + '" style="font-weight:600;background:#F6F6F3;border-right:1px solid #E6E5E0;vertical-align:top">' + h(r[0]) + '</td>' : '') +
        '<td>' + h(r[1]) + '</td>' + tds.join('') + '<td style="text-align:right;background:#FAFAF8">' + total + '</td></tr>';
    }).join('');
    return '<section class="card"><div class="hd"><h2>月別の数字（' + year + '年）</h2><div style="display:flex;gap:8px;align-items:center">' +
      '<button class="btn ol sm" data-m="year" data-v="-1">‹ ' + (year - 1) + '年</button><button class="btn ol sm" data-m="year" data-v="1"' + (year >= today + 1 ? ' disabled' : '') + '>' + (year + 1) + '年 ›</button></div></div>' +
      '<div class="scroll"><table class="lt"><thead><tr><th colspan="2">項目</th>' + t.map(function (r) { return '<th style="text-align:right' + (cur(r.m) ? ';background:#E5ECF8' : '') + '">' + r.m + '月</th>'; }).join('') + '<th style="text-align:right">年計</th></tr></thead><tbody>' + body + '</tbody></table></div>' +
      '<div class="note" style="margin:12px 16px;line-height:1.8">' +
      '<b>自動で出す行</b>（担当の就業者から集計。薄い数字は、今月より後の見込み）：就業中・就業前は<b>月末の人数</b>／退職数は<b>その月に退職した人数</b>／退職予定は<b>その月に退職予定の人数</b>／' +
      '3か月・6か月・1年以内退職は、その月の退職者のうち<b>勤務開始から3か月・6か月・1年以内</b>の人数（短いほうも含む）。<br>' +
      '<b>リファラル数・転職支援数の実数も自動</b>です：リファラル数＝「リファラル」ページの登録（紹介月がその月の件数）／転職支援数＝その月に退職した人のうち、転職支援ステータスが「弊社対応」の人数。<br><b>入力する行</b>（各目標）：数字を入れると保存されます。<b>自分だけに保存</b>（他の人には見えません。いまはこのブラウザのみ）。表示の範囲（全員／担当者）ごとに別に保存されます。' +
      '<br>数字の定義は<b>暫定</b>です。</div></section>';
  }

  /** メモ（自分だけに保存。追記型。日時つき） */
  function memoHtml() {
    const list = loadMemos().slice().sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
    const fmt = function (iso) { const d = iso ? new Date(iso) : null; return d && !isNaN(d) ? d.getFullYear() + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + ('0' + d.getDate()).slice(-2) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) : ''; };
    return '<section class="card"><div class="hd"><h2>メモ（自分だけ）</h2><span class="crumb">あなた以外には見えません。日時が残ります。いまはこのブラウザのみに保存</span></div>' +
      '<div style="padding:14px 16px;border-bottom:1px solid #E6E5E0"><textarea data-m="memotext" rows="3" style="width:100%;box-sizing:border-box;font:inherit;padding:10px;border:1px solid #CFCEC8;border-radius:8px" placeholder="自分用のメモ（やること・気づいたことなど）">' + h(S.memo) + '</textarea>' +
      '<div style="margin-top:8px"><button class="btn" data-m="memoadd">メモを追加</button></div></div>' +
      (list.length ? list.map(function (m) {
        return '<div style="padding:10px 16px;border-bottom:1px solid #E6E5E0"><div class="crumb" style="display:flex;gap:10px;align-items:center"><span>' + h(fmt(m.at)) + '</span><button class="lk" data-m="memodel" data-v="' + h(m.id) + '" style="font-size:12px;margin-left:auto">削除</button></div>' +
          '<div style="white-space:pre-wrap;line-height:1.7;margin-top:4px">' + h(m.text) + '</div></div>';
      }).join('') : '<div class="dim" style="padding:12px 16px">まだメモはありません。</div>') + '</section>';
  }

  function listHtml(own, scope) {
    let items = own.filter(function (o) { return S.retired || o.w.st !== '退職済'; });
    if (S.role) items = items.filter(function (o) { return o.roles.indexOf(S.role) >= 0; });
    const order = { '在籍中': 0, '就業前': 1, '退職済': 2 };
    items = items.slice().sort(function (a, b) {
      const x = typeof a.w.vLeft === 'number' ? a.w.vLeft : 99999, y = typeof b.w.vLeft === 'number' ? b.w.vLeft : 99999;
      return order[a.w.st] - order[b.w.st] || x - y;
    });
    const shown = items.slice(0, S.limit), P2 = TK.pages.workers;
    return '<section class="card"><div class="hd"><h2>' + (scope === '全員' ? '全就業者' : '担当の就業者') + '（' + items.length + '名）</h2><div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">' +
      '<label class="fld" style="flex-direction:row;align-items:center;gap:6px">担当<select data-m="role"><option value="">すべて</option>' + ML.ROLES.map(function (r) { return '<option' + (S.role === r[1] ? ' selected' : '') + '>' + h(r[1]) + '</option>'; }).join('') + '</select></label>' +
      '<label class="chk"><input type="checkbox" data-m="retired"' + (S.retired ? ' checked' : '') + '>退職済も表示</label></div></div>' +
      '<div class="scroll"><table class="lt"><thead><tr><th>就業者名</th><th>雇用主名</th><th>担当</th><th>在籍状況</th><th>ビザ期限</th><th>期限まで</th><th>今月の面談</th><th>次回面談予定</th><th>報告書</th></tr></thead><tbody>' +
      shown.map(function (o) {
        const w = o.w;
        return '<tr class="' + (w.st === '退職済' ? 'grey' : '') + '"><td>' + person(w) + '</td><td>' + h(w.co) + '</td><td>' + h(o.who || o.roles.join('・')) + '</td><td>' + P2.fmtVal(w, 'st') + '</td><td>' + h(w.vExp || '—') + '</td><td>' + P2.fmtVal(w, 'vLeft') +
          '</td><td>' + (w.st === '退職済' ? '<span class="dim">—</span>' : ML.doneThisMonth(w, D.today) ? '<span class="okc">✓ 実施済</span>' : '未実施') + '</td><td>' + h(w.nextW || '—') + '</td><td>' + P2.fmtVal(w, 'repLink') + '</td></tr>';
      }).join('') + (shown.length ? '' : '<tr><td colspan="9" class="dim" style="padding:20px">該当する就業者はいません</td></tr>') + '</tbody></table></div>' +
      (items.length > S.limit ? '<div style="padding:12px 16px"><button class="btn ol" data-m="more">さらに' + LIMIT + '件表示（残り' + (items.length - S.limit) + '件）</button></div>' : '') + '</section>';
  }

  P.page = function (data) {
    D = data;
    S.email = TK.auth.user.email;                    // 「自分」は、ログインのメールアドレスで決まる
    const st = staffOf(S.email), names = namesOf(S.email), admin = ML.isAdmin(S.email, TK.ADMINS);
    let out = '<div class="top"><div><div class="crumb">マイページ　基準日 ' + h(D.today) + '</div><h1>マイページ</h1></div></div>';
    out += header(names, admin, st);
    if (S.editName && !st) return out + nameForm(names);
    let own, scope = '', scopeKey = 'me';
    if (admin) {                                   // 管理者：全員分／自分の担当／担当者を選んで見る
      const mode = S.who || 'all';
      scopeKey = mode;
      out += whoBar(mode, names);
      if (mode === 'all') { own = ML.allWorkers(D.workers); scope = '全員'; }
      else if (mode === 'me') {
        if (!names.length) return out + nameForm(names);
        own = ML.ownWorkers(D.workers, names); scope = '自分の担当';
      } else if (mode.slice(0, 2) === 's:') {      // 登録済みの担当者（外国人CSなど）を選んで見る
        const o = staffOf(mode.slice(2));
        own = o ? ML.ownWorkers(D.workers, o.names) : []; scope = (o ? o.name : '') + ' さんの担当';
      } else { own = ML.ownWorkers(D.workers, [mode.slice(2)]); scope = mode.slice(2) + ' さんの担当'; }
    } else {
      if (!names.length) {                          // 担当者として未登録：名前を選ぶ（登録は管理者が config.local.js に追加する）
        return out + '<div class="note">このアカウントは、担当者として登録されていません。管理者に登録を依頼してください。登録されるまでは、下で自分の名前を選ぶと、その名前の担当分を表示できます。</div>' + nameForm(names);
      }
      own = ML.ownWorkers(D.workers, names);
    }
    if (!own.length) return out + '<section class="card soonbox"><b>担当の就業者が見つかりません</b>担当の列に、登録された名前' + (names.length ? '（' + names.map(h).join('、') + '）' : '') + 'が入っている就業者がいません。名前の表記が就業者データと違う可能性があります。管理者に確認してください。</section>';
    return out + numbersHtml(own, scopeKey) + tableHtml(own, scopeKey) + alertsHtml(own, scope) + memoHtml() + statsHtml(ML.stats(own, D.today)) + listHtml(own, scope);
  };

  /** 管理者の表示範囲の切り替え */
  function whoBar(mode, names) {
    return '<div class="card" style="padding:12px 16px;display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center">' +
      '<label class="fld" style="flex-direction:row;align-items:center;gap:8px"><b>表示する範囲（管理者）</b>' +
      '<select data-m="who" style="min-width:240px"><option value="all"' + (mode === 'all' ? ' selected' : '') + '>全員</option>' +
      '<option value="me"' + (mode === 'me' ? ' selected' : '') + '>自分の担当' + (names.length ? '（' + h(names.join('、')) + '）' : '（担当者名が未設定）') + '</option>' +
      (TK.STAFF.length ? '<optgroup label="登録済みの担当者">' + TK.STAFF.map(function (s) { return '<option value="s:' + h(s.email) + '"' + (mode === 's:' + s.email ? ' selected' : '') + '>' + h(s.name) + (s.team ? '（' + h(s.team) + '）' : '') + '</option>'; }).join('') + '</optgroup>' : '') +
      '<optgroup label="データ上の担当者名から選ぶ">' + ML.candidates(D.workers).map(function (c) { return '<option value="p:' + h(c) + '"' + (mode === 'p:' + c ? ' selected' : '') + '>' + h(c) + '</option>'; }).join('') + '</optgroup></select></label>' +
      '<span class="crumb">管理者は、全員分の就業者・お知らせ・数字を見られます。</span></div>';
  }

  /* ---- 操作（data-m の要素だけを扱う） ---- */
  const redo = function () { TK.rerender(); };
  document.addEventListener('click', function (e) {
    const t = e.target.closest && e.target.closest('[data-m]');
    if (!t || !D) return;
    const m = t.dataset.m;
    if (m === 'editname') { S.editName = true; S.pick = namesOf(S.email); S.q = ''; }
    else if (m === 'namecancel') { S.editName = false; S.pick = null; }
    else if (m === 'namesave') {
      const sel = S.pick || [];
      if (!sel.length) { TK.toast('名前を1つ以上選んでください'); return; }
      const map = TK.store.get(MAP_KEY, {}); map[ML.normEmail(S.email)] = sel; TK.store.set(MAP_KEY, map);
      S.editName = false; S.pick = null;
    }
    else if (m === 'toggle') S.open[t.dataset.v] = !S.open[t.dataset.v];
    else if (m === 'year') { const y = (S.year || Number(D.today.slice(0, 4))) + Number(t.dataset.v); S.year = y; }
    else if (m === 'memoadd') {
      const bad = TK.coLogic.validMemo(S.memo);
      if (bad) { TK.toast(bad); return; }
      const a = loadMemos(); a.push(TK.coLogic.makeMemo({ text: S.memo, by: S.email, name: TK.auth.user.name, at: new Date().toISOString() }));
      TK.store.set(nk(MEMO_KEY), a); S.memo = ''; TK.toast('メモを追加しました');
    }
    else if (m === 'memodel') {
      if (!confirm('このメモを削除します。よろしいですか？')) return;
      TK.store.set(nk(MEMO_KEY), loadMemos().filter(function (x) { return x.id !== t.dataset.v; }));
    }
    else if (m === 'more') S.limit += LIMIT;
    else return;
    redo();
  });
  document.addEventListener('change', function (e) {
    const t = e.target, m = t.dataset && t.dataset.m;
    if (!m || !D) return;
    if (m === 'namechk') {
      const cur = (S.pick || namesOf(S.email)).slice(), v = t.dataset.v, i = cur.indexOf(v);
      if (t.checked && i < 0) cur.push(v); else if (!t.checked && i >= 0) cur.splice(i, 1);
      S.pick = cur; return;                                          // 選択中は描き直さない
    }
    if (m === 'num') {                                               // 目標・リファラル・転職支援の実数（自分だけに保存）
      const year = S.year || Number(D.today.slice(0, 4)), scope = S.who && ML.isAdmin(S.email, TK.ADMINS) ? S.who : (ML.isAdmin(S.email, TK.ADMINS) ? 'all' : 'me');
      const next = ML.setNum(loadNums(), scope, year, t.dataset.k, Number(t.dataset.mo), t.value);
      if (!next) { TK.toast('0以上の整数で入力してください'); redo(); return; }
      TK.store.set(nk(NUMS_KEY), next); redo(); return;
    }
    if (m === 'who') { S.who = t.value; S.role = ''; S.limit = LIMIT; S.open = {}; }
    else if (m === 'role') { S.role = t.value; S.limit = LIMIT; }
    else if (m === 'retired') { S.retired = t.checked; S.limit = LIMIT; }
    else return;
    redo();
  });
  document.addEventListener('input', function (e) {
    const t = e.target;
    if (t.dataset && t.dataset.m === 'memotext') { S.memo = t.value; return; }   // 入力中は描き直さない
    if (t.dataset && t.dataset.m === 'nameq') {                      // 名前の絞り込み：入力欄の位置を保ったまま描き直す
      S.q = t.value; const pos = t.selectionStart; redo();
      const n = document.querySelector('[data-m="nameq"]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) { /* 何もしない */ } }
    }
  });
})();
