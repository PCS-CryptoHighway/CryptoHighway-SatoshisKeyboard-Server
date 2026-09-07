import prisma from '../../core/config/db';
import { Prisma } from '@prisma/client';
import { prismaProblems } from '../../utils/problems';
import { HttpError } from '../../core/types/error';
import { validate } from '../../utils/validate';
import { createUiLogRequestSchema } from './ui-log.schema';
// Redaksiyon kuralı TEK yerde (`core/config/logger`). Burada ÜÇÜNCÜ bir
// kopya YAZILMADI — depoda zaten iki uygulama var (logger + error middleware)
// ve üçüncüsü kesin ayrışırdı.
import { redactSensitive } from '../../core/config/logger';
import { kaynakEtiketi } from './kaynak-etiketi';

/**
 * K1'' (2026-09-05, HAT ⑮): huni satırı (meta.event var) Apple'ın bilinen IP
 * bloğundan geliyorsa `meta.src = 'apple'` — beta inceleme otomasyonu (77/81 'dış
 * kurulum'). IP saklanmaz; yalnız kaynak SINIFI. Diğer satırlar dokunulmadan geçer.
 */
export const kaynakEtiketle = <T>(meta: T, ip?: string): T => {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return meta;
  const m = meta as unknown as Record<string, unknown>;
  if (typeof m.event !== 'string') return meta;
  const src = kaynakEtiketi(ip);
  return src ? ({ ...m, src } as unknown as T) : meta;
};
import logger from '../../core/config/logger';
import { ListItemRequest } from '../../core/types/schema';
import { buildOrderBy } from '../../utils/deployment-by';
import { buildWhere } from '../../utils/filter-parser';
import { listWithCursorKeyset } from '../../utils/cursor-helper';

/**
 * 🔴 20.14 (2026-09-07) — SINIRDA REDAKSİYON + URL SORGU DİZESİ.
 *
 * ═══ ÖLÇÜLEN KUSUR ═══════════════════════════════════════════════════════
 * `meta` DB'ye HAM yazılıyordu. Şemanın kendi yorumu da bunu söylüyor:
 * *"`meta: z.record(z.any())` — anahtar deseni yok, değer denetimi yok."*
 * Winston'ın `redactSensitive`i yalnız LOG SATIRINA uygulanıyor; `UiErrorLog`
 * satırı ondan geçmiyordu. Yani istemci ne gönderirse kalıcı olarak saklanıyor.
 *
 * PROD ÖLÇÜMÜ (2026-09-07, salt-okur, yalnız ANAHTAR ADLARI): son 6.000 satırda
 * 73 ayrı anahtar yolu ve **PII YOK**; loglanan URL'lerin **0'ında** sorgu
 * dizesi var. Yani bugün bir sızıntı OLMAMIŞ — kapatılan, kanalın kendisi.
 *
 * İKİ KURAL:
 *  1. ANAHTAR bazlı redaksiyon — kanonik kümeden (`logger.isSensitiveKey`).
 *  2. URL SORGU DİZESİ atılır. `[ApiClient] Request failed` gövdesi TAM URL
 *     logluyor; bu depoda `?token=…` taşıyan uçlar VAR (Pub/Sub webhook'ları).
 *     Yol ve durum kodu KALIR — teşhis körleşmez, yalnız sorgu düşer.
 *     Sırrı temizlerken teşhisi öldürmek takas değil, ikinci bir kusurdur
 *     (logger.ts'in kendi dersi).
 */
const URL_DESENI = /\bhttps?:\/\/[^\s"']+/gi;

const sorguyuAt = (deger: unknown, derinlik = 0): unknown => {
  if (derinlik > 6) return deger;
  if (typeof deger === 'string') {
    return deger.replace(URL_DESENI, u => {
      const i = u.indexOf('?');
      return i < 0 ? u : `${u.slice(0, i)}?[REDACTED]`;
    });
  }
  if (Array.isArray(deger)) return deger.map(v => sorguyuAt(v, derinlik + 1));
  if (deger && typeof deger === 'object' && Object.getPrototypeOf(deger) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(deger as Record<string, unknown>)) {
      out[k] = sorguyuAt(v, derinlik + 1);
    }
    return out;
  }
  return deger;
};

/** Sınır temizliği: önce anahtar redaksiyonu, sonra URL sorgusu. */
export const metaTemizle = <T>(meta: T): T =>
  sorguyuAt(redactSensitive(meta)) as T;

export const createUiLog = async (data: unknown, requestUserId?: string, ip?: string) => {
  try {
    const { message, stack, url, userAgent, appVersion, locale, meta, userId } = validate(
      createUiLogRequestSchema,
      { body: data },
    ).body;

    const finalUserId = requestUserId || userId || null;

    const log = await prisma.uiErrorLog.create({
      data: {
        message,
        stack,
        url,
        userAgent,
        appVersion,
        locale,
        // 20.14 — ÖNCE temizle, SONRA etiketle (`src` güvenli bir alandır).
        meta: kaynakEtiketle(metaTemizle(meta), ip),
        userId: finalUserId ?? undefined,
      },
    });

    logger.info('uiErrorLog.created', { id: log.id, userId: finalUserId ?? 'anonymous' });
    return log;
  } catch (error) {
    // ═══ 20.34 — AYNI OLAY İKİ KEZ YAZILMAZ ═══════════════════════════════
    // İstemci kuyruğu at-least-once: `error != nil`/5xx gördüğünde satırı
    // kuyrukta bırakır, ama sunucu onu ZATEN yazmış olabilir (ölçüldü: 84
    // birebir özdeş satır; 48'i 0 sn arayla). `eid` üzerindeki KISMİ UNIQUE
    // index ikinciyi reddeder; burada onu SESSİZ DÜŞÜRMEYİP mevcut satırı
    // döndürüyoruz ki istemci 200 alsın ve kuyruktan DÜŞÜRSÜN — yoksa aynı
    // satır sonsuza dek yeniden denenirdi.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002' &&
      String((error.meta as { target?: unknown } | undefined)?.target ?? '').includes('eid')
    ) {
      logger.info('uiErrorLog.tekrar', { sebep: 'eid zaten var' });
      return { id: 'tekrar', duplicate: true } as unknown as Awaited<ReturnType<typeof prisma.uiErrorLog.create>>;
    }
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UiErrorLog');
  }
};

export const listUiLogs = async (req: ListItemRequest) => {
  try {
    logger.info('uiErrorLog.list.start', { req });
    const { cursor, limit, query, sort } = req.query;
    const where = buildWhere({ query });
    const orderByRaw = buildOrderBy(sort, []);
    const result = await listWithCursorKeyset({
      prismaFindMany: prisma.uiErrorLog.findMany,
      sortCfg: [],
      cursorDefaults: [],
      where,
      orderByRaw,
      cursor,
      limit,
    });
    logger.info('uiErrorLog.list.success', { result });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UiErrorLog');
  }
};
