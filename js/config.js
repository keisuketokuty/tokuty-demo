/*
  設定値（報告書作成タブ用）。秘密情報（APIキー・トークン）はここに書かない。.env 等で別管理する。
  ※ Slack ID は社内の識別子。リポジトリを公開にする場合は、この設定をサーバー側へ移すこと。
*/
(function () {
  'use strict';
  const TK = (window.TK = window.TK || {});

  TK.CONFIG = {
    // 報告書ドキュメントの保存先（企業名ごとのフォルダを、この中に作る・探す）
    driveFolderId: '1n-CfSX_gCIXdbMsV6y3MzgiKlLuC1y8A',
    driveFolderUrl: 'https://drive.google.com/drive/folders/1n-CfSX_gCIXdbMsV6y3MzgiKlLuC1y8A',
    // 報告書リンクの投稿先 Slack チャンネル
    slackChannel: 'CDEMO0002',
    mailSubject: 'トクティー登録支援業務の活動報告',
    // トクティーPFの就業者ページのURL（{id}は就業者ID）。いまは仮（実在しないアドレス）。PF連携時に、PFから取得した実際のURLに差し替える
    pfWorkerUrl: 'https://example.invalid/tokuty-pf/workers/{id}',
    // Googleログインのクライアント ID。秘密ではない（公開される前提の値）が、環境ごとに違うので config.local.js に書く。
    // 管理者が自分で作る（手順：docs/Googleログイン設定手順.md）。未設定のあいだは、ログイン画面に設定の案内が出る
    googleClientId: '',
    // このシステムを開くURL（招待メールのURLのもと）。公開先が決まったら config.local.js に書く。ユーザ管理ページの欄でも変えられる
    appUrl: ''
  };

  /*
    確認先（日本人CS）。画面で選んだ人を Slack でメンションする。
    note: ID が「D」で始まるものは、ユーザーID（U…）ではなくDMチャンネルIDの可能性が高く、メンションにならない場合がある。
          → 実際の Slack 連携前に、各人のメンバーID（U…）を確認して差し替える。
  */
  TK.CS_LIST = [
    { name: 'デモ・エー', slack: 'UDEMO0001' },
    { name: 'デモ・ビー', slack: 'UDEMO0002' },
    { name: 'デモ・シー', slack: 'UDEMO0003' },
    { name: 'デモ・ディー', slack: 'UDEMO0004' },
    { name: 'デモ・イー', slack: 'UDEMO0005' },
    { name: 'デモ・エフ', slack: 'UDEMO0006' },
    { name: 'デモ・ジー', slack: 'UDEMO0007' },
    { name: 'デモ・エイチ', slack: 'UDEMO0008' }
  ];
  /*
    マイページ用：メールアドレス → 担当者名（就業者データの担当CS・営業・コーディネーター・ビザ作成担当の列に入っている名前）。
    ここに登録すると、そのメールアドレスでマイページを開いたとき自動で自分の担当が決まる。
    未登録のメールアドレスは、マイページで担当者名を選んで、このブラウザに保存する（仮）。ログイン導入後は、ログインのメールアドレスを使う。
    例：{ email: 'taro@example.invalid', names: ['デモ・エー'] }
  */
  TK.STAFF = [];
  /*
    マイページで全員分を見られる管理者のメールアドレス。
    メールアドレスは個人情報のため、GitHubに上げない js/config.local.js に書く（雛形：js/config.local.example.js）。
    ※ ログインがない間は、入力したメールアドレスをそのまま信用する仮の仕組み。ログイン導入後は、ログインのメールアドレスで判定する。
  */
  TK.ADMINS = [];

  /** 特定技能の分野（ユーザー指定 2026-12-07。この順）。数値管理の「分野別」のタブに使う（基本の19分野。追加は画面から・管理者）。どのタブにも当てはまらない分野は「その他」 */
  TK.FIELDS = ['介護', 'ビルクリーニング', '工業製品製造業', '建設', '造船・舶用工業', '自動車整備', '航空', '宿泊', '農業', '漁業', '飲食料品製造業', '外食業', '自動車運送業', '鉄道', '林業', '木材産業', 'リネンサプライ', '物流倉庫', '資源循環'];
  /** 数値管理「国籍別」のタブ（この順）。ここに無い国籍・国籍が空の人は、すべて「その他」に入れて計算する（※タブの国は暫定。変えるときはここだけ直す） */
  TK.NAT_TABS = ['ベトナム', 'インドネシア', 'ミャンマー', 'カンボジア', 'ネパール', 'バングラデシュ'];

  /*
    ビザ申請管理（就業者）→ Slack投稿（本人書類回収依頼）の設定（ユーザー指示 2026-12-08）。
      channel＝投稿先／group＝日本人CSへの依頼でメンションするグループ（S…）／member＝メンションするメンバー（U…）
      nat＝国籍ごとのメンション一覧（国籍がここに無い・空の人は「その他」）。label＝表示名、id＝SlackのID（わかったら入れる。
      入れると本当のメンション（グループ S…／ユーザー U…）になる。空のあいだは「@名前」の文字のまま＝通知は飛ばない）
    ※ 公開しない（デモ版には架空の値が入る）。
  */
  TK.VISA_SLACK = {
    channel: 'CDEMO0001',
    group: 'SDEMO0001',
    member: 'UDEMO0009',
    nat: {
      'ミャンマー': [{ label: '@csmyanmar', id: '' }, { label: '@myanmar', id: '' }],
      'ベトナム': [{ label: '@csvietnam', id: '' }, { label: '@vietnamese', id: '' }],
      'ネパール': [{ label: '@デモ担当1', id: '' }, { label: '@デモ担当2', id: '' }, { label: '@デモ担当3', id: '' }],
      'インドネシア': [{ label: '@csindonesia', id: '' }, { label: '@indonesia', id: '' }],
      'カンボジア': [{ label: '@デモ担当4', id: '' }, { label: '@デモ担当1', id: '' }],
      'バングラデシュ': [{ label: '@デモ担当5', id: '' }, { label: '@デモ担当1', id: '' }, { label: '@デモ担当2', id: '' }],
      'その他': [{ label: '@デモ担当1', id: '' }, { label: '@デモ担当2', id: '' }]
    }
  };

  /** Slack の「ユーザーID」の形（U または W で始まる）かどうか */
  TK.isSlackUserId = function (id) { return /^[UW][A-Z0-9]{8,}$/.test(id || ''); };
})();
