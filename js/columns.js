/*
  就業者管理表の列定義。
  元データ：スプレッドシート「Tokuty 特定技能管理者リスト」の1行目（見出し）。
  - k    : システム内部のキー（トクティーPFのAPI項目名が決まったらここで対応づける）
  - label: 画面に出す名前
  - g    : 項目グループ
  - t    : 種類（text / date / days / money / url / status / visaleft）
  - src  : 元スプレッドシートの見出し（対応づけ用の記録）
  - def  : true なら初期状態で表示する
  ※ 空欄の見出し・意味不明な見出し（「120」など）は取り込んでいない。
  ※ 見出しが重複していた「建設計画対応日」は (1)〜(5) に分けた。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});

  TK.GROUPS = [
    ['basic', '識別・企業'],
    ['staff', '担当者'],
    ['flow', '内定〜就業'],
    ['visa', 'ビザ'],
    ['vapp', 'ビザ申請管理'],
    ['docs', '書類・郵送'],
    ['mtg', '定期面談'],
    ['fee', '費用・請求'],
    ['ret', '退職・保証'],
    ['tj', '転職支援'],
    ['cons', '建設計画'],
    ['note', '留意点'],
    ['memo', '管理・その他'],
    ['custom', '追加した列']   // 画面から追加した列（setCustomCols）。0件のときは画面に出さない
  ];

  const C = [];
  function c(k, label, g, t, src, def) { C.push({ k: k, label: label, g: g, t: t || 'text', src: src || label, def: !!def }); }

  // 識別・企業（氏名と雇用主名は常に左に固定表示）
  c('n', '就業者名', 'basic', 'text', '就業者名', true);
  c('co', '雇用主名', 'basic', 'text', '雇用主名', true);
  // トクティーPFの就業者ページへのリンク（PFから取得。実際のURLはPF連携時に決まる：TK.CONFIG.pfWorkerUrl）
  c('pfUrl', 'トクティーPFリンク', 'basic', 'url', '（システム追加）トクティーPFの就業者ページ', true);
  c('st', '在籍状況', 'basic', 'status', '（システム判定）', true);
  c('nat', '国籍', 'basic', 'text', '国籍', true);
  c('sex', '性別', 'basic', 'text', '性別');
  c('ind', '業種', 'basic', 'text', '業種', true);
  c('area', '勤務地', 'basic', 'text', '勤務地');
  c('cp', '雇用主の担当者名', 'basic', 'text', '雇用主の担当者名');
  c('tel', '電話番号', 'basic', 'text', '電話番号');
  c('adr', '住所', 'basic', 'text', '住所（都道府県名から番地まで）');

  // 担当者
  c('cs', '担当CS', 'staff', 'text', '担当CS', true);
  c('sales', '営業', 'staff', 'text', '営業', true);
  c('coord', '担当コーディネーター', 'staff', 'text', '担当コーディネーター', true);
  c('vmk', 'ビザ作成担当', 'staff', 'text', 'ビザ作成担当名');
  c('gyo', '行政書士', 'staff', 'text', '行政書士');
  c('rsc', '登録支援会社', 'staff', 'text', '登録支援会社');

  // 内定〜就業
  c('offM', '内定月', 'flow', 'text', '内定月');
  c('offD', '内定日', 'flow', 'date', '内定日', true);
  c('delay', '雇用条件書 企業了承 遅延理由', 'flow', 'text', '雇用条件省企業了承遅延理由');
  c('condD', '雇用条件書確定日（企業承認）', 'flow', 'date', '雇用条件書確定日\n(企業承認）');
  c('condUrl', '雇用条件書リンク', 'flow', 'url', '（システム追加）雇用条件書のリンク（Googleドライブ等）');
  c('dOffCond', '内定→雇用条件確定の日数', 'flow', 'days', '内定から雇用条件確定までにかかった日数');
  c('dOffNow', '内定日からの経過日数', 'flow', 'days', '内定日からの経過日数');
  c('kick', '就業者キックオフ実施日', 'flow', 'date', '就業者キックオフ実施日');
  c('startD', '勤務開始日（請求起算日）', 'flow', 'date', '勤務開始日(請求起算日）', true);
  c('dorm', '入寮日', 'flow', 'date', '入寮日(ビザ待ちの場合はこちらも記載)');
  c('attend', '在留許可前アテンド記録', 'flow', 'text', '在留許可前アテンド記録');

  // ビザ
  c('vNow', '現在のビザ種別', 'visa', 'text', '現在のビザ種別(トクティー管轄）', true);
  c('vNew', '申請するビザ種別', 'visa', 'text', '申請するビザ種別', true);
  c('vAt', '申請時のビザ種別', 'visa', 'text', '申請時のビザ種別');
  c('vSt', 'ビザ申請状況', 'visa', 'text', 'ビザ申請状況', true);
  c('vApplyD', 'ビザ申請日', 'visa', 'date', 'ビザ申請日');
  c('vGrantD', 'ビザが下りた日', 'visa', 'date', 'ビザ下りた日');
  c('vExp', 'ビザ期限', 'visa', 'date', 'ビザ期限(日付)', true);
  c('vLeft', 'ビザ期限まで', 'visa', 'visaleft', '（システム計算：ビザ期限 − 本日）', true);
  c('vNo', 'ビザ申請番号', 'visa', 'text', 'ビザ申請番号');
  c('vDefM', '不備発生月', 'visa', 'text', '不備発生月');
  c('dOffApply', '内定→ビザ申請の日数（初回のみ）', 'visa', 'days', '内定からビザ申請までの日数 【初回のみ】');
  c('dStartGrant', '入社→ビザが下りるまでの日数', 'visa', 'days', '入社からビザが下りるまでの日数');
  c('dApplyGrant', '申請→下りるまでの日数', 'visa', 'days', '申請から下りる迄の平均日数');
  c('online', 'オンライン利用申請', 'visa', 'text', 'オンライン利用申請');

  // 書類・郵送
  c('coC', '【企業】協力確認書の提出', 'docs', 'text', '【企業】協力確認書の提出');
  c('coW', '【本人】協力確認書の提出', 'docs', 'text', '【本人】協力確認書の提出');
  c('oath', '本人誓約書回収有無', 'docs', 'text', '本人誓約書回収有無');
  c('cardUrl', '在留カード保管URL', 'docs', 'url', '在留カード保管URL');
  c('cardTo', '在留カード送付先', 'docs', 'text', '在留カード送付先');
  c('sentD', '入管提出日（レターパック発送日）', 'docs', 'date', '入館提出日(レターパックを送った日）');
  c('lpNo', '入管送付レターパック番号', 'docs', 'text', '入管送付レターパック番号');
  c('vDocs', 'ビザ本人書類', 'docs', 'text', 'ビザ本人書類');
  c('trk1', 'レターパック追跡（入管へ）', 'docs', 'text', 'レターパック追跡(to入館）');
  c('trk2', 'レターパック追跡（Tokutyへ）', 'docs', 'text', 'レターパック追跡(to　Tokuty）');
  c('trk3', 'レターパック追跡（本人or雇用主へ）', 'docs', 'text', 'レターパック追跡(to本人or雇用主）');
  c('plat', 'プラットフォーム登録', 'docs', 'text', 'プラットフォーム登録');
  c('council', '特定技能協議会', 'docs', 'text', '特定技能協議会');
  c('jac', 'JAC', 'docs', 'text', 'JAC');
  c('career', 'キャリアアップ', 'docs', 'text', 'キャリアアップ');

  // 定期面談
  // 就業者面談日の月別入力欄（システム追加。報告書の下書き保存後に自動入力もされる）。四半期の列（q?w）は、ここの最新日を反映する
  for (let m = 1; m <= 12; m++) c('m' + ('0' + m).slice(-2), '就業者面談日 ' + m + '月', 'mtg', 'date', '（システム追加）就業者面談日の月別入力', true);
  c('q1c', 'Q1(1〜3月) 企業担当面談日', 'mtg', 'date', '第1四半期1月～3月企業担当面談日');
  c('q1w', 'Q1(1〜3月) 就業者面談日', 'mtg', 'date', '第1四半期1月～3月就業者面談日');
  c('q2c', 'Q2(4〜6月) 企業担当面談日', 'mtg', 'date', '第2四半期4月～6月企業担当面談日');
  c('q2w', 'Q2(4〜6月) 就業者面談日', 'mtg', 'date', '第2四半期4月～6月就業者面談日');
  c('q3c', 'Q3(7〜9月) 企業担当面談日', 'mtg', 'date', '第3四半期7月～9月企業担当面談日');
  c('q3w', 'Q3(7〜9月) 就業者面談日', 'mtg', 'date', '第3四半期7月～9月就業者面談日');
  c('q4c', 'Q4(10〜12月) 企業担当面談日', 'mtg', 'date', '第4四半期10月～12月企業担当面談日');
  c('q4w', 'Q4(10〜12月) 就業者面談日', 'mtg', 'date', '第4四半期10月～12月就業者面談日');
  // 四半期ごとの報告書リンク（ドキュメント作成後に貼る。就業者詳細の四半期の表の、日付の右の列）
  [1, 2, 3, 4].forEach(function (n) {
    c('q' + n + 'cUrl', 'Q' + n + ' 企業担当面談 報告書リンク', 'mtg', 'url', '（システム追加）Q' + n + ' 企業担当面談のドキュメントのリンク');
    c('q' + n + 'wUrl', 'Q' + n + ' 就業者面談 報告書リンク', 'mtg', 'url', '（システム追加）Q' + n + ' 就業者面談のドキュメントのリンク');
  });
  c('nextC', '次回企業担当面談予定日', 'mtg', 'date', '次回企業担当面談予定日');
  c('nextW', '次回就業者面談予定日', 'mtg', 'date', '次回就業者面談予定日', true);
  c('visitor', '訪問者', 'mtg', 'text', '訪問者');
  c('visitSt', '登録支援訪問ステータス', 'mtg', 'text', '登録支援訪問ステータス');
  c('mtgFolder', '定期訪問書類格納フォルダ', 'mtg', 'url', '定期訪問書類格納フォルダ');
  // 報告書作成タブで送信すると、ユニークコード（就業者ID）ごとに保存される最新の報告書リンク（一覧は詳細ページに出る）
  c('repLink', '定期面談報告書（最新のリンク）', 'mtg', 'url', '（システム追加）報告書作成タブの保存', true);

  // 費用・請求
  c('rsContract', '登録支援契約書', 'fee', 'text', '登録支援契約書');
  c('rsBill', '登録支援請求関連', 'fee', 'text', '登録支援請求関連');
  c('adv', '前金可', 'fee', 'text', '前金可');
  c('feeHire', '採用費用', 'fee', 'money', '採用費用');
  c('feeVisa', '初回ビザ申請費', 'fee', 'money', '初回ビザ申請費');
  c('feeRs', '登録支援費用', 'fee', 'money', '登録支援費用');
  c('work', '稼働有無', 'fee', 'text', '稼働有無');
  c('jtb', 'JTB', 'fee', 'text', 'JTB');
  c('jtbPay', 'JTBへの支払い料金', 'fee', 'money', 'JTBへの支払い料金');
  c('bank', '地銀連携', 'fee', 'text', '地銀連携');
  c('bankPay', '地銀への支払い料金', 'fee', 'money', '地銀への支払い料金');
  c('billSt', '請求書ステータス', 'fee', 'text', '請求書ステータス');
  c('advD', 'tokuty立替日', 'fee', 'date', 'tokuty立替日');
  c('detail', '明細', 'fee', 'text', '明細');

  // 退職・保証
  c('retD', '退職日', 'ret', 'date', '退職日', true);
  c('retFlag', '退職済', 'ret', 'text', '退職済');
  c('gEndM', '保証終了月', 'ret', 'text', '保証終了月');
  c('gEnd', '保証期間終了', 'ret', 'date', '保証期間終了');
  c('dup', '重複確認', 'ret', 'text', '重複確認');
  // 退職可能性（高・中・低・要観察。選ぶ）と、それを入れた日（自動。直すこともできる）
  c('risk', '退職可能性', 'ret', 'text', '（システム追加）退職の可能性：高／中／低／要観察', true);
  c('riskD', '退職可能性入力日', 'ret', 'date', '（システム追加）退職可能性を入れた日（自動。直すこともできる）');
  c('go2', '2号変更（退職から除外）', 'ret', 'text', '（システム追加）2号変更で退職処理した人は「2号変更」を選ぶ。数値管理の退職数から除く');

  // 建設計画
  // 転職支援（退職者の転職の状況。「転職支援」ページと同じ項目。就業者管理表・就業者詳細からも入力できる）
  c('tjSt', '転職支援ステータス', 'tj', 'text', '（システム追加）転職支援のステータス：弊社対応／他社対応／転職せず（帰国）／その他');
  c('tjCo', '転職先企業', 'tj', 'text', '（システム追加）転職先の企業名');
  c('tjStaff', '転職支援担当者', 'tj', 'text', '（システム追加）転職支援の担当者（トクティースタッフ）');
  c('tjD', '転職支援ステータス入力日', 'tj', 'date', '（システム追加）転職支援ステータスを入れた日（自動。直すこともできる）');
  // 就業者留意点（自由記述。トラブルの状況・対応の悪さなどを書いて共有する）
  c('caution', '就業者留意点', 'note', 'text', '（システム追加）トラブルの状況・対応の悪さなどのメモ（共有）', true);
  c('con', '建設計画', 'cons', 'text', '建設計画');
  // ビザ申請管理ページの「建設計画（未・済）」と添付リンク（システム追加）
  c('conSt', '建設計画（未・済）', 'cons', 'text', '（システム追加）ビザ申請管理ページの建設計画：未／済');
  c('conUrl', '建設計画（添付リンク）', 'cons', 'url', '（システム追加）建設計画の書類のリンク（Googleドライブ等）');
  // ビザ申請管理ページの項目（システム追加。ユーザー指示 2026-12-08）
  c('docSt', '本人書類（未・済）', 'vapp', 'text', '（システム追加）ビザ申請管理ページの本人書類：未／済');
  c('empSt', '雇用条件書（状況）', 'vapp', 'text', '（システム追加）雇用条件書の状況：未／企業待ち／本人待ち／済');
  c('missCo', '不足（企業）', 'vapp', 'text', '（システム追加）ビザ申請で、企業から足りない書類・情報');
  c('missW', '不足（就業者）', 'vapp', 'text', '（システム追加）ビザ申請で、就業者本人から足りない書類・情報');
  c('slackSt', 'Slack投稿（投稿済）', 'vapp', 'text', '（システム追加）就業者の本人書類回収依頼をSlackに投稿したら「投稿済」');
  c('slackD', 'Slack投稿日', 'vapp', 'date', '（システム追加）Slackに投稿した日');
  c('vMemo', 'ビザ申請メモ（共有）', 'vapp', 'text', '（システム追加）ビザ申請のメモ（全員で共有）');
  c('conAp', '建設計画認定日', 'cons', 'date', '建設計画認定日');
  c('conD1', '建設計画対応日(1)', 'cons', 'date', '建設計画対応日');
  c('conD2', '建設計画対応日(2)', 'cons', 'date', '建設計画対応日');
  c('conD3', '建設計画対応日(3)', 'cons', 'date', '建設計画対応日');
  c('conD4', '建設計画対応日(4)', 'cons', 'date', '建設計画対応日');
  c('conD5', '建設計画対応日(5)', 'cons', 'date', '建設計画対応日');

  // 管理・その他
  c('grand', 'グランド', 'memo', 'text', 'グランド');
  c('chk', 'チェック欄', 'memo', 'text', '田村チェック');
  c('cmt', 'コメント欄', 'memo', 'text', '杉原コメント');
  c('resp', '対応状況', 'memo', 'text', '対応状況');
  c('link', 'リンク', 'memo', 'url', 'リンク');
  c('upd', '更新日', 'memo', 'date', '更新日');
  c('tab', '別タブ入力', 'memo', 'text', '別タブ入力');
  c('slackS', '営業_slack_id', 'memo', 'text', '営業_slack_id');
  c('slackC', 'coordinator_slack_id', 'memo', 'text', 'coordinator_slack_id');

  /*
    入力できるかどうか（列ごとの持ち主）。※暫定。ユーザー確認後に確定する。
      pf     : トクティーPFから取得する項目。PFの行では入力できない（手入力で追加した行だけ入力できる）
      calc   : システムが自動計算する項目。常に入力できない
      manual : 上記以外。直接入力できる
    PFの項目が増減したら、下の2つの配列だけ直せばよい。
  */
  const PF_KEYS = [
    'n', 'co', 'pfUrl', 'nat', 'sex', 'ind', 'area', 'cp', 'tel', 'adr',   // 就業者・企業の基本情報
    'cs', 'sales', 'coord',                                       // 担当割り当て
    'offM', 'offD', 'startD', 'retD', 'retFlag',                  // 内定・就業・退職
    'vNow', 'vExp',                                               // 現在のビザ種別・ビザ期限
    'q1c', 'q2c', 'q3c', 'q4c'                                    // 定期面談の実施日（企業担当）
  ];
  // 就業者面談日の四半期（q?w）は、PFの値と月別入力（m01〜m12）のうち最新の日付を反映する自動計算（rules.js）
  const CALC_KEYS = ['st', 'vLeft', 'dOffCond', 'dOffNow', 'dOffApply', 'dStartGrant', 'dApplyGrant', 'q1w', 'q2w', 'q3w', 'q4w', 'repLink'];
  C.forEach(function (x) { x.own = CALC_KEYS.indexOf(x.k) >= 0 ? 'calc' : PF_KEYS.indexOf(x.k) >= 0 ? 'pf' : 'manual'; });

  /** 転職支援ステータスの選択肢（ユーザー指示 2026-12-07） */
  TK.TJ_STATUS = ['弊社対応', '他社対応', '転職せず（帰国）', 'その他'];
  TK.COLS = C;
  TK.COLMAP = {};
  C.forEach(function (x) { TK.COLMAP[x.k] = x; });
  // 入力のしかた：opts＝選択肢から選ぶ／staff＝トクティースタッフの名前を候補に出す（セルのダブルクリック・詳細画面の入力で使う）
  TK.COLMAP.tjSt.opts = TK.TJ_STATUS;
  TK.COLMAP.go2.opts = ['', '2号変更'];
  /** 退職可能性の選択肢（ユーザー指示 2026-12-08） */
  TK.RISKS = ['高', '中', '低', '要観察'];
  TK.COLMAP.risk.opts = TK.RISKS;
  TK.COLMAP.docSt.opts = ['', '未', '済'];
  TK.COLMAP.slackSt.opts = ['', '投稿済'];
  TK.COLMAP.empSt.opts = ['', '未', '企業待ち', '本人待ち', '済'];
  TK.COLMAP.conSt.opts = ['', '未', '済'];
  ['missCo', 'missW', 'vMemo'].forEach(function (k) { TK.COLMAP[k].long = true; });
  TK.COLMAP.vmk.staff = true;
  TK.COLMAP.caution.long = true;   // 長い文章（複数行）。表は省略表示、入力は複数行の欄
  TK.COLMAP.tjStaff.staff = true;
  TK.DATECOLS = C.filter(function (x) { return x.t === 'date'; }); // 日付で並べ替えできる列
  TK.MONTHKEYS = C.filter(function (x) { return /^m\d\d$/.test(x.k); }).map(function (x) { return x.k; });
  TK.FIXED = ['n', 'co']; // 常に左に固定する列

  /**
    画面から追加した列を、列の一覧に反映する（前回の追加分は入れ替える）。定義は columnlogic.js の C.make の形。
    追加した列は「手入力」の列（own:'manual'）。セルのダブルクリックで入力でき、入力の保存は PF の列と同じ仕組み（TK.api.saveCell）。
  */
  TK.setCustomCols = function (defs) {
    for (let i = C.length - 1; i >= 0; i--) if (C[i].custom) { delete TK.COLMAP[C[i].k]; C.splice(i, 1); }
    (defs || []).forEach(function (d) {
      if (TK.COLMAP[d.k]) return;   // 同じキーの列は二重に作らない
      const x = { k: d.k, label: d.label, g: 'custom', t: d.t, src: '（画面から追加した列）', def: true, own: 'manual', custom: true, scope: d.scope, owner: d.owner };
      C.push(x); TK.COLMAP[x.k] = x;
    });
    TK.DATECOLS = C.filter(function (x) { return x.t === 'date'; });
  };
  /**
    就業者詳細ページに出す項目（ユーザー指示 2026-12-07）。ここに無い項目も、就業者管理表の列としては残る（詳細ページに出さないだけ）。
      hide：詳細ページに出さないグループ　only：グループ内の表示項目と順番　labels：詳細ページだけの表示名
      mtg（定期面談）は表形式で別に描く（js/pages/workers.js）
  */
  TK.DETAIL = {
    hide: ['fee', 'cons', 'memo'],
    only: {
      basic: ['n', 'co', 'pfUrl', 'nat', 'sex', 'ind', 'area', 'cp', 'tel', 'adr'],   // 在籍状況は名前の横に出すので、ここには出さない
      ret: [],   // 列ではなく、退職予定日・退職日（退職日から判定。js/companylogic.js の retDates）＋2号変更（workers.js が直接出す）
      staff: ['cs', 'sales', 'coord'],
      flow: ['offM', 'offD', 'startD', 'kick', 'attend', 'condUrl'],
      visa: ['vNew', 'vApplyD', 'vNo', 'vGrantD', 'vExp'],
      vapp: ['vmk', 'docSt', 'empSt', 'conSt', 'conUrl', 'missCo', 'missW', 'vMemo', 'slackSt', 'slackD'],   // ビザ申請管理ページと同じ項目（ビザ申請管理で直せるものは、ここでも直せる）
      note: ['caution']
    },
    labels: { attend: 'アテンド日（在留許可前アテンド記録）' },
    table: ['mtg']
  };
  /** 詳細ページのグループ g に出す列（順番どおり）。出さないグループは空 */
  TK.detailCols = function (g) {
    if (TK.DETAIL.hide.indexOf(g) >= 0) return [];
    const all = TK.COLS.filter(function (x) { return x.g === g; }), only = TK.DETAIL.only[g];
    return only ? only.map(function (k) { return TK.COLMAP[k]; }).filter(Boolean) : all;
  };
  TK.GROUPNAME = {};
  TK.GROUPS.forEach(function (g) { TK.GROUPNAME[g[0]] = g[1]; });
})();
