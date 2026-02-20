"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.seedMarketplaceNotificationTemplates = exports.MARKETPLACE_NOTIFICATION_TEMPLATES = void 0;
exports.MARKETPLACE_NOTIFICATION_TEMPLATES = [
    {
        key: 'marketplace_order_created',
        title: 'Limit emri oluşturuldu',
        body: '{{side}} yönünde {{quantity}} adet limit emrin açıldı.',
        deepLink: '/market/orders',
    },
    {
        key: 'marketplace_order_cancelled',
        title: 'Emir iptal edildi',
        body: '{{side}} yönündeki {{quantity}} adet emrin iptal edildi.',
        deepLink: '/market/orders',
    },
    {
        key: 'marketplace_order_filled',
        title: 'Emir gerçekleşti',
        body: '{{side}} yönündeki emrin tamamen gerçekleşti ({{filledQuantity}} adet).',
        deepLink: '/market/orders',
    },
    {
        key: 'marketplace_order_expired',
        title: 'Limit emir süresi doldu',
        body: '{{side}} yönündeki {{quantity}} adet limit emrinin süresi doldu ve otomatik iptal edildi.',
        deepLink: '/market/orders',
    },
];
const seedMarketplaceNotificationTemplates = async (prisma) => {
    let createdOrUpdated = 0;
    for (const template of exports.MARKETPLACE_NOTIFICATION_TEMPLATES) {
        await prisma.notificationTemplate.upsert({
            where: { key: template.key },
            update: {
                title: template.title,
                body: template.body,
                deepLink: template.deepLink ?? null,
            },
            create: {
                key: template.key,
                title: template.title,
                body: template.body,
                deepLink: template.deepLink ?? null,
            },
        });
        createdOrUpdated += 1;
    }
    return { createdOrUpdated };
};
exports.seedMarketplaceNotificationTemplates = seedMarketplaceNotificationTemplates;
//# sourceMappingURL=notification-template.seed.js.map