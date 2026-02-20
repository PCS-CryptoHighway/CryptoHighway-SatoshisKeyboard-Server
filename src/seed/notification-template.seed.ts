import { PrismaClient } from '@prisma/client';

type NotificationTemplateSeed = {
  key: string;
  title: string;
  body: string;
  deepLink?: string | null;
};

export const MARKETPLACE_NOTIFICATION_TEMPLATES: NotificationTemplateSeed[] = [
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

export const seedMarketplaceNotificationTemplates = async (prisma: PrismaClient) => {
  let createdOrUpdated = 0;

  for (const template of MARKETPLACE_NOTIFICATION_TEMPLATES) {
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
