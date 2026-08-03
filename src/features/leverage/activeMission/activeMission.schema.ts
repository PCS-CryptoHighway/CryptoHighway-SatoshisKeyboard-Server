import {
  DeploymentSource,
  ActiveMissionCloseReason,
  MissionMode,
  DeploymentSide,
} from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import z from 'zod';
import { normalizeInboundSide } from '../sanitize-side';
import { HttpError } from '../../../core/types/error';

export const createPositionCommandSchema = z
  .object({
    orderId: z.string().min(1, 'Order ID is required'),
    symbol: z
      .string()
      .min(1, 'Symbol is required')
      .transform(s => s.toUpperCase().trim()),
    side: z.nativeEnum(DeploymentSide),
    // 2026-05-11 — Cap 1000 → 11011 (Primal Ancient keyboard leverage).
    // Tier sistemiyle lock-step: max keyboard level 11010 → leverage 11011x.
    powerMultiplier: z.number().int().min(1).max(11011),
    // 2026-05-11 — Keyboard snapshot. Cap'lenmemiş gerçek level; display
    // tier/level'i buradan derive eder. Legacy pozisyonlarda null kalır.
    keyboardLevel: z.number().int().min(0).nullable().optional(),
    mode: z.literal(MissionMode.MARKET),
    baseEnergy: z
      .string()
      .refine(v => !Number.isNaN(Number(v)) && Number(v) > 0, {
        message: 'baseEnergy must be a positive number',
      })
      .transform(v => new Decimal(v)),
    fee: z.number().int().min(0).max(1000),
    deploymentIndex: z
      .string()
      .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'deploymentIndex must be a positive number',
      })
      .transform(val => new Decimal(val)),
    userId: z.string().min(1, 'User ID is required'),
    source: z.nativeEnum(DeploymentSource).default(DeploymentSource.MARKETPLACE),
  })
  .strict()
  .transform(cmd => ({
    ...cmd,
    energyP1x: cmd.baseEnergy.mul(cmd.powerMultiplier),
  }));

export const closePositionCommandSchema = z.object({
  positionId: z.string().min(1, 'Position ID is required'),
  closePrice: z
    .string()
    .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'closePrice must be a positive number',
    })
    .optional()
    .transform(val => (val ? new Decimal(val) : undefined)),
  closeReason: z.nativeEnum(ActiveMissionCloseReason),
  userId: z.string().min(1, 'User ID is required'),
});

/* ══════════════════════════════════════════════════════════════════════════ *
 * PUT /active-intel/:id — TP/SL GÖVDESİ
 *
 * SEMANTİK: **TAM DEĞİŞTİRME.** Alan YOKSA null yazılır (temizlenir).
 *
 * Gerekçe iOS'un GERÇEK gönderim davranışıdır (kod okundu, varsayım değil):
 * `AddOrderRequest` sentezlenmiş `Encodable`'dır ⇒ Optional alanlar
 * `encodeIfPresent` ile kodlanır ⇒ `nil` alan JSON'a HİÇ girmez; sheet ise
 * `onAppear`'da MEVCUT değerlerle doldurulur. Yani eksik alan = "kullanıcı bu
 * kutuyu boşalttı", "dokunma" DEĞİL. PATCH-benzeri "yok = dokunma" seçilseydi
 * oyuncu TP/SL'ini ASLA silemezdi — sessizce yeni bir yalan üretilirdi.
 * Gövdenin `{}` olması bu yüzden meşrudur: "ikisini de kaldır".
 *
 * `.strict()` DEĞİL: gövdeye ileride eklenecek bir alan ESKİ backend'de 400
 * üretmemeli (aynı "yeni iOS + eski backend" penceresi). Bilinmeyen anahtar
 * sessizce yok sayılır — ve servis tarafında `...data` yayılımı kaldırıldığı
 * için hiçbir kolona sızamaz.
 * ══════════════════════════════════════════════════════════════════════════ */

/**
 * Tetik seviyesi metni.
 *   • `/^\d+(\.\d{1,6})?$/` — bilimsel gösterim (`1e5`), işaret, boşluk,
 *     binlik ayırıcı REDDEDİLİR. `new Decimal('1,000')`'a ham kullanıcı metni
 *     asla verilmez.
 *   • Ondalık > 6 basamak REDDEDİLİR, aşağı yuvarlanmaz: DECIMAL(36,6) yazımı
 *     HALF-UP yuvarlar ve "girdiğim seviye bu değil" yalanını üretirdi.
 *   • Tam sayı kısmı > 30 basamak REDDEDİLİR (36−6): aksi hâlde Postgres
 *     numeric overflow ⇒ 500, yani doğrulama hatası 500 kılığına girerdi.
 */
const TRIGGER_LEVEL_PATTERN = /^\d+(\.\d{1,6})?$/;

const triggerLevel = z
  .string()
  .trim()
  .refine(v => TRIGGER_LEVEL_PATTERN.test(v), {
    message:
      'must be a positive decimal price string with at most 6 decimal places (no sign, no thousands separator, no scientific notation)',
  })
  .refine(v => Number(v) > 0, { message: 'must be greater than 0' })
  .refine(v => v.split('.')[0].replace(/^0+/, '').length <= 30, {
    message: 'is too large',
  })
  .transform(v => new Decimal(v));

export const updateTpSlBodySchema = z.object({
  takeProfitPrice: triggerLevel.nullish().transform(v => v ?? null),
  stopLossPrice: triggerLevel.nullish().transform(v => v ?? null),
});

export type UpdateTpSlBody = z.infer<typeof updateTpSlBodySchema>;

/**
 * SÖZLEŞME İŞARETİ — `X-TpSl-Semantics: 2`.
 *
 * NEDEN VAR (bu spec'in kendi deploy penceresinde ürettiği PARA HATASI):
 *   Bugün sahadaki iOS binary'si sheet'i `formattedPriceOrEmpty` ile doldurur:
 *   değer 2 ondalığa yuvarlanır ve BİNLİK AYIRICI eklenir ("100,000.00").
 *   Save ise `payloadString(from:locale:.current)` ile parse eder. `tr_TR`
 *   cihazda ',' ONDALIK ayırıcıdır ⇒ parse `nil` döner ⇒ alan gövdeye HİÇ
 *   girmez ⇒ TAM DEĞİŞTİRME semantiğiyle sunucu NULL yazar: oyuncu stop'unu
 *   görür, Save'e basar, 200 OK alır ve stop'u SESSİZCE SİLİNİR. `en_US`'te
 *   ise `100000.123456` seviyesi `100000.12`'ye düşer.
 *   Bu, tam olarak kapatmaya çalıştığımız yalanın yeniden doğuşudur ve
 *   gövde-şeması onu GÖREMEZ (alan hiç gelmez).
 *
 *   Uygulama güncellemesi zorlanamaz. Bu yüzden repo'nun zaten sahip olduğu
 *   desen kullanılır (`SIDE_SEMANTICS_HEADER`): işaret İSTEK BAŞLIĞINDA
 *   taşınır. Başlık yoksa yazma REDDEDİLİR ("uygulamayı güncelle"), sessizce
 *   yanlış değer YAZILMAZ. Bilinmeyen başlık her iki backend sürümünde de
 *   sessizce yok sayıldığı için yeni iOS + eski backend penceresi kırılmaz.
 */
export const TP_SL_SEMANTICS_HEADER = 'x-tpsl-semantics';

export const tpSlSemanticsFromHeader = (value: unknown): 'V2' | undefined => {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== 'string') return undefined;
  const norm = raw.trim().toUpperCase();
  return norm === '2' || norm === 'V2' ? 'V2' : undefined;
};

/**
 * Gövdeyi parse eder ve HATA KODUNU KENDİSİ TAŞIR.
 *
 * `validator()` middleware'i ve `validate()` yardımcısı `new HttpError(400,
 * issues, { errors })` üretir — `code` argümanı YOK ⇒ `errorMiddleware`
 * `getCodeFromHttpStatus(400)` = `UNKNOWN_ERROR`'a düşer. Yani sözleşmede
 * yazan `TP_SL_INVALID_LEVEL` o yoldan ASLA çıkamaz. Bu yüzden gövde burada,
 * kodu taşıyan kendi hatasıyla parse edilir (ve route'a genel `validator`
 * TAKILMAZ: takılsaydı handler'a hiç gelmeden yanlış kodla 400 dönerdi).
 */
export const parseUpdateTpSlBody = (body: unknown): UpdateTpSlBody => {
  const result = updateTpSlBodySchema.safeParse(body ?? {});
  if (result.success) return result.data;
  const issues = result.error.errors.map(i => `${i.path.join('.')} ${i.message}`).join('; ');
  throw new HttpError(
    400,
    `Invalid trigger level — ${issues}`,
    { errors: result.error.errors },
    'TP_SL_INVALID_LEVEL',
  );
};

export const closeAllActiveMissionsSchema = z.object({
  // GİRİŞ SINIRI — close-all da her iki dağarcığı kabul eder:
  // 'LONG'/'SHORT' → doğru semantiğe normalize, ham enum passthrough.
  // Önceden çıplak `nativeEnum` idi → 'LONG'/'SHORT' gönderen istemci 400
  // alıyordu; App Review'un çalıştıracağı "yeni iOS + eski backend"
  // penceresini kıran şey buydu. Bugün sahadaki istemci ham enum gönderdiği
  // için passthrough dalı davranışı DEĞİŞTİRMEZ.
  side: z.preprocess(normalizeInboundSide, z.nativeEnum(DeploymentSide).optional()),
});
