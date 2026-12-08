/* ページ：就業者管理表（全就業者の一覧・詳細・企業詳細・行の追加）。すべての業務の根幹になるページ。 */
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  const h = TK.h;
  TK.pages = TK.pages || {};
  const P = (TK.pages.workers = {});

  // 上の絞り込み欄に出す項目（キー, 表示名）
  const SEGS = [['nat', '国籍'], ['ind', '業種'], ['cs', '担当CS'], ['sales', '営業'], ['coord', 'コーディネーター'], ['vNew', '申請するビザ種別'], ['vSt', 'ビザ申請状況']];
  const OWN_TAG = { pf: '<span class="ot" title="PFから取得（入力不可）">PF</span>', calc: '<span class="ot" title="自動計算（入力不可）">自動</span>', manual: '' };

  /* ---------- 表示用の部品 ---------- */
  function badge(st) {
    const c = st === '在籍中' ? 'act' : st === '就業前' ? 'pre' : 'gone';
    return '<span class="badge b-' + c + '">' + h(st) + '</span>';
  }
  function visaLeft(v) {
    if (typeof v !== 'number') return '<span class="dim">—</span>';
    if (v < 0) return '<span class="badge b-red">期限切れ（' + h(-v) + '日超過）</span>';
    if (v <= 30) return '<span class="badge b-red">残' + h(v) + '日</span>';
    if (v <= 90) return '<span class="badge b-hold">残' + h(v) + '日</span>';
    return h('残' + v + '日');
  }
  /** セルの中身（編集後の表示更新にも使う） */
  P.fmtVal = function (w, k) {
    const c = TK.COLMAP[k], v = w[k];
    if (k === 'st') return badge(v);
    if (k === 'vLeft') return visaLeft(v);
    if (v === '' || v == null) return '<span class="dim">—</span>';
    if (c.t === 'money') return h(Number(v).toLocaleString('ja-JP')) + '円';
    if (c.t === 'days') return h(v) + '日';
    if (c.long) return '<span class="clamp" title="' + h(v) + '">' + h(v) + '</span>';   // 長い文章：表は省略表示（全文はマウスを乗せる／詳細で見る）
    if (c.t === 'url') return /^https?:\/\//.test(v) ? '<a href="' + h(v) + '" target="_blank" rel="noopener noreferrer">開く</a>' : h(v);
    return h(v);
  };
  /** 行の色の丸ボタン（押すと色を選べる）。色がなければ白い丸 */
  function rcDot(S, w) {
    const k = S && S.rc && TK.rowColor.cls(S.rc, w.id) ? S.rc[w.id] : '';
    return '<button class="rcdot" data-a="rcopen" data-v="' + h(w.id) + '" title="この行に色を付ける（自分だけに表示）" aria-label="行の色"' + (k ? ' style="background:' + TK.rowColor.bg(k) + ';border-color:#8E8D86"' : '') + '></button>';
  }
  /** 行の class（退職済の灰色＋自分が付けた色） */
  P.rowCls = function (S, w) { return (w.st === '退職済' ? 'grey ' : '') + TK.rowColor.cls(S && S.rc, w.id); };
  function cell(w, k, S) {
    if (k === 'n') return rcDot(S, w) + '<button class="lk" data-a="w" data-v="' + h(w.id) + '">' + h(w.n) + '</button>' + (w.manual ? '<span class="mtag">手入力</span>' : '');
    if (k === 'co') return w.co ? '<button class="lk" data-a="co" data-v="' + h(w.co) + '">' + h(w.co) + '</button>' : '<span class="dim">—</span>';
    return P.fmtVal(w, k);
  }

  /** 一覧に出す列（左に固定する2列 ＋ 表示中の列） */
  P.listCols = function (S) { return TK.FIXED.concat(S.order.filter(function (k) { return S.hidden.indexOf(k) < 0; })); };
  /** 1行ぶんのセル。1行だけ描き直すときにも使う */
  P.rowInner = function (S, w) {
    return P.listCols(S).map(function (k, i) {
      let cls = i < 2 ? 'p' + i : '', attr = '';
      if (k !== 'n' && k !== 'co') {
        attr = ' data-ed="' + k + '" data-id="' + h(w.id) + '"';
        cls += TK.canEdit(w, k) ? ' can' : ' ro';
        if (w._ed && w._ed[k]) cls += ' edited';
      }
      return '<td class="' + cls + '"' + attr + '>' + cell(w, k, S) + '</td>';
    }).join('');
  };

  /* ---------- 絞り込み・並べ替え ---------- */
  function cfKind(k) {
    const t = TK.COLMAP[k].t;
    return t === 'date' ? 'date' : (t === 'days' || t === 'money' || t === 'visaleft') ? 'num' : 'set';
  }
  P.cfKind = cfKind;
  function blank(x) { return x === '' || x == null; }

  /** 列フィルタの選択肢（値と件数） */
  P.fvals = function (D, k) {
    const m = {};
    D.workers.forEach(function (w) { const v = blank(w[k]) ? '' : String(w[k]); m[v] = (m[v] || 0) + 1; });
    return Object.keys(m).sort(function (a, b) { return a === '' ? 1 : b === '' ? -1 : a.localeCompare(b, 'ja', { numeric: true }); })
      .map(function (v) { return { v: v, n: m[v] }; });
  };
  P.cfLabel = function (k) {
    const f = TK.COLMAP[k].label;
    return f;
  };
  P.cfSummary = function (S, k) {
    const f = S.cf[k];
    if (f.sel) return f.sel.length ? f.sel.map(function (v) { return v === '' ? '（空欄）' : v; }).join('、') : '（なし）';
    return (f.from || '') + ' 〜 ' + (f.to || '') + (f.blank ? '（空欄を含む）' : '');
  };

  /** 条件に合う就業者を並べて返す */
  P.query = function (D, S) {
    const q = S.q.trim().toLowerCase();
    const stf = S.stf || TK.DEFAULT_STATUSES;
    let items = D.workers.filter(function (w) { return stf.indexOf(w.st) >= 0; });
    if (q) items = items.filter(function (w) { return [w.n, w.co, w.id, w.vNo].join(' ').toLowerCase().indexOf(q) >= 0; });
    SEGS.forEach(function (s) { const v = S.seg[s[0]]; if (v) items = items.filter(function (w) { return w[s[0]] === v; }); });
    if (S.exp90) items = items.filter(function (w) { return typeof w.vLeft === 'number' && w.vLeft <= 90; });
    Object.keys(S.cf).forEach(function (k) {
      const f = S.cf[k], kind = cfKind(k);
      items = items.filter(function (w) {
        const x = w[k];
        if (f.sel) return f.sel.indexOf(blank(x) ? '' : String(x)) >= 0;
        if (blank(x)) return !!f.blank;
        if (kind === 'date') return (!f.from || x >= f.from) && (!f.to || x <= f.to);
        const n = Number(x);
        return (f.from === '' || f.from == null || n >= Number(f.from)) && (f.to === '' || f.to == null || n <= Number(f.to));
      });
    });
    if (S.sort) {
      const k = S.sort.k, d = S.sort.d;
      items = items.slice().sort(function (a, b) {
        const x = a[k], y = b[k], ex = blank(x), ey = blank(y);
        if (ex && !ey) return 1;           // 空欄は昇順でも降順でも最後
        if (!ex && ey) return -1;
        if (ex && ey) return 0;
        if (typeof x === 'number' && typeof y === 'number') return (x - y) * d;
        return String(x).localeCompare(String(y), 'ja', { numeric: true }) * d;
      });
    }
    return items;
  };

  /* ---------- 一覧ページ ---------- */
  P.kpis = function (D) {
    const W = D.workers;
    const n = function (f) { return W.filter(f).length; };
    const K = function (l, v, s, warn) { return '<div class="card kpi"><div class="l">' + l + '</div><div class="v' + (warn ? ' warn' : '') + '">' + v + '</div><div class="s">' + s + '</div></div>'; };
    return '<div class="kpis" id="kpis">' +
      K('在籍中', n(function (w) { return w.st === '在籍中'; }), '勤務開始日を過ぎ、退職していない人') +
      K('就業前', n(function (w) { return w.st === '就業前'; }), '勤務開始日がこれから、または未入力') +
      K('ビザ期限 90日以内', n(function (w) { return typeof w.vLeft === 'number' && w.vLeft >= 0 && w.vLeft <= 90; }), '更新の準備が必要', true) +
      K('ビザ期限切れ', n(function (w) { return typeof w.vLeft === 'number' && w.vLeft < 0; }), '至急確認', true) +
      K('ビザ申請中', n(function (w) { return w.st !== '退職済' && (w.vSt === '申請中' || w.vSt === '追加資料対応'); }), '申請中・追加資料対応') +
      '</div>';
  };

  P.page = function (D, S) {
    const items = P.query(D, S);
    const stf = S.stf || TK.DEFAULT_STATUSES;
    const vis = S.order.filter(function (k) { return S.hidden.indexOf(k) < 0; });
    const cols = P.listCols(S);
    const lim = S.limit, shown = items.slice(0, lim);

    let out = '<div class="top"><div><div class="crumb">就業者管理</div><h1>就業者管理表</h1></div>' +
      '<button class="btn" data-a="addopen">＋ 就業者を追加</button></div>';
    out += P.kpis(D);
    if (S.adding) out += addForm(D, S);

    // 絞り込み・並べ替え・表示項目は、ボタンを押したときだけ開く。閉じていても効いている条件が分かるよう、ボタンに印を付ける
    const defSt = TK.DEFAULT_STATUSES.slice().sort().join(), stChanged = S.stf && S.stf.slice().sort().join() !== defSt;
    const nFilt = Object.keys(S.seg).filter(function (k) { return S.seg[k]; }).length + (S.exp90 ? 1 : 0) + (stChanged ? 1 : 0);
    const sortLabel = S.sort && TK.COLMAP[S.sort.k] ? TK.COLMAP[S.sort.k].label + (S.sort.d > 0 ? ' ▲' : ' ▼') : '';
    out += '<section class="card"><div class="hd"><div><h2>全就業者（' + items.length + '件' + (items.length > lim ? '・先頭' + lim + '件を表示' : '') + '）</h2>' +
      '<div class="crumb" style="margin-top:2px">在籍状況：' + stf.map(h).join('・') + (sortLabel ? '　並べ替え：' + h(sortLabel) : '') + '</div></div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
      '<button class="btn ol' + (S.showFilter ? ' on' : '') + '" data-a="filt">絞り込み' + (nFilt ? '（' + nFilt + '）' : '') + '</button>' +
      '<button class="btn ol' + (S.showSort ? ' on' : '') + '" data-a="sortbar">日付で並べ替え' + (sortLabel ? '（中）' : '') + '</button>' +
      '<button class="btn ol' + (S.showCols ? ' on' : '') + '" data-a="cols">表示項目（' + vis.length + '/' + S.order.length + '）</button>' +
      '<label class="fld" style="flex-direction:row;align-items:center;gap:8px">検索<input data-a="q" value="' + h(S.q) + '" placeholder="氏名・雇用主名・ID・申請番号" style="width:240px"></label></div></div>';

    if (S.showCols) out += colPanel(S);

    // 絞り込み（「絞り込み」ボタンで開く）
    if (S.showFilter) out += '<div class="bar">' + SEGS.map(function (s) {
      const opts = TK.uniq(D.workers.map(function (w) { return w[s[0]]; }));
      return '<label class="fld">' + s[1] + '<select data-a="seg" data-v="' + s[0] + '"><option value="">すべて</option>' +
        opts.map(function (x) { return '<option' + (S.seg[s[0]] === x ? ' selected' : '') + '>' + h(x) + '</option>'; }).join('') + '</select></label>';
    }).join('') +
      '<label class="chk" style="margin-bottom:6px"><input type="checkbox" data-a="exp90"' + (S.exp90 ? ' checked' : '') + '>ビザ期限90日以内のみ</label>' +
      '<button class="lk" data-a="clear" style="margin-bottom:8px;font-size:12px">絞り込みを解除</button>' +
      '<fieldset class="stchk"><legend class="crumb" style="padding:0;margin-bottom:4px">在籍状況</legend>' +
      TK.STATUSES.map(function (s) { return '<label><input type="checkbox" data-a="st" data-v="' + h(s) + '"' + (stf.indexOf(s) >= 0 ? ' checked' : '') + '>' + h(s) + '</label>'; }).join('') +
      '</fieldset></div>';

    // 日付で並べ替え：①日付の列を選ぶ → ②古い順／新しい順
    const sortedByDate = S.sort && S.sort.k === S.dateCol;
    if (S.showSort) out += '<div class="bar"' + (S.showFilter ? ' style="border-top:0"' : '') + '>' +
      '<label class="fld">① 日付の列を選ぶ<select data-a="datecol" style="min-width:260px"><option value="">日付の列を選んでください</option>' +
      TK.DATECOLS.map(function (c) { return '<option value="' + c.k + '"' + (S.dateCol === c.k ? ' selected' : '') + '>' + h(c.label) + '</option>'; }).join('') + '</select></label>' +
      '<div class="fld">② 並べ替え<div style="display:flex;gap:6px">' +
      '<button class="btn ol' + (sortedByDate && S.sort.d > 0 ? ' on' : '') + '" data-a="dsort" data-v="1">古い順 ▲</button>' +
      '<button class="btn ol' + (sortedByDate && S.sort.d < 0 ? ' on' : '') + '" data-a="dsort" data-v="-1">新しい順 ▼</button>' +
      '<button class="lk" data-a="sortclear" style="font-size:12px">並べ替えを解除</button></div></div></div>';

    if (S.fcol) out += filterPanel(D, S);
    const act = Object.keys(S.cf);
    if (act.length) {
      out += '<div class="bar" style="border-top:0;gap:6px;align-items:center"><span class="crumb">列の絞り込み：</span>' +
        act.map(function (k) { return '<span class="chip on" style="display:inline-flex;align-items:center;gap:6px">' + h(TK.COLMAP[k].label) + '：' + h(P.cfSummary(S, k)) + ' <button class="x" data-a="cfx" data-v="' + k + '" aria-label="解除">✕</button></span>'; }).join('') + '</div>';
    }

    const head = cols.map(function (k, i) {
      const on = S.sort && S.sort.k === k, c = TK.COLMAP[k];
      return '<th class="' + (i < 2 ? 'p' + i : '') + '"><button data-a="sort" data-v="' + k + '">' + h(c.label) + (on ? (S.sort.d > 0 ? ' ▲' : ' ▼') : '') + '</button>' +
        '<button class="fbtn' + (S.cf[k] ? ' on' : '') + '" data-a="cfopen" data-v="' + k + '" aria-label="' + h(c.label) + 'の絞り込み">▾</button>' + OWN_TAG[c.own] + '</th>';
    }).join('');
    const body = shown.map(function (w) { return '<tr data-row="' + h(w.id) + '" class="' + P.rowCls(S, w) + '">' + P.rowInner(S, w) + '</tr>'; }).join('');
    out += '<div class="scroll tb" style="max-height:640px"><table class="lt"><thead><tr>' + head + '</tr></thead><tbody>' +
      (shown.length ? body : '<tr><td colspan="' + cols.length + '" class="dim" style="padding:28px;text-align:center">条件に合う就業者がいません</td></tr>') +
      '</tbody></table></div>';
    if (items.length > lim) out += '<div style="padding:12px 16px"><button class="btn ol" data-a="more">さらに200件表示（残り' + (items.length - lim) + '件）</button></div>';
    out += '<div class="crumb" style="padding:10px 16px;border-top:1px solid #E6E5E0;line-height:1.8">列名の「▾」で、その列だけの絞り込みができます。<b>PF</b>・<b>自動</b>の印がある列は入力できません。印のない列は、セルをダブルクリックで入力できます。<br>' +
      '「ビザ期限まで」＝ ビザ期限 − 本日（基準日 ' + h(D.today) + '）。退職済・期限未入力は表示しません。<br>' +
      '入力した内容は、いまはこのブラウザにだけ保存されます（他の人の画面には出ません）。黄色いセルは、手入力で変更した項目です。 ' +
      '<button class="lk" data-a="resetlocal" style="font-size:12px">手入力・追加した行をすべて消す</button></div></section>';
    return out;
  };

  /* ---------- 列フィルタのパネル ---------- */
  function filterPanel(D, S) {
    const k = S.fcol, c = TK.COLMAP[k], kind = cfKind(k), f = S.cf[k];
    let body = '';
    if (kind === 'set') {
      const all = P.fvals(D, k), q = (S.cfq || '').toLowerCase();
      const list = all.filter(function (x) { return !q || x.v.toLowerCase().indexOf(q) >= 0; });
      body = '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:8px">' +
        '<input data-a="cfq" value="' + h(S.cfq || '') + '" placeholder="選択肢を探す" style="height:32px;width:200px;border:1px solid #D6D5CF;border-radius:6px;padding:0 9px">' +
        '<button class="lk" data-a="cfall">すべて選択</button><button class="lk" data-a="cfnone">すべて解除</button></div>' +
        '<div class="colgrid">' + list.slice(0, 300).map(function (x) {
          const on = f && f.sel ? f.sel.indexOf(x.v) >= 0 : true;
          return '<div class="it"><label><input type="checkbox" data-a="cfv" data-v="' + h(x.v) + '"' + (on ? ' checked' : '') + '><span>' + (x.v === '' ? '（空欄）' : h(x.v)) + '</span></label><span class="gt">' + x.n + '</span></div>';
        }).join('') + '</div>' + (list.length > 300 ? '<div class="crumb">先頭300件を表示しています。上の欄で探してください。</div>' : '');
    } else {
      const isDate = kind === 'date';
      const dv = function (s) { return s ? s.replace(/\//g, '-') : ''; };
      body = '<div style="display:flex;flex-wrap:wrap;gap:14px;align-items:flex-end">' +
        '<label class="fld">から<input data-a="cfr" data-v="from" type="' + (isDate ? 'date' : 'number') + '" value="' + h(isDate ? dv(f && f.from) : (f && f.from != null ? f.from : '')) + '"></label>' +
        '<label class="fld">まで<input data-a="cfr" data-v="to" type="' + (isDate ? 'date' : 'number') + '" value="' + h(isDate ? dv(f && f.to) : (f && f.to != null ? f.to : '')) + '"></label>' +
        '<label class="chk" style="margin-bottom:6px"><input type="checkbox" data-a="cfblank"' + (f && f.blank ? ' checked' : '') + '>空欄の行も表示する</label></div>' +
        '<div class="crumb" style="margin-top:6px">' + (isDate ? '日付の範囲で絞り込みます。' : '数値の範囲で絞り込みます。') + 'どちらか片方だけでも使えます。</div>';
    }
    return '<div class="colpanel"><div class="colhead"><b style="font-size:13px">列の絞り込み：' + h(c.label) + '</b>' +
      '<button class="lk" data-a="cfclear">この列の絞り込みを解除</button><button class="lk" data-a="cfclose">閉じる</button></div>' + body + '</div>';
  }

  /* ---------- 表示項目パネル ---------- */
  function colPanel(S) {
    const admin = TK.myLogic.isAdmin(String((TK.auth && TK.auth.user && TK.auth.user.email) || ''), TK.ADMINS);
    const me = String((TK.auth && TK.auth.user && TK.auth.user.email) || '');
    const gAll = TK.GROUPS.map(function (g) {
      const ks = S.order.filter(function (k) { return TK.COLMAP[k].g === g[0]; });
      if (!ks.length) return '';
      const any = ks.some(function (k) { return S.hidden.indexOf(k) < 0; });
      return '<button class="chip' + (any ? ' on' : '') + '" data-a="grpcol" data-v="' + g[0] + '">' + h(g[1]) + '（' + ks.length + '）</button>';
    }).join('');
    return '<div class="colpanel"><div class="colhead"><b style="font-size:13px">表示項目と並び順（自分だけに反映。他の人の画面は変わりません）</b>' +
      '<button class="lk" data-a="colall">すべて表示</button><button class="lk" data-a="colnone">すべて非表示</button><button class="lk" data-a="colreset">初期設定に戻す</button>' +
      '<button class="btn ol sm" data-a="' + (S.addingCol ? 'ncclose' : 'ncopen') + '">' + (S.addingCol ? '列の追加を閉じる' : '＋ 列を追加') + '</button>' +
      '<span class="crumb">就業者名・雇用主名は常に左に固定</span></div>' +
      (S.addingCol ? newColForm(S, admin) : '') +
      '<div class="crumb" style="margin-bottom:6px">項目グループ（押すとまとめて表示／非表示）</div><div class="chips">' + gAll + '</div>' +
      '<div class="colgrid">' + S.order.map(function (k, i) {
        const c = TK.COLMAP[k];
        return '<div class="it"><label><input type="checkbox" data-a="colchk" data-v="' + k + '"' + (S.hidden.indexOf(k) < 0 ? ' checked' : '') + '><span>' + h(c.label) + '</span></label>' +
          '<span class="gt">' + (c.custom ? h(TK.colLogic.scopeLabel(c)) : h(TK.GROUPNAME[c.g])) + '</span>' +
          (c.custom && TK.colLogic.canRemove(c, me, admin) ? '<button class="mini" data-a="colrm" data-v="' + h(k) + '" aria-label="列を削除" title="この列を削除">🗑</button>' : '') +
          '<button class="mini" data-a="coltop" data-v="' + i + '" aria-label="先頭へ">⇤</button>' +
          '<button class="mini" data-a="colup" data-v="' + i + '" aria-label="上へ">↑</button>' +
          '<button class="mini" data-a="coldown" data-v="' + i + '" aria-label="下へ">↓</button></div>';
      }).join('') + '</div></div>';
  }

  /** 列を追加するフォーム。管理者だけ「全員に表示／自分だけ」を選べる。一般ユーザーは自分だけ */
  function newColForm(S, admin) {
    const f = S.nc;
    const scope = admin
      ? '<div class="fld">表示する範囲<div style="display:flex;gap:14px;height:34px;align-items:center;color:#1C1C1A;font-size:13px">' +
        '<label><input type="radio" name="ncs" data-a="nc" data-v="scope" value="all"' + (f.scope === 'all' ? ' checked' : '') + '> 全員に表示</label>' +
        '<label><input type="radio" name="ncs" data-a="nc" data-v="scope" value="me"' + (f.scope !== 'all' ? ' checked' : '') + '> 自分だけ</label></div></div>'
      : '<div class="fld">表示する範囲<div style="height:34px;display:flex;align-items:center;color:#1C1C1A;font-size:13px"><b>自分だけ</b>（管理者だけ、全員に表示できます）</div></div>';
    return '<div class="ncform"><label class="fld">列の名前<input data-a="nc" data-v="label" value="' + h(f.label) + '" maxlength="' + TK.colLogic.MAX_LABEL + '" placeholder="例：前回のビザ更新メモ" autocomplete="off" style="width:240px"></label>' +
      '<label class="fld">種類<select data-a="nc" data-v="t">' + TK.colLogic.TYPES.map(function (x) { return '<option value="' + x[0] + '"' + (f.t === x[0] ? ' selected' : '') + '>' + h(x[1]) + '</option>'; }).join('') + '</select></label>' +
      scope + '<button class="btn" data-a="ncsave">追加する</button>' +
      '<div class="crumb" style="flex-basis:100%;line-height:1.8">追加した列は、一覧の右端に入り、セルをダブルクリックで入力できます。' +
      (admin ? '「全員に表示」にした列は全員の画面に出ます（削除できるのは管理者だけ）。「自分だけ」の列は、あなた以外には見えません。' : '追加した列は、あなたの画面にだけ出ます。')
      + '<br>※ いまは保存先がこのブラウザのため、「全員に表示」も他のPC・他の人の画面にはまだ出ません（クラウドDBをつなぐと全員に出ます）。</div></div>';
  }

  /* ---------- 行の追加フォーム ---------- */
  function addForm(D, S) {
    const f = S.nf || {};
    const inp = function (k, label, type, req, list) {
      return '<label class="fld">' + label + (req ? ' <span class="warn">必須</span>' : '') + '<input data-a="nf" data-v="' + k + '" type="' + (type || 'text') + '" value="' + h(f[k] || '') + '"' + (list ? ' list="' + list + '"' : '') + ' autocomplete="off" style="width:210px"></label>';
    };
    const dl = function (id, vals) { return '<datalist id="' + id + '">' + vals.map(function (v) { return '<option value="' + h(v) + '">'; }).join('') + '</datalist>'; };
    return '<section class="card"><div class="hd"><h2>就業者を追加（手入力の行）</h2><button class="lk" data-a="addclose">閉じる</button></div>' +
      '<div style="padding:16px;display:flex;flex-wrap:wrap;gap:14px;align-items:flex-end">' +
      inp('n', '就業者名', 'text', true) + inp('co', '雇用主名', 'text', true, 'dl-co') + inp('nat', '国籍', 'text', false, 'dl-nat') + inp('cs', '担当CS', 'text', false, 'dl-cs') +
      inp('offD', '内定日', 'date') + inp('startD', '勤務開始日', 'date') +
      '<button class="btn" data-a="addsave">追加する</button></div>' +
      dl('dl-co', TK.uniq(D.workers.map(function (w) { return w.co; }))) + dl('dl-nat', TK.uniq(D.workers.map(function (w) { return w.nat; }))) + dl('dl-cs', TK.uniq(D.workers.map(function (w) { return w.cs; }))) +
      '<div class="crumb" style="padding:0 16px 14px;line-height:1.8">追加した行は一覧の先頭に入り、<b>すべての項目を入力できます</b>（詳細画面で続きを入力）。既存の雇用主名を選ぶと、業種・勤務地・担当者・電話・住所が自動で入ります。<br>' +
      'PFに同じ人が登録されたときの突き合わせ方法は、PFとの連携を作るときに決めます。</div></section>';
  }
  P.newWorker = function (D, f) {
    const w = { id: 'N-' + Date.now().toString(36).toUpperCase(), manual: true, _ed: {} };
    TK.COLS.forEach(function (c) { if (c.own !== 'calc') w[c.k] = ''; });
    const src = D.workers.filter(function (x) { return x.co === f.co; })[0];
    if (src) ['ind', 'area', 'cp', 'tel', 'adr'].forEach(function (k) { w[k] = src[k]; });
    ['n', 'co', 'nat', 'cs', 'offD', 'startD'].forEach(function (k) { if (f[k]) w[k] = String(f[k]).replace(/-/g, '/'); });
    return w;
  };

  /* ---------- 詳細ページ（1人分） ---------- */
  // 表示する項目・順番・表示名は TK.DETAIL（js/columns.js）。費用・請求、建設計画、管理・その他は出さない（ユーザー指示 2026-12-07）
  function fieldHtml(w, c) {
    const can = TK.canEdit(w, c.k);
    const cls = 'v ' + (can ? 'can' : 'ro') + (w._ed && w._ed[c.k] ? ' edited' : '');
    return '<div><div class="k">' + h(TK.DETAIL.labels[c.k] || c.label) + ' ' + OWN_TAG[w.manual && c.own === 'pf' ? 'manual' : c.own] + '</div>' +
      '<div class="' + cls + '" data-ed="' + c.k + '" data-id="' + h(w.id) + '" title="' + (can ? 'ダブルクリックで入力' : h(TK.lockReason(w, c.k))) + '">' + P.fmtVal(w, c.k) + '</div></div>';
  }
  /** 日付を、ドキュメントのリンクにして表示する（リンクが無ければ日付だけ）。編集後・取り消し後の表示にも使う */
  P.dateLink = function (v, href) {
    if (v === '' || v == null) return '<span class="dim">—</span>';
    return href ? '<a href="' + h(href) + '" target="_blank" rel="noopener noreferrer" title="報告書を開く">' + h(v) + '</a>' : h(v);
  };
  /** 表の中の、ダブルクリックで入力できるセル */
  function edTd(w, k, inner, href) {
    const can = TK.canEdit(w, k);
    return '<td class="' + (can ? 'can' : 'ro') + (w._ed && w._ed[k] ? ' edited' : '') + '" data-ed="' + k + '" data-id="' + h(w.id) + '"' + (href ? ' data-href="' + h(href) + '"' : '') + ' style="' + (can ? 'cursor:cell' : '') + '" title="' + (can ? 'ダブルクリックで入力（リンクの文字以外の場所）' : h(TK.lockReason(w, k))) + '">' + inner + '</td>';
  }
  /** 定期面談：「定期面談報告書」（折りたたみ。クリックで表示）→「四半期」。日付は報告書のドキュメントのリンクつき */
  const UI = { id: '', rep: false };   // 画面の状態（就業者ごと。別の人を開いたら閉じる）
  P.toggleRep = function () { UI.rep = !UI.rep; };
  function mtgSection(w) {
    if (UI.id !== w.id) { UI.id = w.id; UI.rep = false; }
    const rows = TK.reportLogic.mtgRows(w, w._reports || []), saved = (w._reports || []).length;
    const month = rows.map(function (r) {
      return '<tr><td>' + h(r.label) + '</td>' + edTd(w, r.k, P.dateLink(r.date, r.url) + (r.mock && r.url ? ' <span class="ot" title="外部連携前の仮のリンクです（開けません）">仮</span>' : ''), r.url) +
        '<td>' + (r.url ? '<a href="' + h(r.url) + '" target="_blank" rel="noopener noreferrer">開く</a>' : '<span class="dim">—</span>') + '</td><td>' + (r.creator ? h(r.creator) : '<span class="dim">—</span>') + '</td></tr>';
    }).join('');
    const rep = '<div class="scroll"><table class="lt"><thead><tr><th>月</th><th>就業者面談日</th><th>報告書</th><th>作成者</th></tr></thead><tbody>' + month + '</tbody></table></div>' +
      '<div class="crumb" style="padding:6px 16px 10px">日付を押すと、その月の報告書のドキュメントが開きます（日付の入力：リンク以外の場所をダブルクリック）</div>' + reportSection(w);
    const q = [1, 2, 3, 4].map(function (n) {
      const kc = 'q' + n + 'c', kw = 'q' + n + 'w';
      return '<tr><td>Q' + n + '（' + ((n - 1) * 3 + 1) + '〜' + n * 3 + '月）</td>' + edTd(w, kc, P.fmtVal(w, kc)) + edTd(w, kc + 'Url', P.fmtVal(w, kc + 'Url')) + edTd(w, kw, P.fmtVal(w, kw)) + edTd(w, kw + 'Url', P.fmtVal(w, kw + 'Url')) + '</tr>';
    }).join('');
    return '<section class="card"><div class="hd"><h2>定期面談</h2></div>' +
      '<div style="padding:10px 16px;border-bottom:1px solid #E6E5E0"><button class="lk" data-a="reptoggle" style="font-weight:600">' + (UI.rep ? '▼' : '▶') + ' 定期面談報告書（保存した報告書 ' + saved + '件）　' + (UI.rep ? 'クリックで閉じる' : 'クリックで表示') + '</button></div>' +
      (UI.rep ? rep : '') +
      '<div style="padding:12px 16px 4px"><b>四半期</b> <span class="crumb">ドキュメントを作ったら、日付の右の「リンク」の欄に貼ります（ダブルクリックで入力）</span></div>' +
      '<div class="scroll"><table class="lt"><thead><tr><th>四半期</th><th>企業担当面談日</th><th>リンク（企業担当）</th><th>就業者面談日</th><th>リンク（就業者）</th></tr></thead><tbody>' + q + '</tbody></table></div></section>';
  }

  /* ---- メモ（全社で共有・追記型。企業のメモと同じ） ---- */
  const MT = { id: '', text: '' };   // 入力中のメモ（就業者ごと。別の人を開いたら空に戻す）
  const meU = function () { return TK.auth && TK.auth.user ? TK.auth.user : { email: '', name: '' }; };
  P.memoText = function (v) { MT.text = v; };
  /** メモを追加する。問題があればメッセージ、なければ '' */
  P.addMemo = function (id) {
    const bad = TK.coLogic.validMemo(MT.text);
    if (bad) return bad;
    const u = meU();
    TK.api.workerMemos.add(id, TK.coLogic.makeMemo({ text: MT.text, by: u.email, name: u.name || u.email, at: new Date().toISOString() }));
    MT.text = '';
    return '';
  };
  const fmtAt = function (iso) { const d = iso ? new Date(iso) : null; return d && !isNaN(d) ? d.getFullYear() + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + ('0' + d.getDate()).slice(-2) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) : ''; };
  function memoSection(w) {
    if (MT.id !== w.id) { MT.id = w.id; MT.text = ''; }
    const u = meU(), isAd = TK.myLogic.isAdmin(u.email, TK.ADMINS);
    const memos = TK.api.workerMemos.get(w.id).slice().sort(function (x, y) { return String(y.at).localeCompare(String(x.at)); });
    const list = memos.length ? memos.map(function (m) {
      return '<div style="padding:10px 16px;border-bottom:1px solid #E6E5E0"><div class="crumb" style="display:flex;gap:10px;align-items:center"><b>' + h(m.name || m.by || '（書いた人不明）') + '</b><span>' + h(fmtAt(m.at)) + '</span>' +
        (TK.coLogic.canDeleteMemo(m, u.email, isAd) ? '<button class="lk" data-a="wmemodel" data-v="' + h(m.id) + '" style="font-size:12px;margin-left:auto">削除</button>' : '') + '</div>' +
        '<div style="white-space:pre-wrap;line-height:1.7;margin-top:4px">' + h(m.text) + '</div></div>';
    }).join('') : '<div class="dim" style="padding:12px 16px">まだメモはありません。</div>';
    return '<section class="card"><div class="hd"><h2>メモ（全社で共有）</h2><span class="crumb">追記型：書いた人と日時が残ります。消せるのは、書いた本人と管理者です</span></div>' +
      '<div style="padding:14px 16px;border-bottom:1px solid #E6E5E0"><textarea data-a="wmemo" rows="3" style="width:100%;box-sizing:border-box;font:inherit;padding:10px;border:1px solid #CFCEC8;border-radius:8px" placeholder="この就業者についてのメモ（注意点・やりとりの経緯など）">' + h(MT.text) + '</textarea>' +
      '<div style="margin-top:8px"><button class="btn" data-a="wmemoadd">メモを追加</button></div></div>' + list +
      '<div class="crumb" style="padding:8px 16px">いまは保存先がこのブラウザのみのため、他のPC・他の人には届きません（クラウドDBをつなぐと全社で共有されます）。</div></section>';
  }

  /* ---- リファラル（リファラルページと同じ登録。ユニークコード＝この就業者のID） ---- */
  function referralSection(w, D) {
    const L = TK.referLogic, rec = TK.api.referrals.byCode(w.id), ym = L.monthOf(w);
    const names = {}; D.workers.forEach(function (x) { if (x.co) names[x.co] = 1; }); Object.keys(D.companies || {}).forEach(function (n) { names[n] = 1; });
    if (rec && rec.co) names[rec.co] = 1;
    const opts = '<option value="">（選択してください）</option>' + Object.keys(names).sort(function (a, b) { return a.localeCompare(b, 'ja'); }).map(function (n) { return '<option' + (rec && rec.co === n ? ' selected' : '') + '>' + h(n) + '</option>'; }).join('');
    return '<section class="card"><div class="hd"><h2>リファラル</h2><span class="crumb">「リファラル」ページと同じ登録です（ユニークコード＝' + h(w.id) + '）</span></div><div class="grid">' +
      '<div><div class="k">紹介企業</div><div class="v"><select id="rf-co" style="max-width:100%">' + opts + '</select></div></div>' +
      '<div><div class="k">紹介者名</div><div class="v"><input id="rf-by" value="' + h(rec ? rec.by : '') + '" autocomplete="off" style="width:100%;height:28px;border:1px solid #D6D5CF;border-radius:5px;padding:0 6px"></div></div>' +
      '<div><div class="k">紹介月 ' + OWN_TAG.calc + '</div><div class="v ro">' + (rec ? (ym ? h(L.monthLabel(ym)) : '<span class="dim">内定日・勤務開始日が未入力です</span>') : '<span class="dim">登録すると、内定日の月が入ります</span>') + '</div></div></div>' +
      '<div style="padding:0 18px 16px;display:flex;gap:10px"><button class="btn" data-a="refsave" data-v="' + h(w.id) + '">' + (rec ? '保存' : 'リファラルとして登録') + '</button>' + (rec ? '<button class="btn ol" data-a="refdel" data-v="' + h(w.id) + '">登録を削除</button>' : '') + '</div></section>';
  }

  P.detail = function (D, id) {
    const w = D.workers.filter(function (x) { return x.id === id; })[0];
    if (!w) return '<div class="card" style="padding:20px">就業者が見つかりません。<button class="lk" data-a="back">戻る</button></div>';
    let out = '<div><button class="lk" data-a="back">← 戻る</button></div>' +
      '<div class="top"><div><div class="crumb">就業者詳細　ID: ' + h(w.id) + (w.manual ? '　<span class="mtag">手入力の行</span>' : '') + '</div>' +
      '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><h1>' + h(w.n || '（名前未入力）') + '</h1>' + badge(w.st) +
      '<span class="crumb" style="font-size:14px;color:#2B2A27">現在のビザ：<b>' + (w.vNow ? h(w.vNow) : '—') + '</b></span></div>' +
      (w.co ? '<div style="margin-top:6px">雇用主：<button class="lk" data-a="co" data-v="' + h(w.co) + '">' + h(w.co) + '</button>（企業の内容を見る）</div>' : '') + '</div>' +
      '<div style="display:flex;gap:10px;align-items:center">' +
      (/^https?:\/\//.test(w.pfUrl || '') ? '<a class="btn ol" href="' + h(w.pfUrl) + '" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;text-decoration:none">トクティーPFで開く</a>' : '') + (w.manual ? '<button class="btn ol" data-a="delrow" data-v="' + h(w.id) + '">この行を削除</button>' : '') + '</div></div>';
    out += '<div class="note">' + (w.manual ? '手入力で追加した行です。<b>すべての項目</b>を入力できます（自動計算の項目を除く）。' : 'PFの行です。<b>PF</b>・<b>自動</b>の印がある項目は入力できません。印のない項目は、ダブルクリックで入力できます。') + '</div>';
    out += '<section class="card visa"><div><div class="crumb">ビザ期限</div><div class="big">' + h(w.vExp || '—') + '</div></div>' +
      '<div><div class="crumb">期限まで</div><div class="big">' + visaLeft(w.vLeft) + '</div></div>' +
      '<div class="crumb" style="flex:1 1 260px">計算：ビザ期限 − 基準日（' + h(D.today) + '）。最終判断は在留カードの原本で確認してください。</div></section>';
    TK.GROUPS.forEach(function (g) {
      if (TK.DETAIL.table.indexOf(g[0]) >= 0) { out += mtgSection(w); return; }
      if (g[0] === 'ret') {   // 退職予定日・退職日だけ（退職日から判定。自動）
        const rd = TK.coLogic.retDates(w, D.today), fld = function (label, v) { return '<div><div class="k">' + label + ' ' + OWN_TAG.calc + '</div><div class="v ro">' + (v ? h(v) : '<span class="dim">—</span>') + '</div></div>'; };
        out += '<section class="card"><div class="hd"><h2>' + h(g[1]) + '</h2></div><div class="grid">' + fld('退職予定日', rd.plan) + fld('退職日', rd.done) + fieldHtml(w, TK.COLMAP.risk) + fieldHtml(w, TK.COLMAP.riskD) + fieldHtml(w, TK.COLMAP.go2) + '</div></section>';
        return;
      }
      const cs = TK.detailCols(g[0]);
      if (!cs.length) return;
      if (g[0] === 'tj' && w.st !== '退職済' && !cs.some(function (c) { return String(w[c.k] || '').trim(); })) return;   // 転職支援は、退職者（または入力がある人）だけ   // 出さないグループ・「追加した列」が0件のときは出さない
      let extra = '';
      if (g[0] === 'visa') {   // 次回VISA申請目安（ビザ期限の3か月前。自動計算）
        const nx = TK.visaLogic.nextApply(w.vExp), over = nx && w.vLeft !== '' && w.vLeft != null && nx.replace(/\//g, '') < String(D.today).replace(/[-/]/g, '') && Number(w.vLeft) >= 0;
        extra = '<div><div class="k">次回VISA申請目安（期限の3か月前） ' + OWN_TAG.calc + '</div><div class="v ro">' + (nx ? h(nx) + (over ? ' <span class="badge b-hold">目安日を過ぎています</span>' : '') : '<span class="dim">—</span>') + '</div></div>';
      }
      out += '<section class="card"><div class="hd"><h2>' + h(g[1]) + '</h2></div><div class="grid">' + cs.map(function (c) { return fieldHtml(w, c); }).join('') + extra + '</div></section>';
    });
    return out + referralSection(w, D) + memoSection(w);
  };

  /** 報告書作成タブで保存した報告書リンクの一覧（ユニークコード＝就業者IDで結びついたもの。削除用）。定期面談の折りたたみの中に出す */
  function reportSection(w) {
    const a = w._reports || [];
    const body = a.length ? '<div class="scroll"><table class="lt"><thead><tr><th>月</th><th>面談日</th><th>リンク</th><th>作成者</th><th>確認先</th><th></th></tr></thead><tbody>' +
      a.map(function (r) {
        return '<tr><td>' + h(r.month) + '</td><td>' + h(r.date) + '</td><td>' + P.fmtVal({ repLink: r.url }, 'repLink') + (r.mock ? ' <span class="ot" title="外部連携前の仮のリンクです（開けません）">仮</span>' : '') + '</td><td>' + h(r.creator) + '</td><td>' + h(r.cs) +
          '</td><td><button class="lk" data-a="delrep" data-v="' + h(r.id) + '" style="font-size:12px">削除</button></td></tr>';
      }).join('') + '</tbody></table></div>'
      : '<div style="padding:12px 16px" class="dim">まだ報告書は保存されていません。「報告書作成」タブで送信すると、ここに保存されます。</div>';
    return '<div style="padding:8px 16px 4px;border-top:1px solid #E6E5E0"><b>保存した報告書の一覧</b> <span class="crumb">ユニークコード ' + h(w.id) + ' に保存・' + a.length + '件</span></div>' + body;
  }

  /* ---------- 企業詳細ページ ---------- */
  // 企業一覧で企業名を押したときと同じ内容（js/pages/companies.js）を、就業者管理表の中に出す。「戻る」で就業者管理表に戻る
  P.company = function (D, name) { return TK.pages.companies.embed(D, name); };
})();
