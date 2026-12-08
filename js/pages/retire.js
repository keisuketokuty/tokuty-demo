/*
  退職の1ページ（ユーザー指示 2026-12-08）。同じページの中で、上の切り替え（退職者／退職可能性あり）で2つの一覧を見られる。
  どちらも、月・日付（期間）・国籍・分野・日本人CS・外国人CS・企業・検索で絞り込める（セグメント）。表の見出しを押すと並べ替えもできる。
  退職可能性（高・中・低・要観察）は、就業者管理表・就業者詳細と同じ項目（列 risk）。このページの選択欄からも入力できる。集計・絞り込みは js/retirelogic.js
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  TK.pages = TK.pages || {};
  const P = (TK.pages.retire = {});
  const h = TK.h, R = TK.retLogic, SHOW = 100;

  let D = null, view = '';
  const S = { f: {}, lim: SHOW, addSel: '', tab: 'ret-list' };
  const F = function () { return (S.f[view] = S.f[view] || { basis: view === 'ret-risk' ? 'riskD' : 'd', ym: '', from: '', to: '', nat: '', ind: '', cs: '', coord: '', co: '', risk: '', q: '' }); };
  const WP = function () { return TK.pages.workers; };
  const findW = function (id) { return D.workers.filter(function (w) { return w.id === id; })[0]; };
  const dash = '<span class="dim">—</span>';
  const v = function (x) { return x ? h(x) : dash; };
  const p2 = function (n) { return ('0' + n).slice(-2); };
  const items = function () { return view === 'ret-risk' ? R.risky(D.workers, D.today) : R.retired(D.workers); };
  const dateKey = function () { return view === 'ret-risk' ? F().basis : 'd'; };
  const opts = function (list, cur, blank) { return '<option value="">' + blank + '</option>' + list.map(function (x) { return '<option' + (x === cur ? ' selected' : '') + '>' + h(x) + '</option>'; }).join(''); };

  /* ---------- 表 ---------- */
  function link(it) { return '<button class="lk" data-a="mw" data-v="' + h(it.id) + '">' + h(it.name) + '</button>'; }
  function coLink(it) { return it.co ? '<button class="lk" data-a="mc" data-v="' + h(it.co) + '">' + h(it.co) + '</button>' : dash; }
  const clamp = function (t) { return t ? '<span class="clamp" title="' + h(t) + '">' + h(t) + '</span>' : dash; };

  function rowRetired(it) {
    return '<tr><td>' + link(it) + '</td><td>' + coLink(it) + '</td><td>' + v(it.nat) + '</td><td>' + v(it.ind) + '</td><td>' + v(it.cs) + '</td><td>' + v(it.coord) + '</td>' +
      '<td>' + v(it.startD) + '</td><td>' + v(it.d) + '</td><td>' + (it.tenure == null ? dash : it.tenure + 'か月') + '</td><td>' + (it.go2 ? '<span class="badge b-hold">2号変更</span>' : dash) + '</td>' +
      '<td>' + v(it.tj) + '</td><td>' + v(it.tjCo) + '</td><td>' + clamp(it.caution) + '</td></tr>';
  }
  function rowRisk(it) {
    return '<tr><td><select data-rt="risk" data-id="' + h(it.id) + '" aria-label="退職可能性">' + opts(R.RISKS, it.risk, '（外す）') + '</select></td><td>' + v(it.riskD) + '</td><td>' + link(it) + '</td><td>' + coLink(it) + '</td>' +
      '<td>' + v(it.nat) + '</td><td>' + v(it.ind) + '</td><td>' + v(it.cs) + '</td><td>' + v(it.coord) + '</td><td>' + v(it.startD) + '</td><td>' + v(it.planD) + '</td><td>' + v(it.vExp) + '</td><td>' + clamp(it.caution) + '</td></tr>';
  }
  const HEAD_RET = ['就業者名', '退職した企業', '国籍', '分野', '日本人CS', '外国人CS', '勤務開始日', '退職日', '在籍期間', '2号変更', '転職支援', '転職先', '就業者留意点'];
  const HEAD_RISK = ['退職可能性', '入力日', '就業者名', '企業', '国籍', '分野', '日本人CS', '外国人CS', '勤務開始日', '退職予定日', 'ビザ期限', '就業者留意点'];

  function filtered() { return R.filter(items(), Object.assign({}, F(), { basis: dateKey() })); }
  function tableHtml() {
    const list = filtered(), shown = list.slice(0, S.lim), risk = view === 'ret-risk', head = risk ? HEAD_RISK : HEAD_RET;
    return '<div class="scroll tb" style="max-height:620px"><table class="lt"><thead><tr>' + head.map(function (t) { return '<th>' + t + '</th>'; }).join('') + '</tr></thead><tbody>' +
      (shown.length ? shown.map(risk ? rowRisk : rowRetired).join('') : '<tr><td colspan="' + head.length + '" class="dim" style="padding:22px;text-align:center">該当する' + (risk ? '人' : '退職者') + 'はいません</td></tr>') + '</tbody></table></div>' +
      (list.length > shown.length ? '<div style="padding:12px 16px"><button class="btn ol" data-rt="more">さらに' + SHOW + '件表示（残り' + (list.length - shown.length) + '件）</button></div>' : '');
  }
  function headText() {
    const all = items(), n = filtered().length;
    return (view === 'ret-risk' ? '退職可能性のある人' : '退職者') + '（' + n + '名' + (n !== all.length ? ' ／ 全' + all.length + '名' : '') + '）';
  }
  function kpis() {
    const card = function (l, val, s, warn) { return '<div class="card kpi"><div class="l">' + l + '</div><div class="v' + (warn && val ? ' warn' : '') + '">' + val + '</div><div class="s">' + s + '</div></div>'; };
    const list = filtered();
    if (view === 'ret-risk') {
      const s = R.summaryRisk(list);
      return card('合計', s.n, '絞り込み後の人数') + card('高', s['高'], '名', true) + card('中', s['中'], '名') + card('要観察', s['要観察'], '名') + card('低', s['低'], '名');
    }
    const s = R.summaryRetired(list);
    return card('退職者', s.n, '絞り込み後の人数') + card('2号変更を除く', s.real, '名（2号変更 ' + s.go2 + '名）') + card('平均在籍期間', s.avg == null ? '—' : s.avg + '<span style="font-size:14px;font-weight:500">か月</span>', '勤務開始日〜退職日') + card('3か月未満で退職', s.within3, '名', true);
  }

  /* ---------- 絞り込み欄 ---------- */
  function bar() {
    const all = items(), f = F(), key = dateKey(), risk = view === 'ret-risk';
    const months = R.months(all, key);
    const lab = function (t, inner) { return '<label class="fld" style="flex-direction:row;align-items:center;gap:6px">' + t + inner + '</label>'; };
    return '<div class="bar" style="flex-wrap:wrap;gap:10px 16px;align-items:center">' +
      (risk ? lab('日付の基準', '<select data-rt="basis"><option value="riskD"' + (f.basis === 'riskD' ? ' selected' : '') + '>退職可能性を入れた日</option><option value="planD"' + (f.basis === 'planD' ? ' selected' : '') + '>退職予定日</option></select>') : '') +
      lab('月', '<select data-rt="f" data-k="ym">' + '<option value="">すべて</option>' + months.map(function (m) { return '<option value="' + m + '"' + (f.ym === m ? ' selected' : '') + '>' + m.slice(0, 4) + '年' + Number(m.slice(5)) + '月</option>'; }).join('') + '</select>') +
      lab('期間', '<input type="date" data-rt="f" data-k="from" value="' + h(f.from.replace(/\//g, '-')) + '" style="width:140px"> 〜 <input type="date" data-rt="f" data-k="to" value="' + h(f.to.replace(/\//g, '-')) + '" style="width:140px">') +
      '<span style="display:inline-flex;gap:4px"><button class="btn ol sm" data-rt="pre" data-v="this">今月</button><button class="btn ol sm" data-rt="pre" data-v="last">先月</button><button class="btn ol sm" data-rt="pre" data-v="year">今年</button><button class="btn ol sm" data-rt="pre" data-v="all">全期間</button></span>' +
      lab('国籍', '<select data-rt="f" data-k="nat">' + opts(R.options(all, 'nat'), f.nat, 'すべて') + '</select>') +
      lab('分野', '<select data-rt="f" data-k="ind">' + opts(R.options(all, 'ind'), f.ind, 'すべて') + '</select>') +
      lab('日本人CS', '<select data-rt="f" data-k="cs">' + opts(R.options(all, 'cs'), f.cs, 'すべて') + '</select>') +
      lab('外国人CS', '<select data-rt="f" data-k="coord">' + opts(R.options(all, 'coord'), f.coord, 'すべて') + '</select>') +
      lab('企業', '<select data-rt="f" data-k="co">' + opts(R.options(all, 'co'), f.co, 'すべて') + '</select>') +
      (risk ? lab('段階', '<select data-rt="f" data-k="risk">' + opts(R.RISKS, f.risk, 'すべて') + '</select>') : '') +
      '<input data-rt="q" value="' + h(f.q) + '" placeholder="名前・企業・コード・留意点" autocomplete="off" style="height:32px;width:220px;border:1px solid #D6D5CF;border-radius:6px;padding:0 9px">' +
      '<button class="lk" data-rt="clear" style="font-size:12px">絞り込みを解除</button></div>';
  }

  /* ---------- 退職可能性の追加（退職可能性リストだけ） ---------- */
  function addForm() {
    const cands = D.workers.filter(function (w) { return w.st !== '退職済' && R.RISKS.indexOf(String(w.risk || '').trim()) < 0; });
    const label = function (w) { return w.n + '　' + (w.co || '') + '　' + w.id; };
    return '<div class="bar" style="gap:10px;align-items:center;border-top:1px solid #E6E5E0"><b style="font-size:13px">リストに追加</b>' +
      '<input data-rt="addname" list="rt-cands" value="' + h(S.addSel) + '" placeholder="就業者名で探す（名前・企業・コード）" autocomplete="off" style="height:32px;width:300px;border:1px solid #D6D5CF;border-radius:6px;padding:0 9px">' +
      '<datalist id="rt-cands">' + cands.slice(0, 500).map(function (w) { return '<option value="' + h(label(w)) + '">'; }).join('') + '</datalist>' +
      '<select data-rt="addrisk" aria-label="退職可能性">' + opts(R.RISKS, '', '段階を選ぶ') + '</select><button class="btn" data-rt="add">追加</button>' +
      '<span class="crumb">就業者管理表・就業者詳細の「退職可能性」からも入力できます</span></div>';
  }

  function tabs() {
    const n = function (t) { return t === 'ret-risk' ? R.risky(D.workers, D.today).length : R.retired(D.workers).length; };
    const b = function (id, label) { return '<button class="pill' + (S.tab === id ? ' on' : '') + '" data-rt="tab" data-v="' + id + '">' + label + '（' + n(id) + '名）</button>'; };
    return '<div class="pills" style="margin:14px 0 4px">' + b('ret-list', '退職者一覧') + b('ret-risk', '退職可能性リスト') + '</div>';
  }
  P.page = function (data) {
    D = data; if (view !== S.tab) { view = S.tab; S.lim = SHOW; S.addSel = ''; }
    const risk = view === 'ret-risk';
    return '<div class="top"><div><div class="crumb">退職</div><h1>退職</h1></div></div>' + tabs() +
      '<div class="note">' + (risk ? '退職可能性（<b>高・中・低・要観察</b>）が入っている在籍中・就業前の人のリストです。選択欄から変更・外せます（空にするとリストから外れます）。<b>日付の基準</b>は、退職可能性を入れた日（自動で記録）か、退職予定日から選べます。'
        : '退職済の就業者の一覧です。<b>月・期間・国籍・分野・日本人CS・外国人CS・企業</b>で絞り込めます。日付は<b>退職日</b>です。2号変更の人も載せます（数値管理の退職数からは除きます）。') +
      '　表の見出しを押すと並べ替えられます。</div>' +
      '<div class="kpis" id="rt-kpi" style="margin-top:14px;grid-template-columns:repeat(auto-fill,minmax(170px,1fr))">' + kpis() + '</div>' +
      '<section class="card" style="margin-top:16px"><div class="hd"><h2 id="rt-h">' + headText() + '</h2></div><div id="rt-bar">' + bar() + '</div>' + (risk ? addForm() : '') + '<div id="rt-tbl">' + tableHtml() + '</div></section>';
  };

  /* ---------- 操作 ---------- */
  const set = function (id, html) { const e = document.getElementById(id); if (e) e.innerHTML = html; };
  const active = function () { return !!(D && view); };
  function refresh() { S.lim = SHOW; set('rt-kpi', kpis()); set('rt-h', headText()); set('rt-tbl', tableHtml()); }
  function save(w, k, val) { w[k] = val; if (!w.manual) { w._ed = w._ed || {}; w._ed[k] = true; } TK.api.saveCell(w, k, val); }
  function preset(kind) {
    const f = F(), t = D.today, y = Number(t.slice(0, 4)), m = Number(t.slice(5, 7));
    f.ym = ''; f.from = ''; f.to = '';
    if (kind === 'this') f.ym = y + '/' + p2(m);
    else if (kind === 'last') { const d = new Date(y, m - 2, 1); f.ym = d.getFullYear() + '/' + p2(d.getMonth() + 1); }
    else if (kind === 'year') { f.from = y + '/01/01'; f.to = y + '/12/31'; }
  }
  document.addEventListener('click', function (e) {
    const t = e.target.closest && e.target.closest('[data-rt]');
    if (!t || !active()) return;
    const a = t.dataset.rt;
    if (a === 'tab') { S.tab = t.dataset.v; TK.rerender(); }
    else if (a === 'more') { S.lim += SHOW; set('rt-tbl', tableHtml()); }
    else if (a === 'pre') { preset(t.dataset.v); set('rt-bar', bar()); refresh(); }
    else if (a === 'clear') { S.f[view] = null; set('rt-bar', bar()); refresh(); }
    else if (a === 'add') {
      const lab = String(S.addSel || '').trim(), sel = document.querySelector('select[data-rt="addrisk"]'), rk = sel ? sel.value : '';
      const w = D.workers.filter(function (x) { return lab === x.n + '　' + (x.co || '') + '　' + x.id; })[0] || D.workers.filter(function (x) { return x.id === lab; })[0];
      if (!w) { TK.toast('候補から就業者を選んでください'); return; }
      if (!rk) { TK.toast('退職可能性の段階を選んでください'); return; }
      if (w.st === '退職済') { TK.toast('退職済の人は追加できません'); return; }
      save(w, 'risk', rk); S.addSel = ''; TK.toast('リストに追加しました'); TK.rerender();
    }
  });
  document.addEventListener('change', function (e) {
    const t = e.target, a = t.dataset && t.dataset.rt;
    if (!a || !active()) return;
    if (a === 'f') { F()[t.dataset.k] = t.value; refresh(); }
    else if (a === 'basis') { const f = F(); f.basis = t.value; f.ym = ''; f.from = ''; f.to = ''; set('rt-bar', bar()); refresh(); }
    else if (a === 'risk') {
      const w = findW(t.dataset.id); if (!w) return;
      save(w, 'risk', t.value); TK.toast(t.value ? '退職可能性を保存しました' : 'リストから外しました'); TK.rerender();
    }
  });
  document.addEventListener('input', function (e) {
    const t = e.target, a = t.dataset && t.dataset.rt;
    if (!a || !active()) return;
    if (a === 'q') { F().q = t.value; refresh(); }
    else if (a === 'addname') S.addSel = t.value;
  });
})();
