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

  /** 本人書類の選択肢（列：本人書類（未・済））。空は「未」として扱う */
  V.DOCS = ['未', '済'];
  /** 雇用条件書の選択肢（列：雇用条件書（状況））。空は「未」として扱う */
  V.EMPS = ['未', '企業待ち', '本人待ち', '済'];

  const nfkc = function (s) { return String(s == null ? '' : s).normalize('NFKC'); };
  const key = function (s) { return nfkc(s).replace(/[\s　]/g, '').toLowerCase(); };

  /** 就業者の表の対象か：現在のビザが特定活動（→技能への変更）または特定技能（→更新） */
  V.isChangeOrRenew = function (w) { return /特定活動|特定技能/.test(nfkc(w && w.vNow)); };

  /**
    2つの表に分ける。pre＝内定後の方（就業前：転職・海外から新規入社の未就業者）／cur＝就業者の方（在籍中で、特定活動・特定技能。all を true にすると在籍中の全員）。
    退職済は入れない
  */
  V.groups = function (workers, opt) {
    const all = !!(opt && opt.all), today = opt && opt.today, ex = (opt && opt.exclude) || V.isGo2Listed;
    return {
      pre: workers.filter(function (w) { return w.st === '就業前' && !ex(w); }),
      cur: workers.filter(function (w) { return w.st === '在籍中' && (all || V.isChangeOrRenew(w)) && V.dueSoon(w, today) && !ex(w); })
    };
  };

  /** 月を足す（同じ日。その月に無い日は末日に収める）。日付（YYYY/MM/DD）でなければ '' */
  const p2 = function (n) { return ('0' + n).slice(-2); };
  V.addMonths = function (ymd, n) {
    const m = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(String(ymd || ''));
    if (!m) return '';
    const first = new Date(Number(m[1]), Number(m[2]) - 1 + n, 1), last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    return first.getFullYear() + '/' + p2(first.getMonth() + 1) + '/' + p2(Math.min(Number(m[3]), last));
  };
  /** 就業者の表に出す時期：ビザ期限が「今日から4か月後」以前（期限切れも含む）。期限が日付でない人、基準日が無いときは出さない。根拠：期限 ≦ 今日＋4か月（同じ日も含む） */
  V.SHOW_MONTHS = 4;
  V.dueSoon = function (w, today) {
    const exp = String((w && w.vExp) || '').trim(), lim = V.addMonths(today, V.SHOW_MONTHS);
    return !!lim && /^\d{4}\/\d{2}\/\d{2}$/.test(exp) && exp <= lim;
  };
  /** 2号のリストに入っている人は、この画面に出さない。2号のリストのページを作ったら、TK.go2.has(就業者ID) を用意する（いまは誰も除かない） */
  V.isGo2Listed = function (w) { const g = (typeof window !== 'undefined' && window.TK && window.TK.go2) || null; return !!(g && typeof g.has === 'function' && w && g.has(w.id)); };

  /**
    申請予定VISAのルール（就業者＝在籍中の人。ユーザー指示 2026-12-08）。現在のVISAが
      特定活動（建設分野・工業製品製造業）→ 'red'（自動では入れない・薄い赤で目印）／特定活動（その他）→ 特定技能／特定技能（すべての分野）→ 特定技能更新
    分野は、業種の列か、現在のVISAの文字（括弧の中など）のどちらかに入っていれば判定する。どれにも当てはまらなければ kind は ''（ルールなし）
  */
  V.planOf = function (w) {
    const now = nfkc(w && w.vNow), field = nfkc((w && w.ind) || '') + ' ' + now;
    if (/特定活動/.test(now)) return /建設|工業製品製造/.test(field) ? { kind: 'red', value: '' } : { kind: 'tokutei', value: '特定技能' };
    if (/特定技能/.test(now)) return { kind: 'renew', value: '特定技能更新' };
    return { kind: '', value: null };
  };
  /** ルールを、在籍中の人の「申請するビザ種別」（vNew）に反映する（手で入力した人・手入力で追加した行は、そのまま）。内定後の人は何もしない */
  V.applyPlan = function (w) {
    if (!w || w.manual || (w._ed && w._ed.vNew) || w.st !== '在籍中') return;
    const p = V.planOf(w);
    if (p.kind) w.vNew = p.value;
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

  /** 本人書類の状態（空・不明は「未」） */
  V.docState = function (w) { return String((w && w.docSt) || '').trim() === '済' ? '済' : '未'; };
  /** 雇用条件書の状態（空・不明は「未」） */
  V.empState = function (w) { const s = String((w && w.empSt) || '').trim(); return V.EMPS.indexOf(s) >= 0 ? s : '未'; };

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
