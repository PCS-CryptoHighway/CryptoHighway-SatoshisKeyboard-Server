/**
 * Efsane modülünün DIŞ KAYNAKLARI — KEYS · klavye (PAL) · şampiyon kulvarı
 * (M3 · S3-B, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Efsane, konsey, oy ve hall üç şeye dayanır; üçünün de sahibi başka dilimdir:
 *
 *  · KEYS bakiyesi ve KEYS mutasyonu (`deltaKeyUnits`, `SkWallet.keyUnits`)
 *    → **M3 · S3-A** (`M3-MIMARI-NOTU.md` §10 #1, M2 §8.3a KARAR).
 *  · PAL klavyeleri, yakma, forge KEYS'i (`SkKeyboard.tier == 'pal'`)
 *    → **M2** klavye tablosu (§10 #4).
 *  · Sezon kulvarı skorları (tradeAvg · account) → **M3 · S3-A** kesim
 *    kulvarları (`SkLaneEntry`).
 *
 * Bu dal üçünü de TAŞIMAZDI (dalga 3 birleşiminde ikisi bağlandı, dosya sonu). Kaynak kurulu değilse değeri `null`dır ve servis
 * onu "yok" diye okur — uydurmaz: devir `NO_KEYS` ile kapalı doğar, konsey 21
 * boş koltuk + koşul gösterir, oy ağırlığı olmayan oyuncu oy veremez
 * (`NO_WEIGHT` — ⓘ `vote.weight`: KEYS'siz yeni oyuncunun oyu yoktur),
 * sezon şampiyonsuz kapanır ve nedeni yazılır. Kaynağın dilimi `sk`ye
 * birleştiğinde `URETIM_KAYNAKLARI`nda TEK satır değişir.
 *
 * Testler aynı arayüzü fikstür kaynaklarla verir (`tests/sk/sk-efsane.test.ts`);
 * üretim yolu enjeksiyonsuz `URETIM_KAYNAKLARI`nı kullanır.
 */
import { Prisma, SkForgeKind, SkKeyboardStatus, SkTier } from '@prisma/client';
import { HttpError } from '../../core/types/error';
import { applyMutationTx } from '../memoryCore/economy.service';

type Tx = Prisma.TransactionClient;

export interface KeysHareketi {
  userId: string;
  keyUnits: bigint;
  kind: 'SK_LEGEND_CLAIM' | 'SK_VOTE_LOCK' | 'SK_VOTE_RETURN';
  idempotencyKey: string;
  refId: string;
  description: string;
}

/** KEYS (keyUnits, 1 KEYS = 1e8). Sahibi M3 · S3-A. */
export interface KeysKaynagi {
  bakiye(tx: Tx, userId: string): Promise<bigint>;
  /** Yetmezse `HttpError(409, …, 'NO_KEYS')` fırlatır; idempotent anahtar. */
  dus(tx: Tx, h: KeysHareketi): Promise<void>;
  ekle(tx: Tx, h: KeysHareketi): Promise<void>;
}

/** PAL ve klavye forge KEYS'i. Sahibi M2 (`SkKeyboard`). */
export interface KlavyeKaynagi {
  /** Kendi (deneme olmayan, efsaneye dönüşmemiş) PAL'i olan kullanıcılar. */
  palSahipleri(tx: Tx): Promise<string[]>;
  /** Oyuncunun devre uygun bir PAL'i (verilen kimlik ya da ilki); yoksa null. */
  pal(tx: Tx, userId: string, keyboardId?: string): Promise<{ keyboardId: string; serial: number } | null>;
  /** PAL Satoshi's Keyboard'a dönüşür (bir daha PAL olarak dönmez). */
  yak(tx: Tx, userId: string, keyboardId: string): Promise<{ serial: number }>;
  /** Önceki bekçi Satoshi's Keyboard'u tamamen kaybeder. */
  efsaneyiDusur(tx: Tx, oncekiUserId: string): Promise<void>;
  /**
   * Oy ağırlığının klavye payı: oyuncunun klavyelerine forge'da harcanan
   * KEYS (başarısız strike'lar ve yakılıp Satoshi's Keyboard'a dönen PAL'in
   * forge KEYS'i dâhil; Master sayılmaz — ⓘ `vote.weight`). Malzeme olarak
   * harcanan kopya (`CONSUMED`) sayılmaz ve KEYS'i hayatta kalana taşınmaz
   * (DERSLER KARAR 47).
   */
  forgeKeyUnits(tx: Tx, userId: string): Promise<bigint>;
}

/** Sezonun bireysel kulvar sıralaması. Sahibi M3 · S3-A (kesim kulvarları). */
export interface SampiyonKaynagi {
  /**
   * Kulvarlar `[from, to)` penceresinin TAMAMINDA koştu mu? Hayırsa sezon
   * şampiyonsuz kapanır ve not bunu söyler (DERSLER KARAR 28 d): ilk şampiyon,
   * kulvarın baştan sona koştuğu ilk sezondan çıkar.
   */
  tamKostu(tx: Tx, from: Date, to: Date): Promise<boolean>;
  sezon(tx: Tx, from: Date, to: Date): Promise<Array<{ lane: 'tradeAvg' | 'account'; rank: number; userId: string; score: number }>>;
}

export interface EfsaneKaynaklari {
  keys: KeysKaynagi | null;
  klavye: KlavyeKaynagi | null;
  sampiyon: SampiyonKaynagi | null;
}

// ── Dalga 3 birleşimi (2026-09-29): S3-A (KEYS façade) ve M2 (`SkKeyboard`)
// `sk`ye girdi → iki kaynak bağlandı. Anlam ⓘ `legend.*` metninden:
// "The Primal Ancient Legendary is burned into Satoshi's Keyboard" (satır
// `legend = true` olur, bir daha PAL sayılmaz) · "the previous keeper loses it
// completely" (satır SİLİNMEZ — eksiltme yok — `EMBER` olur; oy ağırlığına
// da artık girmez: ⓘ `legend.weight` ağırlığı bugünkü bekçiye verir).
// DERSLER KARAR 28: `legend && EMBER` = LOST (kaybedildi) — türetme değil,
// karar. Deneme DEĞİLDİR (`!legend && EMBER` biten denemedir); kuşanılamaz,
// forge edilemez (`LEGEND_LOST`), PAL ve oy ağırlığı sayılmaz. Devirde yeni
// bekçi Satoshi's Keyboard'u kuşanır (prototip `store.ts` `claimThrone`
// `equippedId`); kaybeden kendi klavyesini kuşanır (`loseThrone`; aynı adım
// `deneme.service.ts` `trialIsle`). Kayıpta o klavyedeki açık pozisyon
// (prototip `loseThrone`) kayıp anının tikiyle `legend-lost` kapanır ve
// teminat sonucuyla oyuncuya döner — `sk-terminal/terminal.efsane.ts`
// (devirden hemen sonra + gözcü nabzı; efsane #8, 2026-10-02).

/** KEYS: `SkWallet.keyUnits` okunur, hareket façade'dan (`deltaKeyUnits`). */
const KEYS_URETIM: KeysKaynagi = {
  async bakiye(tx, userId) {
    const c = await tx.skWallet.findUnique({ where: { userId }, select: { keyUnits: true } });
    return c?.keyUnits ?? 0n;
  },
  // Yetmezse façade 409 `NO_KEYS` fırlatır ve hiçbir şey oynamaz; aynı anahtar ikinci kez düşmez.
  async dus(tx, h) {
    await applyMutationTx(tx, {
      userId: h.userId,
      kind: h.kind,
      source: 'GAMEPLAY',
      deltaKeyUnits: -h.keyUnits,
      idempotencyKey: h.idempotencyKey,
      refId: h.refId,
      pool: 'MAIN',
      description: h.description,
    });
  },
  async ekle(tx, h) {
    await applyMutationTx(tx, {
      userId: h.userId,
      kind: h.kind,
      source: 'GAMEPLAY',
      deltaKeyUnits: h.keyUnits,
      idempotencyKey: h.idempotencyKey,
      refId: h.refId,
      pool: 'MAIN',
      description: h.description,
    });
  },
};

/** Devre uygun PAL: kalıcı (deneme değil), yanmamış, efsaneye dönüşmemiş klavye. */
const UYGUN_PAL = {
  kind: SkForgeKind.KEYBOARD,
  tier: SkTier.PAL,
  status: SkKeyboardStatus.ACTIVE,
  legend: false,
  trialEndsAt: null,
} satisfies Prisma.SkKeyboardWhereInput;

const KLAVYE_URETIM: KlavyeKaynagi = {
  async palSahipleri(tx) {
    const r = await tx.skKeyboard.findMany({ where: UYGUN_PAL, distinct: ['userId'], select: { userId: true }, orderBy: { userId: 'asc' } });
    return r.map((x) => x.userId);
  },
  async pal(tx, userId, keyboardId) {
    const k = await tx.skKeyboard.findFirst({
      where: { ...UYGUN_PAL, userId, ...(keyboardId ? { id: keyboardId } : {}) },
      orderBy: { serial: 'asc' },
      select: { id: true, serial: true },
    });
    return k ? { keyboardId: k.id, serial: k.serial } : null;
  },
  async yak(tx, userId, keyboardId) {
    const r = await tx.skKeyboard.updateMany({ where: { ...UYGUN_PAL, id: keyboardId, userId }, data: { legend: true } });
    if (r.count !== 1) throw new HttpError(409, 'That Primal Ancient Legendary is not available', { keyboardId }, 'PAL_REQUIRED');
    // Yeni bekçi Satoshi's Keyboard'u kuşanır (tek kuşanılmış klavye: önce öteki çıkar).
    await tx.skKeyboard.updateMany({ where: { userId, equipped: true, NOT: { id: keyboardId } }, data: { equipped: false } });
    const k = await tx.skKeyboard.update({ where: { id: keyboardId }, data: { equipped: true }, select: { serial: true } });
    return { serial: k.serial };
  },
  async efsaneyiDusur(tx, oncekiUserId) {
    const dusen = await tx.skKeyboard.findMany({
      where: { userId: oncekiUserId, legend: true, status: SkKeyboardStatus.ACTIVE },
      select: { id: true, equipped: true },
    });
    if (dusen.length === 0) return;
    await tx.skKeyboard.updateMany({
      where: { id: { in: dusen.map((k) => k.id) } },
      data: { status: SkKeyboardStatus.EMBER, equipped: false },
    });
    // Kuşanılmış olan düştüyse oyuncunun kendi klavyesi (seri no'su en küçük
    // kalıcı ACTIVE klavye) kuşanılır — `trialIsle` ile aynı adım.
    if (dusen.some((k) => k.equipped)) {
      const kendi = await tx.skKeyboard.findFirst({
        where: { userId: oncekiUserId, kind: SkForgeKind.KEYBOARD, trialEndsAt: null, status: SkKeyboardStatus.ACTIVE },
        orderBy: { serial: 'asc' },
        select: { id: true },
      });
      if (kendi) await tx.skKeyboard.update({ where: { id: kendi.id }, data: { equipped: true } });
    }
  },
  async forgeKeyUnits(tx, userId) {
    // Master sayılmaz; kaybedilmiş Satoshi's Keyboard (legend + EMBER) sayılmaz;
    // malzeme olarak harcanan kopya (CONSUMED) sayılmaz (KARAR 47).
    const r = await tx.skKeyboard.aggregate({
      where: {
        userId,
        kind: SkForgeKind.KEYBOARD,
        status: { not: SkKeyboardStatus.CONSUMED },
        NOT: { legend: true, status: SkKeyboardStatus.EMBER },
      },
      _sum: { keysSpent: true },
    });
    return BigInt((r._sum.keysSpent ?? new Prisma.Decimal(0)).toFixed(0));
  },
};

/**
 * ÜRETİM. `sampiyon` hâlâ kurulu DEĞİL: sezon kulvarları (tradeAvg · account)
 * sk-craft-kulvar (2026-10-02) ile kesime TAKILDI ama girişleri Ranked kapısına
 * bağlı (`terminal.kapi` › `rankedAcikMi`, bugün false — K2) → `SkLaneEntry`
 * satırı doğmuyor; sezon şampiyonsuz kapanır ve nedeni yazılır. Ranked açılıp
 * kulvar bir sezonun TAMAMINDA koşunca (KARAR 28 d) bu satır dolar.
 */
export const URETIM_KAYNAKLARI: EfsaneKaynaklari = {
  keys: KEYS_URETIM, // M3-A: façade `deltaKeyUnits` + `SkWallet.keyUnits`
  klavye: KLAVYE_URETIM, // M2: `SkKeyboard` (tier PAL, legend, keysSpent)
  sampiyon: null, // M3-A: `SkLaneEntry` tradeAvg/account kulvarları kurulunca
};
