/*
  ページ：ユーザ管理（管理者だけ）。管理者と一般ユーザの2つの権限で、使える人を登録する。
  - 登録：メールアドレス（必須）・名前・権限・チームを入れて「登録」。固定の登録（config.local.js）の人も一覧に出る（変更・削除はできない）。
  - 招待：「メール作成」で、招待のURL入りのメールの下書きが開く（Gmail）。送るのは、管理者が下書きで送信を押したとき。
    URLを開いた人にはログイン画面が出て、「Googleでログイン」ボタンで認証できれば入れる。
  - いまの保存先はこのブラウザのみ。他のPC・他の人の画面には、まだ届かない（クラウドDBをつなぐと届く）。メールの自動送信も、連携を作るときに行う。
  判定は js/userlogic.js（node でテスト可）。このページは入力中に画面全体を描き直さない（入力が途切れるため）。自分の data-u 属性の操作だけを受け持つ。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  TK.pages = TK.pages || {};
  const P = (TK.pages.users = {});
  const h = TK.h, U = TK.userLogic, api = function () { return TK.api.users; };

  const F = { email: '', name: '', role: 'user', team: '' };   // 登録フォームの入力（描き直しても残す）
  const me = function () { return String((TK.auth && TK.auth.user && TK.auth.user.email) || '').trim().toLowerCase(); };
  const isAdmin = function () { return TK.myLogic.isAdmin(me(), TK.ADMINS); };
  const roleLabel = function (r) { return r === 'admin' ? '管理者' : '一般ユーザ'; };

  function inviteInfo(row) {
    const base = api().appUrl(), chk = U.checkBase(base);
    if (!chk.ok) return null;
    const url = U.inviteUrl(base, row.email), body = U.mailBody(row.name, url, row.email, (TK.auth.user && TK.auth.user.name) || '');
    return { url: url, body: body };
  }

  P.page = function () {
    if (!isAdmin()) return '<div class="top"><div><h1>ユーザ管理</h1></div></div><section class="card soonbox"><b>このページは管理者だけが使えます</b>権限が必要な場合は、管理者に連絡してください。</section>';
    const m = api().apply(), inv = api().invited(), base = api().appUrl(), chk = base ? U.checkBase(base) : { ok: false, warn: '招待のURLのもとになる、このシステムのURLを入力してください' };
    const nAdmin = m.rows.filter(function (r) { return r.role === 'admin'; }).length;
    const rows = m.rows.map(function (r) {
      const edit = U.canEdit(r, me()), done = inv[r.email];
      return '<tr><td>' + h(r.name) + (r.email === me() ? ' <span class="ot">あなた</span>' : '') + '</td><td>' + h(r.email) + '</td>' +
        '<td>' + (edit ? '<select data-u="role" data-v="' + h(r.email) + '">' + U.ROLES.map(function (x) { return '<option value="' + x[0] + '"' + (r.role === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>'
          : '<span class="tag2' + (r.role === 'admin' ? ' ad' : '') + '">' + roleLabel(r.role) + '</span>') + '</td>' +
        '<td>' + (r.team ? h(r.team) : '<span class="dim">—</span>') + '</td>' +
        '<td>' + (r.source === 'config' ? '<span class="ot" title="config.local.js の登録です。変更・削除はできません">固定</span>' : '<span class="dim">ページ</span>') + '</td>' +
        '<td style="white-space:normal;min-width:260px"><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">' +
        '<button class="btn sm" data-u="mail" data-v="' + h(r.email) + '" title="Gmailの作成画面が開きます（送信は、そこで押します）">メール作成</button>' +
        '<button class="btn ol sm" data-u="mailto" data-v="' + h(r.email) + '" title="自分のメールソフトが開きます">メーラーで開く</button>' +
        '<button class="btn ol sm" data-u="copy" data-v="' + h(r.email) + '">URLをコピー</button>' +
        '<span class="dim" style="font-size:11.5px">' + (done ? '作成済み ' + h(done) : '未作成') + '</span></div></td>' +
        '<td>' + (edit ? '<button class="lk" data-u="del" data-v="' + h(r.email) + '" style="font-size:12px">削除</button>' : '') + '</td></tr>';
    }).join('');
    return '<div class="top"><div><div class="crumb">管理</div><h1>ユーザ管理</h1></div></div>' +
      '<div class="banner"><b>いまは、このブラウザの中だけの登録です。</b>登録した内容は、他のPC・他の人の画面にはまだ届きません（クラウドDBをつなぐと、招待した人がどこからでも入れるようになります）。' +
      'メールは、「メール作成」で下書きが開き、<b>送信は管理者が押します</b>（自動送信は、連携を作るときに行います）。</div>' +
      '<section class="card" style="margin-top:16px"><div class="hd"><h2>ユーザを登録する</h2><span class="crumb">登録した人だけが、ログインできます</span></div>' +
      '<div class="ncform" style="border:0;margin:0">' +
      '<label class="fld">メールアドレス <span class="warn">必須</span><input data-u="f" data-v="email" type="email" value="' + h(F.email) + '" placeholder="name@example.com" autocomplete="off" style="width:260px"></label>' +
      '<label class="fld">名前<input data-u="f" data-v="name" value="' + h(F.name) + '" placeholder="例：Taro Example" autocomplete="off" style="width:200px"></label>' +
      '<label class="fld">権限<select data-u="f" data-v="role">' + U.ROLES.map(function (x) { return '<option value="' + x[0] + '"' + (F.role === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label>' +
      '<label class="fld">チーム<select data-u="f" data-v="team"><option value="">未選択</option>' + U.TEAMS.map(function (x) { return '<option' + (F.team === x ? ' selected' : '') + '>' + h(x) + '</option>'; }).join('') + '</select></label>' +
      '<button class="btn" data-u="add">登録</button>' +
      '<div class="crumb" style="flex-basis:100%;line-height:1.8"><b>管理者</b>：ユーザ管理を使え、マイページで全員分を見られる。<b>一般ユーザ</b>：自分の担当のマイページと、各ページを使える。名前は、就業者データの担当者名と照合に使います（空欄ならメールアドレスの@の前）。</div></div></section>' +
      '<section class="card" style="margin-top:16px"><div class="hd"><h2>招待のURL</h2></div><div style="padding:14px 16px">' +
      '<label class="fld">このシステムを開くURL（招待メールのURLのもと）<input data-u="url" value="' + h(base) + '" placeholder="https://（公開先のアドレス）/" style="width:min(520px,100%)" autocomplete="off"></label>' +
      '<div id="us-urlwarn" class="' + (chk.ok ? 'dim' : 'warn') + '" style="font-size:12px;margin-top:6px;line-height:1.7">' + h(chk.warn || (chk.ok ? '' : '')) + '</div>' +
      '<div class="crumb" style="margin-top:6px;line-height:1.7">例：メールのURLは「' + h(base ? U.inviteUrl(base, 'name@example.com') : 'https://（公開先）/?invite=name%40example.com') + '」の形になります。URLを開くと、ログイン画面（「Googleでログイン」のボタンのみ）が出ます。</div></div></section>' +
      '<section class="card" style="margin-top:16px"><div class="hd"><h2>登録されているユーザ（' + m.rows.length + '名・管理者 ' + nAdmin + '名）</h2></div>' +
      '<div class="scroll"><table class="lt"><thead><tr><th>名前</th><th>メールアドレス</th><th>権限</th><th>チーム</th><th>登録元</th><th>招待メール</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="crumb" style="padding:10px 16px;border-top:1px solid #E6E5E0;line-height:1.8"><b>固定</b>の人は、設定ファイル（config.local.js）で登録された人で、このページでは変更・削除できません。自分自身の権限の変更・削除もできません。' +
      '登録から外すと、その人は次に開いたときから入れなくなります。</div></section>';
  };

  /* ---- 操作 ---- */
  const rowOf = function (mail) { return api().apply().rows.filter(function (r) { return r.email === mail; })[0]; };
  const today = function () { return TK.today(); };

  function openMail(row, kind) {
    const info = inviteInfo(row);
    if (!info) { TK.toast('先に「招待のURL」に、このシステムを開くURLを入力してください'); return; }
    const chk = U.checkBase(api().appUrl());
    if (chk.warn && !confirm(chk.warn + '\n\nこのURLで招待メールを作ります。よろしいですか？')) return;
    api().markInvited(row.email, today());
    const url = kind === 'mailto' ? U.mailtoUrl(row.email, U.mailSubject, info.body) : U.gmailUrl(row.email, U.mailSubject, info.body);
    window.open(url, '_blank', 'noopener,noreferrer');
    TK.toast('メールの下書きを開きました。内容を確認して、送信を押してください');
    TK.rerender();
  }

  document.addEventListener('input', function (e) {
    const t = e.target, u = t.dataset && t.dataset.u;
    if (u === 'f') F[t.dataset.v] = t.value;
    else if (u === 'url') {
      api().setAppUrl(t.value);
      const w = document.getElementById('us-urlwarn'), c = U.checkBase(t.value);
      if (w) { w.textContent = t.value.trim() ? c.warn : ''; w.className = c.ok ? 'dim' : 'warn'; }
    }
  });
  document.addEventListener('change', function (e) {
    const t = e.target, u = t.dataset && t.dataset.u;
    if (u === 'f') F[t.dataset.v] = t.value;
    else if (u === 'role') {
      const row = rowOf(t.dataset.v);
      if (!row || !U.canEdit(row, me()) || !isAdmin()) { TK.toast('この人の権限は変更できません'); TK.rerender(); return; }
      if (!confirm(row.name + ' さんを「' + roleLabel(t.value) + '」にします。よろしいですか？')) { TK.rerender(); return; }
      api().update(row.email, { role: t.value }); api().apply(); TK.rerender();
      TK.toast('権限を変更しました');
    }
  });
  document.addEventListener('click', function (e) {
    const t = e.target.closest && e.target.closest('[data-u]');
    if (!t || t.tagName === 'INPUT' || t.tagName === 'SELECT' || !isAdmin()) return;
    const u = t.dataset.u, v = t.dataset.v;
    if (u === 'add') {
      const m = api().apply(), bad = U.validate(F, m.rows.map(function (r) { return r.email; }));
      if (bad) { TK.toast(bad); return; }
      api().add(U.make({ email: F.email, name: F.name, role: F.role, team: F.team, by: me(), at: new Date().toISOString() }));
      api().apply();
      F.email = ''; F.name = ''; F.role = 'user'; F.team = '';
      TK.rerender(); TK.toast('登録しました。「メール作成」で、招待のメールを送れます');
    }
    else if (u === 'del') {
      const row = rowOf(v);
      if (!row || !U.canEdit(row, me())) { TK.toast('この人は削除できません'); return; }
      if (!confirm(row.name + '（' + row.email + '）さんを登録から外します。その人は、次に開いたときから入れなくなります。よろしいですか？')) return;
      api().remove(row.email); api().apply(); TK.rerender(); TK.toast('登録から外しました');
    }
    else if (u === 'mail' || u === 'mailto') { const row = rowOf(v); if (row) openMail(row, u); }
    else if (u === 'copy') {
      const row = rowOf(v), info = row && inviteInfo(row);
      if (!info) { TK.toast('先に「招待のURL」に、このシステムを開くURLを入力してください'); return; }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(info.url).then(function () { TK.toast('URLをコピーしました'); }, function () { TK.toast('コピーできませんでした：' + info.url); });
      else TK.toast('コピーできませんでした：' + info.url);
    }
  });
})();
