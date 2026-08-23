/**
 * PAZARLAMA RIZASI — VERME / GERİ ALMA (READER_RUNBOOK §10 · seçenek C·SOR)
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * `MarketingConsent` tablosu ve onu OKUYAN kapı 2026-08-23'te indi:
 * `getEligibleUserIdsForCampaign` kanıtlı rızası olmayana MARKETING
 * göndermiyor. Ama **yazan hiçbir yol yoktu** — ölçüldü, tek referans bir
 * `findMany`di.
 *
 * Sonucu şuydu: kapı doğru çalışıyor ama arkası boş; **hiç kimse asla rıza
 * veremiyor**, yani MARKETING kanalı kalıcı olarak ölü. Reader'ın kararı
 * (C·SOR) tam bunu açar: oyuncuya SOR, cevabı KANIT olarak sakla.
 *
 * ═══ HUKUK KATMANI HER ŞEYİ EZER (ai-automation-core §0: H > A > B) ══════
 * KVKK + 6563/İYS için geçerli rıza dört şey ister ve dördü de burada:
 *
 *  ① AÇIK RIZA — kullanıcı AKTİF olarak onaylar. Bu yüzden `grant` ayrı bir
 *    çağrıdır; hiçbir yerde varsayılan olarak yazılmaz. (Önceden işaretli
 *    kutu geçersizdir — prod'da tam bu yaşandı: 41/41 kullanıcıda MARKETING
 *    açıktı ve hiçbiri seçmemişti.)
 *  ② HANGİ METNE — `textVersion`. Metin değişirse eski rıza o yeni metni
 *    kapsamaz; yenilenmesi gerekir.
 *  ③ NE ZAMAN — `grantedAt`.
 *  ④ RET HER ZAMAN MÜMKÜN — `revoke` ucu, ve ret **anında** işler.
 *
 * 🔴 METİN SÜRÜMÜ İSTEMCİDEN ALINMAZ. Sunucu geçerli sürümü tutar; istemci
 * yalnız *"onaylıyorum"* der. Aksi hâlde istemci uydurma bir sürüm
 * gönderebilir ve İYS'ye **yanlış kanıt** yüklenirdi — rızanın kendisi
 * sahteleşirdi. Bu, `feedback_cast_iddiadir`in hukuk katmanındaki karşılığı:
 * dış girdi doğrulanmadan kanıt sayılamaz.
 *
 * ⚠ RET KAYDI SİLİNMEZ. `revokedAt` doldurulur ve satır durur: İYS ret
 * bildirimi de bir yükümlülüktür ve kanıtı gerekir. *Silinen bir ret,
 * hiç verilmemiş bir ret gibi görünür.*
 */
import prisma from '../../../core/config/db';
import { HttpError } from '../../../core/types/error';
import logger from '../../../core/config/logger';

/**
 * YÜRÜRLÜKTEKİ RIZA METNİ SÜRÜMÜ — TEK KAYNAK.
 *
 * Metin değiştiğinde bu sabit de değişir ve o andan sonra verilen rızalar
 * yeni sürümü taşır. Eski sürümlü rızalar GEÇERSİZ SAYILMAZ (verildikleri
 * metne verilmişlerdi) ama yeni bir metne onay ARAMAK gerekirse bu alan
 * üzerinden ayırt edilirler.
 */
export const MARKETING_CONSENT_TEXT_VERSION = 'tr-2026-08-23-v1';

/** Rızanın nereden geldiği. Serbest metin değil — sayılabilir olmalı. */
export const CONSENT_SOURCES = ['IN_APP_CARD', 'SETTINGS', 'IMPORT', 'SUPPORT'] as const;
export type ConsentSource = (typeof CONSENT_SOURCES)[number];
const isSource = (v: unknown): v is ConsentSource =>
  typeof v === 'string' && (CONSENT_SOURCES as readonly string[]).includes(v);

export type ConsentState = {
  granted: boolean;
  grantedAt: string | null;
  revokedAt: string | null;
  textVersion: string | null;
  /** İstemcinin göstereceği metnin YÜRÜRLÜKTEKİ sürümü. */
  currentTextVersion: string;
  /** true → elindeki rıza ESKİ bir metne ait; yeniden sorulmalı. */
  needsRenewal: boolean;
};

export async function getMarketingConsent(userId: string): Promise<ConsentState> {
  const c = await prisma.marketingConsent.findUnique({ where: { userId } });
  const granted = !!c && c.revokedAt === null;
  return {
    granted,
    grantedAt: c?.grantedAt?.toISOString() ?? null,
    revokedAt: c?.revokedAt?.toISOString() ?? null,
    textVersion: c?.textVersion ?? null,
    currentTextVersion: MARKETING_CONSENT_TEXT_VERSION,
    needsRenewal: granted && c!.textVersion !== MARKETING_CONSENT_TEXT_VERSION,
  };
}

/**
 * RIZA VER. Idempotent: aynı metne ikinci kez onay, ilk `grantedAt`i KORUR
 * — rızanın anı bir kanıttır, her dokunuşta tazelenmemelidir.
 *
 * Daha önce RET edilmişse yeni onay reti temizler ve `grantedAt`i yeniler:
 * bu gerçekten YENİ bir rızadır.
 */
export async function grantMarketingConsent(
  userId: string,
  source: unknown = 'IN_APP_CARD',
): Promise<ConsentState> {
  if (!isSource(source)) {
    throw new HttpError(400, 'Unknown consent source', undefined, 'CONSENT_SOURCE_INVALID');
  }

  const mevcut = await prisma.marketingConsent.findUnique({ where: { userId } });

  if (mevcut && mevcut.revokedAt === null && mevcut.textVersion === MARKETING_CONSENT_TEXT_VERSION) {
    // Zaten aynı metne rıza var — hiçbir şey değiştirme (grantedAt korunur).
    return getMarketingConsent(userId);
  }

  await prisma.marketingConsent.upsert({
    where: { userId },
    create: {
      userId,
      textVersion: MARKETING_CONSENT_TEXT_VERSION,
      source,
    },
    update: {
      textVersion: MARKETING_CONSENT_TEXT_VERSION,
      source,
      grantedAt: new Date(),
      revokedAt: null,
      // 🔴 İYS DAMGASI SIFIRLANIR: bu YENİ bir rızadır ve İYS'ye yeniden
      // yüklenmelidir. Sıfırlanmasaydı, eski yüklemenin damgası yeni rızayı
      // "zaten bildirildi" gibi gösterir ve bildirim hiç yapılmazdı.
      iysUploadedAt: null,
    },
  });

  logger.info('marketing.consent.granted', {
    userId,
    source,
    textVersion: MARKETING_CONSENT_TEXT_VERSION,
  });
  return getMarketingConsent(userId);
}

/**
 * RIZAYI GERİ AL. Kayıt SİLİNMEZ — `revokedAt` doldurulur.
 *
 * Rızası hiç olmayan biri için de 200 döner (idempotent): "iptal et"
 * çağrısının başarısız olması, kullanıcıyı gönderilmeye devam ediyor
 * sanısına düşürür. Ret her koşulda ret'tir.
 */
export async function revokeMarketingConsent(userId: string): Promise<ConsentState> {
  const mevcut = await prisma.marketingConsent.findUnique({ where: { userId } });
  if (!mevcut) {
    return getMarketingConsent(userId);
  }
  if (mevcut.revokedAt === null) {
    await prisma.marketingConsent.update({
      where: { userId },
      data: { revokedAt: new Date() },
    });
    logger.info('marketing.consent.revoked', { userId });
  }
  return getMarketingConsent(userId);
}
