/*
  すべての表（一覧）に、並べ替えと絞り込み（セグメント）を付ける共通の仕組み（画面を描き直すたびに、自動で付ける）。
  ・見出しを押す → 昇順 → 降順 → 元の順。▲▼で今の並びを表示。空欄は昇順でも降順でも最後。
  ・表の上の「表内検索」と「列で絞り込み」（列の値を選ぶ）。「解除」で全部戻す。
  ・もともと独自の並べ替えがある表（就業者管理表・企業一覧の本表）、月別の数字の表など、行の順に意味がある表には付けない（表に data-nosort を付けると外せる）。
  並べ替え・絞り込みの内容は、同じ画面の同じ表なら、描き直しても残る（画面を閉じるまで）。判定は js/tablelogic.js
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  const T = TK.tbLogic, h = TK.h;
  const main = document.getElementById('main');
  if (!main || !T) return;

  const ST = {};                       // 表ごとの状態（key＝画面＋見出し）：{ col, dir, q, fc, fv }
  const INIT = new WeakMap();          // 表 → { key, bar, cols }
  const MIN_BAR = 6;                   // 行がこれ以上のとき、表の上に検索・絞り込みを出す
  const view = function () { const b = document.querySelector('#nav button.on'); return b ? b.dataset.v : ''; };
  const heads = function (t) { return Array.prototype.slice.call(t.querySelectorAll('thead tr:first-child th')); };

  /** 付けてよい表か（見出しが1行・結合なし・行の形がそろっている・独自の並べ替えが無い） */
  function eligible(t) {
    if (!t.classList.contains('lt') || t.hasAttribute('data-nosort') || t.closest('[data-nosort]')) return false;
    if (t.querySelectorAll('thead tr').length !== 1) return false;
    const ths = heads(t);
    if (ths.length < 2) return false;
    if (ths.some(function (th) { return (th.colSpan || 1) > 1 || (th.rowSpan || 1) > 1 || th.querySelector('button,select,input,a'); })) return false;
    if (t.querySelector('tbody td[rowspan]')) return false;
    return dataRows(t, ths.length).length >= 2;
  }
  function dataRows(t, n) {
    return Array.prototype.filter.call(t.tBodies[0] ? t.tBodies[0].rows : [], function (r) { return r.cells.length === n; });
  }
  function cellText(td) {
    const s = td.querySelector('select');
    if (s) return s.selectedOptions && s.selectedOptions[0] ? s.selectedOptions[0].text : '';
    const i = td.querySelector('textarea, input:not([type=checkbox])');
    if (i) return i.value;
    return td.textContent;
  }

  function apply(t) {
    const info = INIT.get(t), st = ST[info.key], ths = heads(t), rows = dataRows(t, ths.length);
    const vals = rows.map(function (r) { return Array.prototype.map.call(r.cells, cellText); });
    // 並べ替え（なし＝元の順）
    let idx = rows.map(function (_, i) { return i; });
    if (st.col >= 0 && st.col < ths.length) idx = T.order(vals.map(function (v) { return v[st.col]; }), st.dir);
    else idx.sort(function (a, b) { return Number(rows[a].dataset.oi) - Number(rows[b].dataset.oi); });
    const want = idx.map(function (i) { return rows[i]; });
    if (want.some(function (r, i) { return r !== rows[i]; })) {   // 順が変わるときだけ並べ替える（入力中の欄を動かさない）
      const body = t.tBodies[0], others = Array.prototype.filter.call(body.rows, function (r) { return rows.indexOf(r) < 0; });
      want.concat(others).forEach(function (r) { body.appendChild(r); });
    }
    // 絞り込み
    const show = T.filter(vals, { q: st.q, col: st.fc, val: st.fv });
    rows.forEach(function (r, i) { r.style.display = show[i] ? '' : 'none'; });
    ths.forEach(function (th, i) {
      const ind = th.querySelector('.tsi'), on = i === st.col;
      if (ind) ind.textContent = on ? (st.dir > 0 ? ' ▲' : ' ▼') : '';
      th.setAttribute('aria-sort', on ? (st.dir > 0 ? 'ascending' : 'descending') : 'none');
    });
    if (info.count) { const n = show.filter(Boolean).length; info.count.textContent = (n !== rows.length ? n + ' / ' : '') + rows.length + '件'; }
  }

  function init(t) {
    const ths = heads(t), key = view() + '|' + ths.map(function (th) { return th.textContent.trim(); }).join('|');
    ST[key] = ST[key] || { col: -1, dir: 1, q: '', fc: -1, fv: '' };
    const info = { key: key, bar: null, count: null };
    INIT.set(t, info);
    dataRows(t, ths.length).forEach(function (r, i) { r.dataset.oi = i; });
    ths.forEach(function (th, i) {
      if (!th.textContent.trim()) return;
      th.classList.add('ts'); th.title = 'クリックで並べ替え（昇順 → 降順 → 元の順）';
      const ind = document.createElement('span'); ind.className = 'tsi'; th.appendChild(ind);
      th.addEventListener('click', function () { const n = T.next(ST[key].col >= 0 ? ST[key] : null, i); ST[key].col = n.col; ST[key].dir = n.dir; apply(t); });
    });
    if (dataRows(t, ths.length).length >= MIN_BAR) buildBar(t, info, ths);
  }

  function buildBar(t, info, ths) {
    const st = ST[info.key], vals = dataRows(t, ths.length).map(function (r) { return Array.prototype.map.call(r.cells, cellText); });
    const cols = [];
    ths.forEach(function (th, i) {
      const name = th.textContent.trim(); if (!name) return;
      const d = T.distinct(vals.map(function (v) { return v[i]; }), 40);
      if (d && d.length > 1) cols.push({ i: i, name: name, vals: d });
    });
    const bar = document.createElement('div'); bar.className = 'tsbar';
    bar.innerHTML = '<label class="fld" style="flex-direction:row;align-items:center;gap:6px">表内検索<input data-ts="q" placeholder="この表の中を検索" autocomplete="off" value="' + h(st.q) + '"></label>' +
      (cols.length ? '<label class="fld" style="flex-direction:row;align-items:center;gap:6px">絞り込み<select data-ts="col"><option value="-1">列を選ぶ</option>' + cols.map(function (c) { return '<option value="' + c.i + '"' + (st.fc === c.i ? ' selected' : '') + '>' + h(c.name) + '</option>'; }).join('') + '</select>' +
        '<select data-ts="val"' + (st.fc < 0 ? ' style="display:none"' : '') + '></select></label>' : '') +
      '<button type="button" class="lk" data-ts="clear" style="font-size:12px">絞り込み・並べ替えを解除</button><span class="crumb" data-ts="count"></span>';
    const wrap = t.closest('.scroll') || t;
    let before = wrap; if (wrap.previousElementSibling && wrap.previousElementSibling.classList.contains('topbar')) before = wrap.previousElementSibling;
    before.parentNode.insertBefore(bar, before);
    info.bar = bar; info.count = bar.querySelector('[data-ts="count"]');
    const colSel = bar.querySelector('[data-ts="col"]'), valSel = bar.querySelector('[data-ts="val"]');
    const fillVals = function () {
      const c = cols.filter(function (x) { return x.i === st.fc; })[0];
      if (!valSel) return;
      valSel.style.display = c ? '' : 'none';
      valSel.innerHTML = c ? '<option value="">すべて</option>' + c.vals.map(function (v) { return '<option' + (st.fv === v ? ' selected' : '') + '>' + h(v) + '</option>'; }).join('') : '';
    };
    fillVals();
    bar.querySelector('[data-ts="q"]').addEventListener('input', function (e) { st.q = e.target.value; apply(t); });
    if (colSel) {
      colSel.addEventListener('change', function () { st.fc = Number(colSel.value); st.fv = ''; fillVals(); apply(t); });
      valSel.addEventListener('change', function () { st.fv = valSel.value; apply(t); });
    }
    bar.querySelector('[data-ts="clear"]').addEventListener('click', function () {
      st.col = -1; st.dir = 1; st.q = ''; st.fc = -1; st.fv = '';
      bar.querySelector('[data-ts="q"]').value = ''; if (colSel) colSel.value = '-1'; fillVals(); apply(t);
    });
  }

  let timer = null;
  function run() {
    timer = null;
    mo.disconnect();                       // 自分の変更で何度も走らないようにする
    try {
      Array.prototype.forEach.call(main.querySelectorAll('table.lt'), function (t) {
        if (!INIT.has(t)) { if (!eligible(t)) return; init(t); }
        apply(t);
      });
    } catch (e) { if (window.console) console.error(e); }
    mo.observe(main, { childList: true, subtree: true });
  }
  const mo = new MutationObserver(function () { if (!timer) timer = setTimeout(run, 0); });
  mo.observe(main, { childList: true, subtree: true });
  run();
})();
