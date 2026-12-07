/*
  数値管理（総数・日本人CS別・外国人CS別・国籍別・分野別・転職・リファラル）。月別・四半期（Q）・通年の表。
  集計は js/numberslogic.js。予算（手入力）は管理者だけが編集（範囲・年ごと。いまはこのブラウザに保存。のちにクラウドDBへ）。
  ※ 数字の定義は暫定（js/numberslogic.js の冒頭コメントと CLAUDE.md の「数値管理」を参照）。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  TK.pages = TK.pages || {};
  const P = (TK.pages.numbers = {});
  const h = TK.h, N = TK.numLogic;
  const BUDGET_KEY = 'tk.budget.v1', FIELDS_KEY = 'tk.fields.extra.v1';   // 追加した分野（全社で共有する設定。いまはこのブラウザのみ。のちにクラウドDBへ）

  let D = null;
  const S = { year: 0, tab: {}, edit: false, f: { nat: '', ind: '', jcs: '', fcs: '', q: '' }, fview: '' };
  const loadAll = function () { return N.cleanBudgets(TK.store.get(BUDGET_KEY, {})); };
  const isAdmin = function () { return TK.myLogic.isAdmin(String((TK.auth && TK.auth.user && TK.auth.user.email) || ''), TK.ADMINS); };
  const refRes = function () { return TK.referLogic.resolveAll(TK.api.referrals.all(), D.workers); };
  const todayY = function () { return Number(D.today.slice(0, 4)); };

  /** 今の画面と、表の範囲（候補の値） */
  function ctx() {
    const view = N.viewOf(S.view) || N.VIEWS[0], tabs = N.tabs(D.workers, view);
    let val = S.tab[view.id];
    if (view.field && tabs.indexOf(val) < 0) val = tabs[0] || '';
    S.tab[view.id] = val;
    const ws = N.scope(D.workers, view, val), year = S.year || todayY();
    return { view: view, tabs: tabs, val: val, ws: ws, year: year, key: N.scopeKey(view, val) };
  }

  /* ---------- 上のカード ---------- */
  function cards(c, k) {
    const card = function (l, v, s, warn) { return '<div class="card kpi"><div class="l">' + l + '</div><div class="v' + (warn ? ' warn' : '') + '">' + v + '</div><div class="s">' + s + '</div></div>'; };
    const m = k.m + '月';
    const ret = card(m + 'の退職数', k.ret + (k.retLimit != null ? '<span style="font-size:14px;font-weight:400"> ／ 上限' + k.retLimit + '</span>' : ''), '2号変更を除く', k.retLimit != null && k.ret > k.retLimit);
    if (c.view.kind === 'fcs') {
      return card('現在の就業者数', k.work, '本日の在籍者') + ret + card('Q' + k.qNo + ' 定期面談 実施率', N.fmt(k.mtgRate, 'pct'), k.mtgDone + ' ／ ' + k.mtgTarget + '名') + card('Q' + k.qNo + ' 未実施', k.mtgMiss, '名（一覧は下）', k.mtgMiss > 0);
    }
    return card('現在の就業者数', k.work, '本日の在籍者') + ret + card(m + 'の退職率', N.fmt(k.retRate, 'pct'), '退職数 ÷ 在籍者数') + card(m + 'の退職予定', k.retPlan, '名（退職予定日がその月）') + card(m + 'の転職（弊社対応）', k.tj, '名') + card(m + 'のリファラル成功', k.ref, '件');
  }

  /* ---------- 表 ---------- */
  function tableHtml(c, rows) {
    const ty = todayY(), tm = Number(D.today.slice(5, 7)), cur = c.year === ty ? tm : 0;
    const heads = [];
    for (let q = 0; q < 4; q++) { for (let k = 1; k <= 3; k++) heads.push({ t: (q * 3 + k) + '月', m: q * 3 + k }); heads.push({ t: 'Q' + (q + 1), q: 1 }); }
    heads.push({ t: '通年', q: 1, y: 1 });
    const th = heads.map(function (x) { return '<th class="' + (x.q ? 'nq' : '') + (x.m && x.m === cur ? ' ncur' : '') + '" style="text-align:right">' + x.t + '</th>'; }).join('');
    const body = rows.map(function (r) {
      const tds = r.cells.map(function (v, i) {
        const x = heads[i], over = r.limit && v != null && r.limit[i] != null && v > r.limit[i];
        return '<td class="' + (x.q ? 'nq' : '') + (x.m && x.m === cur ? ' ncur' : '') + (over ? ' nover' : '') + '" style="text-align:right">' + (v == null ? '<span class="dim">—</span>' : N.fmt(v, r.type)) + '</td>';
      }).join('');
      return '<tr class="nr-' + r.style + '"><td class="nlab"' + (r.indent ? ' style="padding-left:26px"' : '') + '>' + h(r.label) + '</td>' + tds + '</tr>';
    }).join('');
    return '<div class="scroll tb"><table class="lt nt" data-nosort><thead><tr><th class="nlab">項目</th>' + th + '</tr></thead><tbody>' + body + '</tbody></table></div>';
  }

  /* ---------- 予算の編集（管理者のみ） ---------- */
  function budgetEdit(c, bud) {
    const mo = ['', '', '', '', '', '', '', '', '', '', '', ''];
    return '<section class="card" style="margin-top:16px"><div class="hd"><h2>予算を編集（' + h(c.view.label + (c.val ? '：' + c.val : '')) + '・' + c.year + '年）</h2></div><div style="padding:14px 16px">' +
      '<div class="note">月ごとの予算を入れます（0以上の整数。空欄は「予算なし」）。Q・通年は自動で合計します（就業者数は四半期末・年の最後の値）。管理者だけが編集できます。</div>' +
      '<div class="scroll"><table class="lt" data-nosort><thead><tr><th>項目</th>' + mo.map(function (_, i) { return '<th style="text-align:right">' + (i + 1) + '月</th>'; }).join('') + '</tr></thead><tbody>' +
      N.BUDGET_KEYS.map(function (k) {
        return '<tr><td>' + h(N.BUDGET_LABELS[k]) + '</td>' + bud[k].map(function (v, i) {
          return '<td><input data-n="bin" data-k="' + k + '" data-mo="' + i + '" value="' + (v === '' ? '' : v) + '" inputmode="numeric" autocomplete="off" aria-label="' + h(N.BUDGET_LABELS[k]) + ' ' + (i + 1) + '月" style="width:52px;height:28px;text-align:right;border:1px solid #D6D5CF;border-radius:5px;padding:0 6px"></td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>' +
      '<div style="margin-top:12px;display:flex;gap:10px"><button class="btn" data-n="bsave">保存</button><button class="btn ol" data-n="bcancel">やめる</button></div></div></section>';
  }

  /* ---------- 一覧（定期面談の未実施・転職成功者・リファラル成功） ---------- */
  const person = function (w) { return '<button class="lk" data-a="mw" data-v="' + h(w.id) + '">' + h(w.n) + '</button>'; };
  const sel = function (key, label, list, cur) {
    return '<label class="fld" style="flex-direction:row;align-items:center;gap:6px">' + label + '<select data-n="f" data-fk="' + key + '"><option value="">すべて</option>' + list.map(function (x) { return '<option' + (x === cur ? ' selected' : '') + '>' + h(x) + '</option>'; }).join('') + '</select></label>';
  };
  function listData(c) {
    return c.view.kind === 'tj' ? N.tjList(c.ws, c.year) : N.refList(refRes(), c.ws, c.year);
  }
  function listTable(c) {
    const all = listData(c), items = N.filterList(all, S.f), tj = c.view.kind === 'tj';
    const head = tj ? ['就業者名', '退職した企業', '転職先企業', '転職日（ステータス入力日）', '国籍', '職種', '日本人CS', '外国人CS', 'コード']
      : ['就業者名', '入社企業', '紹介者', '内定日', '在籍状況', '国籍', '職種', '日本人CS', '外国人CS', 'ユニークコード'];
    const dash = function (v) { return v ? h(v) : '<span class="dim">—</span>'; };
    const rows = items.map(function (r) {
      const co = r.co ? '<button class="lk" data-a="mc" data-v="' + h(r.co) + '">' + h(r.co) + '</button>' : '<span class="dim">—</span>';
      return '<tr><td>' + person(r.w) + '</td><td>' + co + '</td>' + (tj ? '<td>' + dash(r.to) + '</td><td>' + dash(r.date) + '</td>' : '<td>' + dash(r.by) + '</td><td>' + dash(r.date) + '</td><td>' + dash(r.st) + '</td>') +
        '<td>' + dash(r.nat) + '</td><td>' + dash(r.ind) + '</td><td>' + dash(r.jcs) + '</td><td>' + dash(r.fcs) + '</td><td>' + dash(r.code) + '</td></tr>';
    }).join('');
    return '<div class="scroll tb" style="max-height:520px"><table class="lt"><thead><tr>' + head.map(function (t) { return '<th>' + t + '</th>'; }).join('') + '</tr></thead><tbody>' +
      (rows || '<tr><td colspan="' + head.length + '" class="dim" style="padding:22px;text-align:center">該当する' + (tj ? '転職成功者' : 'リファラル') + 'はいません</td></tr>') + '</tbody></table></div>';
  }
  const listHead = function (c) { const a = listData(c), n = N.filterList(a, S.f).length; return (c.view.kind === 'tj' ? '転職成功者一覧' : 'リファラル成功一覧') + '（' + c.year + '年 ' + n + (n !== a.length ? ' ／ 全' + a.length : '') + '件）'; };
  function listSection(c) {
    const a = listData(c);
    return '<section class="card" style="margin-top:16px"><div class="hd"><h2 id="n-lh">' + listHead(c) + '</h2><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">' +
      sel('nat', '国籍', N.options(a, 'nat'), S.f.nat) + sel('ind', '業種', N.options(a, 'ind'), S.f.ind) + sel('jcs', '日本人CS', N.options(a, 'jcs'), S.f.jcs) + sel('fcs', '外国人CS', N.options(a, 'fcs').concat(a.some(function (x) { return !x.fcs; }) ? [N.UNASSIGNED] : []), S.f.fcs) +
      '<input data-n="q" value="' + h(S.f.q) + '" placeholder="名前・企業・コード・' + (c.view.kind === 'tj' ? '転職先' : '紹介者') + '" autocomplete="off" style="height:32px;width:220px;border:1px solid #D6D5CF;border-radius:6px;padding:0 9px"></div></div>' +
      '<div id="n-lt">' + listTable(c) + '</div></section>';
  }
  function missSection(c) {
    const k = N.kpi(c.ws, D.today, null, []), miss = N.mtgMissing(c.ws, D.today);
    return '<section class="card" style="margin-top:16px"><div class="hd"><h2>Q' + k.qNo + ' 定期面談 未実施の就業者（' + miss.length + '名）</h2><span class="crumb">本日の在籍者のうち、今年の今の四半期の月別の面談日が未入力の人</span></div>' +
      '<div class="scroll tb" style="max-height:420px"><table class="lt"><thead><tr><th>就業者名</th><th>雇用主名</th><th>国籍</th><th>日本人CS</th><th>最終面談日</th></tr></thead><tbody>' +
      (miss.length ? miss.map(function (x) {
        const w = x.w;
        return '<tr><td>' + person(w) + '</td><td>' + (w.co ? '<button class="lk" data-a="mc" data-v="' + h(w.co) + '">' + h(w.co) + '</button>' : '<span class="dim">—</span>') + '</td><td>' + h(w.nat || '—') + '</td><td>' + h(w.cs || '—') + '</td><td>' + (x.last ? h(x.last) : '<span class="dim">なし</span>') + '</td></tr>';
      }).join('') : '<tr><td colspan="5" class="dim" style="padding:22px;text-align:center">未実施の就業者はいません</td></tr>') + '</tbody></table></div></section>';
  }

  /* ---------- ページ ---------- */
  P.page = function (data, viewId) {
    D = data; S.view = viewId;
    TK.FIELDS_EXTRA = N.cleanExtras(TK.store.get(FIELDS_KEY, []));
    if (S.fview !== viewId) { S.f = { nat: '', ind: '', jcs: '', fcs: '', q: '' }; S.fview = viewId; S.edit = false; }
    const c = ctx(), all = loadAll(), bud = N.getBudget(all, c.key, c.year);
    const months = N.calc(c.ws, D.today, c.year, refRes());
    const kp = N.kpi(c.ws, D.today, N.getBudget(all, c.key, todayY()), refRes());
    const y = todayY(), years = [y - 2, y - 1, y, y + 1];
    const tabs = c.tabs.length ? '<div class="pills" style="margin:14px 0 4px">' + c.tabs.map(function (t) { return '<button class="pill' + (t === c.val ? ' on' : '') + '" data-n="tab" data-v="' + h(t) + '">' + h(t) + '</button>'; }).join('') + '</div>' : '';
    const what = c.view.what ? c.view.what + '：' : '';
    const fieldAdd = c.view.kind === 'job' && isAdmin() ? '<div style="margin:6px 0 2px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><input data-n="fname" placeholder="分野を追加（例：○○）" maxlength="30" autocomplete="off" style="height:30px;width:200px;border:1px solid #D6D5CF;border-radius:6px;padding:0 9px"><button class="btn ol sm" data-n="fadd">分野を追加</button>' + (TK.FIELDS_EXTRA.length ? '<span class="crumb">追加した分野：</span>' + TK.FIELDS_EXTRA.map(function (x) { return '<span class="badge b-pre">' + h(x) + ' <button class="lk" data-n="fdel" data-v="' + h(x) + '" title="この分野を外す" style="font-size:12px">×</button></span>'; }).join(' ') : '') + '</div>' : '';
    return '<div class="top"><div><div class="crumb">数値管理</div><h1>' + h(c.view.label) + (c.val ? '：' + h(c.val) : '') + '</h1></div>' +
      '<div style="display:flex;gap:10px;align-items:center"><label class="fld" style="flex-direction:row;align-items:center;gap:6px">年度<select data-n="year">' + years.map(function (v) { return '<option' + (v === c.year ? ' selected' : '') + '>' + v + '</option>'; }).join('') + '</select></label>' +
      (isAdmin() ? '<button class="btn ol" data-n="bedit">予算を編集</button>' : '') + '</div></div>' +
      '<div class="note">' + h(what) + '月別・四半期（Q）・通年の数字です。<b>実績は自動</b>（予算だけ手入力）。数字の定義は暫定です（下の注記）。' + (c.view.field ? '候補（' + h(c.view.what) + '）は、就業者データに入っている名前です。' : '') + '</div>' +
      tabs + fieldAdd +
      '<div class="kpis" style="margin-top:14px">' + cards(c, kp) + '</div>' +
      (S.edit && isAdmin() ? budgetEdit(c, bud) : '') +
      '<section class="card" style="margin-top:16px"><div class="hd"><h2>月別の数字（' + c.year + '年' + (c.val ? '・' + h(c.val) : '') + '）</h2><span class="crumb">薄い字＝予算／太字＝実績／橙＝退職数が予算（上限）を超えた月／青＝今月</span></div>' +
      '<div id="n-tbl">' + tableHtml(c, N.rows(months, bud, N.rowsetOf(c.view.kind))) + '</div>' +
      '<div class="note" style="margin:12px 16px;line-height:1.8"><b>数字の定義（暫定）</b>：就業者数＝月末の在籍者（当月は本日時点。勤務開始日が月末以前で、月末に退職していない）／退職＝<b>退職日</b>がその月の人数（本来は「退職を入力した日」ですが、入力日は記録していないので退職日で代用。<b>2号変更</b>の人は、就業者詳細・管理表の「2号変更」で印を付けると除く）／退職率・転職率＝その期間の退職数・転職数 ÷ 月末（Qは四半期末）の在籍者数／退職予定＝退職予定日（退職日）がその月の人数／転職＝転職支援ステータスが「弊社対応」の退職者を、<b>ステータスを入れた月</b>で数える／リファラル＝「リファラル」ページの紹介月で数える。' +
      (c.view.kind === 'fcs' ? '<br>定期面談の実施率＝四半期の中での累計 ÷ 月末の対象者数（在籍者）。「外国人CS」は就業者データの担当コーディネーターの列で判定します（要確認）。' : '') + (c.view.kind === 'jcs' ? '<br>「日本人CS」は就業者データの担当CSの列で判定します（要確認）。' : '') + '</div></section>' +
      (c.view.kind === 'fcs' ? missSection(c) : '') + (c.view.kind === 'tj' || c.view.kind === 'ref' ? listSection(c) : '');
  };

  /* ---------- 操作 ---------- */
  const set = function (id, html) { const e = document.getElementById(id); if (e) e.innerHTML = html; };
  document.addEventListener('click', function (e) {
    const t = e.target.closest && e.target.closest('[data-n]');
    if (!t || !D || !/^n-/.test(S.view || '')) return;
    const a = t.dataset.n, c = ctx();
    if (a === 'tab') { S.tab[c.view.id] = t.dataset.v; S.edit = false; TK.rerender(); }
    else if (a === 'bedit') { if (!isAdmin()) { TK.toast('予算の編集は管理者のみです'); return; } S.edit = !S.edit; TK.rerender(); }
    else if (a === 'bcancel') { S.edit = false; TK.rerender(); }
    else if (a === 'fadd' || a === 'fdel') {
      if (!isAdmin()) { TK.toast('分野の追加・削除は管理者のみです'); return; }
      const cur = N.cleanExtras(TK.store.get(FIELDS_KEY, []));
      if (a === 'fdel') { if (!confirm('分野「' + t.dataset.v + '」を外しますか？（この分野の人は「その他」に入ります）')) return; TK.store.set(FIELDS_KEY, N.removeField(cur, t.dataset.v)); TK.toast('外しました'); TK.rerender(); return; }
      const inp = document.querySelector('input[data-n="fname"]'), r = N.addField(cur, inp ? inp.value : '');
      if (r.error) { TK.toast(r.error); return; }
      TK.store.set(FIELDS_KEY, r.list); S.tab[c.view.id] = r.list[r.list.length - 1]; TK.toast('分野を追加しました'); TK.rerender();
    }
    else if (a === 'bsave') {
      if (!isAdmin()) { TK.toast('予算の編集は管理者のみです'); return; }
      const vals = {}; N.BUDGET_KEYS.forEach(function (k) { vals[k] = Array(12).fill(''); });
      document.querySelectorAll('input[data-n="bin"]').forEach(function (i) { vals[i.dataset.k][Number(i.dataset.mo)] = i.value; });
      const r = N.setBudget(loadAll(), c.key, c.year, vals);
      if (r.error) { TK.toast(r.error); return; }
      TK.store.set(BUDGET_KEY, r.all); S.edit = false; TK.toast('予算を保存しました'); TK.rerender();
    }
  });
  document.addEventListener('change', function (e) {
    const t = e.target, a = t.dataset && t.dataset.n;
    if (!a || !D || !/^n-/.test(S.view || '')) return;
    if (a === 'year') { S.year = Number(t.value); S.edit = false; TK.rerender(); }
    else if (a === 'f') { S.f[t.dataset.fk] = t.value; refreshList(); }
  });
  document.addEventListener('input', function (e) {
    const t = e.target;
    if (t.dataset && t.dataset.n === 'q' && D && /^n-/.test(S.view || '')) { S.f.q = t.value; refreshList(); }
  });
  function refreshList() { const c = ctx(); set('n-lt', listTable(c)); set('n-lh', listHead(c)); }
})();
