import type { AppLanguage } from '../types/scan';

export interface LanguageOption {
  code: AppLanguage;
  nativeName: string;
  englishName: string;
  dir: 'ltr' | 'rtl';
}

export const CORE_LANGUAGES: LanguageOption[] = [
  { code: 'en', nativeName: 'English', englishName: 'English', dir: 'ltr' },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish', dir: 'ltr' },
  { code: 'ja', nativeName: '日本語', englishName: 'Japanese', dir: 'ltr' },
  { code: 'zh', nativeName: '中文', englishName: 'Chinese', dir: 'ltr' },
  { code: 'fr', nativeName: 'Français', englishName: 'French', dir: 'ltr' },
  { code: 'pt', nativeName: 'Português', englishName: 'Portuguese', dir: 'ltr' },
  { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', dir: 'rtl' },
];

export interface UiStrings {
  brandSubtitle: string;
  guideLangBtn: string;
  tabs: {
    scan: string;
    catalog: string;
    create: string;
    history: string;
    platforms: string;
  };
  scanHeading: string;
  scanLead: string;
  startCamera: string;
  pauseCamera: string;
  scanPhotos: string;
  pasteImage: string;
  batchOn: string;
  batchOff: string;
  onboardingTitle: string;
  onboardingChooseLang: string;
  onboardingGuideTitle: string;
  onboardingSteps: Array<{ title: string; body: string }>;
  onboardingStartBtn: string;
}

const STRINGS: Record<AppLanguage, UiStrings> = {
  en: {
    brandSubtitle: 'Clear, calm & safe QR & product scanner',
    guideLangBtn: 'Language & Guide',
    tabs: {
      scan: 'Scan Code',
      catalog: 'Search & Lens',
      create: 'Create QR',
      history: 'Saved Scans',
      platforms: 'Devices',
    },
    scanHeading: 'Scan any QR or product barcode',
    scanLead:
      'Point your camera or choose a photo—links are checked for safety and products list every ingredient & its role.',
    startCamera: 'Start Camera Scan',
    pauseCamera: 'Pause Camera',
    scanPhotos: 'Scan from Photos',
    pasteImage: 'Paste Image',
    batchOn: 'Batch Mode On',
    batchOff: 'Scan Multiple Items',
    onboardingTitle: 'Welcome to MumScan',
    onboardingChooseLang: 'Choose the language you want to see the app in:',
    onboardingGuideTitle: 'How to use MumScan in 3 easy steps',
    onboardingSteps: [
      {
        title: '1. Scan Any Code or Photo',
        body: 'Tap Start Camera Scan to point at QR codes, food jars, drinks, perfumes, or soaps—or tap Scan from Photos for screenshots.',
      },
      {
        title: '2. Safety Check & Ingredients',
        body: 'Website links are checked before opening. Product barcodes cache locally and explain what every ingredient does.',
      },
      {
        title: '3. Auto-Detect & Translate',
        body: 'Scanned text automatically detects its language and translates into your chosen language with one tap.',
      },
    ],
    onboardingStartBtn: 'Start Using MumScan',
  },
  es: {
    brandSubtitle: 'Escáner claro y seguro de QR y productos',
    guideLangBtn: 'Idioma y Guía',
    tabs: {
      scan: 'Escanear',
      catalog: 'Buscar y Lente',
      create: 'Crear QR',
      history: 'Historial',
      platforms: 'Dispositivos',
    },
    scanHeading: 'Escanea cualquier código QR o de barras',
    scanLead:
      'Apunta tu cámara o elige una foto: revisamos la seguridad de cada enlace y explicamos cada ingrediente.',
    startCamera: 'Iniciar Cámara',
    pauseCamera: 'Pausar Cámara',
    scanPhotos: 'Escanear Foto',
    pasteImage: 'Pegar Imagen',
    batchOn: 'Modo Múltiple Activo',
    batchOff: 'Escanear Varios',
    onboardingTitle: 'Bienvenido a MumScan',
    onboardingChooseLang: 'Elige el idioma en el que deseas ver la aplicación:',
    onboardingGuideTitle: 'Cómo usar MumScan en 3 sencillos pasos',
    onboardingSteps: [
      {
        title: '1. Escanea Códigos o Fotos',
        body: 'Pulsa Iniciar Cámara para leer QR o códigos de alimentos, bebidas, perfumes y jabones.',
      },
      {
        title: '2. Seguridad e Ingredientes',
        body: 'Verificamos los enlaces antes de abrirlos y mostramos la función de cada ingrediente.',
      },
      {
        title: '3. Detección y Traducción',
        body: 'Detectamos automáticamente el idioma escaneado para traducirlo con un toque.',
      },
    ],
    onboardingStartBtn: 'Comenzar a usar MumScan',
  },
  ja: {
    brandSubtitle: '安心・見やすいQR＆商品バーコードスキャナー',
    guideLangBtn: '言語とガイド',
    tabs: {
      scan: 'スキャン',
      catalog: '検索・レンズ',
      create: 'QR作成',
      history: '履歴',
      platforms: '端末設定',
    },
    scanHeading: 'QRコードや商品バーコードをスキャン',
    scanLead:
      'カメラをかざすか写真を選択してください。リンクの安全性確認と成分の役割を表示します。',
    startCamera: 'カメラを開始',
    pauseCamera: 'カメラを停止',
    scanPhotos: '写真から読む',
    pasteImage: '画像を貼り付け',
    batchOn: '連続スキャン中',
    batchOff: '連続スキャン',
    onboardingTitle: 'MumScan へようこそ',
    onboardingChooseLang: 'アプリの表示言語を選んでください：',
    onboardingGuideTitle: 'かんたん3ステップの使い方',
    onboardingSteps: [
      {
        title: '1. カメラまたは写真でスキャン',
        body: 'QRコードや食品・飲料・香水・石鹸のバーコードをすぐ読み取れます。',
      },
      {
        title: '2. 安全チェックと成分解説',
        body: '危険なURLを事前に警告し、商品ごとに成分と働きを分かりやすく表示します。',
      },
      {
        title: '3. 自動言語判定・翻訳',
        body: '読み取った文章の言語を自動判定し、ワンタップで翻訳できます。',
      },
    ],
    onboardingStartBtn: 'MumScan をはじめる',
  },
  zh: {
    brandSubtitle: '清晰、安全、易用的二维码与商品扫描器',
    guideLangBtn: '语言与指南',
    tabs: {
      scan: '扫码',
      catalog: '搜索与识图',
      create: '生成二维码',
      history: '历史记录',
      platforms: '多设备',
    },
    scanHeading: '扫描任意二维码或商品条形码',
    scanLead: '对准摄像头或从相册选图——自动检查网址安全，并列出商品成分与作用。',
    startCamera: '开启摄像头扫描',
    pauseCamera: '暂停摄像头',
    scanPhotos: '从相册扫描',
    pasteImage: '粘贴图片',
    batchOn: '批量模式已开启',
    batchOff: '连续扫描多件',
    onboardingTitle: '欢迎使用 MumScan',
    onboardingChooseLang: '请选择您希望使用的界面语言：',
    onboardingGuideTitle: '简单 3 步快速上手',
    onboardingSteps: [
      {
        title: '1. 扫码或选图',
        body: '点击开启摄像头扫描二维码，或食品、饮品、香水、香皂条码，也可直接选择图片。',
      },
      {
        title: '2. 安全检查与成分说明',
        body: '打开链接前先做安全核验；条码会缓存在本地并列出每项成分的作用。',
      },
      {
        title: '3. 自动识别语种并翻译',
        body: '自动识别扫描内容的语言，一键翻译成您选择的语言。',
      },
    ],
    onboardingStartBtn: '开始使用 MumScan',
  },
  fr: {
    brandSubtitle: 'Scanner QR & produits clair, serein et sûr',
    guideLangBtn: 'Langue & Guide',
    tabs: {
      scan: 'Scanner',
      catalog: 'Recherche & Lens',
      create: 'Créer QR',
      history: 'Historique',
      platforms: 'Appareils',
    },
    scanHeading: 'Scannez tout code QR ou code-barres',
    scanLead:
      'Pointez la caméra ou choisissez une photo : liens vérifiés avant ouverture et rôle de chaque ingrédient.',
    startCamera: 'Lancer la caméra',
    pauseCamera: 'Mettre en pause',
    scanPhotos: 'Depuis Photos',
    pasteImage: 'Coller une image',
    batchOn: 'Mode lot activé',
    batchOff: 'Scanner en série',
    onboardingTitle: 'Bienvenue sur MumScan',
    onboardingChooseLang: 'Choisissez la langue de votre application :',
    onboardingGuideTitle: 'Comment utiliser MumScan en 3 étapes',
    onboardingSteps: [
      {
        title: '1. Scanner un code ou une photo',
        body: 'Scannez les QR codes, boissons, aliments, parfums et savons en direct ou depuis vos photos.',
      },
      {
        title: '2. Contrôle de sécurité & ingrédients',
        body: 'Les liens sont inspectés avant ouverture et chaque ingrédient affiche sa fonction.',
      },
      {
        title: '3. Détection & traduction auto',
        body: 'La langue scannée est détectée automatiquement pour être traduite en un geste.',
      },
    ],
    onboardingStartBtn: 'Commencer avec MumScan',
  },
  pt: {
    brandSubtitle: 'Leitor de QR e produtos claro e seguro',
    guideLangBtn: 'Idioma e Guia',
    tabs: {
      scan: 'Escanear',
      catalog: 'Buscar e Lente',
      create: 'Criar QR',
      history: 'Salvos',
      platforms: 'Dispositivos',
    },
    scanHeading: 'Escaneie qualquer QR ou código de barras',
    scanLead:
      'Aponte a câmera ou escolha uma foto: checamos links antes de abrir e explicamos cada ingrediente.',
    startCamera: 'Iniciar Câmera',
    pauseCamera: 'Pausar Câmera',
    scanPhotos: 'Ler das Fotos',
    pasteImage: 'Colar Imagem',
    batchOn: 'Modo Lote Ativo',
    batchOff: 'Escanear Vários',
    onboardingTitle: 'Bem-vindo ao MumScan',
    onboardingChooseLang: 'Escolha o idioma principal do aplicativo:',
    onboardingGuideTitle: 'Como usar o MumScan em 3 passos',
    onboardingSteps: [
      {
        title: '1. Escaneie Códigos ou Fotos',
        body: 'Use a câmera para ler QR codes, alimentos, bebidas, perfumes e sabonetes.',
      },
      {
        title: '2. Segurança e Ingredientes',
        body: 'Verificamos links suspeitos e mostramos para que serve cada ingrediente.',
      },
      {
        title: '3. Detecção e Tradução',
        body: 'Detecta automaticamente o idioma do texto para traduzir com um toque.',
      },
    ],
    onboardingStartBtn: 'Começar a usar MumScan',
  },
  ar: {
    brandSubtitle: 'ماسح رموز QR والمنتجات بوضوح وأمان',
    guideLangBtn: 'اللغة والدليل',
    tabs: {
      scan: 'مسح الرمز',
      catalog: 'بحث وعدسة',
      create: 'إنشاء QR',
      history: 'المحفوظات',
      platforms: 'الأجهزة',
    },
    scanHeading: 'امسح أي رمز QR أو باركود منتج',
    scanLead: 'وجّه الكاميرا أو اختر صورة — نتحقق من أمان الروابط ونوضح وظيفة كل مكوّن.',
    startCamera: 'تشغيل الكاميرا',
    pauseCamera: 'إيقاف مؤقت',
    scanPhotos: 'مسح من الصور',
    pasteImage: 'لصق صورة',
    batchOn: 'المسح المتعدد مفعل',
    batchOff: 'مسح عدة عناصر',
    onboardingTitle: 'مرحباً بك في MumScan',
    onboardingChooseLang: 'اختر اللغة التي تفضل عرض التطبيق بها:',
    onboardingGuideTitle: 'كيف تستخدم التطبيق في 3 خطوات سهلة',
    onboardingSteps: [
      {
        title: '١. امسح أي رمز أو صورة',
        body: 'وجّه الكاميرا نحو رموز QR أو باركود الأطعمة والمشروبات والعطور والصابون.',
      },
      {
        title: '٢. فحص الأمان والمكونات',
        body: 'نفحص الروابط قبل فتحها ونعرض قائمة المكونات ووظيفة كل منها.',
      },
      {
        title: '٣. كشف اللغة والترجمة التلقائية',
        body: 'يكتشف التطبيق لغة النص تلقائياً ويترجمها إلى لغتك بضغطة واحدة.',
      },
    ],
    onboardingStartBtn: 'ابدأ استخدام MumScan',
  },
};

export function getStrings(lang: AppLanguage): UiStrings {
  return STRINGS[lang] ?? STRINGS.en;
}
