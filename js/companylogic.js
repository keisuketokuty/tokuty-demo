/*
  企業一覧の集計・絞り込み（画面に依存しない。node でテストできる：tests/company.test.js）。
  就業者データを企業名（雇用主名）ごとにまとめる。企業名の表記ゆれの同一視は、検索のときだけ行う
  （一覧の行は雇用主名そのままで分ける。企業詳細ページが雇用主名の完全一致で就業者を集めるため）。
  ※ 集計の定義は暫定（docs/要件メモ_管理項目.md の未確認事項を参照）。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  const C = (TK.coLogic = {});

  const uniq = function (a) { return Array.from(new Set(a.filter(Boolean))).sort(function (x, y) { return String(x).localeCompare(String(y), 'ja'); }); };
  const first = function (ws, k) { const w = ws.filter(function (x) { return String(x[k] || '').trim(); })[0]; return w ? String(w[k]).trim() : ''; };
  const simple = function (s) { return String(s == null ? '' : s).normalize('NFKC').replace(/[\s　]/g, '').toLowerCase(); };

  /** 「担当」として集める列（キー, 表示名） */
  /** 滞納履歴の選択肢（ユーザー指示 2026-12-07）。未入力は「不明」として扱う */
  C.ARREARS = ['あり', '以前あり', 'なし', '不明'];
  C.PEOPLE = [['sales', '営業'], ['cs', '担当CS'], ['coord', '外国人CS']];

  /** 今日から3か月後までの日数（月末は末日に収める）。today が無いときは92日 */
  C.limit3m = function (today) {
    const d = today && TK.parse ? TK.parse(today) : null;
    if (!d) return 92;
    const e = new Date(d.getFullYear(), d.getMonth() + 3, 1);
    e.setDate(Math.min(d.getDate(), new Date(e.getFullYear(), e.getMonth() + 1, 0).getDate()));
    return Math.round((e - d) / 86400000);
  };

  /** 協議会・協力確認書の状況。退職していない就業者（いなければ全員）の値から決める。{ s:'済'|'一部'|'未'|'', n, m } */
  C.stateOf = function (ws, key) {
    const live = ws.filter(function (w) { return w.st !== '退職済'; }), base = live.length ? live : ws;
    const m = base.length, n = base.filter(function (w) { return String(w[key] || '').trim() === '済'; }).length;
    return { s: !m ? '' : n === m ? '済' : n === 0 ? '未' : '一部', n: n, m: m };
  };

  /**
    協力確認書の登録状況（日付つき）。ユーザー指示：企業・就業者のどちらも、日付を入れられる。
      企業 ：企業の日付（rec.coopD）が入っていれば「済」（日付つき）。無ければ PF の「【企業】協力確認書の提出」から判定（退職していない就業者の値）。
      就業者：就業者ごとの日付（rec.coopW[ID]）が入っているか、PF の「【本人】協力確認書の提出」が「済」なら登録済み。退職していない就業者が対象。
  */
  C.coopCompany = function (ws, rec) {
    const d = String((rec && rec.coopD) || '').trim();
    if (d) return { s: '済', date: d, n: 1, m: 1 };
    return Object.assign({ date: '' }, C.stateOf(ws, 'coC'));
  };
  C.coopWorker = function (w, rec) {
    const d = String((rec && rec.coopW && rec.coopW[w.id]) || '').trim();
    return { s: d ? '済' : String(w.coW || '').trim() === '済' ? '済' : '未', date: d, pf: String(w.coW || '').trim() === '済' };
  };
  C.coopWorkers = function (ws, rec) {
    const live = ws.filter(function (w) { return w.st !== '退職済'; }), base = live.length ? live : ws;
    const m = base.length, n = base.filter(function (w) { return C.coopWorker(w, rec).s === '済'; }).length;
    return { s: !m ? '' : n === m ? '済' : n === 0 ? '未' : '一部', n: n, m: m };
  };

  /**
    企業のユニークコード（C-XXXXXXXX の形・英数字8文字）。**全社で同じ値になる**ように、保存せずに「法人番号（あれば）／企業名」から計算で決める
    （どのPC・誰の画面でも同じ企業は同じコード。サーバーが無くても統一できる）。企業名は「株式会社」「(株)」・空白・全角半角の違いを同一視して使う。
    ・法人番号（13桁）があれば、それが元（企業名が変わってもコードは変わらない）。無ければ企業名が元。
    ・同じコードになってしまう別の企業（ごくまれ）は、企業名の五十音順に、2つ目以降へ印を足して別のコードにする。
    items＝[{ name, corp }]（corp＝法人番号）。返す値：{ 企業名: コード }
  */
  const ALPHA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';   // 紛らわしい文字（I・L・O・U）を使わない32文字
  const fnv = function (str, seed) {
    let h = seed >>> 0;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  };
  C.codeFrom = function (text) {
    const a = fnv(text, 2166136261), b = fnv(text, 0x9747b28c);
    let n = a * 256 + (b & 255), out = '';        // 40ビット → 5ビットずつ8文字
    for (let i = 0; i < 8; i++) { out = ALPHA.charAt(n % 32) + out; n = Math.floor(n / 32); }
    return 'C-' + out;
  };
  C.makeCodes = function (items) {
    const L = TK.reportLogic, norm = function (s) { return L && L.normCompany ? L.normCompany(s) : simple(s); };
    const seen = {}, list = [];
    (items || []).forEach(function (it) {
      const name = String((it && it.name) || '').trim();
      if (!name || seen[name]) return;
      seen[name] = 1;
      const corp = String((it && it.corp) || '').normalize('NFKC').replace(/D/g, '');
      list.push({ name: name, base: corp.length === 13 ? 'N:' + corp : 'T:' + norm(name) });
    });
    list.sort(function (x, y) { return x.base < y.base ? -1 : x.base > y.base ? 1 : String(x.name).localeCompare(String(y.name), 'ja'); });
    const out = {}, used = {}, nth = {};
    list.forEach(function (x) {
      let k = nth[x.base] || 0, code;
      do { code = C.codeFrom(k ? x.base + '#' + k : x.base); k++; } while (used[code]);
      nth[x.base] = k; used[code] = 1; out[x.name] = code;
    });
    return out;
  };

  /** 最後に面談した日（四半期の就業者面談日の最新） */
  C.lastMtg = function (w) { return ['q1w', 'q2w', 'q3w', 'q4w'].reduce(function (b, k) { return w[k] && String(w[k]) > b ? String(w[k]) : b; }, ''); };

  /** 就業者の配列 → 企業ごとの行。雇用主名が空の就業者は含めない（today はビザ期限の3か月の基準日・退職予定の判定に使う） */
  C.summarize = function (workers, today, opts) {
    const lim = C.limit3m(today), masters = (opts && opts.masters) || {}, recs = (opts && opts.recs) || {}, ty = String(today || '').slice(0, 4);
    const by = {}, order = [];
    (workers || []).forEach(function (w) {
      const name = String(w.co == null ? '' : w.co).trim();
      if (!name) return;
      if (!by[name]) { by[name] = []; order.push(name); }
      by[name].push(w);
    });
    const codes = C.makeCodes(order.map(function (name) { const m0 = masters[name] || {}; return { name: name, corp: m0.corpNo || '' }; }));
    return order.map(function (name) {
      const ws = by[name], n = function (f) { return ws.filter(f).length; };
      const live = function (w) { return w.st !== '退職済'; };
      const m = masters[name] || {}, rec = recs[name] || {}, cc = C.coopCompany(ws, rec), cw = C.coopWorkers(ws, rec);
      return {
        name: name, code: codes[name] || '',
        ind: uniq(ws.map(function (w) { return w.ind; })).join('、'),
        area: uniq(ws.map(function (w) { return w.area; })).join('、'),
        sales: uniq(ws.map(function (w) { return w.sales; })).join('、'),
        cs: uniq(ws.map(function (w) { return w.cs; })).join('、'),
        coord: uniq(ws.map(function (w) { return w.coord; })).join('、'),
        active: n(function (w) { return w.st === '在籍中'; }),
        pre: n(function (w) { return w.st === '就業前'; }),
        ret: n(function (w) { return w.st === '退職済'; }),
        // 退職者の内訳：当年（退職日が基準日と同じ年）／前年まで（それ以前。退職日が空の退職者もここ）
        retY: n(function (w) { return w.st === '退職済' && String(w.retD || '').slice(0, 4) === ty; }),
        retP: n(function (w) { return w.st === '退職済' && String(w.retD || '').slice(0, 4) !== ty; }),
        total: ws.length,
        // 初めて受け入れた日：PFの企業項目があればそれ。無ければ、就業者の最も古い勤務開始日（退職者を含む）
        firstD: m.firstD || ws.reduce(function (b, w) { return w.startD && (!b || String(w.startD) < b) ? String(w.startD) : b; }, ''),
        retPlan: n(function (w) { return live(w) && w.retD && today && String(w.retD) > today; }),
        // PFの企業情報（マスタがあればそれ。無ければ就業者データの値）
        pfAdr: m.adr || first(ws, 'adr'), pfTel: m.tel || first(ws, 'tel'), pfCp: first(ws, 'cp'), pfRep: m.rep || '', pfRepRole: m.repRole || '',
        pfZip: m.zip || '', pfCorpNo: m.corpNo || '', pfFromMaster: !!m.name,
        council: C.stateOf(ws, 'council'), coop: cc, coopW: cw,
        councilS: C.stateOf(ws, 'council').s, coopS: cc.s, coopWS: cw.s,   // 並べ替え用
        exp3: n(function (w) { return live(w) && typeof w.vLeft === 'number' && w.vLeft >= 0 && w.vLeft <= lim; }),
        expired: n(function (w) { return live(w) && typeof w.vLeft === 'number' && w.vLeft < 0; }),
        applying: n(function (w) { return live(w) && (w.vSt === '申請中' || w.vSt === '追加資料対応'); })
      };
    });
  };

  /**
    集計の行に、画面で保存した情報（会社のメール・担当者・メモ）を重ねる。住所・電話・代表者は PF の値だけ（PFの項目は画面で入力しない）。
    メモは追記型（memos：{id, text, by, at} の配列）。以前の1つの文章のメモ（memo）は、先頭の1件として読み替える。
  */
  C.merge = function (row, rec) {
    rec = rec || {};
    const pick = function (a, b) { return String(a == null ? '' : a).trim() ? String(a).trim() : b; };
    const memos = Array.isArray(rec.memos) ? rec.memos : (String(rec.memo || '').trim() ? [{ id: 'old', text: String(rec.memo).trim(), by: '', at: '' }] : []);
    return Object.assign({}, row, {
      adr: row.pfAdr || '', tel: row.pfTel || '', rep: row.pfRep || '', mail: pick(rec.mail, ''), code: row.code || '', memos: memos,
      arrears: C.ARREARS.indexOf(String(rec.arrears || '').trim()) >= 0 ? String(rec.arrears).trim() : '不明', caution: String(rec.caution == null ? '' : rec.caution).trim(),
      contacts: Array.isArray(rec.contacts) ? rec.contacts : []
    }, { contactsN: Array.isArray(rec.contacts) ? rec.contacts.length : 0, memoN: memos.length });
  };

  /** メモの入力検査と作成。by＝書いた人（名前またはメール）、at＝日時（ISO文字列） */
  /**
    就業者詳細の「退職予定日」「退職日」。管理表の列は「退職日」1つ（PF）なので、状況から振り分ける。
    退職済 → 退職日／退職済でなく退職日が基準日より後 → 退職予定日（企業ページの「退職予定者」と同じ判定）。today は管理表と同じ書式
  */
  C.retDates = function (w, today) {
    const d = String((w && w.retD) || '').trim();
    if (!w || !d) return { plan: '', done: '' };
    if (w.st === '退職済') return { plan: '', done: d };
    return d > String(today || '') ? { plan: d, done: '' } : { plan: '', done: '' };
  };

  C.validMemo = function (text) { return String(text || '').trim() ? '' : 'メモの内容を入力してください'; };
  C.makeMemo = function (o) { return { id: 'n' + Date.now().toString(36) + Math.floor(Math.random() * 1000), text: String(o.text || '').trim(), by: String(o.by || '').trim().toLowerCase(), name: String(o.name || '').trim(), at: o.at || '' }; };
  /** メモを消せる人：書いた本人と管理者 */
  C.canDeleteMemo = function (m, email, isAdmin) { return !!isAdmin || (!!m.by && String(m.by).toLowerCase() === String(email || '').toLowerCase()); };

  /** 担当者の入力検査。問題があれば理由、なければ空 */
  C.validContact = function (c) {
    if (!String(c.name || '').trim()) return '担当者名を入力してください';
    if (c.mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(c.mail).trim())) return 'メールアドレスの形式が正しくありません';
    return '';
  };
  C.makeContact = function (o) {
    return { id: o.id || 'k' + Date.now().toString(36) + Math.floor(Math.random() * 1000), name: String(o.name || '').trim(), role: String(o.role || '').trim(),
      tel: String(o.tel || '').trim(), mail: String(o.mail || '').trim() };
  };
  /** 書類・メールの送付先に選べる候補（メールアドレスがある担当者と、会社のメールアドレス） */
  C.sendOptions = function (row) {
    const out = (row.contacts || []).filter(function (c) { return c.mail; }).map(function (c) { return { label: c.name + (c.role ? '（' + c.role + '）' : '') + '　' + c.mail, mail: c.mail }; });
    if (row.mail) out.push({ label: '会社の代表アドレス　' + row.mail, mail: row.mail });
    return out;
  };

  /**
    就業者の一覧を開く種類ごとに絞る。kind: working（在籍中）/ planned（就業前）/ retired（退職済）/ retPlan（退職予定）/ all（累計）/ exp3（ビザ期限3か月以内）/ visa（ビザの要対応）
    ws は1社分の就業者。today は基準日。
  */
  C.pick = function (ws, kind, today) {
    const lim = C.limit3m(today), live = function (w) { return w.st !== '退職済'; };
    const f = {
      working: function (w) { return w.st === '在籍中'; },
      retiredY: function (w) { return w.st === '退職済' && String(w.retD || '').slice(0, 4) === String(today || '').slice(0, 4); },
      retiredP: function (w) { return w.st === '退職済' && String(w.retD || '').slice(0, 4) !== String(today || '').slice(0, 4); },
      planned: function (w) { return w.st === '就業前'; }, retired: function (w) { return w.st === '退職済'; },
      retPlan: function (w) { return live(w) && w.retD && today && String(w.retD) > today; }, all: function () { return true; },
      exp3: function (w) { return live(w) && typeof w.vLeft === 'number' && w.vLeft >= 0 && w.vLeft <= lim; },
      visa: function (w) { return live(w) && ((typeof w.vLeft === 'number' && w.vLeft <= lim) || w.vSt === '申請中' || w.vSt === '追加資料対応'); }
    }[kind] || function () { return false; };
    const order = { '在籍中': 0, '就業前': 1, '退職済': 2 };
    return ws.filter(f).sort(function (a, b) {
      if (kind === 'exp3' || kind === 'visa') return (typeof a.vLeft === 'number' ? a.vLeft : 9999) - (typeof b.vLeft === 'number' ? b.vLeft : 9999) || String(a.n).localeCompare(String(b.n), 'ja');
      return order[a.st] - order[b.st] || String(a.n).localeCompare(String(b.n), 'ja');
    });
  };

  /** ビザの要対応の理由（ビザ管理のデータから。書類の判定（VISAチェック）の結果ではない） */
  C.visaReasons = function (w, today) {
    const r = [], lim = C.limit3m(today);
    if (w.st === '退職済') return r;
    if (typeof w.vLeft === 'number') {
      if (w.vLeft < 0) r.push('在留期限が切れています（' + (-w.vLeft) + '日経過）');
      else if (w.vLeft <= 30) r.push('在留期限まで' + w.vLeft + '日（30日以内）');
      else if (w.vLeft <= lim) r.push('在留期限まで' + w.vLeft + '日（3か月以内）');
    }
    if (w.vSt === '申請中') r.push('ビザ申請中');
    if (w.vSt === '追加資料対応') r.push('追加資料の対応が必要');
    return r;
  };

  /** 絞り込み欄の選択肢（行に含まれる値。「、」でつないだ複数の値も1つずつに分ける） */
  C.options = function (rows, key) {
    return uniq([].concat.apply([], rows.map(function (r) { return String(r[key] || '').split('、'); })));
  };

  /** 検索語に合う企業名か（空白・全角半角・大文字小文字・「株式会社」「(株)」の違いは同一視） */
  C.matchName = function (name, q) {
    const s = simple(q);
    if (!s) return true;
    if (simple(name).indexOf(s) >= 0) return true;
    const L = TK.reportLogic;
    if (L && L.normCompany) { const a = L.normCompany(name), b = L.normCompany(q); if (b && a.indexOf(b) >= 0) return true; }
    return false;
  };

  /**
    条件に合う企業を並べて返す。f = { q, ind, area, sales, cs, coord, showEmpty, risk, sort:{k,d} }
      showEmpty: false（既定）なら、在籍中・就業前の就業者がいない企業（退職者だけ）は出さない
      risk     : true ならビザ期限3か月以内・期限切れ・申請中のいずれかがある企業だけ
  */
  C.query = function (rows, f) {
    f = f || {};
    let items = (rows || []).filter(function (r) {
      if (!f.showEmpty && r.active + r.pre === 0) return false;
      if (f.risk && !(r.exp3 || r.expired || r.applying)) return false;
      if (f.council && r.council.s !== f.council) return false;
      if (f.coop && r.coop.s !== f.coop) return false;
      if (f.coopW && r.coopW.s !== f.coopW) return false;
      if (f.info && r.infoS !== f.info) return false;
      if (f.arrears && r.arrears !== f.arrears) return false;
      if (!C.matchName(r.name, f.q) && !(r.code && simple(f.q) && simple(r.code).indexOf(simple(f.q)) >= 0)) return false;
      return ['ind', 'area', 'sales', 'cs', 'coord'].every(function (k) { return !f[k] || String(r[k] || '').split('、').indexOf(f[k]) >= 0; });
    });
    if (f.sort && f.sort.k) {
      const k = f.sort.k, d = f.sort.d < 0 ? -1 : 1;
      items = items.slice().sort(function (a, b) {
        const x = a[k], y = b[k];
        if (typeof x === 'number' && typeof y === 'number') return (x - y) * d || String(a.name).localeCompare(String(b.name), 'ja');
        const ex = x === '' || x == null, ey = y === '' || y == null;
        if (ex && !ey) return 1;        // 空欄は昇順でも降順でも最後
        if (!ex && ey) return -1;
        return String(x).localeCompare(String(y), 'ja', { numeric: true }) * d || String(a.name).localeCompare(String(b.name), 'ja');
      });
    }
    return items;
  };
})();
