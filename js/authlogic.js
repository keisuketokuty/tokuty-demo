/*
  ログインの判定（画面に依存しない。node でテストできる：tests/auth.test.js）。
  ユーザー決定（2026-12-07）
    - ログインは「Googleアカウントでログイン」のボタンだけ。登録（招待）されたメールアドレスのGoogleアカウントで認証できれば入れる。
    - 登録は管理者がユーザ管理ページで行う（メールアドレス・権限＝管理者／一般）。招待のURLを開くとログイン画面が出る。
    - 作成者（管理者本人）は、自分のPCではログイン不要（config.local.js の TK.AUTO_LOGIN に自分のメールを書いたPCだけ）。
    - 費用をかけない簡易なものにする（堅牢さは求めない）。
  ※ 検証はブラウザの中だけで行う簡易なもの（本当の認証ではない）。実データ（トクティーPF・クラウドDB）をつなぐ前に、
    サーバー側で Google の ID トークンと権限を検証する仕組みに切り替えること。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  const A = (TK.authLogic = {});

  A.normEmail = function (s) { return String(s == null ? '' : s).trim().toLowerCase(); };
  A.validEmail = function (s) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(A.normEmail(s)); };

  /** 自分のPCで開いているか（localhost、またはファイルを直接開いた場合） */
  A.isLocal = function (hostname, protocol) {
    return protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].indexOf(hostname) >= 0;
  };

  /* ---- Google の ID トークン（JWT）の読み取りと検査 ---- */
  function b64urlDecode(s) {
    let t = String(s).replace(/-/g, '+').replace(/_/g, '/');
    while (t.length % 4) t += '=';
    const bin = atob(t), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  }
  /** JWTの中身（claims）を読む。読めなければ null。※署名は検査しない（ブラウザ内の簡易な確認） */
  A.decodeJwt = function (token) {
    try {
      const p = String(token || '').split('.');
      if (p.length !== 3) return null;
      const o = JSON.parse(b64urlDecode(p[1]));
      return o && typeof o === 'object' ? o : null;
    } catch (e) { return null; }
  };

  /**
    Googleから返ったトークンの中身を検査する。opts: { clientId, nonce, now（秒） }
    返す形：{ ok:true, user:{ email, name } } または { ok:false, reason }
    ドメインは問わない（誰が入れるかは「登録リスト」で決める）。
  */
  A.verifyClaims = function (p, opts) {
    if (!p) return { ok: false, reason: 'ログイン情報を読み取れませんでした。もう一度お試しください' };
    if (p.iss !== 'https://accounts.google.com' && p.iss !== 'accounts.google.com') return { ok: false, reason: 'Googleからのログイン情報ではありません' };
    const aud = Array.isArray(p.aud) ? p.aud : [p.aud];
    if (!opts.clientId || aud.indexOf(opts.clientId) < 0) return { ok: false, reason: 'このシステム宛てのログイン情報ではありません' };
    if (typeof p.exp !== 'number' || p.exp <= opts.now) return { ok: false, reason: 'ログイン情報の有効期限が切れています。もう一度お試しください' };
    if (opts.nonce && p.nonce !== opts.nonce) return { ok: false, reason: 'ログイン情報が一致しません。画面を再読み込みして、もう一度お試しください' };
    const email = A.normEmail(p.email);
    if (!A.validEmail(email) || p.email_verified !== true) return { ok: false, reason: 'メールアドレスが確認できていないGoogleアカウントです' };
    return { ok: true, user: { email: email, name: String(p.name || '').trim() || email } };
  };

  /**
    登録リストの中から、メールアドレスが一致する人を探す。なければ null。
    返す形：{ email, name, team, admin }。登録リスト＝ 担当者（staff）＋ 管理者（admins）
  */
  A.findUser = function (email, admins, staff) {
    const e = A.normEmail(email);
    if (!A.validEmail(e)) return null;
    const isAdmin = (admins || []).some(function (a) { return A.normEmail(a) === e; });
    const st = (staff || []).filter(function (s) { return A.normEmail(s && s.email) === e; })[0] || null;
    if (!isAdmin && !st) return null;
    return { email: e, name: (st && String(st.name || '').trim()) || e.split('@')[0], team: (st && st.team) || '', admin: isAdmin };
  };

  /** ログイン不要で入れる人（作成者）。自分のPCで、config.local.js に自動ログインのメールを書いていて、登録リストにもいるときだけ */
  A.autoUser = function (autoEmail, hostname, protocol, admins, staff) {
    if (!autoEmail || !A.isLocal(hostname, protocol)) return null;
    return A.findUser(autoEmail, admins, staff);
  };

  /**
    デモ版（公開用の見せるだけのコピー）：登録リスト（架空）の中の人として、ログイン画面なしで入る。どのアドレスでも入れる（localhost に限らない）。
    ※ 本物のシステムの設定には書かない（TK.DEMO_LOGIN は、公開用コピーを作る tools/make-demo.js が作る設定にだけ入る）。
  */
  A.demoUser = function (demoEmail, admins, staff) {
    if (!demoEmail) return null;
    return A.findUser(demoEmail, admins, staff);
  };

  /**
    保存したログイン状態を、まだ使ってよいか。期限内で、かつ、いまも登録リストに載っているとき。
    （管理者が登録リストから外せば、次に開いたときに入れなくなる）
  */
  A.sessionUser = function (s, nowMs, maxDays, admins, staff) {
    if (!s || typeof s !== 'object' || !s.email || typeof s.at !== 'number') return null;
    if (nowMs - s.at > (maxDays || 30) * 86400000 || nowMs < s.at) return null;
    return A.findUser(s.email, admins, staff);
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = A;
})();
