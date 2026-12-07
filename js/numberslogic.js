/*
  数値管理（総数・日本人CS別・外国人CS別・国籍別・分野別・転職・リファラル）の集計（画面に依存しない部分）。テスト：tests/numbers.test.js
  参考：ユーザー提示の「CS管理システム」のモック（月別・四半期・通年。退職率・転職率＝÷月末在籍数、当月は本日時点）。
  ※ 数字の定義は暫定（js/numberslogic.js の各コメントと、CLAUDE.md の「数値管理」を参照）。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  const N = (TK.numLogic = {});

  const p2 = function (n) { return ('0' + n).slice(-2); };
  const lastDay = function (y, m) { return new Date(Number(y), Number(m), 0).getDate(); };
  const monthEnd = function (y, m) { return y + '/' + p2(m) + '/' + p2(lastDay(y, m)); };
  const D8 = function (v) { return /^\d{4}\/\d{2}\/\d{2}$/.test(String(v || '')) ? String(v) : ''; };
  const trim = function (v) { return String(v == null ? '' : v).trim(); };

  /** 画面（メニュー）の一覧。field＝切り分けに使う列（日本人CSは担当CS、外国人CSは担当コーディネーター） */
  N.VIEWS = [
    { id: 'n-total', label: '総数', kind: 'total' },
    { id: 'n-jcs', label: '日本人CS別', kind: 'jcs', field: 'cs', what: '日本人CS' },
    { id: 'n-fcs', label: '外国人CS別', kind: 'fcs', field: 'coord', what: '外国人CS' },
    { id: 'n-nat', label: '国籍別', kind: 'nat', field: 'nat', what: '国籍', fixed: 'NAT_TABS' },
    { id: 'n-job', label: '分野別', kind: 'job', field: 'ind', what: '分野', fixed: 'FIELDS' },
    { id: 'n-tj', label: '転職', kind: 'tj' },
    { id: 'n-ref', label: 'リファラル', kind: 'ref' }
  ];
  N.viewOf = function (id) { return N.VIEWS.filter(function (v) { return v.id === id; })[0] || null; };
  N.UNASSIGNED = '未割当';
  N.OTHER = 'その他';
  /** 固定タブの一覧（国籍別・職種別）。無ければ null */
  N.fixedOf = function (view) {
    if (!view || !view.fixed || !TK[view.fixed]) return null;
    const base = TK[view.fixed].slice();
    return view.kind === 'job' ? base.concat(N.cleanExtras(TK.FIELDS_EXTRA)) : base;   // 分野は、あとから追加した分もタブになる
  };
  /* ---- 分野の追加（管理者。追加した分は TK.FIELDS_EXTRA。基本の19分野は消せない） ---- */
  N.cleanExtras = function (a) {
    const out = [];
    (Array.isArray(a) ? a : []).forEach(function (x) { const t = trim(x); if (t && t.length <= 30 && t !== N.OTHER && (TK.FIELDS || []).indexOf(t) < 0 && out.indexOf(t) < 0) out.push(t); });
    return out;
  };
  /** 分野を追加する。成功＝{ list:[…追加済みの一覧] }、失敗＝{ error } */
  N.addField = function (extras, name) {
    const t = trim(name);
    if (!t) return { error: '分野の名前を入力してください' };
    if (t.length > 30) return { error: '分野の名前は30文字までです' };
    if (t === N.OTHER) return { error: '「その他」は、どのタブにも当てはまらない人が自動で入ります（追加できません）' };
    const cur = N.cleanExtras(extras);
    if ((TK.FIELDS || []).indexOf(t) >= 0 || cur.indexOf(t) >= 0) return { error: 'この分野はすでにあります' };
    return { list: cur.concat([t]) };
  };
  /** 追加した分野を外す（基本の19分野は外せない） */
  N.removeField = function (extras, name) { return N.cleanExtras(extras).filter(function (x) { return x !== trim(name); }); };

  /** 切り替えの候補（人数の多い順。同数は五十音順）。外国人CS別は「未割当」（担当列が空の人）も出す */
  N.tabs = function (workers, view) {
    if (!view || !view.field) return [];
    const fx = N.fixedOf(view);
    if (fx) return fx.concat([N.OTHER]);   // 固定のタブ＋その他（どのタブにも当てはまらない人は全部その他）
    const cnt = {}; let blank = 0;
    workers.forEach(function (w) { const v = trim(w[view.field]); if (v) cnt[v] = (cnt[v] || 0) + 1; else blank++; });
    const out = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a] || a.localeCompare(b, 'ja'); });
    if (view.kind === 'fcs' && (blank || !out.length)) out.push(N.UNASSIGNED);
    return out;
  };
  /** その画面・候補で集計する就業者（総数・転職・リファラルは全員） */
  N.scope = function (workers, view, value) {
    if (!view || !view.field) return workers.slice();
    const fx = N.fixedOf(view);
    if (fx) return workers.filter(function (w) { const v = trim(w[view.field]); return value === N.OTHER ? fx.indexOf(v) < 0 : v === value; });
    return workers.filter(function (w) { const v = trim(w[view.field]); return value === N.UNASSIGNED ? !v : v === value; });
  };
  N.scopeKey = function (view, value) { return view.field ? view.kind + ':' + value : view.kind; };

  /* ---------------- 月ごとの集計 ---------------- */
  /**
    ws＝集計する就業者、today＝基準日（YYYY/MM/DD）、year＝年、refRes＝リファラルの登録（referLogic.resolveAll の結果）。
    月ごとの値（今月より後の月は、実績が null）：
      work＝月末の就業者数（勤務開始日が月末以前で、月末に退職していない。当月は本日時点）
      proc＝その月に退職処理した人数（退職日がその月で本日以前。※ 本来は「退職日を入力した日」だが、入力日は記録していないので退職日で代用）
      go2＝proc のうち2号変更（列「2号変更」＝2号変更。退職から除外）／retAct＝proc − go2（退職数の実績）
      retPlan＝退職予定日（退職日）がその月の人数（本日より前のものも含む。今月より後の月も出す）
      tj＝転職支援ステータスを「弊社対応」にした月（ステータス入力日。無ければ退職日の月）の人数／ref＝リファラルの紹介月がその月の件数
      done＝その月に定期面談（就業者面談日）を実施した人数
  */
  N.calc = function (ws, today, year, refRes) {
    const t = String(today), ty = Number(t.slice(0, 4)), tm = Number(t.slice(5, 7)), y = Number(year);
    const ids = {}; ws.forEach(function (w) { ids[w.id] = 1; });
    const refArr = TK.referLogic ? TK.referLogic.countByMonth(refRes || [], ids, y) : Array(12).fill(0);
    const months = [];
    for (let m = 1; m <= 12; m++) {
      const future = y > ty || (y === ty && m > tm), cur = y === ty && m === tm;
      const asOf = cur ? t : monthEnd(y, m), pre = y + '/' + p2(m) + '/';
      const alive = function (w) { const rd = D8(w.retD); return rd ? rd > asOf : !(w.st === '退職済' && asOf >= t); };
      const procL = ws.filter(function (w) { const rd = D8(w.retD); return rd && rd.slice(0, 8) === pre && rd <= t; });
      const go2 = procL.filter(function (w) { return trim(w.go2) === '2号変更'; }).length;
      const row = {
        m: m, future: future, cur: cur,
        work: ws.filter(function (w) { const sd = D8(w.startD); return sd && sd <= asOf && alive(w); }).length,
        proc: procL.length, go2: go2, retAct: procL.length - go2,
        retPlan: ws.filter(function (w) { const rd = D8(w.retD); return rd && rd.slice(0, 8) === pre; }).length,
        tj: ws.filter(function (w) { const d = D8(w.tjD) || D8(w.retD); return w.st === '退職済' && trim(w.tjSt) === '弊社対応' && d && d.slice(0, 8) === pre; }).length,
        ref: refArr[m - 1],
        done: ws.filter(function (w) { return String(w['m' + p2(m)] || '').slice(0, 8) === pre; }).length
      };
      if (future) ['work', 'proc', 'go2', 'retAct', 'tj', 'ref', 'done'].forEach(function (k) { row[k] = null; });
      months.push(row);
    }
    return months;
  };

  /* ---------------- 予算（手入力。範囲・年ごと） ---------------- */
  N.BUDGET_KEYS = ['work', 'retire', 'tj', 'ref'];
  N.BUDGET_LABELS = { work: '就業者数（月末在籍）', retire: '退職数（上限）', tj: '転職数', ref: 'リファラル成功' };
  /** 0以上の整数か ''。不正（負・小数・文字・大きすぎ）は null */
  N.cleanNum = function (v) {
    const s = String(v == null ? '' : v).normalize('NFKC').trim();
    if (s === '') return '';
    return /^\d{1,6}$/.test(s) ? Number(s) : null;
  };
  N.cleanBudgets = function (all) {
    const out = {};
    if (!all || typeof all !== 'object' || Array.isArray(all)) return out;
    Object.keys(all).forEach(function (k) {
      const rec = all[k]; if (!rec || typeof rec !== 'object') return;
      const o = {};
      N.BUDGET_KEYS.forEach(function (key) {
        const a = Array.isArray(rec[key]) ? rec[key] : [];
        o[key] = Array.from({ length: 12 }, function (_, i) { const c = N.cleanNum(a[i]); return c === null ? '' : c; });
      });
      out[k] = o;
    });
    return out;
  };
  N.getBudget = function (all, scopeKey, year) {
    const rec = N.cleanBudgets(all)[scopeKey + '|' + year], o = {};
    N.BUDGET_KEYS.forEach(function (k) { o[k] = rec ? rec[k] : Array(12).fill(''); });
    return o;
  };
  /** 1つの範囲・年の予算をまとめて保存する。vals＝{ work:[12], retire:[12], … }（文字でもよい）。不正な値があれば { error } を返し、保存データは変えない */
  N.setBudget = function (all, scopeKey, year, vals) {
    const rec = {};
    for (let i = 0; i < N.BUDGET_KEYS.length; i++) {
      const key = N.BUDGET_KEYS[i], a = (vals && vals[key]) || [];
      rec[key] = [];
      for (let m = 0; m < 12; m++) {
        const c = N.cleanNum(a[m]);
        if (c === null) return { error: N.BUDGET_LABELS[key] + 'の' + (m + 1) + '月は、0以上の整数で入力してください' };
        rec[key].push(c);
      }
    }
    const out = N.cleanBudgets(all); out[scopeKey + '|' + year] = rec;
    return { all: out };
  };

  /* ---------------- 表（月別・四半期・通年） ---------------- */
  const sumN = function (a) { let s = 0, any = false; a.forEach(function (v) { if (v != null) { s += v; any = true; } }); return any ? s : null; };
  const lastN = function (a) { for (let i = a.length - 1; i >= 0; i--) if (a[i] != null) return a[i]; return null; };
  /** 12個の値 → 表示の並び（1〜3月・Q1・4〜6月・Q2・…・Q4・通年）の17個。type：'sum'＝Qと通年は合計／'last'＝Qは四半期末、通年は最後の値 */
  N.layout = function (vals, type) {
    const f = type === 'sum' ? sumN : lastN, out = [];
    for (let q = 0; q < 4; q++) { const part = vals.slice(q * 3, q * 3 + 3); part.forEach(function (v) { out.push(v); }); out.push(f(part)); }
    out.push(f(vals));
    return out;
  };
  const ratio = function (a, b) { return a.map(function (v, i) { return v != null && b[i] ? v / b[i] : (v != null && b[i] === 0 ? 0 : null); }); };
  const cumul = function (vals) { let s = 0; return vals.map(function (v) { if (v == null) return null; s += v; return s; }); };
  const col = function (months, k) { return months.map(function (r) { return r[k]; }); };
  const bud = function (b, k) { return b[k].map(function (v) { return v === '' ? null : v; }); };

  /** 行の定義。key は N.rows の結果の key */
  N.ROWSETS = {
    all: ['workB', 'work', 'retB', 'proc', 'go2', 'retAct', 'retRate', 'retCum', 'retPlan', 'tjB', 'tj', 'tjRate', 'tjCum', 'refB', 'ref', 'refCum'],
    fcs: ['workB', 'work', 'retB', 'proc', 'go2', 'retAct', 'retRate', 'retCum', 'retPlan', 'tjB', 'tj', 'tjRate', 'tjCum', 'refB', 'ref', 'refCum', 'mtgDone', 'mtgTarget', 'mtgRate'],
    tj: ['workB', 'work', 'tjB', 'tj', 'tjRate', 'tjCum'],
    ref: ['workB', 'work', 'refB', 'ref', 'refCum']
  };
  /** 画面の種類 → 行のセット */
  N.rowsetOf = function (kind) { return kind === 'fcs' ? 'fcs' : kind === 'tj' ? 'tj' : kind === 'ref' ? 'ref' : 'all'; };

  /**
    表の行（ラベル・セル17個・見た目の種類）を作る。months＝N.calc の結果、budget＝N.getBudget の結果、set＝N.rowsetOf の値。
    cells の値は数（または null＝「—」）。pct の行は 0〜1 の割合
  */
  N.rows = function (months, budget, set) {
    const work = N.layout(col(months, 'work'), 'last');
    const retAct = N.layout(col(months, 'retAct'), 'sum'), tj = N.layout(col(months, 'tj'), 'sum');
    const retB = N.layout(bud(budget, 'retire'), 'sum');
    const mk = {};
    const add = function (key, label, cells, o) { mk[key] = Object.assign({ key: key, label: label, cells: cells, type: 'num', style: 'main' }, o || {}); };
    add('workB', '就業者数（月末在籍） 予算', N.layout(bud(budget, 'work'), 'last'), { style: 'budget' });
    add('work', '就業者数（月末在籍） 実績', work, { style: 'actual' });
    add('retB', '退職数 予算（上限）', retB, { style: 'budget' });
    add('proc', '退職（システム上の処理数）', N.layout(col(months, 'proc'), 'sum'));
    add('go2', 'うち2号変更（退職から除外）', N.layout(col(months, 'go2'), 'sum'), { indent: true });
    add('retAct', '退職数 実績（2号変更を除く）', retAct, { style: 'actual', limit: retB });
    add('retRate', '退職率', ratio(retAct, work), { type: 'pct' });
    add('retCum', '退職 累計', N.layout(cumul(col(months, 'retAct')), 'last'));
    add('retPlan', '退職予定数（退職予定日ベース）', N.layout(col(months, 'retPlan'), 'sum'));
    add('tjB', '転職数 予算', N.layout(bud(budget, 'tj'), 'sum'), { style: 'budget' });
    add('tj', '転職数 実績', tj, { style: 'actual' });
    add('tjRate', '転職率', ratio(tj, work), { type: 'pct' });
    add('tjCum', '転職 累計', N.layout(cumul(col(months, 'tj')), 'last'));
    add('refB', 'リファラル成功 予算', N.layout(bud(budget, 'ref'), 'sum'), { style: 'budget' });
    add('ref', 'リファラル成功 実績', N.layout(col(months, 'ref'), 'sum'), { style: 'actual' });
    add('refCum', 'リファラル 累計', N.layout(cumul(col(months, 'ref')), 'last'));
    // 定期面談（外国人CS別）：実施率は、四半期の中での累計 ÷ 月末の対象者数。Qは四半期の合計 ÷ 四半期末の対象者数。通年は出さない
    const done = col(months, 'done'), cumQ = [];
    for (let q = 0; q < 4; q++) { let s = 0; for (let k = 0; k < 3; k++) { const v = done[q * 3 + k]; if (v == null) cumQ.push(null); else { s += v; cumQ.push(s); } } }
    const doneL = N.layout(done, 'sum');
    const rateCells = []; let mi = 0;
    for (let q = 0; q < 4; q++) {
      for (let k = 0; k < 3; k++, mi++) rateCells.push(cumQ[mi] != null && work[q * 4 + k] ? cumQ[mi] / work[q * 4 + k] : null);
      rateCells.push(doneL[q * 4 + 3] != null && work[q * 4 + 3] ? doneL[q * 4 + 3] / work[q * 4 + 3] : null);
    }
    rateCells.push(null);
    add('mtgDone', '定期面談 実施数（就業者面談）', doneL);
    add('mtgTarget', '定期面談 対象者数（月末在籍）', work.slice());
    add('mtgRate', '定期面談 実施率（四半期内の累計）', rateCells, { type: 'pct' });
    return (N.ROWSETS[set] || N.ROWSETS.all).map(function (k) { return mk[k]; });
  };

  /* ---------------- 上のカード・一覧 ---------------- */
  /** 本日の在籍数（勤務開始日が本日以前で、退職していない人） */
  N.todayWork = function (ws, today) {
    const t = String(today);
    return ws.filter(function (w) { const sd = D8(w.startD), rd = D8(w.retD); return sd && sd <= t && (rd ? rd > t : w.st !== '退職済'); }).length;
  };
  const qOf = function (today) { return Math.ceil(Number(String(today).slice(5, 7)) / 3); };
  /** 今の四半期の月のキー（m01〜m12） */
  const qKeys = function (today) { const q = qOf(today), a = []; for (let m = q * 3 - 2; m <= q * 3; m++) a.push('m' + p2(m)); return a; };
  const lastMtg = function (w) {
    let best = '';
    ['m01', 'm02', 'm03', 'm04', 'm05', 'm06', 'm07', 'm08', 'm09', 'm10', 'm11', 'm12', 'q1w', 'q2w', 'q3w', 'q4w'].forEach(function (k) { const d = D8(w[k]); if (d && d > best) best = d; });
    return best;
  };
  N.lastMtg = lastMtg;
  /**
    今の四半期の定期面談が未実施の人（本日の在籍者のうち、今年の今の四半期の月別の面談日が1つも無い人）。last＝最終面談日
  */
  N.mtgMissing = function (ws, today) {
    const keys = qKeys(today), y = String(today).slice(0, 4);
    return ws.filter(function (w) {
      const sd = D8(w.startD), rd = D8(w.retD);
      if (!(sd && sd <= String(today) && (rd ? rd > String(today) : w.st !== '退職済'))) return false;
      return !keys.some(function (k) { return String(w[k] || '').slice(0, 4) === y && D8(w[k]); });
    }).map(function (w) { return { w: w, last: lastMtg(w) }; });
  };

  /**
    上のカード。budget は今年のもの。fcs のときは定期面談のカードにする
    返す形：{ work, ret, retLimit, retRate, retPlan, tj, ref, qNo, mtgDone, mtgTarget, mtgRate, mtgMiss }（今月 m と今の四半期 qNo）
  */
  N.kpi = function (ws, today, budget, refRes) {
    const t = String(today), ty = Number(t.slice(0, 4)), tm = Number(t.slice(5, 7));
    const mo = N.calc(ws, today, ty, refRes)[tm - 1], work = N.todayWork(ws, today);
    const lim = budget && budget.retire ? budget.retire[tm - 1] : '';
    const keys = qKeys(today), y = String(ty);
    const alive = ws.filter(function (w) { const sd = D8(w.startD), rd = D8(w.retD); return sd && sd <= t && (rd ? rd > t : w.st !== '退職済'); });
    const done = alive.filter(function (w) { return keys.some(function (k) { return String(w[k] || '').slice(0, 4) === y && D8(w[k]); }); }).length;
    return {
      m: tm, qNo: qOf(today), work: work, ret: mo.retAct, retLimit: lim === '' ? null : lim, retRate: work ? mo.retAct / work : null,
      retPlan: mo.retPlan, tj: mo.tj, ref: mo.ref, mtgDone: done, mtgTarget: alive.length, mtgRate: alive.length ? done / alive.length : null, mtgMiss: alive.length - done
    };
  };

  /** リファラル成功一覧（登録のうち、紹介月がその年で、就業者が ws に入っている人） */
  N.refList = function (refRes, ws, year) {
    const ids = {}; ws.forEach(function (w) { ids[w.id] = 1; });
    return (refRes || []).filter(function (r) { return r.w && ids[r.w.id] && r.ym && r.ym.slice(0, 4) === String(year); }).map(function (r) {
      const w = r.w;
      return { w: w, name: w.n, co: w.co, by: r.rec.by, date: D8(w.offD), st: w.st, code: w.id, nat: trim(w.nat), ind: trim(w.ind), jcs: trim(w.cs), fcs: trim(w.coord), ym: r.ym };
    }).sort(function (a, b) { return String(b.ym).localeCompare(String(a.ym)) || String(a.name).localeCompare(String(b.name), 'ja'); });
  };
  /** 転職成功者一覧（弊社経由のみ＝ステータスが「弊社対応」の退職者。ステータスを入れた日（無ければ退職日）がその年の人） */
  N.tjList = function (ws, year) {
    return ws.filter(function (w) { const d = D8(w.tjD) || D8(w.retD); return w.st === '退職済' && trim(w.tjSt) === '弊社対応' && d && d.slice(0, 4) === String(year); }).map(function (w) {
      return { w: w, name: w.n, co: w.co, to: trim(w.tjCo), date: D8(w.tjD) || D8(w.retD), code: w.id, nat: trim(w.nat), ind: trim(w.ind), jcs: trim(w.cs), fcs: trim(w.coord), st: w.st };
    }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)) || String(a.name).localeCompare(String(b.name), 'ja'); });
  };
  /** 一覧の絞り込み。f：{ nat, ind, jcs, fcs, q }（空は絞らない。fcs の「未割当」は担当が空の人）。q は名前・企業・コード・紹介者・転職先の一部 */
  N.filterList = function (items, f) {
    f = f || {};
    const q = String(f.q || '').normalize('NFKC').replace(/[\s　]/g, '').toLowerCase();
    return items.filter(function (it) {
      if (f.nat && it.nat !== f.nat) return false;
      if (f.ind && it.ind !== f.ind) return false;
      if (f.jcs && it.jcs !== f.jcs) return false;
      if (f.fcs && (f.fcs === N.UNASSIGNED ? it.fcs !== '' : it.fcs !== f.fcs)) return false;
      if (q) { const hay = [it.name, it.co, it.code, it.by, it.to].join(' ').normalize('NFKC').replace(/[\s　]/g, '').toLowerCase(); if (hay.indexOf(q) < 0) return false; }
      return true;
    });
  };
  N.options = function (items, key) {
    const s = {}; items.forEach(function (it) { if (it[key]) s[it[key]] = 1; });
    return Object.keys(s).sort(function (a, b) { return a.localeCompare(b, 'ja'); });
  };

  /** 表示用：割合 0.0070 → '0.70%'、数 → '12'、null → '—' */
  N.fmt = function (v, type) {
    if (v == null) return '—';
    return type === 'pct' ? (v * 100).toFixed(2) + '%' : String(v);
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = N;
})();
