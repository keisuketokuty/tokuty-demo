/*
  ビザ申請管理ページの判定（画面に依存しない部分）。テスト：tests/visaapp.test.js
  ※ 「企業情報の未・済」は暫定の判定（PFの企業情報の項目が揃っているか）。PFの雇用主の提出書類の状況が取れるようになったら差し替える。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});
  const V = (TK.vaLogic = {});

  /** ステータス（列：ビザ申請状況）の選択肢 */
  V.STATUSES = ['準備中', '申請中', '追加資料対応', '許可'];
  /** 建設計画の選択肢（列：建設計画（未・済））。空は「未」として扱う */
  V.CONS = ['未', '済'];

  const nfkc = function (s) { return String(s == null ? '' : s).normalize('NFKC'); };
  const key = function (s) { return nfkc(s).replace(/[\s　]/g, '').toLowerCase(); };

  /** 就業者の表の対象か：現在のビザが特定活動（→技能への変更）または特定技能（→更新） */
  V.isChangeOrRenew = function (w) { return /特定活動|特定技能/.test(nfkc(w && w.vNow)); };

  /**
    2つの表に分ける。pre＝内定後の方（就業前：転職・海外から新規入社の未就業者）／cur＝就業者の方（在籍中で、特定活動・特定技能。all を true にすると在籍中の全員）。
    退職済は入れない
  */
  V.groups = function (workers, opt) {
    const all = !!(opt && opt.all);
    return {
      pre: workers.filter(function (w) { return w.st === '就業前'; }),
      cur: workers.filter(function (w) { return w.st === '在籍中' && (all || V.isChangeOrRenew(w)); })
    };
  };

  /** ビザ期限の早い順（期限が空の人は最後。同じなら名前順） */
  V.sortByExp = function (list) {
    const d = function (w) { return /^\d{4}\/\d{2}\/\d{2}$/.test(String(w.vExp || '')) ? String(w.vExp) : '9999/99/99'; };
    return list.slice().sort(function (a, b) { return d(a).localeCompare(d(b)) || String(a.n).localeCompare(String(b.n), 'ja'); });
  };

  /** 絞り込み。q＝就業者名・企業名の一部（空白・大文字小文字・全角半角を無視）／staff＝担当者（'' は絞らない、V.NONE は未設定）／status＝ステータス（''は絞らない） */
  V.NONE = '（未設定）';
  V.filter = function (list, f) {
    const q = key(f && f.q), staff = f && f.staff, status = f && f.status;
    return list.filter(function (w) {
      if (q && key(w.n).indexOf(q) < 0 && key(w.co).indexOf(q) < 0) return false;
      if (staff && (staff === V.NONE ? String(w.vmk || '').trim() !== '' : String(w.vmk || '').trim() !== staff)) return false;
      if (status && String(w.vSt || '') !== status) return false;
      return true;
    });
  };

  /** 企業情報の項目（PFの企業情報）。row は companylogic.merge 後の企業の行 */
  V.infoItems = function (row) {
    const r = row || {};
    const it = function (label, v) { return { label: label, ok: String(v == null ? '' : v).trim() !== '' }; };
    return [it('法人番号', r.pfCorpNo), it('郵便番号', r.pfZip), it('住所', r.adr), it('電話番号', r.tel), it('代表者名', r.rep), it('代表者役職', r.pfRepRole)];
  };
  /** 企業情報の未・済（自動）。項目がすべて入っていれば「済」。企業が見つからなければ「未」 */
  V.infoState = function (row) { return V.infoItems(row).every(function (x) { return x.ok; }) ? '済' : '未'; };

  /** 建設計画の状態（空・不明は「未」） */
  V.consState = function (w) { return String((w && w.conSt) || '').trim() === '済' ? '済' : '未'; };

  /** 添付リンクとして保存してよいか（http(s)のURLか、空＝外す） */
  V.validLink = function (s) { const t = nfkc(s).trim(); return t === '' || /^https?:\/\/\S+$/.test(t); };
  V.cleanLink = function (s) { return nfkc(s).trim(); };

  /** 担当者の選択肢：登録済みのスタッフ名（重複なし）＋いま入っている値（一覧に無くても消さない） */
  V.staffOptions = function (staff, current) {
    const out = [];
    (staff || []).forEach(function (s) { const n = String((s && s.name) || '').trim(); if (n && out.indexOf(n) < 0) out.push(n); });
    const c = String(current || '').trim();
    if (c && out.indexOf(c) < 0) out.push(c);
    return out;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = V;
})();
