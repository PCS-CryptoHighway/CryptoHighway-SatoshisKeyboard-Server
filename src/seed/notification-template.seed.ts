import { PrismaClient } from '@prisma/client';
import { NOTIFICATION_TEMPLATES } from './notification-templates.data';
export { NOTIFICATION_TEMPLATES } from './notification-templates.data';
export type { NotificationTemplateSeed } from './notification-templates.data';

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
