/*
  転職支援ページ。退職者の一覧の右に、ステータス（弊社対応・他社対応・転職せず（帰国）・その他）・転職先企業・担当者を入れる。
  「弊社対応」の人数が、ステータスを入れた月ごとに、マイページの「転職支援数（実数）」になる。
  入力は就業者管理表・就業者詳細と同じ項目（転職支援ステータス・転職先企業・転職支援担当者）に保存する。判定は js/referlogic.js
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  TK.pages = TK.pages || {};
  const P = (TK.pages.transfer = {});
  const h = TK.h, L = TK.referLogic, SHOW = 100;

  let D = null;
  const S = { q: '', status: '', year: '', lim: SHOW };
  const WP = function () { return TK.pages.workers; };
  const findW = function (id) { return D.workers.filter(function (w) { return w.id === id; })[0]; };
  const opts = function (list, cur, blank) { return '<option value="">' + blank + '</option>' + list.map(function (x) { return '<option' + (x === cur ? ' selected' : '') + '>' + h(x) + '</option>'; }).join(''); };

  /** 転職先企業の候補（入力は自由。候補は、就業者データの雇用主名と、すでに入っている転職先） */
  function coList() {
    const set = {};
    D.workers.forEach(function (w) { if (w.co) set[w.co] = 1; if (w.tjCo) set[w.tjCo] = 1; });
    return Object.keys(set).sort(function (a, b) { return a.localeCompare(b, 'ja'); });
  }
  function staffList(cur) {
    const out = [];
    (TK.STAFF || []).forEach(function (s) { const n = String((s && s.name) || '').trim(); if (n && out.indexOf(n) < 0) out.push(n); });
    if (cur && out.indexOf(cur) < 0) out.push(cur);
    return out;
  }

  function row(w) {
    return '<tr><td><button class="lk" data-a="mw" data-v="' + h(w.id) + '">' + h(w.n) + '</button></td>' +
      '<td>' + (w.co ? '<button class="lk" data-a="mc" data-v="' + h(w.co) + '">' + h(w.co) + '</button>' : '<span class="dim">—</span>') + '</td>' +
      '<td>' + WP().fmtVal(w, 'nat') + '</td><td>' + WP().fmtVal(w, 'retD') + '</td>' +
      '<td><select data-tj="st" data-id="' + h(w.id) + '" aria-label="ステータス">' + opts(L.STATUSES.concat(w.tjSt && L.STATUSES.indexOf(w.tjSt) < 0 ? [w.tjSt] : []), w.tjSt, '（未設定）') + '</select></td>' +
      '<td><input data-tj="co" data-id="' + h(w.id) + '" list="tj-cos" value="' + h(w.tjCo || '') + '" placeholder="転職先の企業名" autocomplete="off" aria-label="転職先企業" style="width:220px;height:28px;border:1px solid #D6D5CF;border-radius:5px;padding:0 6px"></td>' +
      '<td><select data-tj="staff" data-id="' + h(w.id) + '" aria-label="担当者">' + opts(staffList(w.tjStaff), w.tjStaff, '（未設定）') + '</select></td>' +
      '<td>' + WP().fmtVal(w, 'tjD') + '</td></tr>';
  }

  function tableHtml() {
    const all = L.retired(D.workers), list = L.filter(all, S), shown = list.slice(0, S.lim);
    return '<div class="scroll tb" style="max-height:600px"><table class="lt"><thead><tr><th>就業者名</th><th>退職した企業</th><th>国籍</th><th>退職日</th><th>ステータス</th><th>転職先企業</th><th>担当者</th><th>ステータス入力日</th></tr></thead><tbody>' +
      (shown.length ? shown.map(row).join('') : '<tr><td colspan="8" class="dim" style="padding:22px;text-align:center">該当する退職者はいません</td></tr>') + '</tbody></table></div>' +
      '<datalist id="tj-cos">' + coList().map(function (n) { return '<option value="' + h(n) + '">'; }).join('') + '</datalist>' +
      (list.length > shown.length ? '<div style="padding:12px 16px"><button class="btn ol" data-tj="more">さらに' + SHOW + '件表示（残り' + (list.length - shown.length) + '件）</button></div>' : '');
  }
  const headCount = function () { const all = L.retired(D.workers), list = L.filter(all, S); return '退職者の一覧（' + list.length + '名' + (list.length !== all.length ? ' ／ 全' + all.length + '名' : '') + '）'; };

  P.page = function (data) {
    D = data;
    const all = L.retired(D.workers), t = L.tally(all);
    const card = function (l, v, s, warn) { return '<div class="card kpi"><div class="l">' + l + '</div><div class="v' + (warn && v ? ' warn' : '') + '">' + v + '</div><div class="s">' + s + '</div></div>'; };
    return '<div class="top"><div><div class="crumb">リファラル・転職支援</div><h1>転職支援</h1></div></div>' +
      '<div class="note">退職者の一覧です。右の<b>ステータス</b>（弊社対応・他社対応・転職せず（帰国）・その他）と、<b>転職先企業・担当者</b>を入れます。' +
      '「弊社対応」の人数が、<b>ステータスを入れた月ごと</b>に、マイページの「転職支援数（実数）」になります（入力日は自動で記録されます）。就業者管理表・就業者詳細（就業者名を押した画面）からも、同じ項目を入力できます。</div>' +
      '<div class="kpis" style="margin-top:16px;grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">' + card('退職者（全体）', all.length, '一覧の人数') +
      L.STATUSES.map(function (s) { return card(s, t[s], '人'); }).join('') + card('未設定', t[L.NONE], 'ステータス未入力', true) + '</div>' +
      '<section class="card" style="margin-top:16px"><div class="hd"><h2 id="tj-h">' + headCount() + '</h2><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">' +
      '<label class="fld" style="flex-direction:row;align-items:center;gap:6px">ステータス<select data-tj="fst"><option value="">すべて</option><option' + (S.status === L.NONE ? ' selected' : '') + ' value="' + h(L.NONE) + '">' + h(L.NONE) + '</option>' + L.STATUSES.map(function (s) { return '<option' + (S.status === s ? ' selected' : '') + '>' + h(s) + '</option>'; }).join('') + '</select></label>' +
      '<label class="fld" style="flex-direction:row;align-items:center;gap:6px">退職した年<select data-tj="fyear"><option value="">すべて</option>' + L.years(all).map(function (y) { return '<option' + (S.year === y ? ' selected' : '') + '>' + y + '</option>'; }).join('') + '</select></label>' +
      '<input data-tj="q" value="' + h(S.q) + '" placeholder="就業者名・企業名・転職先" autocomplete="off" style="height:32px;width:240px;border:1px solid #D6D5CF;border-radius:6px;padding:0 9px"></div></div>' +
      '<div id="tj-tbl">' + tableHtml() + '</div></section>';
  };

  /* ---- 操作 ---- */
  const set = function (id, html) { const e = document.getElementById(id); if (e) e.innerHTML = html; };
  const redo = function () { S.lim = SHOW; set('tj-tbl', tableHtml()); set('tj-h', headCount()); };
  function save(w, k, v) {                    // 就業者管理表と同じ保存（手入力した項目として残る）
    w[k] = v; if (!w.manual) { w._ed = w._ed || {}; w._ed[k] = true; }
    TK.api.saveCell(w, k, v);
  }
  document.addEventListener('input', function (e) {
    const t = e.target;
    if (t.dataset && t.dataset.tj === 'q') { S.q = t.value; redo(); }
  });
  document.addEventListener('change', function (e) {
    const t = e.target, a = t.dataset && t.dataset.tj;
    if (!a || !D) return;
    if (a === 'fst') { S.status = t.value; redo(); return; }
    if (a === 'fyear') { S.year = t.value; redo(); return; }
    const w = t.dataset.id ? findW(t.dataset.id) : null;
    if (!w) return;
    if (a === 'st') { save(w, 'tjSt', t.value); TK.toast('ステータスを保存しました'); TK.rerender(); }   // 上の人数も更新
    else if (a === 'co') { save(w, 'tjCo', t.value.trim()); TK.toast('転職先企業を保存しました'); }
    else if (a === 'staff') { save(w, 'tjStaff', t.value); TK.toast('担当者を保存しました'); }
  });
  document.addEventListener('click', function (e) {
    const t = e.target.closest && e.target.closest('[data-tj="more"]');
    if (t && D) { S.lim += SHOW; set('tj-tbl', tableHtml()); }
  });
})();
