/* 画面全体の骨組み：メニュー・ページ切り替え・操作の受け付け */
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  const h = TK.h;

  // メニュー。ready:true のページだけ開ける。ページは1つずつ追加していく。
  const NAV = [
    { sec: 'マイページ', items: [{ id: 'mypage', label: 'マイページ', ready: true }] },
    { sec: '就業者管理', items: [{ id: 'workers', label: '就業者管理表', ready: true }, { id: 'companies', label: '企業一覧', ready: true }] },
    { sec: '報告', items: [{ id: 'report', label: '報告書作成', ready: true }] },
    { sec: 'ビザ', items: [{ id: 'visacheck', label: 'VISAチェック', ready: true }, { id: 'visa', label: 'ビザ申請管理', ready: true }] },
    { sec: 'リファラル・転職', items: [{ id: 'referral', label: 'リファラル', ready: true }, { id: 'transfer', label: '転職支援', ready: true }] },
    { sec: '退職', items: [{ id: 'retire', label: '退職', ready: true }] },
    { sec: '数値管理', items: [{ id: 'n-total', label: '総数', ready: true }, { id: 'n-jcs', label: '日本人CS別', ready: true }, { id: 'n-fcs', label: '外国人CS別', ready: true }, { id: 'n-nat', label: '国籍別', ready: true }, { id: 'n-job', label: '分野別', ready: true }, { id: 'n-tj', label: '転職', ready: true }, { id: 'n-ref', label: 'リファラル', ready: true }] },
    { sec: '管理', adminOnly: true, items: [{ id: 'users', label: 'ユーザ管理', ready: true }] }   // 管理者だけに出す
  ];
  const PREF_KEY = 'tk.workers.cols';
  const WP = function () { return TK.pages.workers; };

  let D = null;
  const S = {
    view: 'workers', detail: null, stack: [],            // detail: {t:'w',id} | {t:'c',name}
    q: '', seg: {}, stf: null, sort: null, limit: 200, exp90: false,
    cf: {}, fcol: null, cfq: '', dateCol: '',            // 列フィルタ / 日付で並べ替え
    showCols: false, showFilter: false, showSort: false, // 表示項目・絞り込み・日付の並べ替えのパネル（押したときだけ開く）
    order: [], hidden: [],
    addingCol: false, nc: { label: '', t: 'text', scope: 'me' },   // 列の追加フォーム
    adding: false, nf: {}                                // 行の追加
  };

  /* ---- 表示項目の初期値と保存 ---- */
  function defaultPrefs() {
    const cols = TK.COLS.filter(function (c) { return TK.FIXED.indexOf(c.k) < 0; });
    return { order: cols.map(function (c) { return c.k; }), hidden: cols.filter(function (c) { return !c.def; }).map(function (c) { return c.k; }) };
  }
  // 表示項目・並び順は「自分だけ」に反映する（ログインしたメールアドレスごとに保存。他の人の画面は変わらない）
  const userEmail = function () { return String((TK.auth && TK.auth.user && TK.auth.user.email) || '').trim().toLowerCase(); };
  const prefKey = function () { return PREF_KEY + '.' + (userEmail() || 'guest'); };
  const isAdmin = function () { return TK.myLogic.isAdmin(userEmail(), TK.ADMINS); };
  /** 追加した列（全員に表示の列＋自分だけの列）を、列の一覧に反映する */
  function refreshCustomCols() { TK.setCustomCols(TK.api.columns.list(userEmail())); }
  function loadPrefs() {
    const def = defaultPrefs(), saved = TK.store.get(prefKey(), TK.store.get(PREF_KEY, null));   // 以前の保存（メールなし）があれば引き継ぐ
    const order = saved && Array.isArray(saved.order) ? saved.order.filter(function (k) { return def.order.indexOf(k) >= 0; }) : def.order.slice();
    def.order.forEach(function (k) { if (order.indexOf(k) < 0) order.push(k); }); // 後から増えた列を末尾に足す
    S.order = order;
    loadRowColors();
    S.hidden = saved && Array.isArray(saved.hidden) ? saved.hidden.filter(function (k) { return order.indexOf(k) >= 0; }) : def.hidden.slice();
  }
  // 行の色も「自分だけ」（ログインしたメールアドレスごとに、このブラウザへ保存）
  const rcKey = function () { return 'tk.rowcolor.v1.' + (userEmail() || 'guest'); };
  function loadRowColors() { S.rc = TK.rowColor.clean(TK.store.get(rcKey(), {})); }
  function saveRowColors() { TK.store.set(rcKey(), S.rc); }
  function savePrefs() { TK.store.set(prefKey(), { order: S.order, hidden: S.hidden }); }

  /* ---- 描画 ---- */
  /** メニュー下部の利用者の表示（ログイン中のアカウントと役割）とログアウト */
  function userBox() {
    const u = TK.auth && TK.auth.user;
    if (!u) return '';
    const st = TK.myLogic.staffOf(u.email, TK.STAFF), admin = TK.myLogic.isAdmin(u.email, TK.ADMINS);
    return '<div class="ubox"><div class="un">' + h(u.name) + '</div><div class="ue">' + h(u.email) + '</div>' +
      '<div style="margin:4px 0 8px">' + (admin ? '<span class="tag">管理者</span> ' : '') + (st && st.team ? '<span class="tag">' + h(st.team) + '</span>' : '') + '</div>' +
      (u.auto ? '<div class="dim" style="font-size:11px">作成者（ログイン不要）</div>' : '<button data-a="logout" class="lo">ログアウト</button>') + '</div>';
  }
  // 黒いメニューを隠す／出す（自分のブラウザに保存）
  const NAVKEY = 'tk.nav.hidden';
  function applyNav() { document.body.classList.toggle('nav-off', !!TK.store.get(NAVKEY, false)); }
  document.addEventListener('click', function (e) {
    const t = e.target.closest && e.target.closest('[data-nav]');
    if (!t) return;
    TK.store.set(NAVKEY, t.dataset.nav === 'hide'); applyNav();
  });
  applyNav();
  // 部署の切り替え（メニューの一番上。自分のブラウザに保存。ログインした人のチームがあれば、最初はその部署）
  const DEPT_KEY = 'tk.dept.v1';
  const deptKey = function () { return DEPT_KEY + '.' + (String((TK.auth && TK.auth.user && TK.auth.user.email) || '').trim().toLowerCase() || 'guest'); };
  function curDept() {
    if (!S.dept) { const st = TK.myLogic.staffOf(TK.auth.user.email, TK.STAFF); S.dept = TK.deptLogic.pick(TK.store.get(deptKey(), ''), TK.deptLogic.defaultFor(st && st.team)); }
    return S.dept;
  }
  const menuNav = function () { return TK.deptLogic.filterNav(NAV, curDept(), TK.myLogic.isAdmin(TK.auth.user.email, TK.ADMINS)); };
  document.addEventListener('change', function (e) {
    const t = e.target;
    if (!t.dataset || !t.dataset.dept || !(TK.auth && TK.auth.user)) return;
    if (!TK.deptLogic.valid(t.value)) return;
    S.dept = t.value; TK.store.set(deptKey(), S.dept);
    if (!TK.deptLogic.hasPage(NAV, S.dept, TK.myLogic.isAdmin(TK.auth.user.email, TK.ADMINS), S.view)) { S.view = 'mypage'; S.detail = null; S.stack = []; S.back = null; }   // この部署のメニューに無いページにいたら、マイページへ
    TK.rerender();
  });
  function renderNav() {
    if (!(TK.auth && TK.auth.user)) { document.getElementById('nav').innerHTML = '<div class="brand">トクティーシステム</div>'; return; }   // ログイン前はメニューを出さない
    document.getElementById('nav').innerHTML =
      '<label class="dept">部署<select data-dept="1" aria-label="部署の切り替え">' + TK.deptLogic.DEPTS.map(function (d) { return '<option value="' + d.id + '"' + (curDept() === d.id ? ' selected' : '') + '>' + h(d.label) + '</option>'; }).join('') + '</select></label>' +
      (TK.deptLogic.PENDING[curDept()] ? '<div class="dim" style="font-size:11px;padding:0 14px 6px;line-height:1.5">この部署用のメニューは、これから決めます（いまは共通のページだけ）</div>' : '') +
      '<button class="navhide" data-nav="hide" title="メニューを隠す（左上の「☰ メニュー」で戻せます）">« メニューを隠す</button>' +
      '<div class="brand">トクティーシステム</div>' +
      '<div class="sub">' + (D ? 'データ：' + h(D.label) + '<br>基準日 ' + h(D.today) : '') + '</div>' +
      menuNav().map(function (s) {
        return '<div class="sec">' + h(s.sec) + '</div>' + s.items.map(function (it) {
          return '<button data-a="go" data-v="' + it.id + '" class="' + (S.view === it.id ? 'on' : '') + (it.ready ? '' : ' soon') + '">' + h(it.label) + (it.ready ? '' : '<span class="tag">準備中</span>') + '</button>';
        }).join('');
      }).join('') + userBox();
  }
  function labelOf(id) {
    let l = '';
    NAV.forEach(function (s) { s.items.forEach(function (it) { if (it.id === id) l = it.label; }); });
    return l;
  }
  /**
    一覧表（class="scroll tb"）の上にも、横スクロールのバーを出す（ユーザー指示 2026-12-07）。
    表の下のバーは、行が多いと下までスクロールしないと見えないため。上下のバーは連動する。画面を描き直したあとも自動で付ける。
  */
  function topScroll() {
    document.querySelectorAll('.scroll.tb:not([data-top])').forEach(function (sc) {
      sc.dataset.top = '1';
      const bar = document.createElement('div'), inner = document.createElement('div');
      bar.className = 'topbar'; bar.appendChild(inner);
      sc.parentNode.insertBefore(bar, sc);
      const fit = function () { inner.style.width = sc.scrollWidth + 'px'; bar.style.display = sc.scrollWidth > sc.clientWidth + 1 ? '' : 'none'; };
      let lock = false;
      bar.addEventListener('scroll', function () { if (lock) { lock = false; return; } if (sc.scrollLeft !== bar.scrollLeft) { lock = true; sc.scrollLeft = bar.scrollLeft; } });
      sc.addEventListener('scroll', function () { if (lock) { lock = false; return; } if (bar.scrollLeft !== sc.scrollLeft) { lock = true; bar.scrollLeft = sc.scrollLeft; } });
      fit();
      if (window.ResizeObserver) { const ro = new ResizeObserver(fit); ro.observe(sc); const t = sc.querySelector('table'); if (t) ro.observe(t); }
      bar.scrollLeft = sc.scrollLeft;
    });
  }
  if (window.MutationObserver) new MutationObserver(topScroll).observe(document.getElementById('main'), { childList: true, subtree: true });

  function render() {
    if (!D) return;
    const sc = document.querySelector('.scroll'), keep = sc ? { t: sc.scrollTop, l: sc.scrollLeft } : null, wy = window.scrollY;
    renderNav();
    let html = '';
    if (D.source === 'mock') html += '<div class="banner">いま表示しているのは<b>架空データ</b>です（開発用）。実際の就業者のデータではありません。</div>';
    if (S.view === 'workers') {
      if (!S.detail) html += WP().page(D, S);
      else if (S.detail.t === 'w') html += WP().detail(D, S.detail.id);
      else html += WP().company(D, S.detail.name);
    } else if (S.view === 'mypage') html += TK.pages.mypage.page(D);
    else if (S.view === 'report') html += TK.pages.report.page(D);
    else if (S.view === 'companies') html += TK.pages.companies.page(D);
    else if (S.view === 'users') html += TK.pages.users.page();
    else if (S.view === 'visacheck') html += TK.pages.visacheck.page(D);
    else if (S.view === 'visa') html += TK.pages.visaapp.page(D);
    else if (S.view === 'referral') html += TK.pages.referral.page(D);
    else if (S.view === 'transfer') html += TK.pages.transfer.page(D);
    else if (S.view === 'retire') html += TK.pages.retire.page(D);
    else if (/^n-/.test(S.view) && TK.numLogic.viewOf(S.view)) html += TK.pages.numbers.page(D, S.view);
    else html += '<div class="top"><div><h1>' + h(labelOf(S.view)) + '</h1></div></div><section class="card soonbox"><b>このページは準備中です</b>就業者管理表の次に、1ページずつ追加していきます。</section>';
    document.getElementById('main').innerHTML = html;
    if (S.view === 'report') TK.pages.report.after();   // 部分表示（ファイル一覧・プレビュー）を埋める
    if (S.view === 'visacheck') TK.pages.visacheck.after();
    const n = document.querySelector('.scroll');
    if (n && keep && !S.detail) { n.scrollTop = keep.t; n.scrollLeft = keep.l; }
    window.scrollTo(0, wy);
  }
  TK.rerender = render;   // 他のページ（マイページ等）から画面を描き直すための入口
  function rerenderKeep(el) {
    const sel = '[data-a="' + el.dataset.a + '"]', pos = el.selectionStart;
    render();
    const n = document.querySelector(sel);
    if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* 何もしない */ } }
  }
  function openDetail(d) { if (S.detail) S.stack.push(S.detail); S.detail = d; window.scrollTo(0, 0); }
  function findW(id) { return D.workers.filter(function (w) { return w.id === id; })[0]; }
  function showCol(k) { if (S.hidden.indexOf(k) >= 0) { S.hidden = S.hidden.filter(function (x) { return x !== k; }); savePrefs(); } }

  /* ---- セルの直接入力（ダブルクリック） ---- */
  function restore(el, w, k) { el.innerHTML = el.dataset.href ? WP().dateLink(w[k], el.dataset.href) : WP().fmtVal(w, k); }
  function startEdit(el, w, k) {
    const c = TK.COLMAP[k], old = w[k] == null ? '' : w[k];
    const input = document.createElement(c.opts ? 'select' : c.long ? 'textarea' : 'input');
    if (c.opts) {                        // 選択肢から選ぶ列（転職支援ステータスなど）。空にもできる。いま入っている値が選択肢に無くても消さない
      [''].concat(c.opts, old && c.opts.indexOf(old) < 0 ? [old] : []).forEach(function (v) { const o = document.createElement('option'); o.value = v; o.textContent = v || '（未設定）'; input.appendChild(o); });
      input.value = old;
    } else if (c.long) {                 // 長い文章の列（留意点など）：複数行。Ctrl+Enter か、欄の外を押すと保存。Escで取り消し
      input.value = old; input.rows = 4; input.placeholder = '自由に記入（Ctrl+Enterで保存）';
    } else {
      input.type = c.t === 'date' ? 'date' : (c.t === 'money' || c.t === 'days') ? 'number' : 'text';
      input.value = c.t === 'date' ? String(old).replace(/\//g, '-') : old;
      if (input.type === 'number') input.min = '0';
    }
    input.className = 'cellinput';
    el.innerHTML = ''; el.appendChild(input);
    if (c.t === 'text' && !c.opts) { // 既にある値を候補に出す（自由入力もできる）。staff の列は、トクティースタッフの名前も候補にする
      const vals = (c.staff ? (TK.STAFF || []).map(function (x) { return x.name; }) : []).concat(WP().fvals(D, k).map(function (x) { return x.v; })).filter(function (v, i, a) { return v && a.indexOf(v) === i; });
      if (vals.length && vals.length <= 30) {
        const dl = document.createElement('datalist'); dl.id = 'dl-ed';
        vals.forEach(function (v) { const o = document.createElement('option'); o.value = v; dl.appendChild(o); });
        el.appendChild(dl); input.setAttribute('list', 'dl-ed');
      }
    }
    el.dataset.editing = '1';
    input.focus();
    let done = false;
    function finish(commit) {
      if (done) return; done = true; delete el.dataset.editing;
      if (commit) commitEdit(el, w, k, input.value); else restore(el, w, k);
    }
    input.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && (!c.long || ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); finish(true); }
      else if (ev.key === 'Escape') finish(false);
    });
    input.addEventListener('blur', function () { finish(true); });
    if (c.opts) input.addEventListener('change', function () { finish(true); });
  }
  function commitEdit(el, w, k, raw) {
    const c = TK.COLMAP[k]; let v;
    if (c.t === 'date') {
      v = raw ? raw.replace(/-/g, '/') : '';
      if (v && !TK.parse(v)) { TK.toast('日付の形式が正しくありません'); return restore(el, w, k); }
    } else if (c.t === 'money' || c.t === 'days') {
      if (raw === '') v = '';
      else { v = Number(raw); if (!isFinite(v) || v < 0) { TK.toast('0以上の数字を入力してください'); return restore(el, w, k); } }
    } else v = raw.trim();
    const bad = TK.cellError(k, v);
    if (bad) { TK.toast(bad); return restore(el, w, k); }
    if ((k === 'n' || k === 'co') && v === '') { TK.toast('就業者名・雇用主名は空にできません'); return restore(el, w, k); }
    const old = w[k] == null ? '' : w[k];
    if (v === old) return restore(el, w, k);
    w[k] = v;
    if (!w.manual) w._ed[k] = true;
    TK.prep([w], D.today);                 // 日付を直したら、日数やビザ期限までも更新する
    TK.api.saveCell(w, k, v);
    if (S.detail) render();
    else {                                 // 一覧は、その行だけ描き直す（並び・スクロールを動かさない）
      const tr = el.closest('tr');
      if (tr) { tr.innerHTML = WP().rowInner(S, w); tr.className = WP().rowCls(S, w); }
      const kp = document.getElementById('kpis');
      if (kp) kp.outerHTML = WP().kpis(D);
    }
    TK.toast('入力を保存しました');
  }
  document.addEventListener('dblclick', function (e) {
    const el = e.target.closest('[data-ed]');
    if (!el || el.dataset.editing || !D) return;
    const w = findW(el.dataset.id), k = el.dataset.ed;
    if (!w) return;
    if (!TK.canEdit(w, k)) { TK.toast(TK.lockReason(w, k)); return; }
    startEdit(el, w, k);
  });

  /* ---- 行の色（自分だけ）：丸ボタン → 色を選ぶ小窓 ---- */
  function rcClose() { const p = document.getElementById('rcpop'); if (p) p.remove(); }
  function rcOpen(btn, id) {
    rcClose();
    const r = btn.getBoundingClientRect(), cur = S.rc && S.rc[id], p = document.createElement('div');
    p.id = 'rcpop'; p.className = 'rcpop';
    p.style.left = (r.left + window.scrollX) + 'px'; p.style.top = (r.bottom + window.scrollY + 4) + 'px';
    p.innerHTML = TK.rowColor.PALETTE.map(function (c) {
      return '<button class="sw' + (cur === c.k ? ' on' : '') + '" data-rc="' + c.k + '" data-id="' + h(id) + '" title="' + c.label + '" aria-label="' + c.label + '" style="background:' + c.bg + '"></button>';
    }).join('') + '<button class="lk none" data-rc="" data-id="' + h(id) + '">色を外す</button>';
    document.body.appendChild(p);
  }
  document.addEventListener('click', function (e) {
    if (!D) return;
    const dot = e.target.closest('[data-a="rcopen"]'), pick = e.target.closest('#rcpop [data-rc]');
    if (pick) {
      const id = pick.dataset.id, w = findW(id);
      S.rc = TK.rowColor.set(S.rc, id, pick.dataset.rc);
      saveRowColors();
      rcClose();
      const tr = document.querySelector('tr[data-row="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
      if (tr && w) { tr.innerHTML = WP().rowInner(S, w); tr.className = WP().rowCls(S, w); }
      return;
    }
    if (dot) { const same = document.getElementById('rcpop') && document.getElementById('rcpop').dataset.for === dot.dataset.v; rcClose(); if (!same) { rcOpen(dot, dot.dataset.v); document.getElementById('rcpop').dataset.for = dot.dataset.v; } return; }
    if (!e.target.closest('#rcpop')) rcClose();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') rcClose(); });

  /* ---- ボタンなどの操作 ---- */
  const INPUT_PARTS = ['q', 'seg', 'st', 'colchk', 'exp90', 'cfq', 'cfv', 'cfr', 'cfblank', 'datecol', 'nf', 'nc', 'wmemo'];// input / change で処理するもの
  document.addEventListener('click', function (e) {
    const t = e.target.closest('[data-a]');
    if (!t || !D) return;
    const a = t.dataset.a, v = t.dataset.v;
    if (INPUT_PARTS.indexOf(a) >= 0) return;
    if (a === 'logout') { TK.auth.logout(); return; }
    if (a === 'go') {
      S.view = v; S.detail = null; S.stack = []; S.q = ''; S.seg = {}; S.stf = null; S.sort = null; S.limit = 200; S.showCols = false; S.showFilter = false; S.showSort = false; S.exp90 = false;
      S.cf = {}; S.fcol = null; S.cfq = ''; S.dateCol = ''; S.adding = false; S.nf = {}; S.back = null;
      if (TK.pages.companies) TK.pages.companies.close();   // 企業ページは、メニューを押したら一覧に戻す
      window.scrollTo(0, 0);
    }
    else if (a === 'mw') { S.back = S.view; S.view = 'workers'; S.stack = []; S.detail = { t: 'w', id: v }; window.scrollTo(0, 0); }   // マイページ等から就業者詳細へ（戻るで元のページへ）
    else if (a === 'mc') { S.view = 'companies'; S.detail = null; S.stack = []; S.back = null; TK.pages.companies.open(v); window.scrollTo(0, 0); }   // 企業名から企業の管理ページ（企業詳細）へ（「企業一覧へ戻る」で一覧へ）
    else if (a === 'w') openDetail({ t: 'w', id: v });
    else if (a === 'co') openDetail({ t: 'c', name: v });
    else if (a === 'back') {
      S.detail = S.stack.pop() || null;
      if (!S.detail && S.back) { S.view = S.back; S.back = null; }
    }
    else if (a === 'sort') S.sort = { k: v, d: S.sort && S.sort.k === v && S.sort.d > 0 ? -1 : 1 };
    else if (a === 'dsort') {
      if (!S.dateCol) { TK.toast('先に ① 日付の列を選んでください'); return; }
      S.sort = { k: S.dateCol, d: Number(v) }; showCol(S.dateCol);
    }
    else if (a === 'sortclear') S.sort = null;
    else if (a === 'more') S.limit += 200;
    else if (a === 'clear') { S.seg = {}; S.q = ''; S.stf = null; S.exp90 = false; S.cf = {}; S.fcol = null; }
    // 列フィルタ
    else if (a === 'cfopen') { S.fcol = S.fcol === v ? null : v; S.cfq = ''; }
    else if (a === 'cfclose') S.fcol = null;
    else if (a === 'cfclear') delete S.cf[S.fcol];
    else if (a === 'cfx') { delete S.cf[v]; if (S.fcol === v) S.fcol = null; }
    else if (a === 'cfall') delete S.cf[S.fcol];
    else if (a === 'cfnone') S.cf[S.fcol] = { sel: [] };
    // 表示項目
    else if (a === 'cols') S.showCols = !S.showCols;
    else if (a === 'filt') S.showFilter = !S.showFilter;
    else if (a === 'sortbar') S.showSort = !S.showSort;
    else if (a === 'colall') { S.hidden = []; savePrefs(); }
    else if (a === 'colnone') { S.hidden = S.order.slice(); savePrefs(); }
    else if (a === 'colreset') { const d = defaultPrefs(); S.order = d.order; S.hidden = d.hidden; savePrefs(); }
    // 列の追加：管理者は「全員に表示／自分だけ」を選べる。一般ユーザーは必ず「自分だけ」
    else if (a === 'ncopen') { S.addingCol = true; S.nc = { label: '', t: 'text', scope: 'me' }; }
    else if (a === 'ncclose') S.addingCol = false;
    else if (a === 'ncsave') {
      const f = S.nc, bad = TK.colLogic.validate(f.label, f.t, TK.COLS.map(function (c) { return c.label; }));
      if (bad) { TK.toast(bad); return; }
      const def = TK.colLogic.make({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), label: f.label, type: f.t, scope: f.scope, isAdmin: isAdmin(), owner: userEmail(), at: new Date().toISOString() });
      TK.api.columns.add(def);
      refreshCustomCols(); loadPrefs();
      S.addingCol = false; S.showCols = true;
      TK.toast('列「' + def.label + '」を追加しました（' + (def.scope === 'all' ? '全員に表示' : '自分だけに表示') + '）。一覧の右端にあります');
    }
    else if (a === 'colrm') {
      const c = TK.COLMAP[v];
      if (!c || !c.custom || !TK.colLogic.canRemove(c, userEmail(), isAdmin())) { TK.toast('この列は削除できません'); return; }
      if (!confirm('列「' + c.label + '」を削除します。' + (c.scope === 'all' ? '\n「全員に表示」の列のため、全員の画面から消えます。' : '') + '\n（入力済みの値も表示されなくなります）よろしいですか？')) return;
      TK.api.columns.remove(v);
      S.cf && delete S.cf[v]; if (S.sort && S.sort.k === v) S.sort = null; if (S.dateCol === v) S.dateCol = ''; if (S.fcol === v) S.fcol = null;
      refreshCustomCols(); loadPrefs(); savePrefs();
      TK.toast('削除しました');
    }
    else if (a === 'grpcol') {
      const ks = S.order.filter(function (k) { return TK.COLMAP[k].g === v; });
      const anyOn = ks.some(function (k) { return S.hidden.indexOf(k) < 0; });
      S.hidden = anyOn ? S.hidden.concat(ks.filter(function (k) { return S.hidden.indexOf(k) < 0; })) : S.hidden.filter(function (k) { return ks.indexOf(k) < 0; });
      savePrefs();
    }
    else if (a === 'coltop' || a === 'colup' || a === 'coldown') {
      const i = Number(v), o = S.order.slice(), j = a === 'coltop' ? 0 : a === 'colup' ? i - 1 : i + 1;
      if (j < 0 || j >= o.length) return;
      const x = o.splice(i, 1)[0]; o.splice(j, 0, x); S.order = o; savePrefs();
    }
    // 行の追加・削除・消去
    else if (a === 'addopen') { S.adding = true; }
    else if (a === 'addclose') { S.adding = false; }
    else if (a === 'addsave') {
      const f = S.nf || {};
      if (!(f.n || '').trim() || !(f.co || '').trim()) { TK.toast('就業者名と雇用主名は必須です'); return; }
      f.n = f.n.trim(); f.co = f.co.trim();
      const w = WP().newWorker(D, f);
      TK.prep([w], D.today);
      TK.api.addWorker(w);
      D.workers.unshift(w);
      S.adding = false; S.nf = {}; S.stack = []; S.detail = { t: 'w', id: w.id };
      window.scrollTo(0, 0);
      TK.toast('追加しました。続きの項目を入力できます（一覧の先頭にも入っています）');
    }
    else if (a === 'delrow') {
      const w = findW(v);
      if (!w || !w.manual) return;
      if (!confirm('手入力で追加したこの行を削除します。よろしいですか？\n（PFのデータは削除されません）')) return;
      TK.api.deleteWorker(v);
      D.workers = D.workers.filter(function (x) { return x.id !== v; });
      S.detail = S.stack.pop() || null;
      TK.toast('削除しました');
    }
    else if (a === 'refsave') {                       // 就業者詳細のリファラル登録（ユニークコード＝この就業者のID）
      const co = (document.getElementById('rf-co') || {}).value || '', by = ((document.getElementById('rf-by') || {}).value || '').trim();
      const rec = TK.api.referrals.byCode(v), f = { code: v, co: co, by: by };
      const bad = TK.referLogic.validate(f, TK.api.referrals.all(), D.workers, rec && rec.id);
      if (bad) { TK.toast(bad); return; }
      if (rec) TK.api.referrals.update(rec.id, { co: co, by: by }); else TK.api.referrals.add({ code: TK.referLogic.normCode(v), co: co, by: by });
      TK.toast('リファラルを保存しました');
    }
    else if (a === 'refdel') {
      const rec = TK.api.referrals.byCode(v);
      if (!rec || !confirm('このリファラルの登録を削除します。よろしいですか？')) return;
      TK.api.referrals.remove(rec.id); TK.toast('削除しました');
    }
    else if (a === 'reptoggle') WP().toggleRep();   // 定期面談報告書の折りたたみ
    else if (a === 'wmemoadd') {
      if (!S.detail || S.detail.t !== 'w') return;
      const bad = WP().addMemo(S.detail.id);
      if (bad) { TK.toast(bad); return; }
      TK.toast('メモを追加しました');
    }
    else if (a === 'wmemodel') {
      if (!S.detail || S.detail.t !== 'w' || !confirm('このメモを削除します。よろしいですか？')) return;
      TK.api.workerMemos.remove(S.detail.id, v);
      TK.toast('削除しました');
    }
    else if (a === 'delrep') {
      if (!confirm('この報告書のリンクの保存データを削除します（ドキュメント自体は消えません）。よろしいですか？')) return;
      TK.api.reports.remove(v);
      const w = S.detail && findW(S.detail.id);
      if (w) TK.api.reports.attach(w);
      TK.toast('削除しました');
    }
    else if (a === 'resetlocal') {
      if (!confirm('このブラウザに保存した「手入力した内容」と「追加した行」をすべて消します。PFのデータは消えません。よろしいですか？')) return;
      TK.api.resetLocal();
      TK.api.getWorkers().then(function (d) { D = d; S.detail = null; S.stack = []; render(); TK.toast('消去しました'); });
      return;
    }
    else return;
    render();
  });

  document.addEventListener('input', function (e) {
    const t = e.target, a = t.dataset.a;
    if (a === 'q') { S.q = t.value; S.limit = 200; rerenderKeep(t); }
    else if (a === 'cfq') { S.cfq = t.value; rerenderKeep(t); }
    else if (a === 'nf') S.nf[t.dataset.v] = t.value;   // 入力中は描き直さない（入力が途切れるため）
    else if (a === 'nc') S.nc[t.dataset.v] = t.value;
    else if (a === 'wmemo') WP().memoText(t.value);   // メモの入力中は描き直さない
  });

  document.addEventListener('change', function (e) {
    const t = e.target, a = t.dataset.a, v = t.dataset.v;
    if (!a || !D) return;
    if (a === 'nc') { S.nc[v] = t.value; return; }          // 列の追加フォームの選択（描き直さない）
    if (a === 'seg') { S.seg[v] = t.value; S.limit = 200; }
    else if (a === 'exp90') { S.exp90 = t.checked; S.limit = 200; }
    else if (a === 'st') { S.stf = Array.prototype.filter.call(document.querySelectorAll('[data-a="st"]'), function (x) { return x.checked; }).map(function (x) { return x.dataset.v; }); S.limit = 200; }
    else if (a === 'colchk') { S.hidden = t.checked ? S.hidden.filter(function (x) { return x !== v; }) : S.hidden.concat([v]); savePrefs(); }
    else if (a === 'datecol') S.dateCol = t.value;
    else if (a === 'cfv') {                                    // 列フィルタ：値のチェック
      const all = WP().fvals(D, S.fcol).map(function (x) { return x.v; });
      let sel = S.cf[S.fcol] && S.cf[S.fcol].sel ? S.cf[S.fcol].sel.slice() : all.slice();
      sel = t.checked ? (sel.indexOf(v) < 0 ? sel.concat([v]) : sel) : sel.filter(function (x) { return x !== v; });
      if (sel.length === all.length) delete S.cf[S.fcol]; else S.cf[S.fcol] = { sel: sel };
      S.limit = 200;
    }
    else if (a === 'cfr' || a === 'cfblank') {                 // 列フィルタ：範囲
      const k = S.fcol, f = S.cf[k] && !S.cf[k].sel ? S.cf[k] : { from: '', to: '', blank: false };
      if (a === 'cfblank') f.blank = t.checked;
      else f[v] = WP().cfKind(k) === 'date' ? t.value.replace(/-/g, '/') : t.value;
      if (!f.from && !f.to && !f.blank) delete S.cf[k]; else S.cf[k] = f;
      S.limit = 200;
    }
    else return;
    render();
  });

  /* ---- 起動：Googleログインしてから、データを読み込む ---- */
  function boot() {
    const u = TK.auth.user;
    refreshCustomCols(); loadPrefs();   // 追加した列を反映してから、自分の表示項目を読み込む
    // 管理者、または登録済みの担当者（外国人CSなど）は、最初にその人のマイページを開く
    if (TK.myLogic.isAdmin(u.email, TK.ADMINS) || TK.myLogic.staffOf(u.email, TK.STAFF)) S.view = 'mypage';
    document.getElementById('main').innerHTML = '<div class="loading">データを読み込んでいます…</div>';
    renderNav();
    TK.api.getWorkers().then(function (d) { D = d; render(); }).catch(function (err) {
      document.getElementById('main').innerHTML = '<div class="card" style="padding:20px"><b>読み込みに失敗しました</b><div style="margin-top:8px">' + h(err && err.message || err) + '</div></div>';
    });
  }
  renderNav();
  TK.api.users.apply();   // 固定の登録（config.local.js）＋ユーザ管理ページで登録した人 を、ログインの判定に反映してから起動する
  TK.auth.start(boot);
})();
