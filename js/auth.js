/*
  ログイン。ログインするまで、画面の中身は出さない。
  - ログイン画面には「Googleでログイン」のボタンだけがある（ユーザー決定）。Googleアカウントで認証できて、そのメールアドレスが
    管理者の登録（ユーザ管理ページ）に載っていれば入れる。招待メールのURL（?invite=…）を開いたときも、この画面が出る。
  - 作成者（管理者本人）：自分のPCでは、ログイン画面なしで入る（config.local.js の TK.AUTO_LOGIN）。
  - 一度入ると、このブラウザに30日間おぼえておく（ログアウトで消える）。登録から外されると、次に開いたときに入れなくなる。
  - クライアントID（TK.CONFIG.googleClientId）が未設定のあいだは、ボタンが出ず、設定の案内が出る（管理者が自分で作る）。
  ※ 検証はブラウザ内のみの簡易なもの（authlogic.js の注意書きを参照）。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  const A = TK.authLogic, h = TK.h, SKEY = 'tk.auth.session', MAX_DAYS = 30;
  let onLogin = null, nonce = '';

  const cfg = function () { return TK.CONFIG; };
  const getSession = function () { try { return JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { return null; } };
  const setSession = function (s) { try { localStorage.setItem(SKEY, JSON.stringify(s)); } catch (e) { /* 何もしない */ } };
  const showMsg = function (t) { const e = document.getElementById('g-msg'); if (e) e.textContent = t || ''; };

  function randomHex() {
    const a = new Uint8Array(16);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a); else a.forEach(function (_, i) { a[i] = Math.floor(Math.random() * 256); });
    return Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  }

  function enter(u, auto, remember) {
    TK.auth.user = { email: u.email, name: u.name, auto: !!auto };
    if (remember) setSession({ email: u.email, at: Date.now() });
    if (onLogin) onLogin();
  }

  /** Googleから返ったトークンを検査して、登録された人なら入れる */
  function acceptCredential(token) {
    const r = A.verifyClaims(A.decodeJwt(token), { clientId: cfg().googleClientId, nonce: nonce, now: Date.now() / 1000 });
    if (!r.ok) { showMsg(r.reason); return r; }
    const u = A.findUser(r.user.email, TK.ADMINS, TK.STAFF);
    if (!u) {
      const m = 'このGoogleアカウント（' + r.user.email + '）は登録されていません。管理者に登録を依頼するか、登録されたメールアドレスのアカウントでログインしてください。';
      showMsg(m); return { ok: false, reason: m };
    }
    // 名前は登録された名前を使う（登録がなければGoogleのアカウント名）
    enter(u, false, true);
    return { ok: true, user: u };
  }

  function loginScreen() {
    const id = cfg().googleClientId, invited = (TK.userLogic && TK.userLogic.parseInvite(location.search)) || '';
    document.getElementById('main').innerHTML = '<div class="login"><div class="lcard">' +
      '<div class="lbrand">トクティーシステム</div><h1 style="margin:6px 0 4px">ログイン</h1>' +
      (invited ? '<div class="note" style="margin-bottom:14px">ご招待ありがとうございます。<b>' + h(invited) + '</b> のGoogleアカウントでログインしてください。</div>'
        : '<p style="line-height:1.8;margin:0 0 16px">管理者に登録されたメールアドレスのGoogleアカウントでログインしてください。</p>') +
      (id ? '<div id="g-btn" style="min-height:44px"></div>'
        : '<div class="banner" style="margin-bottom:12px"><b>Googleログインの設定が、まだ終わっていません。</b><br>管理者が <code>docs/Googleログイン設定手順.md</code> の手順で「クライアントID」を作り、<code>js/config.local.js</code> に設定すると、ここにログインボタンが出ます。</div>') +
      '<div id="g-msg" class="warn" style="margin-top:10px;min-height:20px;line-height:1.7"></div>' +
      '</div></div>';
  }

  function initGoogle() {
    const g = window.google && google.accounts && google.accounts.id;
    if (!g) { showMsg('Googleのログイン部品を読み込めませんでした。ネットワークを確認して、画面を再読み込みしてください。'); return; }
    nonce = randomHex();
    g.initialize({ client_id: cfg().googleClientId, callback: function (resp) { acceptCredential(resp && resp.credential); }, nonce: nonce, auto_select: false, cancel_on_tap_outside: true });
    g.renderButton(document.getElementById('g-btn'), { theme: 'outline', size: 'large', text: 'signin_with', locale: 'ja', width: 300 });
  }
  function loadGoogleScript() {
    if (window.google && google.accounts) return initGoogle();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.defer = true;
    s.onload = initGoogle; s.onerror = function () { showMsg('Googleのログイン部品を読み込めませんでした。ネットワークを確認して、画面を再読み込みしてください。'); };
    document.head.appendChild(s);
  }

  TK.auth = {
    user: null,
    /** 起動。作成者のPC・ログイン済みならそのまま cb を呼ぶ。それ以外はログイン画面（Googleのボタンのみ）を出す */
    start: function (cb) {
      onLogin = cb;
      const auto = A.autoUser(TK.AUTO_LOGIN, location.hostname, location.protocol, TK.ADMINS, TK.STAFF);
      if (auto) return enter(auto, true, false);
      const demo = A.demoUser(TK.DEMO_LOGIN, TK.ADMINS, TK.STAFF);   // デモ版（公開用コピー）だけ
      if (demo) return enter(demo, false, false);
      const s = A.sessionUser(getSession(), Date.now(), MAX_DAYS, TK.ADMINS, TK.STAFF);
      if (s) return enter(s, false, false);
      loginScreen();
      if (cfg().googleClientId) loadGoogleScript();
    },
    logout: function () {
      try { localStorage.removeItem(SKEY); } catch (e) { /* 何もしない */ }
      try { if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect(); } catch (e) { /* 何もしない */ }
      TK.auth.user = null;
      location.href = location.href.replace(/[?#].*$/, '');   // 招待のURL（?invite=）が残らないようにして、ログイン画面へ
    },
    acceptCredential: acceptCredential   // テスト用の入口（通常は Google の部品が呼ぶ）
  };
})();
