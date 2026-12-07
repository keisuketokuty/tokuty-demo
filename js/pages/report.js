/*
  報告書作成タブ。左：入力 ／ 右：表示（企業名・企業アドレス・本文・送信）。
  このページだけ、入力中に画面全体を描き直さない（入力が途切れるため）。自分の data-r 属性の操作だけを受け持つ。
  外部（Drive・Slack・Gmail・AI）への接続は未実装。TK.api.report（仮の動作）を通すので、あとで差し替えられる。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  TK.pages = TK.pages || {};
  const P = (TK.pages.report = {});
  const h = TK.h, L = TK.reportLogic, api = function () { return TK.api.report; };
  const ME_KEY = 'tk.report.me';

  let D = null;
  const R = {
    me: TK.store.get(ME_KEY, { name: '', email: '' }),
    f: { company: '', worker: '', month: '', date: '', code: '', cs: '', memo: '' },
    samples: [], sources: [],            // 読み込んだファイル [{ name, ok, note, text }]
    style: null,                         // 学習済みの癖 { profile, files }
    body: '', to: '', toTouched: false,
    busy: false, result: null
  };

  /* ---- ファイルの読み取り ---- */
  const TEXT_EXT = ['txt', 'md', 'csv', 'tsv', 'json', 'log', 'html', 'htm'];
  const MAX_BYTES = 5 * 1024 * 1024, MAX_CHARS = 100000;
  const extOf = function (n) { const m = /\.([^.]+)$/.exec(n); return m ? m[1].toLowerCase() : ''; };

  /** .docx（zip）から本文を取り出す。外部ライブラリは使わず、ブラウザ標準の解凍機能を使う */
  async function docxText(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf);
    let e = u8.length - 22;
    while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('zip ではありません');
    const cnt = dv.getUint16(e + 10, true);
    let p = dv.getUint32(e + 16, true);
    for (let i = 0; i < cnt; i++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
      const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen));
      if (name === 'word/document.xml') {
        const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
        let data = u8.subarray(start, start + csize);
        if (method === 8) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
        else if (method !== 0) throw new Error('未対応の圧縮形式です');
        return new TextDecoder().decode(data).replace(/<\/w:p>/g, '\n').replace(/<w:tab\/>/g, '\t').replace(/<w:br[^>]*\/>/g, '\n')
          .replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
      }
      p += 46 + nlen + xlen + clen;
    }
    throw new Error('本文が見つかりません');
  }
  async function readFile(file) {
    const r = { name: file.name, ok: false, note: '', text: '' }, ext = extOf(file.name);
    try {
      if (file.size > MAX_BYTES) r.note = '大きすぎるため読み取りません（5MBまで）';
      else if (TEXT_EXT.indexOf(ext) >= 0) { r.text = (await file.text()).slice(0, MAX_CHARS); r.ok = true; }
      else if (ext === 'docx') { r.text = (await docxText(await file.arrayBuffer())).slice(0, MAX_CHARS); r.ok = true; }
      else r.note = '文章を読み取れない形式です（PDF・画像・Excel等は、AI連携後に対応）';
      if (r.ok && !r.text.trim()) { r.ok = false; r.note = '文章が見つかりませんでした'; }
    } catch (err) { r.note = '読み取りに失敗しました（' + (err && err.message || err) + '）'; }
    return r;
  }

  /* ---- 画面 ---- */
  const field = function (label, inner, req) { return '<label class="fld">' + h(label) + (req ? ' <span class="warn">必須</span>' : '') + inner + '</label>'; };
  const inp = function (k, label, type, req, ph, extra) {
    return field(label, '<input data-r="f" data-k="' + k + '" type="' + (type || 'text') + '" value="' + h(R.f[k]) + '" placeholder="' + h(ph || '') + '" autocomplete="off" ' + (extra || '') + '>', req);
  };

  /** 複数名を入れられる欄（「、」か改行で区切る） */
  const multi = function (k, label, req, ph) {
    return field(label, '<textarea data-r="f" data-k="' + k + '" rows="2" placeholder="' + h(ph) + '" autocomplete="off" style="min-height:62px">' + h(R.f[k]) + '</textarea>' +
      '<span class="dim" style="font-size:11px">複数名の場合は「、」か改行で区切る</span>', req);
  };

  function zone(kind, title, help) {
    return '<div class="dz" data-zone="' + kind + '"><div class="dzt">' + h(title) + '</div><div class="dzh">' + h(help) + '</div>' +
      '<div class="dzb">ここにファイルをドラッグ＆ドロップ' +
      '<div style="margin-top:8px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap">' +
      '<button type="button" class="btn ol sm" data-r="pick" data-v="' + kind + '">ファイルを選ぶ</button>' +
      '<button type="button" class="btn ol sm" data-r="drive" disabled title="Googleドライブとの連携後に使えます">ドライブから選ぶ <span class="ot">準備中</span></button></div></div>' +
      '<input type="file" multiple hidden data-r="file" data-v="' + kind + '" accept=".txt,.md,.csv,.tsv,.json,.log,.html,.htm,.docx,.pdf,.xlsx,.xls,.doc,.png,.jpg,.jpeg">' +
      '<div id="rp-' + kind + '"></div></div>';
  }
  function fileList(arr, kind) {
    if (!arr.length) return '';
    return '<ul class="fl">' + arr.map(function (x, i) {
      return '<li><span class="' + (x.ok ? 'okc' : 'ngc') + '">' + (x.ok ? '✓' : '△') + '</span> ' + h(x.name) +
        (x.ok ? '<span class="dim"> ' + x.text.length + '文字</span>' : '<span class="warn"> ' + h(x.note) + '</span>') +
        ' <button type="button" class="x" data-r="rm" data-v="' + kind + '" data-i="' + i + '" aria-label="外す">✕</button></li>';
    }).join('') + '</ul>';
  }
  function styleBox() {
    const s = R.style, sum = s ? L.styleSummary(s.profile) : [];
    if (!s || !sum.length) return '<div class="dim" style="font-size:12px;margin-top:6px">まだ癖を覚えていません。過去の報告書を読み込ませてください。</div>';
    return '<div class="stylebox"><b>覚えた癖</b>（' + s.files.length + 'ファイル）' +
      '<ul>' + sum.map(function (t) { return '<li>' + h(t) + '</li>'; }).join('') + '</ul>' +
      '<button type="button" class="lk" data-r="stylereset" style="font-size:12px">覚えた癖を消す</button></div>';
  }
  function refresh() {
    const set = function (id, html) { const e = document.getElementById(id); if (e) e.innerHTML = html; };
    set('rp-samples', fileList(R.samples, 'samples')); set('rp-sources', fileList(R.sources, 'sources')); set('rp-style', styleBox());
  }
  function csObj() { return TK.CS_LIST.filter(function (c) { return c.name === R.f.cs; })[0] || null; }
  function missing() {
    const f = R.f, m = [];
    if (!R.me.name.trim()) m.push('作成担当者名');
    if (!L.validEmail(R.me.email)) m.push('作成担当者のアドレス');
    if (!f.company.trim()) m.push('企業名');
    if (!L.splitList(f.worker).length) m.push('就業者名');
    if (!L.parseMonth(f.month)) m.push('月（例：12月）');
    if (!TK.parse(f.date.replace(/-/g, '/'))) m.push('面談日');
    if (!csObj()) m.push('確認先');
    if (!R.body.trim()) m.push('本文');
    return m;
  }
  /** 企業ページに登録した担当者のうち、メールアドレスのある人を宛先の候補にする（企業名は表記ゆれを同一視して探す） */
  let lastPick = null;
  function pickHtml() {
    const key = L.normCompany(R.f.company || ''), all = TK.api.companies.all();
    if (!key) return '';
    const name = Object.keys(all).filter(function (n) { return L.normCompany(n) === key; })[0];
    if (!name) return '';
    const opts = TK.coLogic.sendOptions(TK.coLogic.merge({}, all[name]));
    if (!opts.length) return '';
    return '<label class="fld">登録済みの担当者から宛先を選ぶ（' + h(name) + '）<select data-r="pickto"><option value="">選択してください</option>' +
      opts.map(function (o) { return '<option value="' + h(o.mail) + '"' + (R.to === o.mail ? ' selected' : '') + '>' + h(o.label) + '</option>'; }).join('') + '</select></label>';
  }
  function refreshPreview() {
    const pk = pickHtml(), pe = document.getElementById('rp-pick');
    if (pe && pk !== lastPick) { pe.innerHTML = pk; lastPick = pk; }
    const el = document.getElementById('rp-co'); if (el) el.textContent = R.f.company.trim() || '（企業名を入力してください）';
    const cs = csObj(), pv = document.getElementById('rp-pv');
    if (pv) {
      const link = '（作成したドキュメントのリンク）';
      pv.textContent = 'Slack投稿（チャンネル ' + TK.CONFIG.slackChannel + '）\n' + L.slackText(R.f, cs, link) + '\n\n――――――――――\nメール（下書き）\n宛先：' + (R.to || '（未入力）') +
        '\nタイトル：' + TK.CONFIG.mailSubject + '\n\n' + L.mailBody(R.f.company.trim() || '（企業名）', R.me.name.trim() || '（作成担当者名）');
    }
    const warn = document.getElementById('rp-idwarn');
    if (warn) warn.style.display = cs && !TK.isSlackUserId(cs.slack) ? 'block' : 'none';
    const btn = document.getElementById('rp-send'), m = missing();
    if (btn) { btn.disabled = R.busy || m.length > 0; btn.title = m.length ? '未入力：' + m.join('、') : ''; }
    const mm = document.getElementById('rp-miss'); if (mm) mm.textContent = m.length ? '未入力：' + m.join('、') : '';
  }

  P.page = function (data) {
    D = data;
    // 作成担当者は、ログイン中のアカウントを初期値にする（別の人のアカウントで開いたときは入れ替える）。名前はあとから直せる
    const u = TK.auth && TK.auth.user;
    if (u && String(R.me.email || '').trim().toLowerCase() !== u.email) { R.me = { name: u.name, email: u.email }; TK.store.set(ME_KEY, R.me); }
    return '<div class="top"><div><div class="crumb">報告書作成</div><h1>定期面談の報告書を作る</h1></div></div>' +
      '<div class="banner"><b>いまは仮の動作です。</b>AIによる文章作成は簡易ルール、Google ドライブ保存・Slack投稿・メール下書きは「やる予定の内容」を表示するだけで、外部には何も送りません（連携は開発の最後に行います）。</div>' +
      '<div class="rp">' +
      '<div class="card"><div class="hd"><h2>入力</h2><button type="button" class="lk" data-r="sample" style="font-size:12px">架空データの例を入れる</button></div><div class="rpb">' +
      '<div class="rpg">' + field('作成担当者名', '<input data-r="me" data-k="name" value="' + h(R.me.name) + '" autocomplete="off">', true) +
      field('作成担当者のアドレス', '<input data-r="me" data-k="email" type="email" value="' + h(R.me.email) + '" autocomplete="off">', true) + '</div>' +
      '<div class="rpg">' + inp('company', '企業名', 'text', true, '例：株式会社〇〇', 'list="rp-colist"') + multi('worker', '就業者名', true, '例：NGUYEN VAN AN、SOK DARA') + '</div>' +
      '<div class="rpg">' + inp('month', '月', 'text', true, '例：12月') + inp('date', '面談日', 'date', true) + '</div>' +
      '<div class="rpg">' + multi('code', 'ユニークコード', false, '例：M-0001、M-0002') +
      field('確認先（日本人CS）', '<select data-r="f" data-k="cs"><option value="">選んでください</option>' +
        TK.CS_LIST.map(function (c) { return '<option' + (R.f.cs === c.name ? ' selected' : '') + '>' + h(c.name) + '</option>'; }).join('') + '</select>', true) + '</div>' +
      '<div id="rp-idwarn" class="note" style="display:none;margin-bottom:10px">この方の Slack ID は「D」で始まっており、ユーザーID（U…）ではない可能性があります。Slack連携の前に、メンバーIDを確認してください。</div>' +
      field('メモ', '<textarea data-r="f" data-k="memo" rows="6" placeholder="面談で聞いたこと・伝えたこと・気になった点など。\n「仕事面：…」「健康面：…」のように項目を書くと、その項目に入ります。">' + h(R.f.memo) + '</textarea>' +
        '<span class="dim" style="font-size:11px">就業者が複数のときは、就業者名だけの行（例：「SOK DARA」）を書くと、その行から次の就業者名の行までがその人の内容になります。最初の就業者名より前に書いた内容は、全員に共通で入ります。</span>') +
      '<div class="rph">① 今回の添付ファイル（報告のもとになる資料）</div>' +
      zone('sources', '今回の面談の資料を添付する（複数可）', 'メモと合わせて本文のもとにします。') +
      '<div class="rph">② 過去の報告書（癖を覚える）</div>' +
      zone('samples', '過去の報告書を読み込ませる（複数可）', '表現や言葉の使い方の癖を覚えます。txt・md・csv・docx は中身を読み取ります。') + '<div id="rp-style"></div>' +
      '<div style="margin-top:14px"><button type="button" class="btn" data-r="gen">レポートを作成する</button></div>' +
      '</div></div>' +
      '<div class="card"><div class="hd"><h2>表示（送信前に確認・修正できます）</h2></div><div class="rpb">' +
      '<div class="rpk">企業名</div><div id="rp-co" class="rpv"></div>' +
      field('企業アドレス（メールの宛先）', '<input data-r="to" type="email" value="' + h(R.to) + '" placeholder="未入力のまま下書きにもできます" autocomplete="off">') +
      '<div class="dim" style="font-size:11px;margin:-4px 0 10px">過去のメールから探す機能は、Gmail連携後に使えます。いまは手入力か、企業ページに登録した担当者から選べます。</div><div id="rp-pick" style="margin:-2px 0 10px"></div>' +
      field('本文（その場で直接修正できます）', '<textarea id="rp-body" data-r="body" rows="22" class="bodyta" placeholder="左の「レポートを作成する」を押すと、ここに本文が入ります">' + h(R.body) + '</textarea>') +
      '<details class="pv"><summary>送信される内容を確認（Slack・メール）</summary><pre id="rp-pv"></pre></details>' +
      '<div style="margin-top:14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><button type="button" class="btn" id="rp-send" data-r="send">送信する</button><span id="rp-miss" class="warn" style="font-size:12px"></span></div>' +
      '<div id="rp-res"></div>' +
      '</div></div></div>' +
      '<datalist id="rp-colist">' + TK.uniq(D.workers.map(function (w) { return w.co; })).slice(0, 100).map(function (c) { return '<option value="' + h(c) + '">'; }).join('') + '</datalist>';
  };
  /** 描画のあと、部分表示を埋める（app.js から呼ぶ） */
  P.after = function () {
    lastPick = null;
    R.style = R.style || api().loadStyle(R.me.email);
    refresh(); refreshPreview(); showResult();
  };

  /* ---- 結果の表示 ---- */
  function showResult() {
    const el = document.getElementById('rp-res'); if (!el) return;
    const r = R.result;
    if (!r) { el.innerHTML = ''; return; }
    const step = function (ok, t, d) { return '<li><span class="' + (ok ? 'okc' : 'ngc') + '">' + (ok ? '✓' : '△') + '</span> <b>' + h(t) + '</b>' + (d ? '<div class="dim" style="margin-left:18px">' + d + '</div>' : '') + '</li>'; };
    const m = r.res.mail, url = L.mailtoUrl(m.to, m.subject, m.body);
    el.innerHTML = '<div class="resbox"><div class="resh">送信の結果（仮：外部には送っていません）</div><ul class="fl">' +
      step(true, 'ドキュメントを作成', '保存先：' + h(TK.CONFIG.driveFolderUrl) + ' の中の「' + h(r.res.folder.name) + '」フォルダ（' + (r.res.folder.existing ? '既存のフォルダと同じ企業とみなしました' : '新規に作る予定') + '）<br>名前：' + h(r.res.doc.title)) +
      step(true, '権限：' + h(r.res.doc.permission)) +
      step(true, 'Slackに投稿', 'チャンネル ' + h(r.res.slack.channel) + '（' + h(R.f.cs) + ' をメンション）') +
      step(true, 'メールの下書き', '宛先：' + h(m.to || '（未入力）') + ' ／ タイトル：' + h(m.subject)) +
      step(r.table.ok, '就業者管理表の面談日', h(r.table.msg).replace(/\n/g, '<br>')) +
      step(r.links.ok, '報告書のリンクを就業者データに保存（仮のリンク）', h(r.links.msg).replace(/\n/g, '<br>') + '<br>就業者の詳細ページ「定期面談報告書」に一覧で出ます。') + '</ul>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px"><a class="btn ol" href="' + h(url) + '" style="display:inline-flex;align-items:center;text-decoration:none">自分のメーラーで下書きを開く（添付なし）</a>' +
      '<button type="button" class="btn ol" data-r="again">新しい報告書を作る</button></div>' +
      '<div class="dim" style="font-size:11px;margin-top:6px">メーラーは宛先・タイトル・本文まで入ります。報告書の添付は、連携後に自動で付きます。</div></div>';
  }

  /** 就業者管理表の「就業者面談日 ○月」に、面談日を入れる（該当者が1人に決まるときだけ） */
  function writeTable(res) {
    const date = R.f.date.replace(/-/g, '/'), key = L.monthKeyOf(date);
    if (!key) return { ok: false, msg: '面談日の形式が正しくないため、入力しませんでした。' };
    const label = TK.COLMAP[key].label, msgs = res.problems.map(function (p) { return '△ 入力しませんでした｜' + p; });
    let done = 0;
    res.list.forEach(function (w) {
      const old = w[key] || '';
      if (old && old !== date && !confirm(w.n + ' さんの「' + label + '」には、すでに ' + old + ' が入っています。\n' + date + ' に書き換えますか？')) { msgs.push('△ ' + w.n + '：既存の日付があるため、入力しませんでした'); return; }
      if (!TK.canEdit(w, key)) { msgs.push('△ ' + w.n + '：この項目は入力できません'); return; }
      w[key] = date; w._ed = w._ed || {}; if (!w.manual) w._ed[key] = true;
      TK.prep([w], D.today);
      TK.api.saveCell(w, key, date);
      msgs.push('✓ ' + w.n + '（' + w.co + '）の「' + label + '」に ' + date + ' を入れました'); done++;
    });
    const names = L.splitList(R.f.worker).length;
    return { ok: done > 0 && done >= Math.max(names, res.list.length) && !res.problems.length, done: done, msg: msgs.join('\n') + (done ? '\n四半期の列は最新の日付が反映されます。' : '') };
  }

  /** 報告書のリンクを、ユニークコード（就業者ID）ごとに就業者データへ保存する（該当者が決まった人だけ） */
  function saveLinks(res, doc, title) {
    const mo = L.parseMonth(R.f.month), when = new Date().toISOString();
    const recs = res.list.map(function (w, i) {
      return { id: 'R-' + Date.now().toString(36) + i, workerId: w.id, workerName: w.n, company: w.co, month: mo ? mo.label : R.f.month, date: R.f.date.replace(/-/g, '/'),
        title: title, url: doc.url, mock: true, creator: R.me.name.trim(), cs: R.f.cs, savedAt: when };
    });
    if (recs.length) { TK.api.reports.add(recs); res.list.forEach(function (w) { TK.api.reports.attach(w); }); }
    const lines = recs.map(function (r) { return '✓ ' + r.workerName + '（ユニークコード ' + r.workerId + '）に保存'; })
      .concat(res.problems.map(function (p) { return '△ 保存できませんでした｜' + p; }));
    return { ok: recs.length > 0 && !res.problems.length, msg: lines.join('\n') };
  }

  /* ---- 操作 ---- */
  async function addFiles(kind, files) {
    const list = Array.prototype.slice.call(files);
    if (!list.length) return;
    TK.toast('ファイルを読み込んでいます…');
    const done = await Promise.all(list.map(readFile));
    if (kind === 'samples') {
      R.samples = R.samples.concat(done);
      const ok = R.samples.filter(function (x) { return x.ok; });
      if (ok.length) {
        const profile = L.analyzeStyle(ok.map(function (x) { return x.text; }));
        R.style = { profile: profile, files: ok.map(function (x) { return x.name; }) };
        api().saveStyle(R.me.email, profile, R.style.files);
      }
      TK.toast(ok.length ? '癖を覚えました（' + ok.length + 'ファイル）' : '読み取れるファイルがありませんでした');
    } else { R.sources = R.sources.concat(done); TK.toast('添付しました'); }
    refresh();
  }
  const zoneOf = function (e) { return e.target.closest && e.target.closest('[data-zone]'); };
  ['dragenter', 'dragover'].forEach(function (t) {
    document.addEventListener(t, function (e) { const z = zoneOf(e); if (z) { e.preventDefault(); z.classList.add('over'); } });
  });
  document.addEventListener('dragleave', function (e) { const z = zoneOf(e); if (z && !z.contains(e.relatedTarget)) z.classList.remove('over'); });
  document.addEventListener('drop', function (e) {
    const z = zoneOf(e); if (!z) return;
    e.preventDefault(); z.classList.remove('over');
    addFiles(z.dataset.zone, e.dataTransfer.files);
  });

  document.addEventListener('input', function (e) {
    const t = e.target, r = t.dataset && t.dataset.r;
    if (!r) return;
    if (r === 'f') R.f[t.dataset.k] = t.value;
    else if (r === 'me') { R.me[t.dataset.k] = t.value; TK.store.set(ME_KEY, R.me); }
    else if (r === 'to') { R.to = t.value; R.toTouched = true; }
    else if (r === 'body') R.body = t.value;
    else return;
    refreshPreview();
  });
  document.addEventListener('change', function (e) {
    const t = e.target, r = t.dataset && t.dataset.r;
    if (r === 'file') { addFiles(t.dataset.v, t.files); t.value = ''; }
    else if (r === 'pickto') { R.to = t.value; R.toTouched = true; const i = document.querySelector('[data-r="to"]'); if (i) i.value = t.value; refreshPreview(); }
    else if (r === 'f' && t.dataset.k === 'company' && !R.toTouched) {                // 企業名が決まったら、宛先の候補を探す（仮：空）
      api().findRecipient(R.f.company).then(function (a) { if (!R.toTouched) { R.to = a; const i = document.querySelector('[data-r="to"]'); if (i) i.value = a; refreshPreview(); } });
    }
    else if (r === 'f' && t.dataset.k === 'cs') refreshPreview();
  });

  document.addEventListener('click', async function (e) {
    const t = e.target.closest && e.target.closest('[data-r]');
    if (!t || !D) return;
    const r = t.dataset.r;
    if (r === 'pick') { const i = document.querySelector('[data-r="file"][data-v="' + t.dataset.v + '"]'); if (i) i.click(); }
    else if (r === 'rm') {
      const arr = t.dataset.v === 'samples' ? R.samples : R.sources; arr.splice(Number(t.dataset.i), 1); refresh();
    }
    else if (r === 'stylereset') {
      if (!confirm('覚えた癖を消します。よろしいですか？（読み込んだファイル自体は消えません）')) return;
      api().resetStyle(R.me.email); R.style = null; R.samples = []; refresh();
    }
    else if (r === 'sample') {
      const w = D.workers.filter(function (x) { return !x.manual && x.st === '在籍中'; })[0] || D.workers[0];
      R.f.company = w.co; R.f.worker = w.n; R.f.code = w.id; R.f.month = (new Date().getMonth() + 1) + '月';
      R.f.date = TK.today().replace(/\//g, '-'); R.f.cs = TK.CS_LIST[0].name;
      R.f.memo = '体調は良好で、仕事にも慣れてきたとのことです\n日本語の勉強を続けている\n寮の生活で困りごとは特にありません';
      if (!R.me.name) R.me.name = 'テスト太郎'; if (!R.me.email) R.me.email = 'test@example.invalid';
      TK.store.set(ME_KEY, R.me); R.result = null;
      document.getElementById('main').innerHTML = P.page(D); P.after();
      TK.toast('架空データの例を入れました（実在の人物ではありません）');
    }
    else if (r === 'gen') {
      const f = R.f;
      if (!f.company.trim() || !L.splitList(f.worker).length) { TK.toast('企業名と就業者名を入力してください'); return; }
      if (!f.memo.trim() && !R.sources.some(function (x) { return x.ok; })) { TK.toast('メモを入力するか、読み取れるファイルを添付してください'); return; }
      if (R.body.trim() && !confirm('いま表示している本文を、新しく作る内容で置き換えます。よろしいですか？\n（修正した内容は失われます）')) return;
      t.disabled = true; t.textContent = '作成中…';
      const body = await api().generate({ fields: { company: f.company.trim(), worker: L.splitList(f.worker).join('、'), workers: L.splitList(f.worker), month: f.month, date: f.date.replace(/-/g, '/'), memo: f.memo }, profile: R.style && R.style.profile, sources: R.sources });
      R.body = body; const ta = document.getElementById('rp-body'); if (ta) ta.value = body;
      t.disabled = false; t.textContent = 'レポートを作成する'; refreshPreview();
      TK.toast('作成しました。必要な箇所を直接修正してください');
    }
    else if (r === 'send') {
      const m = missing();
      if (m.length) { TK.toast('未入力：' + m.join('、')); return; }
      if (!confirm('この内容で送信します（いまは仮の動作で、外部には送りません）。\n\n企業：' + R.f.company + '\n就業者：' + L.splitList(R.f.worker).join('、') + '（' + L.splitList(R.f.worker).length + '名）\n確認先：' + R.f.cs + '\n\nよろしいですか？')) return;
      R.busy = true; refreshPreview();
      try {
        const f = { company: R.f.company.trim(), worker: L.splitList(R.f.worker).join('、'), month: R.f.month, code: L.splitList(R.f.code).join('、') };
        const mo = L.parseMonth(R.f.month);
        const res = await api().submit({ fields: f, title: L.docTitle(f, mo && mo.label), body: R.body, to: R.to.trim(), cs: csObj(), creator: R.me, folders: api().listCompanyFolders(D) });
        // 下書きまで済んだら、管理表に面談日を入れ、報告書リンクを就業者ごとに保存する
        const found = L.resolveWorkers(D.workers, f.company, L.splitList(R.f.worker), L.splitList(R.f.code));
        const table = writeTable(found), links = saveLinks(found, res.doc, L.docTitle(f, mo && mo.label));
        R.result = { res: res, table: table, links: links };
        TK.toast(table.ok && links.ok ? '送信しました（仮）。管理表の面談日と報告書リンクを保存しました' : '送信しました（仮）。管理表への保存を確認してください');
      } catch (err) { TK.toast('送信に失敗しました：' + (err && err.message || err)); }
      R.busy = false; refreshPreview(); showResult();
    }
    else if (r === 'again') {
      R.f = { company: '', worker: '', month: '', date: '', code: '', cs: '', memo: '' };
      R.sources = []; R.body = ''; R.to = ''; R.toTouched = false; R.result = null;
      document.getElementById('main').innerHTML = P.page(D); P.after();
    }
  });
})();
