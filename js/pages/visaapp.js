/*
  ビザ申請管理ページ。ビザを申請する担当者が使う。表は2つ：
    ① 内定後の方（転職・海外から新規入社する未就業者）　② 就業者の方（特定活動からの技能変更・技能更新）
  列：ステータス・就業者名・企業名・企業情報（未・済 自動）・現在のVISA・VISA期限・担当者（トクティースタッフから選ぶ）・建設計画（未・済 ＋ 添付リンク）
  入力は、就業者管理表と同じ項目（ビザ申請状況・ビザ作成担当・建設計画（未・済）・建設計画（添付リンク））に保存する。判定は js/visaapplogic.js
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  TK.pages = TK.pages || {};
  const P = (TK.pages.visaapp = {});
  const h = TK.h, V = TK.vaLogic, C = TK.coLogic;
  const SHOW = 100;

  let D = null, companies = {};
  const S = { q: '', staff: '', status: '', all: false, lim1: SHOW, lim2: SHOW, att: '', pop: null };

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

  function row(w) {
    const info = V.infoState(companies[w.co]), cs = V.consState(w);
    const staff = V.staffOptions(TK.STAFF, w.vmk);
    const att = S.att === w.id;
    const link = att
      ? '<span style="display:inline-flex;gap:4px;align-items:center"><input data-vp="url" data-id="' + h(w.id) + '" value="' + h(w.conUrl || '') + '" placeholder="書類のURL（Googleドライブ等）" autocomplete="off" style="width:210px;height:28px;border:1px solid #CFCEC8;border-radius:5px;padding:0 6px">' +
        '<button class="btn sm" data-vp="urlsave" data-id="' + h(w.id) + '">保存</button><button class="lk" data-vp="urlcancel" style="font-size:12px">やめる</button></span>'
      : (/^https?:\/\//.test(w.conUrl || '') ? '<a href="' + h(w.conUrl) + '" target="_blank" rel="noopener noreferrer">開く</a> <button class="lk" data-vp="att" data-id="' + h(w.id) + '" style="font-size:12px">変更</button>'
        : '<button class="lk" data-vp="att" data-id="' + h(w.id) + '" style="font-size:12px">＋添付</button>');
    return '<tr>' +
      '<td><select data-vp="st" data-id="' + h(w.id) + '" aria-label="ステータス">' + opt(V.STATUSES.concat(w.vSt && V.STATUSES.indexOf(w.vSt) < 0 ? [w.vSt] : []), w.vSt, '—') + '</select></td>' +
      '<td><button class="lk" data-a="mw" data-v="' + h(w.id) + '">' + h(w.n) + '</button></td>' +
      '<td>' + (w.co ? '<button class="lk" data-a="mc" data-v="' + h(w.co) + '">' + h(w.co) + '</button>' : '<span class="dim">—</span>') + '</td>' +
      '<td><button class="lk" data-vp="info" data-id="' + h(w.id) + '" title="企業情報の内訳を見る" style="text-decoration:none">' + (info === '済' ? '<span class="tag2">済</span>' : '<b class="warn">未</b>') + '</button></td>' +
      '<td>' + WP().fmtVal(w, 'vNow') + '</td>' +
      '<td>' + WP().fmtVal(w, 'vExp') + ' <span style="margin-left:4px">' + WP().fmtVal(w, 'vLeft') + '</span></td>' +
      '<td><select data-vp="vmk" data-id="' + h(w.id) + '" aria-label="担当者">' + opt(staff, w.vmk, '（未設定）') + '</select></td>' +
      '<td style="white-space:nowrap"><select data-vp="con" data-id="' + h(w.id) + '" aria-label="建設計画">' + opt(V.CONS, cs) + '</select> ' + link + '</td></tr>';
  }

  function tableCard(title, sub, list, limKey) {
    const sorted = V.sortByExp(V.filter(list, S)), shown = sorted.slice(0, S[limKey]);
    return '<section class="card" style="margin-top:16px"><div class="hd"><h2>' + h(title) + '（' + sorted.length + '名' + (sorted.length !== list.length ? ' ／ 全' + list.length + '名' : '') + '）</h2><span class="crumb">' + h(sub) + '</span></div>' +
      '<div class="scroll tb" style="max-height:560px"><table class="lt"><thead><tr><th>ステータス</th><th>就業者名</th><th>企業名</th><th>企業情報 <span class="ot">自動</span></th><th>現在のVISA</th><th>VISA期限</th><th>担当者</th><th>建設計画</th></tr></thead><tbody>' +
      (shown.length ? shown.map(row).join('') : '<tr><td colspan="8" class="dim" style="padding:22px;text-align:center">該当する就業者はいません</td></tr>') + '</tbody></table></div>' +
      (sorted.length > shown.length ? '<div style="padding:12px 16px"><button class="btn ol" data-vp="more" data-v="' + limKey + '">さらに' + SHOW + '件表示（残り' + (sorted.length - shown.length) + '件）</button></div>' : '') + '</section>';
  }

  function tables() {
    const g = V.groups(D.workers, { all: S.all });
    return tableCard('内定後の方', '転職、または海外から新規で入社する未就業者（ビザ期限の早い順）', g.pre, 'lim1') +
      tableCard('就業者の方', S.all ? '在籍中の全員（ビザ期限の早い順）' : '特定活動からの技能変更・技能更新（現在のビザが特定活動・特定技能の在籍中の人。ビザ期限の早い順）', g.cur, 'lim2');
  }

  /** 企業情報の内訳（モーダル） */
  function modal() {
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
      '<div class="note">ビザを申請する担当者向けのページです。<b>ステータス・担当者・建設計画</b>は、ここで選ぶと保存されます（就業者管理表の「ビザ申請状況」「ビザ作成担当」「建設計画（未・済）」と同じ項目です）。' +
      '<b>企業情報</b>は、PFの企業情報が揃っているかで自動で「未・済」になります（押すと内訳）。建設計画の「＋添付」は、書類のリンクを貼ります（ファイルそのものの添付は、Googleドライブをつなぐときに対応します）。</div>' +
      '<div class="card" style="padding:12px 16px;display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;margin-top:16px">' +
      '<label class="fld" style="flex-direction:row;align-items:center;gap:6px">検索<input data-vp="q" value="' + h(S.q) + '" placeholder="就業者名・企業名" autocomplete="off" style="height:32px;width:220px;border:1px solid #D6D5CF;border-radius:6px;padding:0 9px"></label>' +
      '<label class="fld" style="flex-direction:row;align-items:center;gap:6px">担当者<select data-vp="fstaff"><option value="">すべて</option><option' + (S.staff === V.NONE ? ' selected' : '') + ' value="' + h(V.NONE) + '">' + h(V.NONE) + '</option>' + staff.map(function (n) { return '<option' + (S.staff === n ? ' selected' : '') + '>' + h(n) + '</option>'; }).join('') + '</select></label>' +
      '<label class="fld" style="flex-direction:row;align-items:center;gap:6px">ステータス<select data-vp="fstatus">' + opt(V.STATUSES, S.status, 'すべて') + '</select></label>' +
      '<label class="chk"><input type="checkbox" data-vp="all"' + (S.all ? ' checked' : '') + '>就業者の表に、在籍中の全員を出す（現在のビザが特定活動・特定技能以外も）</label></div>' +
      '<div id="va-tbl">' + tables() + '</div>' + '<div id="va-modal">' + modal() + '</div>';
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
    if (a === 'bg') { if (e.target === t) { S.pop = null; set('va-modal', ''); } return; }
    if (a === 'close') { S.pop = null; set('va-modal', ''); return; }       // 「企業の詳細を確認」も、閉じてから企業ページへ移る
    if (a === 'info' && w) { S.pop = w.id; set('va-modal', modal()); return; }
    if (a === 'more') { S[t.dataset.v] += SHOW; redoTables(); return; }
    if (a === 'att' && w) { S.att = w.id; redoTables(); const i = document.querySelector('input[data-vp="url"]'); if (i) i.focus(); return; }
    if (a === 'urlcancel') { S.att = ''; redoTables(); return; }
    if (a === 'urlsave' && w) { saveUrl(w); return; }
  });
  function saveUrl(w) {
    const i = document.querySelector('input[data-vp="url"][data-id="' + w.id + '"]');
    const v = i ? i.value : '';
    if (!V.validLink(v)) { TK.toast('http:// または https:// で始まるURLを入力してください（空にすると外れます）'); return; }
    save(w, 'conUrl', V.cleanLink(v)); S.att = ''; redoTables(); TK.toast(V.cleanLink(v) ? '添付リンクを保存しました' : '添付リンクを外しました');
  }
  document.addEventListener('keydown', function (e) {
    if (!D) return;
    if (e.key === 'Escape' && S.pop) { S.pop = null; set('va-modal', ''); return; }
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
    if (a === 'fstatus') { S.status = t.value; S.lim1 = S.lim2 = SHOW; redoTables(); return; }
    if (a === 'all') { S.all = t.checked; S.lim2 = SHOW; redoTables(); return; }
    const w = t.dataset.id ? findW(t.dataset.id) : null;
    if (!w) return;
    if (a === 'st') { save(w, 'vSt', t.value); TK.toast('ステータスを保存しました'); }
    else if (a === 'vmk') { save(w, 'vmk', t.value); TK.toast('担当者を保存しました'); }
    else if (a === 'con') { save(w, 'conSt', t.value); TK.toast('建設計画を保存しました'); }
  });
})();
