/*
  「追加した列」の判定ロジック（画面に依存しない。node でテストできる：tests/column.test.js）。
  決まり（ユーザー指示 2026-12-07）
    - 管理者が列を追加したら、「全員に表示」か「自分だけ」かを選べる。
    - 管理者ではない一般ユーザーが追加した列は、必ず「自分だけ」。
    - 並べ替え・表示項目の並び順は、全員には反映せず自分だけ（保存先が個人ごと。app.js）。
  ※ 管理者の判定はブラウザ内のため、実データをつなぐ前にサーバー側の判定に切り替えること。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  const C = (TK.colLogic = {});

  /** 追加できる列の種類（キー, 表示名） */
  C.TYPES = [['text', '文字'], ['date', '日付'], ['url', 'リンク'], ['money', '金額（円）']];
  C.MAX_LABEL = 30;

  const norm = function (s) { return String(s == null ? '' : s).normalize('NFKC').replace(/[\s　]/g, '').toLowerCase(); };
  const email = function (s) { return String(s == null ? '' : s).trim().toLowerCase(); };

  /** 範囲の決定。管理者だけ 'all'（全員に表示）を選べる。それ以外は必ず 'me'（自分だけ） */
  C.normScope = function (scope, isAdmin) { return isAdmin && scope === 'all' ? 'all' : 'me'; };

  /** 入力の検査。問題があれば理由（文字列）、なければ空。existing は、いま画面にある列の表示名の一覧 */
  C.validate = function (label, type, existing) {
    const t = String(label == null ? '' : label).trim();
    if (!t) return '列の名前を入力してください';
    if (t.length > C.MAX_LABEL) return '列の名前は' + C.MAX_LABEL + '文字以内にしてください';
    if (!C.TYPES.some(function (x) { return x[0] === type; })) return '列の種類を選んでください';
    if ((existing || []).some(function (x) { return norm(x) === norm(t); })) return '同じ名前の列がすでにあります';
    return '';
  };

  /** 列の定義を作る。id は呼び出し側で作る（テストしやすくするため） */
  C.make = function (p) {
    return { k: 'x_' + p.id, label: String(p.label).trim(), t: p.type, scope: C.normScope(p.scope, p.isAdmin), owner: email(p.owner), at: p.at || '' };
  };

  /** そのユーザーに見える列：「全員に表示」の列 ＋ 自分が作った「自分だけ」の列 */
  C.visibleFor = function (defs, userEmail) {
    const me = email(userEmail);
    return (defs || []).filter(function (d) { return d && (d.scope === 'all' || (!!me && email(d.owner) === me)); });
  };

  /** 削除できるか。「全員に表示」の列は管理者だけ。「自分だけ」の列は作った本人だけ */
  C.canRemove = function (def, userEmail, isAdmin) {
    if (!def) return false;
    return def.scope === 'all' ? !!isAdmin : !!email(userEmail) && email(def.owner) === email(userEmail);
  };

  /** 画面の説明用 */
  C.scopeLabel = function (def) { return def.scope === 'all' ? '全員' : '自分だけ'; };
})();
