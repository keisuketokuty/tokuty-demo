/*
  報告書作成の判定・文面づくり（画面に依存しない部分）。node でもテストできる（tests/report.test.js）。
  ※ 癖の学習・文章作成は、いまは簡易ルールによる「仮の動作」。AI連携後は api.js 側で本物のAIに差し替える。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  const L = (TK.reportLogic = {});

  /* ---- 企業名・人名の正規化（スペース・株式会社・大文字小文字などの違いを同一視する） ---- */
  const CORP = ['株式会社', '(株)', '有限会社', '(有)', '合同会社', '(合)', '合資会社', '合名会社', '一般社団法人', '一般財団法人',
    '公益社団法人', '公益財団法人', '医療法人社団', '医療法人財団', '医療法人', '社会福祉法人', '特定非営利活動法人', '学校法人', 'coltd'];
  L.normCompany = function (s) {
    let t = String(s == null ? '' : s).normalize('NFKC').toLowerCase();
    t = t.replace(/[\s　・\-‐‑–—_.,，、．。]/g, '');   // 空白・区切り記号を除く
    const stripped = CORP.reduce(function (x, c) { return x.split(c.replace(/[.\s]/g, '')).join(''); }, t);
    return stripped || t;                                  // 「株式会社」だけ等で空になる場合は元の形を使う
  };
  L.normPerson = function (s) { return String(s == null ? '' : s).normalize('NFKC').toUpperCase().replace(/[\s　・.\-]/g, ''); };

  /** 複数名の入力を分ける。区切りは「、」「,」「；」「改行」（人名の中のスペースでは分けない）。重複は除く */
  L.splitList = function (s) {
    const seen = {};
    return String(s == null ? '' : s).split(/[\n\r,，、;；]+/).map(function (x) { return x.trim(); })
      .filter(function (x) { if (!x || seen[x]) return false; seen[x] = true; return true; });
  };

  /** 既存フォルダ名の中から、同じ企業とみなせるものを探す。なければ null */
  L.matchFolder = function (company, folders) {
    const key = L.normCompany(company);
    if (!key) return null;
    for (let i = 0; i < folders.length; i++) if (L.normCompany(folders[i]) === key) return folders[i];
    return null;
  };

  /* ---- 月・日付 ---- */
  /** 「12」「12月」「２０２６年１２月」「2026/12」→ { month, year, label }。読み取れなければ null */
  L.parseMonth = function (s) {
    const t = String(s == null ? '' : s).normalize('NFKC').trim();
    let m = /(\d{4})\s*(?:年|\/|-|\.)\s*(\d{1,2})/.exec(t), y = null, mo = null;
    if (m) { y = Number(m[1]); mo = Number(m[2]); }
    else if ((m = /^(\d{1,2})\s*月?$/.exec(t))) mo = Number(m[1]);
    else if ((m = /(\d{1,2})\s*月/.exec(t))) mo = Number(m[1]);
    if (!mo || mo < 1 || mo > 12) return null;
    return { month: mo, year: y, label: (y ? y + '年' : '') + mo + '月' };
  };
  /**
    就業者詳細の「定期面談」表の行（1月〜12月）。就業者面談日は管理表の m01〜m12。報告書を保存してあれば、その月の日付を
    ドキュメントのリンクにする。管理表の日付が空で、報告書だけある月は、報告書の面談日を出す。月が同じ報告書が複数あれば、面談日の新しいもの。
    reports：[{ month, date, url, creator }]（新しい順でなくてもよい）
  */
  L.mtgRows = function (w, reports) {
    const by = {};
    (reports || []).slice().sort(function (a, b) { return String(a.date || '').localeCompare(String(b.date || '')); }).forEach(function (r) {
      const mo = L.parseMonth(r.month) || L.parseMonth((r.date || '').slice(5, 7) + '月');
      if (mo) by[mo.month] = r;   // 面談日の古い順に入れるので、最後（最新）が残る
    });
    const rows = [];
    for (let m = 1; m <= 12; m++) {
      const k = 'm' + ('0' + m).slice(-2), r = by[m], own = w ? String(w[k] || '') : '';
      rows.push({ m: m, k: k, label: m + '月', date: own || (r ? r.date : ''), url: r && /^https?:[/][/]/.test(r.url || '') ? r.url : '', creator: r ? (r.creator || '') : '', mock: !!(r && r.mock) });
    }
    return rows;
  };
  /** 面談日（YYYY/MM/DD）→ 管理表の月別列のキー（m01〜m12）。日付でなければ null */
  L.monthKeyOf = function (ymd) {
    const m = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(ymd || '');
    if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return null;
    return 'm' + m[2];
  };

  /* ---- 送信する内容 ---- */
  L.docTitle = function (f, monthLabel) {
    const j = function (s) { return L.splitList(s).join('・'); };           // 複数名は「・」でつなぐ
    return [f.company, j(f.worker), monthLabel || f.month, '定期面談報告書', j(f.code)].filter(Boolean).join('_').replace(/[\\/:*?"<>|]/g, '');
  };
  const esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  /** Slackへの投稿文。確認先のCSをメンションする */
  L.slackText = function (f, cs, link) {
    return (cs ? '<@' + cs.slack + '>\n' : '') + 'お疲れ様です。\n' + esc(f.company) + '　' + esc(L.splitList(f.worker).join('、')) + 'の定期面談報告書になります。\nご確認ください。\n' + link;
  };
  L.SIGNATURE = [
    '------------------------------------------------',
    'トクティー株式会社',
    'カスタマーサクセス部　就業者サポートチーム',
    '住所：〒105-0022',
    '東京都港区芝大門２丁目９−１６ Daiwa 芝大門ビル 5階',
    '電話番号：03-5422-1847',
    'FAX：03-5843-8927',
    'Tokuty: https://corp.tokuty.jp/',
    '------------------------------------------------'
  ].join('\n');
  L.mailBody = function (company, creator) {
    return company + '\nご担当者様\n\nお世話になっております。\nトクティー株式会社カスタマーサクセスチームの' + creator + 'です\n\n' +
      '弊社が実施した定期面談におけるフォロー状況についてご報告いたします。\n報告書を添付いたしましたので、ご確認いただけますと幸いです。\n\n' +
      '引き続き、よろしくお願い申し上げます。\n\n\n' + L.SIGNATURE;
  };
  /** 自分のPCのメーラーを開くリンク（mailto）。添付は付けられない */
  L.mailtoUrl = function (to, subject, body) {
    return 'mailto:' + encodeURIComponent(to || '').replace(/%40/g, '@').replace(/%2C/gi, ',') +
      '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body.replace(/\r?\n/g, '\r\n'));
  };
  L.validEmail = function (s) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || '').trim()); };

  /* ---- 管理表の該当者を探す ---- */
  /** 複数名（名前のリストとコードのリスト）それぞれの該当者を探す。{ list: [就業者], problems: [理由] } */
  L.resolveWorkers = function (workers, company, names, codes) {
    const list = [], problems = [], has = function (w) { return list.some(function (x) { return x.id === w.id; }); };
    const add = function (w) { if (!has(w)) list.push(w); };
    (codes || []).forEach(function (c) {
      const w = workers.filter(function (x) { return x.id === c; })[0];
      if (w) add(w); else problems.push('ユニークコード「' + c + '」の就業者が見つかりません');
    });
    (names || []).forEach(function (n) {
      const np = L.normPerson(n);
      if (list.some(function (w) { return L.normPerson(w.n) === np; })) return;     // コードで決まった人は重ねて探さない
      const r = L.findWorkers(workers, company, n, '');
      if (r.matches.length === 1) add(r.matches[0]);
      else problems.push(n + '：' + (r.matches.length > 1 ? '同じ企業名・就業者名の行が複数あります（ユニークコードを入れてください）'
        : r.nameOnly ? '就業者名は一致しましたが、企業名が違います' : '管理表に見つかりません'));
    });
    return { list: list, problems: problems };
  };

  /** ユニークコード（就業者ID）→ なければ 企業名＋就業者名 で探す。{ matches, nameOnly } */
  L.findWorkers = function (workers, company, worker, code) {
    const c = String(code || '').trim();
    if (c) {
      const byId = workers.filter(function (w) { return w.id === c; });
      if (byId.length) return { matches: byId, nameOnly: 0 };
    }
    const nc = L.normCompany(company), np = L.normPerson(worker);
    if (!np) return { matches: [], nameOnly: 0 };
    const byName = workers.filter(function (w) { return L.normPerson(w.n) === np; });
    return { matches: nc ? byName.filter(function (w) { return L.normCompany(w.co) === nc; }) : [], nameOnly: byName.length };
  };

  /* ---- 癖（文体）の学習：簡易ルール ---- */
  const PHRASES = ['お世話になっております', 'お疲れ様です', 'ご報告いたします', 'ご報告します', 'ご確認ください', 'ご確認いただけますと幸いです',
    '引き続き', 'いただきました', 'いただいております', '確認できました', '問題ありません', '特に問題', '良好です', '順調です',
    'とのことです', '様子です', '見受けられます', 'ご安心ください', 'サポートしてまいります', 'フォローしてまいります',
    'お話がありました', '共有いただきました', '懸念', '改善', '今後も', 'よろしくお願いいたします', 'よろしくお願い申し上げます'];
  const POLITE = /(です|ます|ました|ません|でした|ください|ございます|いたします|ましょう|ませんでした)$/;
  const PLAIN = /(だ|である|した|する|ない|たい|った|いる|れた)$/;
  function sentences(t) { return String(t).replace(/\r/g, '').split(/[。！？!?\n]/).map(function (s) { return s.trim(); }).filter(function (s) { return s.length > 1; }); }

  /** 過去の報告書の文章（複数）から、文末・よく使う表現・文の長さ・箇条書きの癖を取り出す */
  L.analyzeStyle = function (texts) {
    const text = texts.join('\n'), ss = sentences(text);
    let pol = 0, pln = 0, len = 0;
    ss.forEach(function (s) { len += s.length; if (POLITE.test(s)) pol++; else if (PLAIN.test(s)) pln++; });
    const phrases = PHRASES.map(function (p) { return { p: p, n: text.split(p).length - 1 }; }).filter(function (x) { return x.n > 0; })
      .sort(function (a, b) { return b.n - a.n; }).slice(0, 8);
    const lines = text.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    const count = function (re) { return lines.filter(function (l) { return re.test(l); }).length; };
    const bulletKinds = ['・', '●', '-', '*'].map(function (b) { return { b: b, n: count(new RegExp('^' + b.replace(/[-*]/, '\\$&') + '\\s*\\S')) }; }).sort(function (a, b) { return b.n - a.n; });
    const bullet = bulletKinds[0].n >= 2 ? bulletKinds[0].b : '';
    const heading = count(/^■/) >= 2 ? '■' : count(/^【.+】/) >= 2 ? '【' : '';
    return { sentences: ss.length, politeRatio: pol + pln ? pol / (pol + pln) : null, phrases: phrases, avgLen: ss.length ? Math.round(len / ss.length) : 0, bullet: bullet, heading: heading };
  };
  L.styleSummary = function (p) {
    if (!p || !p.sentences) return [];
    const out = [];
    if (p.politeRatio != null) out.push('文末：' + (p.politeRatio >= 0.5 ? 'です・ます調' : 'だ・である調') + '（' + Math.round(Math.max(p.politeRatio, 1 - p.politeRatio) * 100) + '%）');
    out.push('1文の長さ：平均 ' + p.avgLen + ' 文字');
    if (p.phrases.length) out.push('よく使う表現：' + p.phrases.map(function (x) { return x.p + '（' + x.n + '回）'; }).join('、'));
    return out;
  };

  /* ---- レポート本文の仮作成（メモと添付の文章から、学習した癖に寄せて組み立てる） ---- */
  function polish(s, polite) {
    let t = String(s).trim().replace(/^[・●■\-*\d.)）\s]+/, '').trim();
    if (!t) return '';
    t = polite ? t.replace(/(だ|である)(?=[。！？!?]?$)/, 'です') : t.replace(/です(?=[。！？!?]?$)/, 'だ');
    return /[。！？!?]$/.test(t) ? t : t + '。';
  }
  /*
    報告書の形式（ユーザー提示）:
      企業名 / 2026年11月 / （空行）/ 活動内容 / 就業者名 / （空行）/ 【ヒアリング内容】
      仕事面 / 生活面 / 健康面 / 日本語の勉強 / 悩み・相談事 … 各項目は、見出しの次の行に文章（段落）
  */
  L.SECTIONS = [
    // key, 見出し, メモ内で見出しとして書ける名前, 振り分けのキーワード（同点のときは上にあるものを優先）
    { k: 'concerns', title: '悩み・相談事', names: ['悩み・相談事', '悩み・相談', '悩み', '相談事', '相談'], kw: ['悩み', '相談', '免許', '自動車学校', '教習', '費用', '返済', '立て替え', '不安', '心配', '困って', '希望'] },
    { k: 'japanese', title: '日本語の勉強', names: ['日本語の勉強', '日本語'], kw: ['日本語', '勉強', '日常会話', '会話', '検定', 'JLPT', '試験', 'N1', 'N2', 'N3', 'N4', 'N5'] },
    { k: 'health', title: '健康面', names: ['健康面', '健康'], kw: ['健康', '体調', '元気', '病気', '怪我', 'けが', '病院', '風邪', '睡眠'] },
    { k: 'life', title: '生活面', names: ['生活面', '生活'], kw: ['休日', 'アパート', '寮', '友人', '友達', '生活', '食事', '買い物', '家族', '出かけ', '趣味', '近所', '部屋', '住んで'] },
    { k: 'work', title: '仕事面', names: ['仕事面', '仕事'], kw: ['仕事', '会社', '社長', '勤務', '残業', '休み', '給料', '収入', '職場', '上司', '同僚', '業務', '忙し', '働'] }
  ];
  const PLACEHOLDER = '（メモに記載がありません。必要に応じて入力してください）';
  /** 1文を、見出し指定（「健康面：…」）またはキーワードで項目に振り分ける。決められなければ null */
  function classify(s) {
    const m = /^\s*([^:：\s]{1,10})\s*[:：]\s*(.*)$/.exec(s);
    if (m) {
      const sec = L.SECTIONS.filter(function (x) { return x.names.indexOf(m[1]) >= 0; })[0];
      if (sec) return { k: sec.k, text: m[2] };
    }
    let best = null, bestN = 0;
    L.SECTIONS.forEach(function (x) {
      const n = x.kw.filter(function (w) { return s.indexOf(w) >= 0; }).length;
      if (n > bestN) { best = x.k; bestN = n; }
    });
    return best ? { k: best, text: s } : null;
  }
  /** f: {company, worker, month, date(YYYY/MM/DD), memo}。sources: [{name, text}] */
  L.buildReport = function (f, profile, sources) {
    const p = profile && profile.sentences ? profile : {};
    const polite = p.politeRatio == null ? true : p.politeRatio >= 0.5;
    const mo = L.parseMonth(f.month), year = (mo && mo.year) || (/^(\d{4})\//.exec(f.date || '') || [])[1];
    const label = mo ? (year ? year + '年' : '') + mo.month + '月' : (f.month || '');
    const names = f.workers && f.workers.length ? f.workers : L.splitList(f.worker);
    const blocks = names.map(function (n) { return { name: n, key: L.normPerson(n), lines: [] }; });
    // メモの振り分け：「就業者名だけの行」（【】・：付きも可）で担当の就業者が切り替わる。それより前の行は全員に共通
    //   「共通」だけの行で共通に戻る。「名前：内容」と1行で書くと、その行だけがその人の内容になる（「共通：内容」も同様）
    const COMMON = { key: L.normPerson('共通'), lines: [] }, common = COMMON.lines;
    const find = function (s) { const k = L.normPerson(s); return k === COMMON.key ? COMMON : (k ? blocks.filter(function (b) { return b.key === k; })[0] : null) || null; };
    let cur = COMMON;
    String(f.memo || '').split(/\r?\n/).forEach(function (line) {
      let t = find(line.replace(/[【】\[\]]/g, '').replace(/[:：]\s*$/, '').trim());
      if (t) { cur = t; return; }
      const m = /^\s*[【\[]?([^:：【】\[\]]{1,40})[】\]]?\s*[:：]\s*(.+)$/.exec(line);
      if (m && (t = find(m[1]))) { m[2].split('。').forEach(function (s) { t.lines.push(s); }); return; }
      line.split('。').forEach(function (s) { cur.lines.push(s); });
    });
    const srcLines = [];
    (sources || []).forEach(function (s) { if (s.text) sentences(s.text).slice(0, 40).forEach(function (x) { srcLines.push(x.slice(0, 120)); }); });
    const out = [f.company, label];
    blocks.forEach(function (b) {
      const by = {}, rest = [];
      L.SECTIONS.forEach(function (x) { by[x.k] = []; });
      const put = function (raw, fromFile) {
        const c = classify(raw), t = polish(c ? c.text : raw, polite);
        if (!t) return;
        if (c) by[c.k].push(t); else if (!fromFile) rest.push(t);   // 添付の文章で振り分けられないものは入れない（ノイズになるため）
      };
      common.concat(b.lines).forEach(function (s) { put(s, false); });
      srcLines.forEach(function (s) { put(s, true); });
      out.push('', '活動内容', b.name, '', '【ヒアリング内容】');
      L.SECTIONS.slice().reverse().forEach(function (x) {            // 並びは 仕事面 → 生活面 → 健康面 → 日本語 → 悩み
        out.push(x.title, by[x.k].length ? by[x.k].join('') : PLACEHOLDER, '');
      });
      if (rest.length) out.push('その他（どの項目か判断できなかった内容です）', rest.join(''), '');
      out.pop();
    });
    return out.join('\n');
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})();
