/*
  マイページの判定・集計（画面に依存しない部分）。node でもテストできる（tests/mypage.test.js）。
  ※ 数字の定義は暫定。ユーザー確認後に確定する（docs/要件メモ_管理項目.md の未確認事項を参照）。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  const M = (TK.myLogic = {});

  /** 「担当」とみなす列（キー, 表示名）。就業者のどれかの列に自分の名前があれば、自分の担当 */
  M.ROLES = [['cs', '担当CS'], ['sales', '営業'], ['coord', 'コーディネーター'], ['vmk', 'ビザ作成担当']];

  const norm = function (s) { return String(s == null ? '' : s).normalize('NFKC').replace(/[\s　]/g, '').toLowerCase(); };
  M.norm = norm;

  /** 名前の語の並びを無視した比較用の形（"Alpha Beta Gamma Delta" と "Delta Alpha Beta Gamma" を同じとみなす） */
  M.nameKey = function (s) {
    return String(s == null ? '' : s).normalize('NFKC').toLowerCase().split(/[\s　,.\-_・]+/).filter(Boolean).sort().join(' ');
  };
  /** 同じ人の名前か。空白・大文字小文字・全角半角・語の並びの違いは同一視する（空は一致しない） */
  M.sameName = function (a, b) {
    const x = norm(a), y = norm(b);
    return !!x && !!y && (x === y || M.nameKey(a) === M.nameKey(b));
  };

  /** 登録済みの担当者（TK.STAFF）の中から、メールアドレスが一致する人を探す。なければ null */
  M.staffOf = function (email, staff) {
    const k = String(email == null ? '' : email).trim().toLowerCase();
    if (!k) return null;
    const s = (staff || []).filter(function (x) { return String(x.email || '').trim().toLowerCase() === k; })[0];
    return s ? { email: s.email, name: s.name || '', team: s.team || '', names: (s.names && s.names.length ? s.names : [s.name]).filter(Boolean) } : null;
  };

  /** メールアドレス（前後の空白・大文字小文字を無視） */
  M.normEmail = function (s) { return String(s == null ? '' : s).trim().toLowerCase(); };

  /** 担当者名の候補：就業者データの担当列に出てくる名前（重複なし・五十音順） */
  M.candidates = function (workers) {
    const seen = {}, out = [];
    workers.forEach(function (w) { M.ROLES.forEach(function (r) { const v = String(w[r[0]] || '').trim(); if (v && !seen[v]) { seen[v] = true; out.push(v); } }); });
    return out.sort(function (a, b) { return a.localeCompare(b, 'ja'); });
  };

  /**
    自分の担当の就業者。names：自分の名前（複数可）、roleKeys：対象にする担当（省略で全部）。
    返す形：[{ w, roles: ['担当CS', …] }]（役割が1つもない人は含めない）
  */
  M.ownWorkers = function (workers, names, roleKeys) {
    const me = (names || []).filter(function (n) { return norm(n); });
    if (!me.length) return [];
    const out = [];
    workers.forEach(function (w) {
      const roles = M.ROLES.filter(function (r) { return (!roleKeys || roleKeys.indexOf(r[0]) >= 0) && me.some(function (n) { return M.sameName(n, w[r[0]]); }); }).map(function (r) { return r[1]; });
      if (roles.length) out.push({ w: w, roles: roles });
    });
    return out;
  };

  /** 管理者用：全員分（担当が誰かも付ける）。返す形は ownWorkers と同じ＋ who（担当者名） */
  M.allWorkers = function (workers) {
    return workers.map(function (w) {
      const set = M.ROLES.filter(function (r) { return String(w[r[0]] || '').trim(); });
      return { w: w, roles: set.map(function (r) { return r[1]; }), who: set.map(function (r) { return r[1] + '：' + String(w[r[0]]).trim(); }).join('　') };
    });
  };

  /** 管理者かどうか（admins：管理者のメールアドレスの一覧）。大文字小文字・前後の空白は無視 */
  M.isAdmin = function (email, admins) {
    const k = M.normEmail(email);
    return !!k && (admins || []).some(function (a) { return M.normEmail(a) === k; });
  };

  const thisMonthKey = function (today) { return 'm' + today.slice(5, 7); };
  /** 今月の定期面談を実施済みか（月別の欄に、今年今月の日付が入っている） */
  M.doneThisMonth = function (w, today) {
    const v = w[thisMonthKey(today)];
    return !!v && String(v).slice(0, 7) === today.slice(0, 7).replace('-', '/');
  };

  const num = function (v) { return typeof v === 'number'; };

  /** 要対応のお知らせ。level：red（至急）/ yellow（早めに）/ info。退職済は対象外 */
  M.alerts = function (own, today) {
    const act = own.filter(function (o) { return o.w.st !== '退職済'; });
    const by = function (f) { return act.filter(f); };
    const byLeft = function (a, b) { return a.w.vLeft - b.w.vLeft; };
    const left = function (o) { return o.w.vLeft; };
    const G = [
      { key: 'expired', title: 'ビザ期限切れ', level: 'red', items: by(function (o) { return num(left(o)) && left(o) < 0; }).sort(byLeft).map(function (o) { return { o: o, note: '期限切れ（' + (-left(o)) + '日超過）　期限 ' + o.w.vExp }; }) },
      { key: 'd30', title: 'ビザ期限 30日以内', level: 'red', items: by(function (o) { return num(left(o)) && left(o) >= 0 && left(o) <= 30; }).sort(byLeft).map(function (o) { return { o: o, note: '残' + left(o) + '日　期限 ' + o.w.vExp }; }) },
      { key: 'd90', title: 'ビザ期限 31〜90日', level: 'yellow', items: by(function (o) { return num(left(o)) && left(o) > 30 && left(o) <= 90; }).sort(byLeft).map(function (o) { return { o: o, note: '残' + left(o) + '日　期限 ' + o.w.vExp }; }) },
      { key: 'docs', title: 'ビザ申請：追加資料対応', level: 'yellow', items: by(function (o) { return o.w.vSt === '追加資料対応'; }).map(function (o) { return { o: o, note: '申請日 ' + (o.w.vApplyD || '—') }; }) },
      { key: 'next', title: '次回面談予定日を過ぎている', level: 'yellow', items: by(function (o) { return o.w.nextW && o.w.nextW < today; }).sort(function (a, b) { return a.w.nextW < b.w.nextW ? -1 : 1; }).map(function (o) { return { o: o, note: '予定日 ' + o.w.nextW }; }) },
      { key: 'mtg', title: '今月の定期面談が未実施（在籍中）', level: 'info', items: by(function (o) { return o.w.st === '在籍中' && !M.doneThisMonth(o.w, today); }).map(function (o) { return { o: o, note: '次回予定 ' + (o.w.nextW || '未設定') }; }) }
    ];
    return G;
  };

  /** 数字データ（暫定の定義）。own は ownWorkers の結果 */
  M.stats = function (own, today) {
    const ws = own.map(function (o) { return o.w; });
    const n = function (f) { return ws.filter(f).length; };
    const mtgTarget = n(function (w) { return w.st === '在籍中'; });
    const mtgDone = n(function (w) { return w.st === '在籍中' && M.doneThisMonth(w, today); });
    const year = today.slice(0, 4), monthly = [];
    for (let m = 1; m <= 12; m++) {
      const k = 'm' + ('0' + m).slice(-2);
      monthly.push(n(function (w) { return !!w[k] && String(w[k]).slice(0, 4) === year; }));   // 今年の、その月に面談した人数
    }
    return {
      total: ws.length,
      active: n(function (w) { return w.st === '在籍中'; }), pre: n(function (w) { return w.st === '就業前'; }), gone: n(function (w) { return w.st === '退職済'; }),
      expired: n(function (w) { return w.st !== '退職済' && num(w.vLeft) && w.vLeft < 0; }),
      d90: n(function (w) { return w.st !== '退職済' && num(w.vLeft) && w.vLeft >= 0 && w.vLeft <= 90; }),
      applying: n(function (w) { return w.st !== '退職済' && (w.vSt === '申請中' || w.vSt === '追加資料対応'); }),
      mtgTarget: mtgTarget, mtgDone: mtgDone, mtgRate: mtgTarget ? Math.round(mtgDone / mtgTarget * 100) : null,
      reports: n(function (w) { return (w._reports || []).some(function (r) { return String(r.date).slice(0, 7) === today.slice(0, 7).replace('-', '/'); }); }),
      monthly: monthly
    };
  };

  /* ================= マイページの数字・月別の表（ユーザー指示 2026-12-07。定義は暫定・要確認） ================= */
  const p2 = function (n) { return ('0' + n).slice(-2); };
  const lastDay = function (y, m) { return new Date(Number(y), Number(m), 0).getDate(); };
  const monthEnd = function (y, m) { return y + '/' + p2(m) + '/' + p2(lastDay(y, m)); };
  /** YYYY/MM/DD の n か月後（月末は、その月の末日に収める）。日付でなければ '' */
  const addMonths = function (ymd, n) {
    const m = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(ymd || '');
    if (!m) return '';
    const first = new Date(Number(m[1]), Number(m[2]) - 1 + n, 1), last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    return first.getFullYear() + '/' + p2(first.getMonth() + 1) + '/' + p2(Math.min(Number(m[3]), last));
  };
  const D8 = function (v) { return /^\d{4}\/\d{2}\/\d{2}$/.test(String(v || '')) ? String(v) : ''; };

  /** 退職率 ＝ 退職済 ÷ 担当の就業者の累計（受け入れ累計）。人数がいなければ rate は null */
  M.retireRate = function (own) {
    const total = own.length, gone = own.filter(function (o) { return o.w.st === '退職済'; }).length;
    return { gone: gone, total: total, rate: total ? Math.round(gone / total * 1000) / 10 : null };
  };

  /**
    四半期ごとの面談率（year 年の Q1〜Q4）。対象 ＝ その四半期のあいだに在籍していた人（勤務開始日が四半期末以前、退職日が無いか四半期初以降）。
    実施 ＝ そのうち、その年のその四半期の「就業者面談日」（q1w〜q4w）が入っている人。四半期がまだ始まっていない／対象が0人なら rate は null
  */
  M.quarterRates = function (own, today, year) {
    const out = [];
    for (let q = 1; q <= 4; q++) {
      const qs = year + '/' + p2(q * 3 - 2) + '/01', qe = monthEnd(year, q * 3);
      const target = own.filter(function (o) { const w = o.w, sd = D8(w.startD), rd = D8(w.retD); return sd && sd <= qe && (!rd || rd >= qs); });
      const done = target.filter(function (o) { return String(o.w['q' + q + 'w'] || '').slice(0, 4) === String(year); });
      const started = qs <= String(today);
      out.push({ q: q, target: target.length, done: done.length, rate: started && target.length ? Math.round(done.length / target.length * 100) : null });
    }
    return out;
  };

  /**
    月別の表の、自動で出す行（year 年の1〜12月）。月ごとの値：
      work ＝ 月末に就業中（勤務開始日が月末以前で、月末時点で退職していない）／pre ＝ 月末に就業前（内定日が月末以前、勤務開始日が月末より後か未入力で、退職していない）
      retN ＝ その月に退職した人数（退職日がその月で、本日以前）／retPlan ＝ その月に退職予定の人数（退職日がその月で、本日より後）
      tjAct ＝ 転職支援ステータスを「弊社対応」にした月（tjD。無ければ退職日の月）がその月の、退職者の人数／refAct ＝ リファラルページの登録（紹介月がその月）の件数。extra.ref に12個の配列を渡す
      r3・r6・r12 ＝ その月の退職者のうち、勤務開始から3か月以内・6か月以内・1年以内に退職した人数（短いほうも含む累計。勤務開始日が無い人は数えない）
    未来の月の work・pre は、いまの入力内容から見た見込み。st が退職済でも退職日が無い人は、どの月の退職にも入れない（日付が分からないため）
  */
  M.monthlyTable = function (own, today, year, extra) {
    const refAct = (extra && Array.isArray(extra.ref) ? extra.ref : []);
    const ws = own.map(function (o) { return o.w; }), t = String(today), y = String(year);
    const rows = [];
    for (let m = 1; m <= 12; m++) {
      const end = monthEnd(year, m), pre = y + '/' + p2(m) + '/';
      const alive = function (w) { const rd = D8(w.retD); return !rd || rd > end; };
      const ret = ws.filter(function (w) { const rd = D8(w.retD); return rd && rd.slice(0, 8) === pre && rd <= t; });
      const within = function (k) { return ret.filter(function (w) { const sd = D8(w.startD); return sd && D8(w.retD) <= addMonths(sd, k); }).length; };
      rows.push({
        m: m, future: end.slice(0, 7) > t.slice(0, 7),   // 今月より後の月
        work: ws.filter(function (w) { const sd = D8(w.startD); return sd && sd <= end && alive(w); }).length,
        pre: ws.filter(function (w) { const sd = D8(w.startD), od = D8(w.offD); return od && od <= end && (!sd || sd > end) && alive(w); }).length,
        retN: ret.length,
        retPlan: ws.filter(function (w) { const rd = D8(w.retD); return rd && rd.slice(0, 8) === pre && rd > t && w.st !== '退職済'; }).length,
        r3: within(3), r6: within(6), r12: within(12),
        // 転職支援数（実数）＝転職支援ステータスを「弊社対応」にした月（ステータス入力日 tjD。無ければ退職日の月）ごとの、退職者の人数。リファラル数（実数）＝リファラルページの登録から（extra.ref）
        tjAct: ws.filter(function (w) { const d = D8(w.tjD) || D8(w.retD); return w.st === '退職済' && String(w.tjSt || '') === '弊社対応' && d && d.slice(0, 8) === pre; }).length,
        refAct: Number(refAct[m - 1]) || 0
      });
    }
    return rows;
  };

  /* ---- 手入力の数字（目標。月ごと）。保存はマイページ画面側（自分だけ） ---- */
  M.NUM_KEYS = ['retGoal', 'refGoal', 'tjGoal'];   // 手入力は目標だけ（実数は自動計算）
  /** 手入力の値を、0以上の整数か ''（空）にそろえる。全角数字も可。小数・負・文字は ''（不正）。第2戻り値は、入力があったのに不正だったか */
  M.cleanNum = function (v) {
    const t = String(v == null ? '' : v).normalize('NFKC').trim();
    if (t === '') return '';
    return /^\d{1,6}$/.test(t) ? Number(t) : null;   // null＝不正
  };
  /** 保存されている形（{ '範囲|年': { retGoal: [12個], … } }）を整える。壊れた値は捨てる */
  M.cleanNums = function (all) {
    const out = {};
    if (!all || typeof all !== 'object' || Array.isArray(all)) return out;
    Object.keys(all).forEach(function (k) {
      const rec = all[k]; if (!rec || typeof rec !== 'object') return;
      const o = {};
      M.NUM_KEYS.forEach(function (key) {
        const a = Array.isArray(rec[key]) ? rec[key] : [];
        o[key] = Array.from({ length: 12 }, function (_, i) { const c = M.cleanNum(a[i]); return c === null ? '' : c; });
      });
      out[k] = o;
    });
    return out;
  };
  /** 1つの月の値を入れた新しい保存データを返す（元は変えない）。不正な値なら変えず null を返す */
  M.setNum = function (all, scope, year, key, month, raw) {
    if (M.NUM_KEYS.indexOf(key) < 0 || !(month >= 1 && month <= 12)) return null;
    const c = M.cleanNum(raw);
    if (c === null) return null;
    const out = M.cleanNums(all), id = scope + '|' + year;
    if (!out[id]) { out[id] = {}; M.NUM_KEYS.forEach(function (k) { out[id][k] = Array(12).fill(''); }); }
    out[id][key][month - 1] = c;
    return out;
  };
  /** その範囲・年の手入力の値（12か月ぶん。無ければ空） */
  M.getNums = function (all, scope, year) {
    const rec = M.cleanNums(all)[scope + '|' + year], o = {};
    M.NUM_KEYS.forEach(function (k) { o[k] = rec ? rec[k] : Array(12).fill(''); });
    return o;
  };
  /** 12か月ぶんの合計（空は0） */
  M.sum = function (a) { return (a || []).reduce(function (x, v) { return x + (typeof v === 'number' ? v : 0); }, 0); };

  if (typeof module !== 'undefined' && module.exports) module.exports = M;
})();
