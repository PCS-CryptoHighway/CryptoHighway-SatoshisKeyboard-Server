"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.seedNotificationTemplates = exports.NOTIFICATION_TEMPLATES = void 0;
exports.NOTIFICATION_TEMPLATES = [
    // 1. Marketplace İşlemleri
    {
        key: 'marketplace_order_created',
        deepLink: '/market/orders',
        variants: [
            { locale: 'tr-TR', title: 'Limit emri oluşturuldu', body: '{{side}} yönünde {{quantity}} adet limit emrin açıldı.' },
            { locale: 'en-US', title: 'Limit order created', body: 'Your {{side}} limit order for {{quantity}} units is now open.' }
        ]
    },
    {
        key: 'marketplace_order_cancelled',
        deepLink: '/market/orders',
        variants: [
            { locale: 'tr-TR', title: 'Emir iptal edildi', body: '{{side}} yönündeki {{quantity}} adet emrin iptal edildi.' },
            { locale: 'en-US', title: 'Order cancelled', body: 'Your {{side}} order for {{quantity}} units has been cancelled.' }
        ]
    },
    {
        key: 'marketplace_order_filled',
        deepLink: '/market/orders',
        variants: [
            { locale: 'tr-TR', title: 'Emir gerçekleşti', body: '{{side}} yönündeki emrin tamamen gerçekleşti ({{filledQuantity}} adet).' },
            { locale: 'en-US', title: 'Order filled', body: 'Your {{side}} order has been fully executed ({{filledQuantity}} units).' }
        ]
    },
    {
        key: 'marketplace_order_expired',
        deepLink: '/market/orders',
        variants: [
            { locale: 'tr-TR', title: 'Limit emir süresi doldu', body: '{{side}} yönündeki {{quantity}} adet limit emrinin süresi doldu ve otomatik iptal edildi.' },
            { locale: 'en-US', title: 'Limit order expired', body: 'Your {{side}} limit order for {{quantity}} units expired and was automatically cancelled.' }
        ]
    },
    // 2. Terminal (Trade) İşlemleri
    {
        key: 'trade_order_filled',
        deepLink: '/terminal',
        variants: [
            { locale: 'tr-TR', title: 'İşlem emri gerçekleşti', body: '{{symbol}} paritesindeki emriniz {{quantity}} miktarında gerçekleşti.' },
            { locale: 'en-US', title: 'Trade order executed', body: 'Your order for {{symbol}} has been executed for {{quantity}} units.' }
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
        key: 'early_user_reward',
        variants: [
            { locale: 'tr-TR', title: 'Erken erişim ödülü', body: 'Sistemimize erken kayıt olduğun için sana özel bir miktar ödül gönderdik.' },
            { locale: 'en-US', title: 'Early access reward', body: 'As an early user, we have sent a special reward to your account.' }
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
        variants: [
            { locale: 'tr-TR', title: 'Yeni arkadaşlık isteği', body: 'Biri sana arkadaşlık isteği gönderdi. Kim olduğuna bakmak ister misin?' },
            { locale: 'en-US', title: 'New friend request', body: 'Someone has sent you a friend request. Do you want to check who it is?' }
        ]
    },
    {
        key: 'friend_request_accepted',
        variants: [
            { locale: 'tr-TR', title: 'İsteğin kabul edildi', body: 'Gönderdiğin arkadaşlık isteği kabul edildi! Artık onu listende görebilirsin.' },
            { locale: 'en-US', title: 'Request accepted', body: 'Your friend request has been accepted! You can now see them in your list.' }
        ]
    },
    // 6. Liderlik Tablosu (Leaderboard)
    {
        key: 'leaderboard_reward',
        variants: [
            { locale: 'tr-TR', title: '🏆 Liderlik Tablosu Ödülü!', body: 'Tebrikler! {{leaderboardId}} {{periodType}} listesinde {{rank}}. oldun ve ödül kazandın!' },
            { locale: 'en-US', title: '🏆 Leaderboard Reward!', body: 'Congratulations! You placed rank {{rank}} on the {{leaderboardId}} {{periodType}} leaderboard and received a reward!' }
        ]
    },
    // 7. Kaldıraç Pozisyon (Leverage Positions)
    {
        key: 'trade_position_opened',
        deepLink: '/terminal',
        variants: [
            { locale: 'tr-TR', title: 'Pozisyon Açıldı', body: '{{symbol}} paritesinde {{side}} yönünde {{leverage}}x kaldıraçlı pozisyon açıldı.' },
            { locale: 'en-US', title: 'Position Opened', body: 'A {{side}} position with {{leverage}}x leverage has been opened for {{symbol}}.' }
        ]
    },
    {
        key: 'trade_position_closed',
        deepLink: '/terminal',
        variants: [
            { locale: 'tr-TR', title: 'Pozisyon Kapatıldı', body: '{{symbol}} paritesindeki pozisyonun {{price}} fiyatından kapatıldı.' },
            { locale: 'en-US', title: 'Position Closed', body: 'Your {{symbol}} position has been closed at {{price}}.' }
        ]
    },
    {
        key: 'trade_position_tp',
        deepLink: '/terminal',
        variants: [
            { locale: 'tr-TR', title: 'Kar Al Tetiklendi ✅', body: '{{symbol}} paritesindeki pozisyonun {{price}} fiyatından kar al ile kapandı.' },
            { locale: 'en-US', title: 'Take Profit Triggered ✅', body: 'Your {{symbol}} position was closed at {{price}} via take profit.' }
        ]
    },
    {
        key: 'trade_position_sl',
        deepLink: '/terminal',
        variants: [
            { locale: 'tr-TR', title: 'Zarar Durdur Tetiklendi ⚠️', body: '{{symbol}} paritesindeki pozisyonun {{price}} fiyatından zarar durdur ile kapandı.' },
            { locale: 'en-US', title: 'Stop Loss Triggered ⚠️', body: 'Your {{symbol}} position was closed at {{price}} via stop loss.' }
        ]
    },
    {
        key: 'trade_position_liquidated',
        deepLink: '/terminal',
        variants: [
            { locale: 'tr-TR', title: 'Pozisyon Tasfiye Edildi 🔴', body: '{{symbol}} paritesindeki pozisyonun {{price}} fiyatından tasfiye edildi. Tüm marjin kaybedildi.' },
            { locale: 'en-US', title: 'Position Liquidated 🔴', body: 'Your {{symbol}} position was liquidated at {{price}}. All margin has been lost.' }
        ]
    },
    // 8. Sinyaller (Signals)
    {
        key: 'signal_created',
        variants: [
            { locale: 'tr-TR', title: 'Yeni Sinyal Geldi! 📈', body: 'Yeni bir sinyal yayınlandı. Beklenen trend: {{marketTrend}}. Hemen incele!' },
            { locale: 'en-US', title: 'New Signal is Here! 📈', body: 'A new signal has been published. Expected trend: {{marketTrend}}. Check it out now!' }
        ]
    },
    {
        key: 'signal_updated',
        variants: [
            { locale: 'tr-TR', title: 'Sinyal Güncellendi! 🔄', body: 'Aktif bir sinyal güncellendi. Beklenen trend: {{marketTrend}}. Yeni detayları incele.' },
            { locale: 'en-US', title: 'Signal Updated! 🔄', body: 'An active signal has been updated. Expected trend: {{marketTrend}}. Check the latest details.' }
        ]
    }
];
const seedNotificationTemplates = async (prisma) => {
    let createdOrUpdated = 0;
    for (const template of exports.NOTIFICATION_TEMPLATES) {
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
exports.seedNotificationTemplates = seedNotificationTemplates;
//# sourceMappingURL=notification-template.seed.js.map