/*
  部署の切り替え（黒いメニューの一番上）。画面に依存しない部分。テスト：tests/dept.test.js
  部署：営業・日本人CS・就業者サポート（いまのメニューは就業者サポート用。外国人CS担当者＝就業者サポート）。部署ごとにメニューの項目を変えられる（DEPT_PAGES）。
  ※ 部署ごとのメニューの中身は、これから決める。決まるまで、就業者サポート以外は共通のページだけを出す（準備中の表示つき）。
  ※ 表示を切り替えるだけで、見られるデータの制限ではない（誰でも全部署を選べる）。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  const D = (TK.deptLogic = {});

  D.DEPTS = [
    { id: 'sales', label: '営業' },
    { id: 'jcs', label: '日本人CS' },
    { id: 'support', label: '就業者サポート' }
  ];
  /** 部署ごとに出すメニューのページ（null＝すべて）。部署のメニューが決まったら、ここだけ直す */
  D.COMMON = ['mypage', 'workers', 'companies'];
  D.DEPT_PAGES = { support: null, sales: D.COMMON, jcs: D.COMMON };
  /** 部署ごとの「準備中」の案内（メニューが決まったら空にする） */
  D.PENDING = { sales: true, jcs: true };

  D.valid = function (id) { return D.DEPTS.some(function (d) { return d.id === id; }); };
  D.labelOf = function (id) { const d = D.DEPTS.filter(function (x) { return x.id === id; })[0]; return d ? d.label : ''; };
  /** 登録された担当者のチーム名（「営業」「日本人CS」「就業者サポート」。「外国人CS」も就業者サポート）→ 最初に選んでおく部署。分からなければ就業者サポート */
  D.defaultFor = function (team) {
    const t = String(team == null ? '' : team).normalize('NFKC').replace(/\s/g, '');
    if (t.indexOf('外国人CS') >= 0 || t.indexOf('外国人サポート') >= 0) return 'support';   // 外国人CS担当者＝就業者サポート
    const hit = D.DEPTS.filter(function (d) { return t.indexOf(d.label.replace(/\s/g, '')) >= 0; })[0];
    return hit ? hit.id : 'support';
  };
  /** 保存してある部署（無効なら default） */
  D.pick = function (saved, def) { return D.valid(saved) ? saved : (D.valid(def) ? def : 'support'); };
  /**
    メニュー（NAV）を部署で絞る。ページの項目だけを絞り、項目が無くなったセクションは出さない。管理者専用のセクション（adminOnly）は、部署に関係なく管理者だけに出す
    nav＝[{ sec, items:[{id,…}], adminOnly? }]。返す値：同じ形の配列
  */
  D.filterNav = function (nav, dept, isAdmin) {
    const pages = Object.prototype.hasOwnProperty.call(D.DEPT_PAGES, dept) ? D.DEPT_PAGES[dept] : null;
    return nav.filter(function (s) { return !s.adminOnly || isAdmin; }).map(function (s) {
      if (s.adminOnly || !pages) return s;
      return Object.assign({}, s, { items: s.items.filter(function (it) { return pages.indexOf(it.id) >= 0; }) });
    }).filter(function (s) { return s.items.length > 0; });
  };
  /** いまのページが、この部署のメニューにあるか（無ければマイページへ戻す判断に使う） */
  D.hasPage = function (nav, dept, isAdmin, view) {
    return D.filterNav(nav, dept, isAdmin).some(function (s) { return s.items.some(function (it) { return it.id === view; }); });
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = D;
})();
