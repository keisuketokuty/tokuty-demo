/*
  開発用の架空データ生成。実在の人物・企業のデータではない。
  電話番号・URLなどもすべてダミー（example.invalid は実在しないドメイン）。
  同じ見た目になるよう、乱数は固定の種から作る。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});

  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const NAMES = {
    'ベトナム': { fam: ['NGUYEN', 'TRAN', 'LE', 'PHAM', 'HOANG'], giv: ['VAN AN', 'THI MAI', 'QUOC BAO', 'MINH ANH', 'THI LAN', 'DUC HIEU'] },
    'カンボジア': { fam: ['SOK', 'CHAN', 'KONG', 'SENG', 'HENG'], giv: ['SOPHEAK', 'DARA', 'SREY MOM', 'VANNA', 'PICH', 'SOKHA'] },
    'ミャンマー': { fam: ['AUNG', 'KYAW', 'HTUN', 'WIN', 'ZAW'], giv: ['MIN THU', 'THANDAR', 'MOE MOE', 'HLA', 'SU SU', 'NAING'] },
    'ネパール': { fam: ['SHARMA', 'THAPA', 'GURUNG', 'RAI', 'TAMANG'], giv: ['RAMESH', 'SITA', 'BIKASH', 'SUNITA', 'ANIL', 'PRAMILA'] },
    'バングラデシュ': { fam: ['HOSSAIN', 'RAHMAN', 'AHMED', 'KHAN', 'ISLAM'], giv: ['RAFIQ', 'FARIHA', 'KARIM', 'NASRIN', 'SHAMIM', 'TANIA'] },
    'インドネシア': { fam: ['PRATAMA', 'WIJAYA', 'SANTOSO', 'LESTARI', 'HAKIM'], giv: ['ADI', 'SITI', 'BUDI', 'DEWI', 'RIZKY', 'AYU'] }
  };
  const INDUSTRIES = ['建設', '介護', '外食業', '農業', '飲食料品製造業', '宿泊', '工業製品製造業', 'ビルクリーニング', '自動車整備'];
  const PREFS = ['東京都', '神奈川県', '埼玉県', '千葉県', '愛知県', '大阪府', '福岡県', '北海道', '宮城県', '広島県'];
  const VNEW = ['特定技能', '特定技能', '特定技能', '特定活動', '海外認定（技能）', '特定技能（国内）'];
  const VNOW = ['技能実習', '留学', '特定活動', '特定技能', '海外在住'];
  const VST_PENDING = ['申請中', '追加資料対応'];
  const DELAY = ['企業の確認待ち', '書類の不備', '担当者の不在'];

  TK.buildMock = function (count) {
    const r = rng(20261202);
    const pick = function (a) { return a[Math.floor(r() * a.length)]; };
    const int = function (a, b) { return a + Math.floor(r() * (b - a + 1)); };
    const yes = function (p) { return r() < p; };
    const today = TK.today();
    const nowY = Number(today.slice(0, 4));
    const ymLabel = function (d) { return d.slice(0, 4) + '年' + Number(d.slice(5, 7)) + '月'; };
    const ids = function (prefix, n) { const a = []; for (let i = 0; i < n; i++) a.push(prefix + String.fromCharCode(65 + i)); return a; };
    // 担当コーディネーター：登録済みの外国人CS（TK.STAFF）がいれば、その名前を使う（マイページの動作確認用）。いなければ仮名
    const FCS = (TK.STAFF || []).filter(function (s) { return s.team === '外国人CS'; }).map(function (s) { return s.name; });
    const CS = ids('CS-', 4), SALES = ids('営業-', 4), COORD = FCS.length ? FCS : ids('CO-', 5), VMK = ids('ビザ-', 3), GYO = ['行政書士-A', '行政書士-B'];

    // 企業（架空）
    const companies = [];
    for (let i = 0; i < 26; i++) {
      const pref = pick(PREFS);
      companies.push({
        name: 'サンプル' + pick(['建設', '介護', 'フーズ', '農園', '製作所', 'ホテル', 'クリーン', 'オート']) + (i + 1) + '株式会社',
        ind: pick(INDUSTRIES), pref: pref,
        adr: pref + 'サンプル市テスト町' + int(1, 9) + '-' + int(1, 20) + '-' + int(1, 9),
        cp: '担当者' + String.fromCharCode(65 + (i % 26)),
        tel: '03-0000-' + String(1000 + i).slice(-4)
      });
      // PFの企業情報（画面の項目に合わせた架空の値）
      const c = companies[companies.length - 1];
      c.corpNo = String(1000000000000 + (i + 1) * 7919011).slice(0, 13);
      c.zip = String(1000000 + (i + 1) * 311).slice(0, 7);
      c.city = 'サンプル市'; c.town = 'テスト町'; c.block = c.adr.replace(/^.*テスト町/, ''); c.building = 'サンプルビル' + (i + 1) + '号';
      c.adr = c.pref + c.city + c.town + c.block + '　' + c.building;
      c.rep = '代表 ' + String.fromCharCode(65 + (i % 26)) + '太郎'; c.repRole = '代表取締役';
    }

    const rows = [];
    for (let i = 0; i < count; i++) {
      const nat = pick(Object.keys(NAMES)), nm = NAMES[nat];
      const co = pick(companies);
      const w = { id: 'M-' + String(i + 1).padStart(4, '0') };
      w.n = pick(nm.fam) + ' ' + pick(nm.giv);
      w.nat = nat; w.sex = pick(['男', '女']);
      w.co = co.name; w.ind = co.ind; w.area = co.pref; w.cp = co.cp; w.tel = co.tel; w.adr = co.adr;
      w.cs = pick(CS); w.sales = pick(SALES); w.coord = pick(COORD); w.vmk = pick(VMK); w.gyo = pick(GYO);
      w.rsc = 'トクティー';
      w.pfUrl = String(TK.CONFIG.pfWorkerUrl).replace('{id}', encodeURIComponent(w.id));   // 仮のリンク。PF連携後は、PFが返す実際のURL

      // 日付（内定→申請→許可→勤務開始）
      const rawStartOff = yes(0.15) ? -int(1, 100) : int(0, 700);
      const rawStart = TK.addDays(today, -rawStartOff);
      w.offD = TK.addDays(rawStart, -int(60, 200));
      w.offM = ymLabel(w.offD);
      w.condD = TK.addDays(w.offD, int(5, 40));
      w.dOffCond = TK.diffDays(w.offD, w.condD);
      w.delay = w.dOffCond > 30 ? pick(DELAY) : '';
      const apply = TK.addDays(w.offD, int(30, 70));
      const grant = TK.addDays(apply, int(20, 50));
      w.startD = rawStart > TK.addDays(grant, 7) ? rawStart : TK.addDays(grant, 7);
      w.dOffNow = TK.diffDays(w.offD, today);
      w.vNew = pick(VNEW); w.vNow = pick(VNOW); w.vAt = w.vNow;

      if (apply <= today) {
        w.vApplyD = apply;
        w.dOffApply = TK.diffDays(w.offD, apply);
        w.vNo = 'DUMMY-' + String(100000 + i * 37).slice(-6);
        w.sentD = TK.addDays(apply, -int(1, 4));
        w.lpNo = '0000-0000-' + String(1000 + i).slice(-4);
        if (grant <= today) {
          w.vSt = '許可'; w.vGrantD = grant;
          w.dApplyGrant = TK.diffDays(apply, grant);
          let exp = TK.addDays(grant, 365);
          while (exp < today) exp = TK.addDays(exp, 365); // 更新されたものとして次の期限へ
          w.vExp = exp;
          if (w.vNew === '特定技能（国内）') w.dStartGrant = int(20, 90);
        } else { w.vSt = pick(VST_PENDING); if (yes(0.2)) w.vDefM = ymLabel(today); }
      } else { w.vSt = '準備中'; }
      w.online = yes(0.7) ? '済' : '';

      // 退職
      if (w.startD < TK.addDays(today, -60) && yes(0.1)) {
        w.retD = TK.addDays(w.startD, int(30, Math.max(31, TK.diffDays(w.startD, today) - 1)));
        w.retFlag = '済';
      }
      // 退職可能性（見本。乱数は使わず、在籍中の一部の人に決まった並びで入れる）
      if (!w.retD && i % 9 === 0) { w.risk = ['高', '中', '低', '要観察'][Math.floor(i / 9) % 4]; w.riskD = TK.addDays(today, -((i * 3) % 40)); }
      w.gEnd = TK.addDays(w.startD, 365); w.gEndM = ymLabel(w.gEnd);
      w.dup = ''; w.work = w.retD ? '停止' : (w.startD <= today ? '稼働' : '');

      // 書類
      w.coC = yes(0.85) ? '済' : '未'; w.coW = yes(0.85) ? '済' : '未'; w.oath = yes(0.9) ? '済' : '未';
      w.cardUrl = w.vGrantD ? 'https://example.invalid/cards/' + w.id : '';
      w.cardTo = pick(['本人', '雇用主']);
      w.vDocs = yes(0.8) ? '回収済' : '未回収';
      w.plat = yes(0.9) ? '登録済' : '未登録';
      w.council = yes(0.8) ? '済' : ''; w.jac = yes(0.3) ? '済' : ''; w.career = yes(0.3) ? '済' : '';
      w.kick = w.startD <= today ? TK.addDays(w.startD, -int(1, 7)) : '';
      w.dorm = yes(0.5) ? TK.addDays(w.startD, -int(0, 5)) : '';

      // 定期面談（今年の四半期ごと）
      for (let q = 1; q <= 4; q++) {
        const qs = nowY + '/' + TK.p2((q - 1) * 3 + 1) + '/01';
        const qe = TK.addDays(nowY + '/' + TK.p2(q * 3) + '/01', 27);
        if (w.startD <= qe && qs <= today && !(w.retD && w.retD < qs)) {
          const base = w.startD > qs ? w.startD : qs;
          const span = Math.max(1, Math.min(80, TK.diffDays(base, today > qe ? qe : today)));
          if (yes(0.85)) w['q' + q + 'c'] = TK.addDays(base, int(0, span));
          if (yes(0.85)) w['q' + q + 'w'] = TK.addDays(base, int(0, span));
        }
      }
      if (!w.retD) { w.nextC = TK.addDays(today, int(5, 90)); w.nextW = TK.addDays(today, int(5, 90)); }
      w.visitor = pick(CS); w.visitSt = pick(['完了', '予定', '調整中']);
      w.mtgFolder = w.vGrantD ? 'https://example.invalid/folders/' + w.id : '';

      // 費用・請求
      w.rsContract = yes(0.9) ? '締結済' : '未'; w.rsBill = pick(['月額', '四半期', '']);
      w.adv = pick(['可', '不可', '']);
      w.feeHire = pick([250000, 300000, 350000, 400000]); w.feeVisa = pick([100000, 150000, 200000]); w.feeRs = pick([20000, 25000, 30000]);
      w.jtb = yes(0.2) ? '利用' : ''; w.jtbPay = w.jtb ? 30000 : '';
      w.bank = yes(0.15) ? '連携' : ''; w.bankPay = w.bank ? 20000 : '';
      w.billSt = pick(['請求済', '未請求', '入金済']);
      w.advD = ''; w.detail = '';

      // 建設計画
      if (w.ind === '建設') {
        w.con = pick(['対象', '対象外']);
        if (w.con === '対象' && yes(0.7)) { w.conAp = TK.addDays(today, -int(30, 400)); w.conD1 = TK.addDays(w.conAp, 20); }
      }

      // 管理・その他
      w.grand = ''; w.chk = yes(0.5) ? '確認済' : ''; w.cmt = ''; w.resp = pick(['', '', '対応中', '完了']);
      w.link = ''; w.upd = TK.addDays(today, -int(0, 30)); w.tab = '';
      w.slackS = 'U' + String(10000000 + i * 13).slice(-8); w.slackC = 'U' + String(20000000 + i * 17).slice(-8);
      w.trk1 = ''; w.trk2 = ''; w.trk3 = '';
      rows.push(w);
    }
    // 初めて受け入れた日（PFの企業項目の想定：その企業の最も古い勤務開始日）
    const first = {};
    rows.forEach(function (w) { if (w.startD && (!first[w.co] || w.startD < first[w.co])) first[w.co] = w.startD; });
    companies.forEach(function (c) { c.firstD = first[c.name] || ''; });
    const master = {}; companies.forEach(function (c) { master[c.name] = c; });
    rows.companies = master;   // PFの企業マスタ（雇用主名 → 企業情報）。TK.api.getWorkers が D.companies として渡す
    return rows;
  };
})();
