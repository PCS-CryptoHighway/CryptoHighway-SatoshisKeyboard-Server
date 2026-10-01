// src/features/pre-registration/pre-registration.service.ts
import prisma from '../../core/config/db';
import crypto from 'crypto';
import { HttpError } from '../../core/types/error';
import { PreRegistrationRequestStatus } from '@prisma/client';
import { prismaProblems } from '../../utils/problems';
import logger from '../../core/config/logger';
import {
  sendPreRegistrationEmail,
  sendPreRegistrationSuccessEmail,
} from './pre-registration.mailer';
import { ListItemRequest } from '../../core/types/schema';
import { ensurePermission } from '../../core/services/permission.service';
import { buildWhere } from '../../utils/filter-parser';
import { buildOrderBy } from '../../utils/deployment-by';
import { listWithCursorKeyset } from '../../utils/cursor-helper';
import { PRE_REGISTRATION_SORT_CFG } from './pre-registration.config';
import { PRE_REGISTRATION_CURSOR_DEFAULTS } from './pre-registration.config';

const TOKEN_TTL_MS = 1000 * 60 * 30; // 30 dk

/**
 * KANAL NORMALİZASYONU — çözülemeyen değer KAYBOLMAZ, `unknown` olur.
 *
 * Neden atmıyoruz: boş bırakmak "bilinmiyor" ile "hiç sorulmadı"yı aynı
 * gösterir; bu deponun kayıtlı en pahalı hatası tam olarak budur
 * (`/health` "hiç bakmadım"ı "clean" sanıyordu). `unknown` AÇIK bir cevaptır.
 */
const kanal = (raw?: string | null): string => {
  const t = (raw ?? '').trim().toLowerCase();
  if (!t) return 'unknown';
  const temiz = t.replace(/[^a-z0-9_-]/g, '').slice(0, 32);
  return temiz.length > 0 ? temiz : 'unknown';
};

/**
 * ═══ KAPALI KANAL KÜMESİ — 4 SEÇENEK + `unknown` ═════════════════════════
 *
 * KUSUR NEYDİ: `source` alanı indi (2026-08-18) ama ÖLÇÜM inmedi. Alan HAM
 * slug saklıyor ve ham slug uzayı SINIRSIZ. "Var olmak anlamlı olmak
 * değildir" — kolonda veri VAR, ama "kaç kişi Instagram'dan geldi?"
 * sorusunun cevabı YOK.
 *
 * NASIL GÖRÜNÜYORDU: yakalama iki ayrı yoldan geliyor (`?ref=` VEYA
 * `document.referrer` host'u) ve host'un noktaları istemcide kırpılıyor.
 * Tek bir kanal bu yüzden DÖRT AYRI SATIR doğuruyor:
 *     ?ref=instagram        → 'instagram'
 *     instagram.com         → 'instagramcom'
 *     l.instagram.com       → 'linstagramcom'
 *     t.co (X paylaşımı)    → 'tco'
 * Rapor bunları toplayamaz; parçalanmış sayaç sayaç DEĞİLDİR.
 *
 * NEDEN BU ÇÖZÜM (ham SAKLANIR, kanon TÜRETİLİR):
 *  · Kapalı bir kolona yazsaydık eşleşmeyen değer YAZILDIĞI AN kaybolurdu.
 *    Kalemin kendi başlığı "ilk kohortun kaynağı GERİ GETİRİLEMEZ" diyor;
 *    ham değeri saklamak o korkuya verilen tek dürüst cevaptır.
 *  · Yarın `threads` bir kanal olursa tablo GENİŞLER ve GEÇMİŞ kohort
 *    yeniden eşlenir — migration da gerekmez.
 *  · Rapor yüzeyi yine de KAPALI: aşağıdaki dört değer + `unknown`.
 *  · DÖNÜŞTÜR-SİLME: ham slug silinmez, role kavuşur.
 *
 * `unknown` bir SEÇENEK DEĞİLDİR — "çözemedik"in AÇIK adıdır. `direct` ile
 * karıştırılmaz: `direct` "bağlantıyı BİZ damgaladık" demektir, `unknown`
 * "hiçbir iz yoktu" demektir. İkisini birleştirmek `/health`in "hiç
 * bakmadım"ı "clean" sanmasıyla aynı hatadır.
 */
export const KANONIK_KANALLAR = ['social', 'search', 'referral', 'direct'] as const;
export type KanonikKanal = (typeof KANONIK_KANALLAR)[number] | 'unknown';

/** Kısa/çok anlamlı jetonlar — SUBSTRING değil TAM eşleşme ister.
 *  ('x' bir substring olsaydı 'checkout' içinde eşleşirdi.) */
const TAM_ESLESME: Record<string, KanonikKanal> = {
  x: 'social',
  tco: 'social', // t.co → X kısaltıcısı
  ig: 'social',
  fb: 'social',
  yt: 'social',
  tg: 'social',
  ddg: 'search',
  qr: 'direct',
  app: 'direct',
  ios: 'direct',
  direct: 'direct',
};

/** Uzun/tek anlamlı jetonlar — SIRA ÖNEMLİ, ilk eşleşen kazanır.
 *  Posta istemcileri arama motorlarından ÖNCE gelir: `com.google.android.gm`
 *  (Gmail) 'google' içerir ama arama DEĞİL, paylaşılmış bir bağlantıdır. */
const PARCA_ESLESME: ReadonlyArray<readonly [string, KanonikKanal]> = [
  ['androidgm', 'referral'],
  ['gmail', 'referral'],
  ['outlook', 'referral'],
  ['mail', 'referral'],
  ['instagram', 'social'],
  ['tiktok', 'social'],
  ['youtube', 'social'],
  ['twitter', 'social'],
  ['reddit', 'social'],
  ['facebook', 'social'],
  ['threads', 'social'],
  ['linkedin', 'social'],
  ['discord', 'social'],
  ['telegram', 'social'],
  ['whatsapp', 'social'],
  ['google', 'search'],
  ['bing', 'search'],
  ['duckduckgo', 'search'],
  ['yandex', 'search'],
  ['ecosia', 'search'],
  ['brave', 'search'],
  ['search', 'search'],
  ['testflight', 'direct'],
  ['poster', 'direct'],
  ['print', 'direct'],
  ['offline', 'direct'],
];

/**
 * Ham `source` değerini KAPALI kümeye indirger. Saklanan veriyi DEĞİŞTİRMEZ.
 *
 * Sınıflandırılamayan ama DOLU bir değer `referral` olur, `unknown` OLMAZ:
 * bir referrer host'u gelmişse bizi bir yer GERÇEKTEN bağlamıştır; onu
 * "çözemedim" kutusuna atmak ölçülen gerçeği silerdi.
 */
export const kanonikKanal = (raw?: string | null): KanonikKanal => {
  const t = kanal(raw);
  if (t === 'unknown') return 'unknown';
  const tam = TAM_ESLESME[t];
  if (tam) return tam;
  for (const [parca, hedef] of PARCA_ESLESME) {
    if (t.includes(parca)) return hedef;
  }
  return 'referral';
};

export const preRegistrationRequest = async (
  email: string,
  lang: 'en' | 'tr' = 'en',
  source?: string,
) => {
  try {
    logger.info('preRegistrationRequest.start', { email });
    const normEmail = email.trim().toLowerCase();
    const token = crypto.randomBytes(32).toString('hex'); // 64-char hex
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);
    await prisma.preRegistrationRequest.upsert({
      where: { email: normEmail },
      create: {
        email: normEmail,
        tokenHash,
        expiresAt,
        status: PreRegistrationRequestStatus.PENDING,
        source: kanal(source),
      },
      // ⚠ Tekrar isteyen kullanıcıda kanal EZİLMEZ: ilk temas hangi kanaldan
      // geldiyse atıf ONUNDUR. İkinci istek çoğu zaman aynı kişinin maili
      // bulamayıp geri dönmesidir; onu "direct" saymak ilk kanalın hakkını yer.
      // Bu yüzden `source` BURADA hiç yazılmaz — dolum aşağıda, KORUMALI.
      update: {
        tokenHash,
        expiresAt,
        status: PreRegistrationRequestStatus.PENDING,
      },
    });

    /**
     * ═══ KUSUR: karar veriyormuş GİBİ duran, hiçbir şeye karar vermeyen dal ══
     *
     * Buradaki eski kod `upsert.update` içinde şu satırdı:
     *     ...(kanal(source) !== 'unknown' ? { source: undefined } : {})
     * Üstündeki yorum ise "Yalnız ilk kayıt `unknown` ise ve şimdi gerçek bir
     * kanal geldiyse dolar" DİYORDU.
     *
     * NASIL GÖRÜNÜYORDU: iki dal da NO-OP'tu. Prisma'da `undefined` "bu alana
     * DOKUNMA" demektir (`null` olsaydı NULL yazardı). Yani koşul TRUE iken
     * `{ source: undefined }` → dokunma; FALSE iken `{}` → dokunma. Ternary
     * bir şey seçiyor gibi görünüyor, iki seçenek de AYNI hiçliğe çıkıyordu.
     * Sonuç: vaat edilen dolum HİÇ ÇALIŞMADI ve mevcut süit bunu yakalayamaz,
     * çünkü yalnız TERS yönü ("gerçek kanal ezilmesin") sınıyor — hiçbir şey
     * yazılmadığı için o test bedavaya yeşil kalıyordu. Klasik vakum: aracın
     * başarısızlığı başarısıyla aynı şekle sahip.
     *
     * NEDEN BU ÇÖZÜM: `updateMany` + WHERE koşulu, kararı UYGULAMADA değil
     * VERİTABANINDA verir. Koşul satırın o anki değerini tek atomik ifadede
     * okur, yani "önce oku sonra yaz" yarışı YOKTUR ve tekrar-güvenlidir
     * (idempotent). Gerçek bir kanal yazılıysa WHERE tutmaz → atıf korunur.
     * `null` da kapsanır: migration ÖNCESİ satırlar NULL doğmuştu; onlar da
     * artık gerçek kanala kavuşabilir.
     */
    const yeniKanal = kanal(source);
    if (yeniKanal !== 'unknown') {
      await prisma.preRegistrationRequest.updateMany({
        where: { email: normEmail, OR: [{ source: null }, { source: 'unknown' }] },
        data: { source: yeniKanal },
      });
    }
    logger.info('preRegistrationRequest.upserted', { email: normEmail });
    const info = await sendPreRegistrationEmail(normEmail, token, lang);
    logger.info('preRegistrationRequest.success', { email: normEmail, messageId: info.messageId });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'PreRegistrationRequest');
  }
};

export const preRegistrationVerify = async (email: string, token: string, lang: 'en' | 'tr' = 'en') => {
  try {
    const normEmail = email.trim().toLowerCase();
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    const req = await prisma.preRegistrationRequest.findUnique({ where: { tokenHash } });

    if (!req || req.email.toLowerCase() !== normEmail) {
      throw new HttpError(400, 'Invalid or expired token');
    }

    // expire olduysa flagle ve hata ver
    if (req.expiresAt < new Date() || req.status === PreRegistrationRequestStatus.EXPIRED) {
      if (req.status !== PreRegistrationRequestStatus.EXPIRED) {
        await prisma.preRegistrationRequest.update({
          where: { id: req.id },
          data: { status: PreRegistrationRequestStatus.EXPIRED },
        });
      }
      throw new HttpError(400, 'Pre registration token expired');
    }

    // ✅ Idempotent: COMPLETED ise başarılı say
    if (req.status === PreRegistrationRequestStatus.COMPLETED) {
      logger.info('preRegistrationVerify.idempotent', { email: req.email });
      return;
    }

    await prisma.$transaction(async tx => {
      await tx.preRegistrationRequest.update({
        where: { id: req.id },
        data: { status: PreRegistrationRequestStatus.COMPLETED },
      });
      // Kanal doğrulanmış kayda TAŞINIR — rapor bu tabloyu okur. Taşınmazsa
      // "hangi kanal DOĞRULATTI" sorusu cevapsız kalırdı; oysa ölçülmesi
      // gereken oran tam olarak odur (istek ≠ doğrulama).
      // yoksa doğar, yarışsız (ON CONFLICT DO NOTHING): boş update'li upsert SELECT + INSERT koşar, eşzamanlı ilk yazımda P2002 atardı.
      await tx.preRegistration.createMany({ data: { email: req.email, source: req.source ?? 'unknown' }, skipDuplicates: true });
    });
    await sendPreRegistrationSuccessEmail(req.email, lang);
    logger.info('preRegistrationVerify.success', { email: req.email });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'PreRegistrationRequest');
  }
};

export const getPreRegistrations = async (req: ListItemRequest) => {
  try {
    ensurePermission('preRegistration/QUERY', { allowRoles: ['ADMIN'] });
    const { search, query, cursor, limit, sort } = req.query;
    logger.debug('preRegistration.list.start', { search, query, cursor, limit, sort });
    const where = buildWhere({
      search,
      query,
      searchFields: [],
    });
    const orderByRaw = buildOrderBy(
      sort,
      PRE_REGISTRATION_SORT_CFG,
      PRE_REGISTRATION_CURSOR_DEFAULTS,
    );
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset({
      prismaFindMany: prisma.preRegistration.findMany,
      sortCfg: PRE_REGISTRATION_SORT_CFG,
      cursorDefaults: PRE_REGISTRATION_CURSOR_DEFAULTS,
      where,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
    });
    logger.info('preRegistration.list.success.cursor', { result });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'PreRegistrationRequest');
  }
};

export const isPreRegisteredEmail = async (email: string): Promise<boolean> => {
  try {
    const normEmail = email.trim().toLowerCase();
    const found = await prisma.preRegistration.findUnique({
      where: { email: normEmail },
      select: { id: true },
    });
    return Boolean(found);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'PreRegistration.isPreRegisteredEmail');
  }
};

/**
 * KANAL KIRILIMI — kalemin başlığındaki "bugün hangi kanaldan geldiği
 * ölçülemiyor" cümlesini kapatan fonksiyon.
 *
 * KUSUR NEYDİ: `source` kolonu 2026-08-18'de indi, ama onu TOPLAYAN hiçbir
 * yüzey yoktu. `getPreRegistrations` satırları LİSTELER; kimse "kaç kişi
 * social'dan geldi" diye SORAMAZ. Veri toplanıyor, ölçüm yapılmıyordu.
 *
 * İKİ SAYAÇ, İKİ AYRI SORU — kasıtlı olarak birlikte dönüyorlar:
 *   istek      → hangi kanal İSTEK üretti
 *   dogrulama  → hangi kanal DOĞRULAMAYA kadar GÖTÜRDÜ
 * Kararı veren aradaki FARK'tır: çok istek üretip az doğrulatan bir kanal
 * ya niteliksiz trafiktir ya da o kanalda mail teslimi bozuktur. Tek sayı
 * bu ikisini ayırt edemez, bu yüzden tek sayı DÖNMÜYORUZ.
 *
 * ⚠ VAKUM KORUMASI: beş anahtar da HER ZAMAN basılır, sıfır olsalar bile.
 * Eksik anahtar ile sıfır anahtar farklı şeylerdir; `groupBy` yalnız DOLU
 * grupları döndürür, yani ham çıktısına güvenseydik "hiç social gelmedi" ile
 * "social diye bir kutu yok" aynı görünürdü. (Bu bir ADMIN raporudur —
 * oyuncuya 0 göstermeme kuralı buraya işlemez; burada 0 CEVABIN KENDİSİDİR.)
 */
export type KanalKirilimi = {
  istek: Record<KanonikKanal, number>;
  dogrulama: Record<KanonikKanal, number>;
  toplam: { istek: number; dogrulama: number };
};

const bosSayac = (): Record<KanonikKanal, number> => ({
  social: 0,
  search: 0,
  referral: 0,
  direct: 0,
  unknown: 0,
});

export const getPreRegistrationSourceBreakdown = async (): Promise<KanalKirilimi> => {
  try {
    ensurePermission('preRegistration/QUERY', { allowRoles: ['ADMIN'] });
    logger.debug('preRegistration.breakdown.start');

    const [istekGruplari, dogrulamaGruplari] = await Promise.all([
      prisma.preRegistrationRequest.groupBy({ by: ['source'], _count: { _all: true } }),
      prisma.preRegistration.groupBy({ by: ['source'], _count: { _all: true } }),
    ]);

    // Ham slug'lar BURADA kapalı kümeye katlanır. Katlama okuma anında olduğu
    // için tablo genişlediğinde GEÇMİŞ kayıtlar da yeniden sınıflanır.
    const katla = (gruplar: { source: string | null; _count: { _all: number } }[]) =>
      gruplar.reduce((acc, g) => {
        acc[kanonikKanal(g.source)] += g._count._all;
        return acc;
      }, bosSayac());

    const istek = katla(istekGruplari);
    const dogrulama = katla(dogrulamaGruplari);
    const topla = (r: Record<KanonikKanal, number>) =>
      Object.values(r).reduce((a, b) => a + b, 0);

    const sonuc: KanalKirilimi = {
      istek,
      dogrulama,
      toplam: { istek: topla(istek), dogrulama: topla(dogrulama) },
    };
    logger.info('preRegistration.breakdown.success', sonuc.toplam);
    return sonuc;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'PreRegistration.sourceBreakdown');
  }
};

export const getPreRegistrationCount = async (): Promise<number> => {
  try {
    logger.debug('preRegistration.count.start');
    const count = await prisma.preRegistration.count();
    logger.info('preRegistration.count.success', { count });
    return count;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'PreRegistration.count');
  }
};
