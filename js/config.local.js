/* デモ版の設定（すべて架空。tools/make-demo.js が作る）。本物の設定は含まない */
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  TK.DEMO_LOGIN = 'demo@example.invalid';
  TK.ADMINS = ['demo@example.invalid'];
  TK.STAFF = [{ email: 'demo@example.invalid', name: 'デモ管理者', team: '外国人CS' }];
})();
