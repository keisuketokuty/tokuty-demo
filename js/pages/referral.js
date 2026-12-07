/*
  リファラルページ。ユニークコード・紹介企業・紹介者名を登録する。入社が決まるとユニークコード（就業者ID）が発行されるので、
  コードを入れると、その就業者の入社決定の月（内定日の月）が「紹介月」に自動で入る。紹介月ごとの件数が、マイページの「リファラル数（実数）」になる。
  判定は js/referlogic.js。保存は TK.api.referrals（全社で共有する情報。いまはこのブラウザのみ）
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  TK.pages = TK.pages || {};
  const P = (TK.pages.referral = {});
  const h = TK.h, L = TK.referLogic;

  let D = null;
  const S = { q: '', year: '', f: { code: '', co: '', by: '' } };
  const api = function () { return TK.api.referrals; };

  /** 紹介企業の候補：就業者データの雇用主名＋PFの企業マスタ */
  function companyNames() {
    const set = {};
    D.workers.forEach(function (w) { if (w.co) set[w.co] = 1; });
    Object.keys(D.companies || {}).forEach(function (n) { set[n] = 1; });
    return Object.keys(set).sort(function (a, b) { return a.localeCompare(b, 'ja'); });
  }
  const coOpts = function (cur, blank) {
    const names = companyNames(); if (cur && names.indexOf(cur) < 0) names.unshift(cur);
    return '<option value="">' + blank + '</option>' + names.map(function (n) { return '<option' + (n === cur ? ' selected' : '') + '>' + h(n) + '</option>'; }).join('');
  };
  /** 入力したコードの確認表示（就業者名・紹介月） */
  function preview(code) {
    if (!String(code || '').trim()) return '<span class="dim">コードが決まったら入力します（入社が決まると発行されます）。空のまま登録もできます。</span>';
    const w = L.findWorker(code, D.workers);
    if (!w) return '<b class="warn">このユニークコードの就業者が見つかりません</b>';
    const ym = L.monthOf(w);
    return '就業者：<b>' + h(w.n) + '</b>（' + h(w.co) + '）　紹介月：' + (ym ? '<b>' + h(L.monthLabel(ym)) + '</b>（内定日' + (w.offD ? '' : 'が無いので勤務開始日') + 'の月）' : '<span class="dim">内定日・勤務開始日が未入力のため、まだ決まりません</span>');
  }

  function tableRows() {
    const q = S.q.trim().toLowerCase();
    let list = L.resolveAll(api().all(), D.workers).filter(function (r) {
      if (S.year && r.ym.slice(0, 4) !== S.year) return false;
      if (q && (String(r.rec.code) + ' ' + r.rec.co + ' ' + r.rec.by + ' ' + (r.w ? r.w.n : '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    // コードが未入力・未確認のものを先に（対応が必要）、あとは紹介月の新しい順
    list.sort(function (a, b) { return (a.ym ? 1 : 0) - (b.ym ? 1 : 0) || String(b.ym).localeCompare(String(a.ym)) || String(b.rec.at || '').localeCompare(String(a.rec.at || '')); });
    const body = list.map(function (r) {
      const id = h(r.rec.id), ok = !!r.ym;
      return '<tr><td>' + (ok ? '<b>' + h(L.monthLabel(r.ym)) + '</b>' : '<span class="dim">' + (r.w ? '未入力' : (String(r.rec.code || '').trim() ? 'コード不明' : 'コード未入力')) + '</span>') + '</td>' +
        '<td><input data-rf="code" data-id="' + id + '" value="' + h(r.rec.code || '') + '" placeholder="例：M-0001" autocomplete="off" style="width:130px;height:28px;border:1px solid #D6D5CF;border-radius:5px;padding:0 6px"></td>' +
        '<td>' + (r.w ? '<button class="lk" data-a="mw" data-v="' + h(r.w.id) + '">' + h(r.w.n) + '</button>' : '<span class="dim">—</span>') + '</td>' +
        '<td>' + (r.w ? h(r.w.co) : '<span class="dim">—</span>') + '</td>' +
        '<td><select data-rf="co" data-id="' + id + '">' + coOpts(r.rec.co, '（選択）') + '</select></td>' +
        '<td><input data-rf="by" data-id="' + id + '" value="' + h(r.rec.by || '') + '" autocomplete="off" style="width:150px;height:28px;border:1px solid #D6D5CF;border-radius:5px;padding:0 6px"></td>' +
        '<td><button class="lk" data-rf="del" data-id="' + id + '" style="font-size:12px">削除</button></td></tr>';
    }).join('');
    return '<div class="scroll tb" style="max-height:560px"><table class="lt"><thead><tr><th>紹介月 <span class="ot">自動</span></th><th>ユニークコード</th><th>就業者名</th><th>入社した企業</th><th>紹介企業</th><th>紹介者名</th><th></th></tr></thead><tbody>' +
      (list.length ? body : '<tr><td colspan="7" class="dim" style="padding:22px;text-align:center">登録はまだありません</td></tr>') + '</tbody></table></div>';
  }
  const years = function () { const s = {}; L.resolveAll(api().all(), D.workers).forEach(function (r) { if (r.ym) s[r.ym.slice(0, 4)] = 1; }); return Object.keys(s).sort().reverse(); };

  P.page = function (data) {
    D = data;
    const all = L.resolveAll(api().all(), D.workers), fixed = all.filter(function (r) { return r.ym; }).length;
    const f = S.f;
    return '<div class="top"><div><div class="crumb">リファラル・転職支援</div><h1>リファラル</h1></div></div>' +
      '<div class="note">リファラル（紹介）を登録します。<b>入社が決まるとユニークコードが発行される</b>ので、コードを入れると、その就業者の入社決定の月（内定日の月）が<b>紹介月に自動で入ります</b>。' +
      '紹介月ごとの件数が、マイページの「リファラル数（実数）」になります。登録は全社で共有する情報です（いまは保存先がこのブラウザのみ）。</div>' +
      '<div class="kpis" style="margin-top:16px;grid-template-columns:repeat(auto-fill,minmax(170px,1fr))"><div class="card kpi"><div class="l">登録件数</div><div class="v">' + all.length + '</div><div class="s">リファラルの登録</div></div>' +
      '<div class="card kpi"><div class="l">紹介月が決まった件数</div><div class="v">' + fixed + '</div><div class="s">マイページの実数に入る</div></div>' +
      '<div class="card kpi"><div class="l">コード待ち</div><div class="v' + (all.length - fixed ? ' warn' : '') + '">' + (all.length - fixed) + '</div><div class="s">コード未入力・不明・日付なし</div></div></div>' +
      '<section class="card" style="margin-top:16px"><div class="hd"><h2>リファラルを登録する</h2></div><div class="ncform" style="border:0;margin:0">' +
      '<label class="fld">ユニークコード<input data-rf="fcode" value="' + h(f.code) + '" placeholder="例：M-0001" autocomplete="off" style="width:150px"></label>' +
      '<label class="fld">紹介企業 <span class="warn">必須</span><select data-rf="fco" style="min-width:240px">' + coOpts(f.co, '（選択してください）') + '</select></label>' +
      '<label class="fld">紹介者名 <span class="warn">必須</span><input data-rf="fby" value="' + h(f.by) + '" autocomplete="off" style="width:180px"></label>' +
      '<button class="btn" data-rf="add">登録</button></div>' +
      '<div id="rf-prev" class="crumb" style="padding:0 16px 14px;font-size:13px">' + preview(f.code) + '</div></section>' +
      '<section class="card" style="margin-top:16px"><div class="hd"><h2>登録の一覧（' + all.length + '件）</h2><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">' +
      '<label class="fld" style="flex-direction:row;align-items:center;gap:6px">紹介月の年<select data-rf="year"><option value="">すべて</option>' + years().map(function (y) { return '<option' + (S.year === y ? ' selected' : '') + '>' + y + '</option>'; }).join('') + '</select></label>' +
      '<input data-rf="q" value="' + h(S.q) + '" placeholder="コード・企業・紹介者・就業者名" autocomplete="off" style="height:32px;width:240px;border:1px solid #D6D5CF;border-radius:6px;padding:0 9px"></div></div>' +
      '<div id="rf-tbl">' + tableRows() + '</div>' +
      '<div class="crumb" style="padding:8px 16px;border-top:1px solid #E6E5E0;line-height:1.8">紹介月は、ユニークコードの就業者の<b>内定日の月</b>（内定日が無ければ勤務開始日の月）です。コードを後から入れる・直すと、紹介月も変わります。コードの重複はできません。</div></section>';
  };

  /* ---- 操作 ---- */
  const set = function (id, html) { const e = document.getElementById(id); if (e) e.innerHTML = html; };
  document.addEventListener('input', function (e) {
    const t = e.target, a = t.dataset && t.dataset.rf;
    if (!a || !D) return;
    if (a === 'fcode') { S.f.code = t.value; set('rf-prev', preview(t.value)); }
    else if (a === 'fby') S.f.by = t.value;
    else if (a === 'q') { S.q = t.value; set('rf-tbl', tableRows()); }
  });
  document.addEventListener('change', function (e) {
    const t = e.target, a = t.dataset && t.dataset.rf;
    if (!a || !D) return;
    if (a === 'fco') { S.f.co = t.value; return; }
    if (a === 'year') { S.year = t.value; set('rf-tbl', tableRows()); return; }
    if (a === 'code' || a === 'co' || a === 'by') {                      // 一覧の編集：検査してから保存
      const cur = api().all().filter(function (r) { return r.id === t.dataset.id; })[0];
      if (!cur) return;
      const next = Object.assign({}, cur, (function () { const o = {}; o[a] = t.value.trim(); return o; })());
      const bad = L.validate(next, api().all(), D.workers, cur.id);
      if (bad) { TK.toast(bad); TK.rerender(); return; }
      api().update(cur.id, (function () { const o = {}; o[a] = a === 'code' ? L.normCode(t.value) : t.value.trim(); return o; })());
      TK.toast('保存しました'); TK.rerender();
    }
  });
  document.addEventListener('click', function (e) {
    const t = e.target.closest && e.target.closest('[data-rf]');
    if (!t || !D) return;
    const a = t.dataset.rf;
    if (a === 'add') {
      const bad = L.validate(S.f, api().all(), D.workers);
      if (bad) { TK.toast(bad); return; }
      api().add({ code: L.normCode(S.f.code), co: S.f.co, by: S.f.by.trim() });
      S.f = { code: '', co: '', by: '' }; TK.toast('登録しました'); TK.rerender();
    } else if (a === 'del') {
      if (!confirm('この登録を削除します。よろしいですか？')) return;
      api().remove(t.dataset.id); TK.toast('削除しました'); TK.rerender();
    }
  });
})();
