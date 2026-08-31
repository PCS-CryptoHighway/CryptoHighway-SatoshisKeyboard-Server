import { PrismaClient } from '@prisma/client';

export type NotificationTemplateSeed = {
  key: string;
  deepLink?: string | null;
  variants: {
    locale: string;
    title: string;
    body: string;
  }[];
};

export const NOTIFICATION_TEMPLATES: NotificationTemplateSeed[] = [
  // 1. Grid Exchange Operations
  {
    key: 'marketplace_deployment_created',
    deepLink: '/market/deployments',
    variants: [
      { locale: 'tr-TR', title: 'Grid konuşlandırması oluşturuldu', body: '{{side}} yönünde {{quantity}} adet grid konuşlandırman aktif.' },
      { locale: 'en-US', title: 'Grid deployment created', body: 'Your {{side}} grid deployment for {{quantity}} units is now active.' }
    ]
  },
  {
    key: 'marketplace_deployment_cancelled',
    deepLink: '/market/deployments',
    variants: [
      { locale: 'tr-TR', title: 'Konuşlandırma iptal edildi', body: '{{side}} yönündeki {{quantity}} adet konuşlandırman iptal edildi.' },
      { locale: 'en-US', title: 'Deployment cancelled', body: 'Your {{side}} deployment for {{quantity}} units has been cancelled.' }
    ]
  },
  {
    key: 'marketplace_deployment_filled',
    deepLink: '/market/deployments',
    variants: [
      { locale: 'tr-TR', title: 'Konuşlandırma tamamlandı', body: '{{side}} yönündeki konuşlandırman tamamlandı ({{filledQuantity}} adet).' },
      { locale: 'en-US', title: 'Deployment complete', body: 'Your {{side}} deployment has been fully executed ({{filledQuantity}} units).' }
    ]
  },
  {
    key: 'marketplace_deployment_expired',
    deepLink: '/market/deployments',
    variants: [
      { locale: 'tr-TR', title: 'Konuşlandırma süresi doldu', body: '{{side}} yönündeki {{quantity}} adet konuşlandırmanın süresi doldu.' },
      { locale: 'en-US', title: 'Deployment expired', body: 'Your {{side}} deployment for {{quantity}} units expired and was automatically cancelled.' }
    ]
  },
  // 2. Terminal Operations
  {
    key: 'deployment_filled',
    deepLink: '/terminal',
    variants: [
      { locale: 'tr-TR', title: 'Konuşlandırma tamamlandı', body: '{{symbol}} ağındaki konuşlandırman {{quantity}} birim olarak tamamlandı.' },
      { locale: 'en-US', title: 'Deployment executed', body: 'Your deployment for {{symbol}} has been executed for {{quantity}} units.' }
    ]
  },
  // 3. Mağaza (Store) İşlemleri
  {
    key: 'store_bid_accepted',
    deepLink: '/store',
    variants: [
      { locale: 'tr-TR', title: 'Teklifin kabul edildi', body: 'Mağazadaki bir eşyaya verdiğin teklif satıcı tarafından kabul edildi!' },
      { locale: 'en-US', title: 'Bid accepted', body: 'Your bid on a store item has been accepted by the seller!' }
    ]
  },
  {
    key: 'store_bid_rejected',
    deepLink: '/store',
    variants: [
      { locale: 'tr-TR', title: 'Teklifin reddedildi', body: 'Mağazadaki eşyaya verdiğin teklif maalesef reddedildi.' },
      { locale: 'en-US', title: 'Bid rejected', body: 'Unfortunately, your bid on the store item was rejected.' }
    ]
  },
  {
    key: 'store_item_purchased',
    deepLink: '/store',
    variants: [
      { locale: 'tr-TR', title: 'Satın alım başarılı', body: 'Mağazadan yeni bir eşya satın aldın, envanterini kontrol et!' },
      { locale: 'en-US', title: 'Purchase successful', body: 'You have successfully purchased a new item from the store. Check your inventory!' }
    ]
  },
  {
    key: 'store_item_bidded',
    deepLink: '/store',
    variants: [
      { locale: 'tr-TR', title: 'Yeni bir teklif var', body: 'Satışa çıkardığın eşyaya yeni bir teklif geldi!' },
      { locale: 'en-US', title: 'New bid received', body: 'You have received a new bid on your listed item!' }
    ]
  },
  // 4. Ödül ve Kampanya Sistemi (Rewards & Campaigns)
  {
    key: 'campaign_reward_granted',
    variants: [
      { locale: 'tr-TR', title: 'Kampanya ödülü', body: 'Katıldığın kampanyadan ödül kazandın, tebrikler!' },
      { locale: 'en-US', title: 'Campaign reward', body: 'Congratulations! You have received a reward from the campaign.' }
    ]
  },
  {
    key: 'daily_reward_welcome',
    variants: [
      { locale: 'tr-TR', title: 'Aramıza hoş geldin', body: 'Sisteme ilk kez katıldığın için hoş geldin ödülün hesabına tanımlandı.' },
      { locale: 'en-US', title: 'Welcome aboard', body: 'Your welcome reward has been credited to your account.' }
    ]
  },
  {
    key: 'daily_reward_claim',
    variants: [
      { locale: 'tr-TR', title: 'Günlük ödülünü aldın', body: 'Bugünkü ödülünü başarıyla topladın, yarın tekrar gelmeyi unutma.' },
      { locale: 'en-US', title: 'Daily reward claimed', body: 'You have successfully claimed your daily reward. Don\'t forget to come back tomorrow.' }
    ]
  },
  {
    // HÜKÜM SÜPÜRMESİ (2026-08-09): iOS bu hediyeye 'FOUNDER' diyor, bildirim
    // 'Erken erişim ödülü' diyordu (çift-yazım) ve servis playerNumber/cap/
    // amountGold gönderdiği hâlde şablon hiçbirini kullanmıyordu — gerçek
    // 10.000 kişilik kıtlık (dürüst FOMO) israf ediliyordu.
    key: 'early_user_reward',
    variants: [
      { locale: 'tr-TR', title: 'FOUNDER ödülün hesabında', body: '{{cap}} kişilik Founder listesinde #{{playerNumber}} numarasın. {{amountGold}} Gold + Founder ekipmanı teslim edildi — erken geldiğin için kazandın.' },
      { locale: 'en-US', title: 'FOUNDER reward secured', body: 'You are Founder #{{playerNumber}} of {{cap}}. {{amountGold}} Gold + Founder gear delivered — earned by arriving early.' }
    ]
  },
  {
    key: 'daily_reward_reminder',
    variants: [
      { locale: 'tr-TR', title: 'Günlük ödülün hazır', body: 'Hey! Bugünkü günlük ücretsiz ödülünü henüz almadın. Hemen topla!' },
      { locale: 'en-US', title: 'Daily reward ready', body: 'Hey! You haven\'t claimed your daily free reward yet. Claim it now!' }
    ]
  },
  // 5. Sosyal (Friends)
  {
    key: 'friend_request_received',
    deepLink: '/friends',
    variants: [
      { locale: 'tr-TR', title: 'Yeni arkadaşlık isteği', body: 'Biri sana arkadaşlık isteği gönderdi. Kim olduğuna bakmak ister misin?' },
      { locale: 'en-US', title: 'New friend request', body: 'Someone has sent you a friend request. Do you want to check who it is?' }
    ]
  },
  // 🔴 DM BİLDİRİMİ (2026-08-27) — mesaj geliyordu, kimse duymuyordu.
  // DM build 265'te indi; gelen kutusu 266'da. Ama uygulama KAPALIYKEN hâlâ
  // hiçbir şey söylemiyordu.
  // ⚠ GÖVDE GÖNDEREN ADINI TAŞIMAZ ve bu KASITLI: kilit ekranında görünen
  // bir bildirim, mesajın KENDİSİNİ değil VARLIĞINI duyurur. Ad ve içerik
  // uygulamanın içinde, engelleme/rapor araçlarının yanında görünür.
  {
    key: 'dm_received',
    deepLink: '/dm-inbox',
    variants: [
      { locale: 'tr-TR', title: 'Yeni mesaj', body: 'Bir arkadaşın sana mesaj gönderdi.' },
      { locale: 'en-US', title: 'New message', body: 'A friend sent you a message.' }
    ]
  },
  {
    key: 'friend_request_accepted',
    deepLink: '/friends',
    variants: [
      { locale: 'tr-TR', title: 'İsteğin kabul edildi', body: 'Gönderdiğin arkadaşlık isteği kabul edildi! Artık onu listende görebilirsin.' },
      { locale: 'en-US', title: 'Request accepted', body: 'Your friend request has been accepted! You can now see them in your list.' }
    ]
  },
  // 6. Liderlik Tablosu (Leaderboard)
  // 🥇 YENİDEN YAZILDI — 2026-08-31, canlı bir şikâyetle.
  //
  // The Reader: *"ödül geldi diye bildirim geliyor, ne ödül geldiğini
  // göstermiyor."* Eski gövde birebir buydu: *"...ve ödül kazandın!"*
  // Ödülün ADI yoktu — oysa `tier.rewards` çağıran tarafta ELDEYDİ.
  //
  // 🔬 VE BU ŞABLON KULLANILMIYORDU BİLE: iki ödül yolu da onu atlıyordu —
  // ortak servis `templateKey: 'CUSTOM'` gönderiyordu (yorumu bile *"Or
  // matching template if one exists"* diyordu), LFA worker'ı ise HİÇ bildirim
  // atmıyordu. Yani doğru şablon vardı, kimse çağırmıyordu
  // ([[feedback_vakum_basari]]: *"kapı VARDI, koşturulmadı"* ailesi).
  //
  // ÜÇ DÜZELTME:
  //  ① `{{itemName}}` — NE kazandığı. Bir haber, kazanılan şeyi söylemelidir.
  //  ② `{{leaderboardId}}` ÇIKTI — ham iç slug (`lfa_daily`) oyuncu dili
  //     değildir; yerine kademe (`{{tierName}}`) geçti.
  //  ③ `deepLink` eklendi — haber bir YERE götürür. Götürmeyen bildirim bir
  //     çıkmazdır (alert sözleşmesinin kardeşi).
  {
    key: 'leaderboard_reward',
    deepLink: '/inventory',
    variants: [
      { locale: 'tr-TR', title: '🏆 {{period}} · {{rank}}. SIRA', body: '{{tierName}} · {{itemName}} envanterine geçti.' },
      { locale: 'en-US', title: '🏆 {{period}} · RANK {{rank}}', body: '{{tierName}} · {{itemName}} is in your inventory.' }
    ]
  },
  
  // 7. Active Missions (Operations)
  {
    key: 'mission_deployed',
    deepLink: '/terminal',
    variants: [
      { locale: 'tr-TR', title: 'Operasyon Başlatıldı', body: 'P1XEL {{symbol}} ağına konuşlandırıldı.' },
      { locale: 'en-US', title: 'Mission Deployed', body: 'P1XEL deployed to {{symbol}} network.' }
    ]
  },
  {
    key: 'mission_completed',
    deepLink: '/terminal',
    variants: [
      { locale: 'tr-TR', title: 'Operasyon Tamamlandı', body: '{{symbol}} ağındaki operasyonun tamamlandı.' },
      { locale: 'en-US', title: 'Mission Completed', body: 'Your {{symbol}} mission has been completed.' }
    ]
  },
  {
    key: 'mission_failed',
    deepLink: '/terminal',
    variants: [
      { locale: 'tr-TR', title: 'Operasyon Başarısız', body: '{{symbol}} ağındaki operasyon başarısız oldu. Enerji Memory Core\'a iade edildi.' },
      { locale: 'en-US', title: 'Mission Failed', body: 'Mission failed on {{symbol}} network. Energy returned to Memory Core.' }
    ]
  },

  // 7b. Pozisyon kapanışları (Trade)
  //
  // `trade_position_closed` YALNIZ MANUAL kapanışta gönderilir. TP/SL
  // kapanışları oyuncunun O AN verdiği karar değildir: uygulamayı açtığında
  // pozisyonun kaybolmuş olması haber DEĞİLDİR, bir stop'un çalıştığı
  // SÖYLENİR. Şablon satırı yoksa `sendNotification` sessizce `logger.error`
  // basıp döner — yani bildirim ölü doğar; bu yüzden şablonlar kodla AYNI
  // dalgada tanımlanır.
  {
    key: 'trade_tp_hit',
    deepLink: '/terminal',
    variants: [
      {
        locale: 'tr-TR',
        title: 'Kâr al seviyesi çalıştı',
        body: '{{symbol}} pozisyonun {{level}} seviyesinde kapandı (dolum {{price}}). Simülasyon.',
      },
      {
        locale: 'en-US',
        title: 'Take profit hit',
        body: 'Your {{symbol}} position closed at your {{level}} level (filled at {{price}}). Simulated.',
      },
    ],
  },
  {
    key: 'trade_sl_hit',
    deepLink: '/terminal',
    variants: [
      {
        locale: 'tr-TR',
        title: 'Zarar durdur çalıştı',
        body: '{{symbol}} pozisyonun {{level}} seviyesinde kapandı (dolum {{price}}). Simülasyon.',
      },
      {
        locale: 'en-US',
        title: 'Stop loss hit',
        body: 'Your {{symbol}} position closed at your {{level}} level (filled at {{price}}). Simulated.',
      },
    ],
  },

  // 8. Intel (Missions)
  // BUG-AVI 1 — 'CUSTOM' fallback: sendNotification şablonu KOŞULSUZ arar;
  // titleOverride/bodyOverride taşıyan CUSTOM çağrıları da şablon yokken
  // sessizce düşüyordu (leaderboard ödül bildirimi hiç gitmedi). Override
  // varsa bu içerik ezilir; bu satır yalnız aramayı hayatta tutar.
  {
    key: 'CUSTOM',
    variants: [
      { locale: 'tr-TR', title: 'CryptoHighway', body: 'Yeni bir gelişmen var.' },
      { locale: 'en-US', title: 'CryptoHighway', body: 'You have a new update.' }
    ]
  },
  // BUG-AVI 1 (2026-08-09) — RUNTIME'IN GERÇEKTEN GÖNDERDİĞİ 7 key şablon
  // tablosunda YOKTU: notification.service "Template not found" loglayıp
  // SESSİZCE düşüyordu — marketplace emri, sinyal ve pozisyon bildirimleri
  // oyuncuya HİÇ ulaşmıyordu. Eski marketplace_deployment_*/mission_* satırları
  // BİLEREK duruyor (dönüştür-silme): tarihsel kayıtların şablonu kalsın.
  {
    key: 'marketplace_order_created',
    deepLink: '/market/deployments',
    variants: [
      { locale: 'tr-TR', title: 'Emir oluşturuldu', body: '{{side}} yönünde {{quantity}} adetlik emrin aktif.' },
      { locale: 'en-US', title: 'Order created', body: 'Your {{side}} order for {{quantity}} units is now active.' }
    ]
  },
  {
    // HÜKÜM SÜPÜRMESİ (2026-08-09) — runtime'ın gönderdiği 3 key HÂLÂ şablonsuzdu
    // (BUG-AVI 1 yalnız 7'sini eklemişti): emir-DOLDU bildirimi trade döngüsünün
    // geri-çağırma tetikleyicisidir ve sessiz ölüyordu. Kontrat testi artık
    // src/ TAMAMINI tarıyor (workers/jobs dahil) — bu sınıf yapısal kapandı.
    key: 'trade_order_filled',
    deepLink: '/terminal',
    variants: [
      { locale: 'tr-TR', title: 'Emir doldu', body: '{{symbol}} {{side}} emrin {{price}} fiyattan doldu. Simülasyon.' },
      { locale: 'en-US', title: 'Order filled', body: 'Your {{symbol}} {{side}} order filled at {{price}}. Simulated.' }
    ]
  },
  {
    key: 'marketplace_order_filled',
    deepLink: '/market/deployments',
    variants: [
      { locale: 'tr-TR', title: 'Emrin doldu', body: '{{side}} emrin doldu ({{filledQuantity}}/{{quantity}}).' },
      { locale: 'en-US', title: 'Order filled', body: 'Your {{side}} order filled ({{filledQuantity}}/{{quantity}}).' }
    ]
  },
  {
    key: 'marketplace_order_expired',
    deepLink: '/market/deployments',
    variants: [
      { locale: 'tr-TR', title: 'Emrin süresi doldu', body: '{{pair}} çiftindeki {{quantity}} adetlik {{side}} emrinin süresi doldu.' },
      { locale: 'en-US', title: 'Order expired', body: 'Your {{side}} order for {{quantity}} units on {{pair}} expired.' }
    ]
  },
  {
    key: 'marketplace_order_cancelled',
    deepLink: '/market/deployments',
    variants: [
      { locale: 'tr-TR', title: 'Emir iptal edildi', body: '{{side}} yönündeki {{quantity}} adetlik emrin iptal edildi.' },
      { locale: 'en-US', title: 'Order cancelled', body: 'Your {{side}} order for {{quantity}} units has been cancelled.' }
    ]
  },
  {
    key: 'signal_created',
    deepLink: '/signals',
    variants: [
      { locale: 'tr-TR', title: 'Yeni sinyal', body: 'Yeni bir sinyal yayınlandı. Piyasa eğilimi: {{marketTrend}}.' },
      { locale: 'en-US', title: 'New signal', body: 'A new signal is live. Market trend: {{marketTrend}}.' }
    ]
  },
  {
    key: 'signal_updated',
    deepLink: '/signals',
    variants: [
      { locale: 'tr-TR', title: 'Sinyal güncellendi', body: 'Takip ettiğin sinyal güncellendi. Eğilim: {{marketTrend}}.' },
      { locale: 'en-US', title: 'Signal updated', body: 'A signal you follow was updated. Trend: {{marketTrend}}.' }
    ]
  },
  {
    key: 'signal_executed',
    deepLink: '/signals',
    variants: [
      { locale: 'tr-TR', title: 'Sinyal çalıştı', body: 'Sinyal hedefine ulaştı. Eğilim: {{marketTrend}}.' },
      { locale: 'en-US', title: 'Signal executed', body: 'The signal hit its target. Trend: {{marketTrend}}.' }
    ]
  },
  {
    key: 'trade_position_opened',
    deepLink: '/pro',
    variants: [
      { locale: 'tr-TR', title: 'Pozisyon açıldı', body: '{{symbol}} {{side}} pozisyonun açıldı. Simülasyon.' },
      { locale: 'en-US', title: 'Position opened', body: 'Your {{symbol}} {{side}} position is open. Simulated.' }
    ]
  },
  {
    key: 'trade_position_closed',
    deepLink: '/pro',
    variants: [
      // SUBMISSION DENETİMİ (2026-08-09): fiyat taşıyan tek işaretsiz şablondu —
      // kilit ekranında gerçek işlem bildirimi gibi okunuyordu (5.3.1 riski).
      { locale: 'tr-TR', title: 'Pozisyon kapandı', body: '{{symbol}} pozisyonun {{price}} fiyattan kapandı. Simülasyon.' },
      { locale: 'en-US', title: 'Position closed', body: 'Your {{symbol}} position closed at {{price}}. Simulated.' }
    ]
  },
  {
    key: 'mission_created',
    variants: [
      { locale: 'tr-TR', title: 'Yeni Görev Geldi!', body: 'Yeni bir görev yayınlandı. Radarını kontrol et!' },
      { locale: 'en-US', title: 'New Mission Available!', body: 'A new mission has been published. Check your radar!' }
    ]
  },
  {
    key: 'mission_updated',
    variants: [
      { locale: 'tr-TR', title: 'Görev Güncellendi!', body: 'Aktif görev güncellendi. Yeni detayları incele.' },
      { locale: 'en-US', title: 'Mission Updated!', body: 'Active mission has been updated. Check the latest details.' }
    ]
  }
];

export const seedNotificationTemplates = async (prisma: PrismaClient) => {
  let createdOrUpdated = 0;

  for (const template of NOTIFICATION_TEMPLATES) {
    // 1. Ana Şablonu (Template) oluştur veya güncelle
    // Varsayılan olarak İngilizceyi "fallback" gövde ve başlık kabul edelim.
    const enVariant = template.variants.find((v) => v.locale === 'en-US') || template.variants[0];

    const templateRow = await prisma.notificationTemplate.upsert({
      where: { key: template.key },
      update: {
        title: enVariant.title,
        body: enVariant.body,
        deepLink: template.deepLink ?? null,
      },
      create: {
        key: template.key,
        title: enVariant.title,
        body: enVariant.body,
        deepLink: template.deepLink ?? null,
      },
    });

    // 2. İngilizce ve Türkçe varyantları ekle
    for (const variant of template.variants) {
      await prisma.templateVariant.upsert({
        where: {
          templateId_locale: {
            templateId: templateRow.id,
            locale: variant.locale,
          },
        },
        update: {
          title: variant.title,
          body: variant.body,
        },
        create: {
          templateId: templateRow.id,
          locale: variant.locale,
          title: variant.title,
          body: variant.body,
        },
      });
    }

    createdOrUpdated += 1;
  }

  return { createdOrUpdated };
};
