import { z } from 'zod';
import { PaymentProvider, PurchaseType } from '@prisma/client';

const baseRequestSchema = z.object({
  provider: z.nativeEnum(PaymentProvider),
  receipt: z.string(),
});

const itemRequestSchema = baseRequestSchema.extend({
  type: z.literal(PurchaseType.ITEM),
  caravanItemId: z.string().min(1, 'Invalid Caravan Item ID'),
  topupId: z.undefined().optional(), // ITEM ise topupId olmamalı
});

const topupRequestSchema = baseRequestSchema.extend({
  type: z.literal(PurchaseType.TOPUP),
  topupId: z.string().min(1, 'Invalid Topup ID'),
  caravanItemId: z.undefined().optional(), // TOPUP ise caravanItemId olmamalı
});

/**
 * PACK isteği — çok-içerikli paket (Starter Pack, Genesis Founder…).
 *
 * KAPI KAPALIYDI (canlı hata, 2026-08-07): Aşağıdaki union'da yalnız ITEM ve
 * TOPUP vardı. Oysa PACK, komut şemasında (`packPurchaseCommandSchema`),
 * serviste (`purchase.service.ts` PACK dalı, PackDefinition köprüsü dahil) ve
 * istemcide (`PurchaseService.purchasePack`, `type: "PACK"`) BAŞTAN SONA
 * yazılmıştı. Eksik olan tek şey HTTP kapısıydı: her paket isteği servise
 * varmadan doğrulayıcıda ölüyor ve kullanıcı
 * "body.type: Invalid discriminator value. Expected 'ITEM' | 'TOPUP'"
 * görüyordu. Yani özellik tamamdı, kapısı açılmamıştı.
 *
 * Kardeşleriyle aynı desen: diğer iki kimlik alanı BULUNMAMALI — yanlış
 * alanla gelen istek sessizce başka bir yola sapmasın.
 */
const packRequestSchema = baseRequestSchema.extend({
  type: z.literal(PurchaseType.PACK),
  packProductId: z.string().min(1, 'Invalid Pack Product ID'),
  caravanItemId: z.undefined().optional(),
  topupId: z.undefined().optional(),
});

/**
 * 🔴 TİP KAPISI — dördüncü `PurchaseType` eklendiğinde DERLEYİCİ konuşur
 * (2026-08-29).
 *
 * ═══ KAPATTIĞI KUSUR — ve o kusur BU DOSYADA YAŞANDI ════════════════════
 * `PurchaseType` bir Prisma enum'ı; satın alma yolları ise onu ELLE yazılmış
 * dizilerde tekrarlıyordu. İki kayıt, tek gerçek — ve ayrıştıkları gün
 * derleyici susuyordu. Ayrıştılar: PACK komut şemasında, serviste ve
 * istemcide baştan sona yazılmışken HTTP union'ına eklenmemişti; her paket
 * isteği doğrulayıcıda ölüyor, oyuncu
 * "Invalid discriminator value. Expected 'ITEM' | 'TOPUP'" görüyordu.
 * Yukarıdaki `packRequestSchema` yorumu o olayın kendi kaydıdır.
 *
 * O kusur bir kez YORUMLA kapatıldı (kapı açıldı, gerekçesi yazıldı) — ama
 * yorum bir mekanizma değildir ([[feedback_hatirlamak_mekanizma_degil]]).
 * Dördüncü tip eklendiğinde aynı sessizlik aynen tekrarlanırdı.
 *
 * ═══ MEKANİZMA ══════════════════════════════════════════════════════════
 * `satisfies Record<PurchaseType, …>` haritayı enum'ın TAMAMINI kapsamaya
 * zorlar: eksik anahtar bir test kırmızısı değil, bir DERLEME HATASIDIR
 * (TS2739). Union artık haritadan türer — liste kaynağın ilerisine ya da
 * gerisine geçemez.
 *
 * ⚠ Kapı GİRİŞİ çiviler, TESLİMİ değil: yeni bir tipin gövdesi de yazılmalı.
 * O yarı `purchase.service.ts § TransactionPayload` kapısı ve teslim
 * zincirinin `never` tükenmişlik kontrolüyle ayrıca çivili
 * ([[feedback_muhur_kapsami_tiptir]]: kural GEÇTİĞİ yere çakılır).
 */
export const REQUEST_SHAPES = {
  [PurchaseType.ITEM]: itemRequestSchema,
  [PurchaseType.TOPUP]: topupRequestSchema,
  [PurchaseType.PACK]: packRequestSchema,
} satisfies Record<PurchaseType, z.ZodTypeAny>;

/**
 * Haritayı `discriminatedUnion`ın istediği tuple'a çevirir.
 *
 * ⚠ Buradaki daraltma bir CAST'tır ve cast denetlemez, SUSTURUR
 * ([[feedback_cast_iddiadir]]) — o yüzden iddia cast'tan ÖNCE runtime'da
 * denetleniyor. Girdi dış dünya değil kendi sabit haritamız; denetlenen şey
 * tipin kendisi değil, tuple'ın boş/tek olmadığıdır.
 */
function birlesimSecenekleri<T extends Record<string, z.ZodTypeAny>>(
  harita: T,
): [T[keyof T], T[keyof T], ...T[keyof T][]] {
  const secenekler = Object.values(harita) as T[keyof T][];
  if (secenekler.length < 2) {
    throw new Error(
      `discriminatedUnion en az iki secenek ister; ${secenekler.length} bulundu`,
    );
  }
  return secenekler as [T[keyof T], T[keyof T], ...T[keyof T][]];
}

export const createPurchaseRequestSchema = z.object({
  body: z.discriminatedUnion('type', birlesimSecenekleri(REQUEST_SHAPES)),
});

// --- COMMAND ŞEMASI (Servis Katmanı için) ---
const baseCommandSchema = z.object({
  userId: z.string(),
  provider: z.nativeEnum(PaymentProvider),
  receipt: z.string(),
});

export const itemPurchaseCommandSchema = baseCommandSchema.extend({
  type: z.literal(PurchaseType.ITEM),
  caravanItemId: z.string(),
});

export const topupPurchaseCommandSchema = baseCommandSchema.extend({
  type: z.literal(PurchaseType.TOPUP),
  topupId: z.string(),
});

/// FAZ-1 — çok-içerikli paket satın alma (Genesis Founder vb.).
/// packProductId = Apple/Google product id (istemci StoreKit'ten bilir).
export const packPurchaseCommandSchema = baseCommandSchema.extend({
  type: z.literal(PurchaseType.PACK),
  packProductId: z.string(),
});

/**
 * İKİZ KAPI — komut union'ı da aynı enum'dan türer.
 *
 * İki union AYRI dizilerdi: HTTP kapısı bir tipi tanıyıp servis komutu
 * tanımayabilirdi (ya da tersi) ve arada hiçbir şey konuşmazdı. Aynı
 * gerçeğin iki kaydı bir gün ayrışır ([[feedback_ikiz_ekran]]) — burada
 * ikisi de tek kaynağa bağlandı.
 */
export const COMMAND_SHAPES = {
  [PurchaseType.ITEM]: itemPurchaseCommandSchema,
  [PurchaseType.TOPUP]: topupPurchaseCommandSchema,
  [PurchaseType.PACK]: packPurchaseCommandSchema,
} satisfies Record<PurchaseType, z.ZodTypeAny>;

export const createPurhaseCommandSchema = z.discriminatedUnion(
  'type',
  birlesimSecenekleri(COMMAND_SHAPES),
);

export type PurchaseCommand = z.infer<typeof createPurhaseCommandSchema>;
