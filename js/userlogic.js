/*
  ユーザ管理の判定（画面に依存しない。node でテストできる：tests/user.test.js）。
  - 権限は「管理者」と「一般ユーザ」の2つ。管理者がメールアドレスを登録する。
  - 登録元は2つ：config.local.js（固定。ページでは変更・削除できない）／ユーザ管理ページで登録したもの（変更・削除できる）。
  - 招待：ページの「メール作成」で、招待のURL入りのメールの下書きを作る（実際に送るのは管理者が送信を押したとき）。
    URLを開くとログイン画面が出て、「Googleでログイン」ボタンで認証できれば入れる。
  ※ 保存先はいまはこのブラウザのみ（TK.api.users）。他のPC・他の人には、まだ届かない（クラウドDBをつなぐと届く）。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  const U = (TK.userLogic = {});

  U.ROLES = [['user', '一般ユーザ'], ['admin', '管理者']];
  U.TEAMS = ['外国人CS', '日本人CS', '営業', '総務', 'その他'];
  U.MAX_NAME = 50;

  const email = function (s) { return String(s == null ? '' : s).trim().toLowerCase(); };
  const validEmail = function (s) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email(s)); };

  /** 入力の検査。問題があれば理由（文字列）、なければ空。existing は、すでにある全員のメールアドレス */
  U.validate = function (p, existing) {
    if (!validEmail(p.email)) return 'メールアドレスの形式が正しくありません';
    if ((existing || []).some(function (e) { return email(e) === email(p.email); })) return 'このメールアドレスはすでに登録されています';
    if (String(p.name || '').trim().length > U.MAX_NAME) return '名前は' + U.MAX_NAME + '文字以内にしてください';
    if (!U.ROLES.some(function (r) { return r[0] === p.role; })) return '権限を選んでください';
    return '';
  };

  /** 登録するユーザの形を作る */
  U.make = function (p) {
    const e = email(p.email);
    return { email: e, name: String(p.name || '').trim() || e.split('@')[0], role: p.role === 'admin' ? 'admin' : 'user', team: String(p.team || '').trim(), by: email(p.by), at: p.at || '', invitedAt: '' };
  };

  /**
    固定の登録（config.local.js の ADMINS・STAFF）と、ページで登録した人（stored）を合わせる。
    返す形：{ admins:[メール], staff:[{email,name,team}], rows:[画面用の行] }
    同じメールが両方にあるときは、固定の登録を優先する。
  */
  U.merge = function (baseAdmins, baseStaff, stored) {
    const rows = [], seen = {};
    const add = function (r) { if (!seen[r.email]) { seen[r.email] = true; rows.push(r); } };
    (baseAdmins || []).forEach(function (a) {
      const e = email(a); if (!e) return;
      const st = (baseStaff || []).filter(function (s) { return email(s.email) === e; })[0];
      add({ email: e, name: (st && st.name) || e.split('@')[0], role: 'admin', team: (st && st.team) || '', source: 'config', invitedAt: '' });
    });
    (baseStaff || []).forEach(function (s) {
      const e = email(s.email); if (!e) return;
      add({ email: e, name: s.name || e.split('@')[0], role: 'user', team: s.team || '', source: 'config', invitedAt: '' });
    });
    (stored || []).forEach(function (s) {
      const e = email(s && s.email); if (!e || !validEmail(e)) return;
      add({ email: e, name: s.name || e.split('@')[0], role: s.role === 'admin' ? 'admin' : 'user', team: s.team || '', source: 'stored', invitedAt: s.invitedAt || '', at: s.at || '' });
    });
    const admins = rows.filter(function (r) { return r.role === 'admin'; }).map(function (r) { return r.email; });
    // ログイン・マイページ用の担当者リスト（固定の元の項目 names などは、固定側をそのまま残す）
    const staff = (baseStaff || []).slice();
    rows.forEach(function (r) { if (r.source === 'stored') staff.push({ email: r.email, name: r.name, team: r.team }); });
    return { admins: admins, staff: staff, rows: rows };
  };

  /** 権限の変更・削除ができるか。ページで登録した人だけ。自分自身は不可（管理者がいなくなるのを防ぐ） */
  U.canEdit = function (row, selfEmail) { return !!row && row.source === 'stored' && email(row.email) !== email(selfEmail); };

  /** 招待のURLを作る。base は、このシステムを開くURL（?以降・#以降は取り除く） */
  U.inviteUrl = function (base, to) {
    const b = String(base || '').trim().replace(/[?#].*$/, '');
    return b + '?invite=' + encodeURIComponent(email(to));
  };
  /** URLの ?invite=… から、招待されたメールアドレスを取り出す。なければ '' */
  U.parseInvite = function (search) {
    const m = /[?&]invite=([^&#]*)/.exec(String(search || ''));
    if (!m) return '';
    try { const e = decodeURIComponent(m[1]); return validEmail(e) ? email(e) : ''; } catch (err) { return ''; }
  };

  /** 招待のURLとして使えるか。{ ok, warn }。ファイルを開く・localhost のURLは、他の人は開けないので warn */
  U.checkBase = function (base) {
    const b = String(base || '').trim();
    if (!/^https?:\/\/[^\s/]+/i.test(b)) return { ok: false, warn: 'URLは https:// から始まる形で入力してください' };
    if (/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(b)) return { ok: true, warn: 'localhost のURLは、あなたのPCでしか開けません。他の人に届くのは、公開先のURLです' };
    return { ok: true, warn: '' };
  };

  U.mailSubject = '【トクティーシステム】ご利用のご案内';
  U.mailBody = function (name, url, to, sender) {
    return String(name || '').trim() + ' 様\n\n' +
      'トクティーシステムにご登録しました。\n' +
      '下のURLを開き、「Googleでログイン」のボタンを押して、このメールアドレス（' + email(to) + '）のGoogleアカウントでログインしてください。\n\n' +
      url + '\n\n' +
      '※ このメールアドレス以外のGoogleアカウントでは、ログインできません。\n' +
      '※ 心当たりがない場合は、このメールを破棄してください。\n\n' +
      String(sender || '').trim();
  };
  /** Gmail（ブラウザ）の新規作成画面を開くURL。会社はGoogleアカウントのため、まずこちら */
  U.gmailUrl = function (to, subject, body) {
    return 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(email(to)) + '&su=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  };
  /** 自分のメールソフトを開くURL */
  U.mailtoUrl = function (to, subject, body) {
    return 'mailto:' + encodeURIComponent(email(to)) + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  };
})();
