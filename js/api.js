/*
  データの入り口（アダプタ層）。画面はここ（TK.api）だけを通してデータを取る・保存する。

  いまの状態（開発中）
    - PFのデータ：架空データを返す（読み取り専用）
    - 手入力した内容（セルの直接入力・追加した行）：このブラウザの中にだけ保存する（localStorage）
      → 他の人の画面には出ない。クラウドDBを入れるときに、保存先をここで差し替える。
  トクティーPFのAPIにつなぐ作業は「開発の最後」に行う。そのときは getWorkers の取得元を差し替える（画面側は変更しない）。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  const KEY = 'tk.local.v1';

  function load() {
    const s = TK.store.get(KEY, null);
    return { edits: s && s.edits && typeof s.edits === 'object' ? s.edits : {}, added: s && Array.isArray(s.added) ? s.added : [] };
  }
  function save(L) { TK.store.set(KEY, L); }
  /** 保存用の複製。画面専用の印と自動計算項目は保存しない */
  function clean(w) {
    const o = {};
    Object.keys(w).forEach(function (k) {
      if (k.charAt(0) === '_' || k === 'manual') return;
      if (TK.COLMAP[k] && TK.COLMAP[k].own === 'calc') return;
      o[k] = w[k];
    });
    return o;
  }

  /* 報告書リンクの保存（localStorage）。全社で見られるようにするには、クラウドDBに差し替える */
  const RKEY = 'tk.reports.v1';
  function loadReports() { const s = TK.store.get(RKEY, []); return Array.isArray(s) ? s : []; }
  function saveReports(a) { TK.store.set(RKEY, a); }
  function reportsByWorker() {
    const by = {};
    loadReports().forEach(function (r) { (by[r.workerId] = by[r.workerId] || []).push(r); });
    return by;
  }
  /** 新しい順（面談日 → 保存日時）に並べ、最新のリンクを repLink に入れる */
  function attach(w, list) {
    const a = (list || []).slice().sort(function (x, y) { return String(y.date).localeCompare(String(x.date)) || String(y.savedAt).localeCompare(String(x.savedAt)); });
    w._reports = a;
    w.repLink = a.length ? a[0].url : '';
  }

  const UKEY = 'tk.users.v1', UURL = 'tk.users.appurl', UINV = 'tk.users.invited';
  const CKEY = 'tk.columns.v1';
  function loadCols() { const s = TK.store.get(CKEY, []); return Array.isArray(s) ? s : []; }
  function saveCols(a) { TK.store.set(CKEY, a); }

  TK.api = {
    /** 就業者の全件。返す形：{ source, label, today, workers }。手入力の行が先頭に並ぶ */
    getWorkers: function () {
      const today = TK.today(), L = load();
      const base = TK.buildMock(150);
      base.forEach(function (w) {
        w.manual = false; w._ed = {};
        const e = L.edits[w.id] || {};
        Object.keys(e).forEach(function (k) {
          if (TK.COLMAP[k] && TK.COLMAP[k].own === 'manual') { w[k] = e[k]; w._ed[k] = true; } // PFの項目への上書きは受け付けない
        });
      });
      const added = L.added.map(function (w) { w.manual = true; w._ed = {}; return w; });
      const rows = TK.prep(added.concat(base), today);
      const by = reportsByWorker();
      rows.forEach(function (w) { attach(w, by[w.id]); });            // 保存済みの報告書リンクを、就業者ごとに付ける
      return Promise.resolve({ source: 'mock', label: '架空データ（開発用）', today: today, workers: rows, companies: base.companies || {} });   // companies＝PFの企業マスタ（雇用主名 → 企業情報）
    },

    /** 報告書リンクの保存（ユニークコード＝就業者IDで就業者に結びつける）。保存先は、いまはこのブラウザのみ */
    reports: {
      /** 保存する。同じ就業者・同じドキュメント名・同じ面談日は上書き（二重送信で増えない） */
      add: function (recs) {
        const all = loadReports(), keyOf = function (r) { return [r.workerId, r.title, r.date].join('|'); };
        const keys = {}; recs.forEach(function (r) { keys[keyOf(r)] = true; });
        saveReports(all.filter(function (r) { return !keys[keyOf(r)]; }).concat(recs));
      },
      remove: function (id) { saveReports(loadReports().filter(function (r) { return r.id !== id; })); },
      /** 就業者に、保存済みの報告書（新しい順）と最新リンクを付け直す */
      attach: function (w) { attach(w, reportsByWorker()[w.id]); }
    },

    /**
      追加した列の定義の保存（localStorage）。scope が 'all' の列は本来「全員に表示」だが、保存先がこのブラウザのため、
      いまは他の人の画面には出ない（クラウドDBに差し替えると全員に出る）。'me' の列は、作った本人のメールアドレスの人だけに見える。
    */
    columns: {
      /** そのユーザーに見える列の定義 */
      list: function (email) { return TK.colLogic.visibleFor(loadCols(), email); },
      add: function (def) { const a = loadCols(); a.push(def); saveCols(a); },
      remove: function (key) { saveCols(loadCols().filter(function (d) { return d.k !== key; })); }
    },

    /**
      ユーザ管理（ページで登録した人）の保存（localStorage）。固定の登録（config.local.js）とは別に持つ。
      保存先がこのブラウザのため、他のPC・他の人には届かない（クラウドDBに差し替えると、招待した人がどこからでも入れる）。
    */
    users: {
      list: function () { const s = TK.store.get(UKEY, []); return Array.isArray(s) ? s : []; },
      add: function (u) { const a = this.list(); a.push(u); TK.store.set(UKEY, a); },
      update: function (mail, patch) {
        const k = String(mail).trim().toLowerCase();
        TK.store.set(UKEY, this.list().map(function (u) { return u.email === k ? Object.assign({}, u, patch) : u; }));
      },
      remove: function (mail) { const k = String(mail).trim().toLowerCase(); TK.store.set(UKEY, this.list().filter(function (u) { return u.email !== k; })); },
      /** 招待のURLのもとになる「このシステムのURL」。保存した値 → 設定（TK.CONFIG.appUrl）→ 公開先で開いているURL の順 */
      appUrl: function () {
        const saved = TK.store.get(UURL, '');
        if (saved) return saved;
        if (TK.CONFIG.appUrl) return TK.CONFIG.appUrl;
        return /^https?:$/.test(location.protocol) ? location.href.replace(/[?#].*$/, '') : '';
      },
      /** 招待メールを作った日（メール → 日付）。固定の登録の人も含む */
      invited: function () { const s = TK.store.get(UINV, {}); return s && typeof s === 'object' ? s : {}; },
      markInvited: function (mail, date) { const m = this.invited(); m[String(mail).trim().toLowerCase()] = date; TK.store.set(UINV, m); },
      setAppUrl: function (u) { TK.store.set(UURL, String(u || '').trim()); },
      /** 固定の登録（config.local.js）＋ページで登録した人 を、ログイン・マイページが使う TK.ADMINS・TK.STAFF に反映する（何度呼んでもよい） */
      apply: function () {
        TK.BASE = TK.BASE || { admins: (TK.ADMINS || []).slice(), staff: (TK.STAFF || []).slice() };
        const m = TK.userLogic.merge(TK.BASE.admins, TK.BASE.staff, this.list());
        TK.ADMINS = m.admins; TK.STAFF = m.staff;
        return m;
      }
    },

    /**
      企業ごとの、このシステムで入力する情報の保存（localStorage。キー＝雇用主名）。**全社で共有する情報**（ユーザー指示）：
        会社のメール・担当者（複数名）・メモ（追記型：書いた人と日時が残る）・協力確認書の日付（企業・就業者ごと）。
      企業そのもの（住所・代表者・電話・初めて受け入れた日など）は、トクティーPFの企業情報から自動で取得する（ここでは入力しない）。
      いまは保存先がこのブラウザのため、他のPC・他の人には届かない。**クラウドDBに差し替えると、そのまま全社で共有できる**（画面側は変えない）。
    */
    /** 就業者ごとのメモ（全社で共有する情報。企業のメモと同じ追記型。キー＝就業者ID）。保存先はいまはこのブラウザ（クラウドDBに差し替えると共有できる） */
    workerMemos: {
      all: function () { const s = TK.store.get('tk.wmemos.v1', {}); return s && typeof s === 'object' && !Array.isArray(s) ? s : {}; },
      get: function (id) { const a = this.all()[id]; return Array.isArray(a) ? a : []; },
      add: function (id, m) { const a = this.all(); a[id] = (Array.isArray(a[id]) ? a[id] : []).concat([m]); TK.store.set('tk.wmemos.v1', a); },
      remove: function (id, mid) { const a = this.all(); a[id] = (Array.isArray(a[id]) ? a[id] : []).filter(function (m) { return m.id !== mid; }); TK.store.set('tk.wmemos.v1', a); }
    },

    /**
      リファラルの登録（全社で共有する情報。ユニークコード・紹介企業・紹介者名。紹介月はコードの就業者から自動で決まるので保存しない）。
      保存先はいまはこのブラウザ（クラウドDBに差し替えると共有できる）。rec：{ id, code, co, by, at }
    */
    referrals: {
      all: function () { const a = TK.store.get('tk.referrals.v1', []); return Array.isArray(a) ? a : []; },
      save: function (a) { TK.store.set('tk.referrals.v1', a); },
      add: function (rec) { const a = this.all(); a.push(Object.assign({ id: 'RF-' + Date.now().toString(36) + Math.floor(Math.random() * 1000), at: new Date().toISOString() }, rec)); this.save(a); },
      update: function (id, patch) { this.save(this.all().map(function (r) { return r.id === id ? Object.assign({}, r, patch) : r; })); },
      remove: function (id) { this.save(this.all().filter(function (r) { return r.id !== id; })); },
      byCode: function (code) { const c = TK.referLogic.normCode(code); return c ? this.all().filter(function (r) { return TK.referLogic.normCode(r.code) === c; })[0] || null : null; }
    },

    companies: {
      all: function () { const s = TK.store.get('tk.companies.v1', {}); return s && typeof s === 'object' && !Array.isArray(s) ? s : {}; },
      get: function (name) { return this.all()[name] || {}; },
      set: function (name, patch) { const a = this.all(); a[name] = Object.assign({}, a[name] || {}, patch); TK.store.set('tk.companies.v1', a); },
      addMemo: function (name, m) { const r = this.get(name); this.set(name, { memos: (r.memos || []).concat([m]) }); },
      removeMemo: function (name, id) { const r = this.get(name); this.set(name, { memos: (r.memos || []).filter(function (m) { return m.id !== id; }) }); },
      /** 協力確認書の日付。who＝'company'（企業）または就業者ID。date が空なら消す */
      setCoop: function (name, who, date) {
        const r = this.get(name), w = Object.assign({}, r.coopW || {});
        if (who === 'company') return this.set(name, { coopD: date || '' });
        if (date) w[who] = date; else delete w[who];
        this.set(name, { coopW: w });
      },
      addContact: function (name, c) { const r = this.get(name), list = (r.contacts || []).concat([c]); this.set(name, { contacts: list }); },
      updateContact: function (name, id, patch) { const r = this.get(name); this.set(name, { contacts: (r.contacts || []).map(function (c) { return c.id === id ? Object.assign({}, c, patch) : c; }) }); },
      removeContact: function (name, id) { const r = this.get(name); this.set(name, { contacts: (r.contacts || []).filter(function (c) { return c.id !== id; }) }); }
    },

    /** 1つのセルの入力を保存する */
    saveCell: function (w, k, v) {
      if (!TK.canEdit(w, k)) return false;
      const L = load();
      if (w.manual) {
        const r = L.added.filter(function (x) { return x.id === w.id; })[0];
        if (r) r[k] = v; else L.added.unshift(clean(w));
      } else {
        L.edits[w.id] = L.edits[w.id] || {};
        L.edits[w.id][k] = v;
      }
      save(L);
      if (k === 'risk') { const d = v ? TK.today() : ''; w.riskD = d; this.saveCell(w, 'riskD', d); }   // 退職可能性を入れた日を自動で記録（退職可能性リストの日付）
      if (k === 'tjSt') { const d = v ? TK.today() : ''; w.tjD = d; this.saveCell(w, 'tjD', d); }   // 転職支援ステータスを入れた日を自動で記録（マイページの転職支援数は、この月で数える）
      return true;
    },

    /** 手入力の行を追加する（新しい行が先頭） */
    addWorker: function (w) {
      const L = load();
      L.added.unshift(clean(w));
      save(L);
    },

    /** 手入力の行を削除する（PFの行は削除できない） */
    deleteWorker: function (id) {
      const L = load();
      L.added = L.added.filter(function (x) { return x.id !== id; });
      save(L);
    },

    /** このブラウザに保存した手入力・編集内容をすべて消す */
    resetLocal: function () { save({ edits: {}, added: [] }); }
  };

  /*
    報告書作成タブ用（いまは仮の動作。外部には何も送らない）
    連携を作るときは、下の関数の中身だけを、サーバー側（GAS等）を呼ぶ処理に差し替える。画面側は変えない。
      generate        → AI（Claude API）で、学習した癖・メモ・添付から本文を作る
      findRecipient   → 担当者のGmailの過去メールから企業の送付先を探す
      listCompanyFolders / submit → Drive：企業名のフォルダを探す（なければ作る）→ ドキュメント作成 → 権限（トクティー全員が編集可）
                                    → Slack投稿（確認先をメンション）→ Gmail下書き
  */
  const STYLE_KEY = function (email) { return 'tk.report.style.' + (String(email || '').trim().toLowerCase() || 'default'); };
  const wait = function (v, ms) { return new Promise(function (res) { setTimeout(function () { res(v); }, ms || 400); }); };
  /*
    Slack投稿（ビザ申請管理・就業者の本人書類回収依頼。いまは仮の動作で、何も送らない）
    連携を作るときは、post の中身だけを、サーバー側（Slack の chat.postMessage を呼ぶ処理。トークンはサーバーに置く）に差し替える。
      入力 p：{ channel, main（本文）, follow（main のスレッドに続けて投稿する本文） } → 成功なら { ok: true }、できなければ { ok: false, reason }
    画面は ok のときだけ「投稿済」にする（送っていないのに投稿済にしない）
  */
  TK.api.slack = {
    post: function () { return wait({ ok: false, mock: true, reason: 'Slack連携は、まだ接続していないため送れません（「投稿内容」で確認・コピーして、手で投稿したら「投稿済にする」を押せます）' }, 300); }
  };

  TK.api.report = {
    /** 学習済みの癖（このブラウザに保存。過去の報告書の全文は保存しない）。{ profile, files } または null */
    loadStyle: function (email) { return TK.store.get(STYLE_KEY(email), null); },
    saveStyle: function (email, profile, files) { TK.store.set(STYLE_KEY(email), { profile: profile, files: files }); },
    resetStyle: function (email) { try { localStorage.removeItem(STYLE_KEY(email)); } catch (e) { /* 何もしない */ } },

    /** 本文を作る（仮：簡易ルール）。input: { fields, profile, sources } */
    generate: function (input) { return wait(TK.reportLogic.buildReport(input.fields, input.profile, input.sources), 700); },

    /** 企業の送付先アドレスを探す（仮：まだ探せないので空）。Gmail連携後に、過去メールから探す */
    findRecipient: function () { return wait('', 100); },

    /** 保存先にある企業フォルダの名前一覧（仮：架空データの企業名） */
    listCompanyFolders: function (D) { return TK.uniq(D.workers.map(function (w) { return w.co; })); },

    /** 送信（仮）。実際には、Drive保存・権限設定・Slack投稿・Gmail下書きを行う。いまは「やる予定の内容」を返すだけ */
    submit: function (p) {
      const L = TK.reportLogic, hit = L.matchFolder(p.fields.company, p.folders || []);
      const link = 'https://example.invalid/mock-report/' + Date.now().toString(36);   // 仮のリンク（実在しない）。連携後は作成したドキュメントのURL
      return wait({
        mock: true,
        folder: { name: hit || p.fields.company.trim(), existing: !!hit },
        doc: { title: p.title, url: link, permission: 'トクティーのメンバー全員が編集可能（予定）' },
        slack: { channel: TK.CONFIG.slackChannel, text: L.slackText(p.fields, p.cs, link) },
        mail: { to: p.to, subject: TK.CONFIG.mailSubject, body: L.mailBody(p.fields.company, p.creator.name) }
      }, 900);
    }
  };
})();
