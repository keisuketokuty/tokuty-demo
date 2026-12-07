/*
  VISAチェックのタブ。左：就業者名・書類のリンク・書類から読み取った内容 ／ 右：判定結果（不備の箇条書き）。
  書類（在留カード・顔写真・源泉徴収票・課税／納税証明書・健康診断）を確認して、改善が必要なものだけを一覧にする。
  いまは「書類を見て、読み取った内容を人が入れる」形。リンク先の書類を自動で読み取る部分（AI）は未実装（準備中）。
  判定ルールは js/visalogic.js（node でテスト可）。入力内容は保存しない（画面を閉じる・再読み込みで消える）。
  このページは入力中に画面全体を描き直さない（入力が途切れるため）。自分の data-v 属性の操作だけを受け持つ。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  TK.pages = TK.pages || {};
  const P = (TK.pages.visacheck = {});
  const h = TK.h, V = TK.visaLogic, M = TK.myLogic;

  let D = null;
  const S = { name: '', link: '', wid: '', d: V.blank() };

  /* ---- 部品 ---- */
  const field = function (label, inner, cls) { return '<label class="fld' + (cls ? ' ' + cls : '') + '">' + label + inner + '</label>'; };
  const get = function (path) { return path.split('.').reduce(function (o, k) { return o == null ? '' : o[k]; }, S.d); };
  const set = function (path, val) { const a = path.split('.'), last = a.pop(); a.reduce(function (o, k) { return o[k]; }, S.d)[last] = val; };

  /** 'ok' / 'ng' / '' を選ぶ欄。labels = [未確認, ok, ng] の表示 */
  function tri(path, label, okLabel, ngLabel) {
    const v = get(path);
    return field(label, '<select data-v="' + path + '"><option value=""' + (v === '' ? ' selected' : '') + '>未確認</option>' +
      '<option value="ok"' + (v === 'ok' ? ' selected' : '') + '>' + okLabel + '</option>' +
      '<option value="ng"' + (v === 'ng' ? ' selected' : '') + '>' + ngLabel + '</option></select>');
  }
  const att = function (path, label) { return tri(path, label, 'あり', 'なし'); };
  const chk = function (path, label) { return tri(path, label, '問題なし', '不備あり'); };
  const txt = function (path, label, type, ph, extra) {
    return field(label, '<input data-v="' + path + '" type="' + (type || 'text') + '" value="' + h(get(path)) + '" placeholder="' + h(ph || '') + '" autocomplete="off" ' + (extra || '') + '>');
  };
  const sel = function (path, label, opts) {
    const v = get(path);
    return field(label, '<select data-v="' + path + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (v === o[0] ? ' selected' : '') + '>' + h(o[1]) + '</option>'; }).join('') + '</select>');
  };
  const head = function (t, sub) { return '<div class="rph">' + h(t) + (sub ? ' <span class="dim" style="font-weight:400;font-size:11.5px">' + h(sub) + '</span>' : '') + '</div>'; };

  /** 1年度ぶんの欄（源泉徴収票・課税／非課税証明書・納税証明書） */
  function yearBlock(p, title, optional) {
    return '<div class="yb"><div class="ybt">' + h(title) + '</div>' +
      '<div class="rpg">' + att(p + '.wh.present', '源泉徴収票の添付') + txt(p + '.wh.year', '源泉徴収票の年（○年分）', 'text', '例：2025') + txt(p + '.wh.amount', '支払金額（円）', 'text', '例：2400000') + '</div>' +
      '<div class="rpg">' + sel(p + '.tax.kind', '証明書の種類', [['', '未確認'], ['課税', '課税証明書'], ['非課税', '非課税証明書']]) + att(p + '.tax.cert', '証明書の添付') +
      txt(p + '.tax.year', '証明書の年度', 'text', '例：2026 または 令和8年度') + txt(p + '.tax.income', '課税証明書の収入（円）', 'text', '例：2400000') + '</div>' +
      '<div class="rpg">' + att(p + '.pay.present', '納税証明書の添付') + txt(p + '.pay.unpaid', '未納額（円）', 'text', '例：0（未納なし）') + txt(p + '.pay.due', '未納の納期限', 'date') + '</div>' +
      (optional ? '<div class="dim" style="font-size:11px">何も入れなければ、前年度分は確認しません。一部でも「あり」にすると、当年度分と同じ基準で確認します。</div>' : '') + '</div>';
  }

  /** 入力した名前に合う管理表の就業者（名前の語順・大文字小文字・空白の違いは同一視） */
  function candidates() {
    if (!D || !S.name.trim()) return [];
    return D.workers.filter(function (w) { return M.sameName(w.n, S.name); });
  }
  function currentWorker() {
    const c = candidates();
    return c.length === 1 ? c[0] : (c.filter(function (w) { return w.id === S.wid; })[0] || null);
  }
  function input() {
    const w = currentWorker();
    S.d.name = S.name.trim(); S.d.today = D.today;
    S.d.worker = w ? { n: w.n, vExp: w.vExp || '', vNow: w.vNow || '' } : null;
    return S.d;
  }

  /* ---- 画面 ---- */
  P.page = function (data) {
    D = data;
    const fyNow = V.fiscalYear(D.today);
    return '<div class="top"><div><div class="crumb">ビザ</div><h1>VISAチェック</h1></div></div>' +
      '<div class="banner"><b>いまは仮の動作です。</b>リンク先の書類を自動で読み取るAIは、まだ使えません（準備中。連携は開発の最後に行います）。' +
      'いまは、リンクを開いて書類を見ながら、読み取った内容を左に入れてください。入れた内容から、改善が必要な点を判定して右に表示します。入力した内容は保存されません。</div>' +
      '<div class="rp">' +
      '<div class="card"><div class="hd"><h2>入力</h2><div style="display:flex;gap:12px;flex-wrap:wrap">' +
      '<button type="button" class="lk" data-v-act="sample" style="font-size:12px">架空の例を入れる</button>' +
      '<button type="button" class="lk" data-v-act="clear" style="font-size:12px">入力をクリア</button></div></div><div class="rpb">' +
      '<div class="rpg">' + field('就業者名', '<input data-v="@name" value="' + h(S.name) + '" placeholder="例：NGUYEN VAN AN" list="vc-names" autocomplete="off">') +
      field('書類のリンク', '<input data-v="@link" value="' + h(S.link) + '" placeholder="https://drive.google.com/…" autocomplete="off">') + '</div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
      '<a id="vc-open" class="btn ol sm" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;text-decoration:none">リンクを開く</a>' +
      '<button type="button" class="btn ol sm" disabled title="AI連携後に使えます">AIで書類を読み取る <span class="ot">準備中</span></button></div>' +
      '<div id="vc-match"></div>' +

      head('① 在留カード', '表面・裏面の添付、氏名・期限・在留資格') +
      '<div class="rpg">' + att('card.front', '表面') + att('card.back', '裏面') + '</div>' +
      '<div class="rpg">' + txt('card.name', 'カードの氏名', 'text', '例：NGUYEN VAN AN') + txt('card.expiry', '在留期間の満了日', 'date') + txt('card.status', '在留資格', 'text', '例：特定技能1号') + '</div>' +

      head('② 顔写真', '在留カードの写真とは別に撮った写真か、など') +
      '<div class="rpg">' + chk('photo.diff', '在留カードの写真と別の写真') + chk('photo.head', '頭がてっぺんまで入っている') + chk('photo.bangs', '前髪が目にかかっていない') +
      chk('photo.real', '合成・加工されていない') + chk('photo.sharp', 'ボケていない') + '</div>' +

      head('③ 源泉徴収票・課税証明書・納税証明書', '年度は毎年7月に切り替わります。基本は当年度と前年度の2年分') +
      '<div class="rpg">' + sel('apply', '申請の種類', [['', '未選択'], ['renew', '更新申請（1年分でよい）'], ['change', '変更申請（2年分が望ましい・1年分でも可）']]) +
      sel('jan1', '該当年の1月1日', [['japan', '日本にいた'], ['abroad', '日本にいなかった（上陸スタンプで確認）']]) + att('stamp', '上陸スタンプ（いなかった場合）') + '</div>' +
      yearBlock('cur', '当年度分（' + fyNow + '年度・源泉徴収票は' + (fyNow - 1) + '年分）') +
      yearBlock('prev', '前年度分（' + (fyNow - 1) + '年度・源泉徴収票は' + (fyNow - 2) + '年分）　※なくても不備にしません', true) +
      '<div class="dim" style="font-size:11px;margin-top:-6px;line-height:1.7">非課税証明書の場合は、納税証明書がなくても不備にしません。未納は表示しますが、納期限がまだ来ていないものだけなら不備にしません（納期限を入れてください）。</div>' +

      head('⑤ 健康診断', '日本で受診は1年以内、海外で受診は3か月以内') +
      '<div class="rpg">' + att('health.present', '健康診断書の添付') + sel('health.place', '受診した場所', [['', '未確認'], ['japan', '日本'], ['abroad', '海外']]) + txt('health.date', '受診日', 'date') + '</div>' +
      '<div class="rpg">' + chk('health.xray', 'X線検査（胸部）') + chk('health.ecg', '心電図検査') + chk('health.blood', '血液検査') + chk('health.basic', '基礎検診') + '</div>' +
      '</div></div>' +

      '<div class="card"><div class="hd"><h2>判定結果</h2><span id="vc-count" class="crumb"></span></div><div class="rpb">' +
      '<div class="rpk">就業者名</div><div id="vc-who" class="rpv"></div>' +
      '<div id="vc-list"></div>' +
      '<details class="pv" open><summary>貼り付け用の文章（Slackなどへ）</summary><pre id="vc-text"></pre>' +
      '<div style="margin-top:8px"><button type="button" class="btn ol sm" data-v-act="copy">文章をコピー</button></div></details>' +
      '<div class="dim" style="font-size:11.5px;line-height:1.7">「△ 確認できない」は、問題が見つかったのではなく、書類から読み取れていない（記載がない）ものです。<br>' +
      '基準日（' + h(D.today) + '）の当年度は<b>' + fyNow + '年度</b>です（年度は毎年7月に切り替わります）。源泉徴収票は、当年度＝' + (fyNow - 1) + '年分、前年度＝' + (fyNow - 2) + '年分で判定しています。<br>' +
      '<div id="vc-notes"></div>' +
      '最終的な判断は、必ず人が書類の原本で確認してください。</div>' +
      '</div></div></div>' +
      '<datalist id="vc-names">' + TK.uniq(D.workers.map(function (w) { return w.n; })).slice(0, 500).map(function (n) { return '<option value="' + h(n) + '">'; }).join('') + '</datalist>';
  };

  /** 描いたあと、右側と部分表示を更新する */
  function refresh() {
    const el = function (id) { return document.getElementById(id); };
    if (!el('vc-list')) return;
    const d = input(), r = V.check(d), c = candidates();

    // 管理表との突き合わせ
    let m = '';
    if (!S.name.trim()) m = '<div class="dim" style="font-size:12px">就業者名を入れると、管理表のデータと突き合わせます。</div>';
    else if (!c.length) m = '<div class="note">管理表に「' + h(S.name.trim()) + '」さんが見つかりません。在留期限・在留資格の管理表との突き合わせは行いません。</div>';
    else if (c.length === 1) m = '<div class="note">管理表の就業者：<b>' + h(c[0].n) + '</b>（' + h(c[0].co || '企業未入力') + '・ID ' + h(c[0].id) + '）　ビザ期限 ' + h(c[0].vExp || '—') + '　現在のビザ種別 ' + h(c[0].vNow || '—') + '</div>';
    else m = '<div class="note">同じ名前の就業者が' + c.length + '名います。どの人か選んでください：<select data-v="@wid" style="margin-left:6px"><option value="">選んでください</option>' +
      c.map(function (w) { return '<option value="' + h(w.id) + '"' + (S.wid === w.id ? ' selected' : '') + '>' + h(w.n + '（' + (w.co || '企業未入力') + '・' + w.id + '）') + '</option>'; }).join('') + '</select></div>';
    const mEl = el('vc-match');
    if (!(mEl.contains(document.activeElement) && document.activeElement.tagName === 'SELECT')) mEl.innerHTML = m;

    // リンクを開く
    const a = el('vc-open'), ok = /^https?:\/\//.test(S.link.trim());
    if (ok) { a.href = S.link.trim(); a.style.opacity = ''; a.style.pointerEvents = ''; } else { a.removeAttribute('href'); a.style.opacity = '.45'; a.style.pointerEvents = 'none'; }

    // 1月1日に日本にいた場合は、上陸スタンプの欄は使わない
    const st = document.querySelector('[data-v="stamp"]'); if (st) st.disabled = S.d.jan1 !== 'abroad';

    // 判定結果
    el('vc-who').textContent = S.name.trim() || '（就業者名を入力してください）';
    const nNg = r.issues.filter(function (x) { return !x.unknown; }).length, nUn = r.issues.length - nNg;
    el('vc-count').textContent = r.ok ? '不備なし' : '不備 ' + nNg + '件・確認できない ' + nUn + '件';
    const cats = [];
    r.issues.forEach(function (x) { if (cats.indexOf(x.cat) < 0) cats.push(x.cat); });
    el('vc-list').innerHTML = r.ok
      ? '<div class="resbox"><span class="okc">✓</span> <b>改善が必要な点は見つかりませんでした。</b></div>'
      : cats.map(function (cat) {
        return '<div style="margin-bottom:10px"><div class="rpk" style="margin-bottom:4px">' + h(cat) + '</div><ul class="fl" style="margin:0">' +
          r.issues.filter(function (x) { return x.cat === cat; }).map(function (x) {
            return '<li><span class="ngc">△</span> ' + h(x.text) + (x.unknown ? ' <span class="ot">確認できない</span>' : '') + '</li>';
          }).join('') + '</ul></div>';
      }).join('');
    el('vc-notes').innerHTML = r.notes.length
      ? '<div class="note" style="margin:8px 0"><b>参考（不備ではありません・貼り付け用の文章には入りません）</b><ul style="margin:4px 0 0;padding-left:18px">' + r.notes.map(function (t) { return '<li>' + h(t) + '</li>'; }).join('') + '</ul></div>'
      : '';
    el('vc-text').textContent = V.reportText(r.issues);
  }
  P.after = refresh;

  /* ---- 操作 ---- */
  function onEdit(t) {
    const k = t.dataset && t.dataset.v;
    if (!k) return false;
    if (k === '@name') { S.name = t.value; S.wid = ''; }
    else if (k === '@link') S.link = t.value;
    else if (k === '@wid') S.wid = t.value;
    else set(k, t.value);
    refresh();
    return true;
  }
  document.addEventListener('input', function (e) { onEdit(e.target); });
  document.addEventListener('change', function (e) { onEdit(e.target); });

  document.addEventListener('click', function (e) {
    const t = e.target.closest && e.target.closest('[data-v-act]');
    if (!t || !D) return;
    const a = t.dataset.vAct;
    if (a === 'clear') {
      if (!confirm('入力した内容をすべてクリアします。よろしいですか？')) return;
      S.name = ''; S.link = ''; S.wid = ''; S.d = V.blank(); TK.rerender();
    }
    else if (a === 'sample') {
      const w = D.workers.filter(function (x) { return !x.manual && x.st === '在籍中' && x.vExp; })[0] || D.workers[0];
      S.name = w.n; S.wid = w.id;
      S.d = V.sample(w.n, D.today, { n: w.n, vExp: w.vExp || '', vNow: w.vNow || '' });
      TK.rerender(); TK.toast('架空の例を入れました（実在の人物の書類ではありません）');
    }
    else if (a === 'copy') {
      const text = V.reportText(V.check(input()).issues);
      const done = function () { TK.toast('文章をコピーしました'); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { TK.toast('コピーできませんでした。文章を選んでコピーしてください'); });
      else TK.toast('コピーできませんでした。文章を選んでコピーしてください');
    }
  });
})();
