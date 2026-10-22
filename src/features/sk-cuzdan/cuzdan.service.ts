/**
 * SK cüzdan sheet'i — Apple/Google bağlama ve "Not now" (M1-C · S1, 2026-09-24)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Plan §0.3: *"kapıdan itibaren CH anonim misafir; SK sheet'i strike sonunda
 * Apple/Google bağlamayı önerir, 'Not now' var."* Sheet'teki Passkey =
 * Sign in with Apple, Social = Google.
 *
 * ═══ BAĞLAMA İKİ ADIMDIR, İKİNCİSİ BURADA ════════════════════════════════
 * (1) İstemci Firebase'de anonim hesabı Apple/Google kimliğiyle birleştirir
 *     (`linkWithCredential`) ve TAZE token alır. (2) Bu uç o token'ı okur.
 *     Sunucu hiçbir Apple/Google kimlik bilgisi GÖRMEZ, yalnız Firebase'in
 *     imzaladığı token'daki sonucu.
 *
 * ═══ KANIT: İDDİA DEĞİL, TOKEN ═══════════════════════════════════════════
 * Gövdedeki `provider` bir İDDİADIR. Kabul edilmesi için token'ın
 * `firebase.identities` alanında o sağlayıcının anahtarı (`apple.com` /
 * `google.com`) bulunmalı ya da `sign_in_provider` onu söylemeli. Yoksa
 * 403 `PROVIDER_PROOF_REQUIRED` — "Apple'a bağladım" diyen bir istek
 * Apple'a bağlamış olmaz.
 *
 * ═══ MİSAFİR GEÇİŞİ TEK YOLDAN ═══════════════════════════════════════════
 * Oyuncu misafirse geçiş CH'nin KENDİ `linkGuestAccount`ıyla yapılır
 * (`/users/me/link`in arkasındaki fonksiyon): aynı B2 e-posta kanıtı, aynı
 * atomik `isGuest → false`, aynı kontenjan/kampanya kancası
 * (`handleGuestLinked`). İkinci bir geçiş yolu açılmadı; açılsaydı bir gün
 * biri sertleşir, öteki eski kuralla çalışmaya devam ederdi.
 *
 * ═══ h.34 BAŞLANGIÇ PAKETİ (KARAR, Reader 2026-09-24) ═══════════════════
 * Hesap bağlanınca **10.000 sanal $ = 1.000.000 P1X** (100 P1X = 1 $), bir
 * hesaba ÖMÜR BOYU bir kez, ekonomi geçidinden (`applyMutation`, anahtar
 * `sk-starter-pack:<uid>`, kind `SK_STARTER_PACK`, source `SYSTEM`, havuz
 * MAIN — **aktarım serbest**, havuz kilidi yok). "Not now" ve misafir hâli
 * paket VERMEZ (bağlama şartı durur: para basmayı kapatan kesik). Sayılar
 * `sk-cekirdek/para.rules.ts`. Prototipin paketindeki gold · H2O · klavye ·
 * Master KARAR'da yok → verilmez (uydurma yok). ⇒ M2'de KARAR geldi (G4,
 * aşağıda): kalan kalemler AYRI bir mutasyonla, aynı bağlanma olayında.
 * Paket bağlama yazımından AYRI bir transaction'dır (bağlama yazımı bilerek
 * transaction dışı, aşağıda): bağlama yazıldı ama paket düştüyse bir sonraki
 * bağlama/okuma çağrısı paketi tamamlar — anahtar idempotent, iki kez inmez.
 * ⚠ Ayrım: misafir geçişinde CH'nin KENDİ bağlama kancası
 *   (`handleGuestLinked` — kontenjan/kampanya) `/users/me/link`teki gibi
 *   AYNEN koşar; o 1.3'ün kuralıdır, SK'nin paketi değildir.
 *
 * ═══ G4 BAŞLANGIÇ KİTİ (M2 · `M2-MIMARI-NOTU.md` §1.4 G4) ═══════════════
 * Prototip paketinin kalan kalemleri — **gold 300 · H2O 40 · Standard
 * klavye +0 (kuşanılı) · Master Standard +0 · 3 Copy + 1 Boost scroll**
 * (sayılar `sk.config` `starterPack` / `forge.kit`, M0 KARARI) — aynı
 * bağlanma olayına İKİNCİ idempotent mutasyon: `sk-starter-kit:<uid>`, kind
 * `SK_STARTER_KIT`, source `SYSTEM`; hesap başına TEK anahtar ⇒ ikinci kit
 * doğmaz (h.34 "ikinci paket doğmasın" korunur). Scroll'lar CH'nin kodları
 * (Scroll KARAR: `SK_*_SCROLL` yok). H2O centi (`para.rules`). Klavye ve
 * Master `klavyeYarat` ile örnek başına satır; bir transaction.
 * **Geriye dönük bir kez:** M2'den önce bağlanmış hesap (`connectedAt` dolu,
 * `kitGrantedAt` boş) kiti ilk `/sk/wallet` okumasında alır — aynı anahtar.
 * "Not now" ve misafir kit ALMAZ (bağlama şartı durur).
 *
 * ═══ DTO (§4.5) ══════════════════════════════════════════════════════════
 * Üç ucun gövdesi aynı: + `balances {usdCents, gold, h2oCenti, keyUnits}`
 * (100 P1X = 1 $ ⇒ P1X = cent; KEYS `SkWallet.keyUnits`, 1 KEYS = 1e8) ·
 * `keyboard {equipped}` · `starterKit {grantedAt}` · `activity` (son 30
 * defter satırı, `etkinlikKosulu`: para taşıyan her tür + `SK_*`, iz türleri
 * hariç — DERSLER KARAR 115, Blok 361) · `connectPrompt {canAsk, asksLeft}`.
 *
 * ═══ ÜÇ YOL, TEK BAĞLAMA (S2-e' 2026-10-01 · KARAR 36 2026-10-02) ═══════
 * "Bağlı"nın tek tanımı `sk-ilerleme/hesap.ts`: Apple ya da Google'ı token
 * ile KANITLAMIŞ hesap (DERSLER KARAR 36 — h.34'ün "hesap bağlanınca"sı
 * böyle okunur). Kanıt hangi yoldan gelirse gelsin TEK fonksiyon
 * (`baglamayiYaz`) aynı anda yazar: `connectedAt` + `provider`, h.34 paketi,
 * G4 kiti, trial — AYNI iki idempotent anahtarla ⇒ hesap başına BİR paket,
 * BİR kit; oyuncu ikinci kez bağlama ekranı görmez:
 *   (1) uyanış sheet'i `POST /sk/wallet/link` (`cuzdanBagla`) — kanıt yoksa
 *       403 `PROVIDER_PROOF_REQUIRED`;
 *   (2) CH'nin `POST /users/me/link`i (`chBaglamaKancasi`);
 *   (3) yeni kalıcı hesap `POST /users` (`yeniHesapKancasi`).
 * (2) ve (3)'te token Apple/Google'ı kanıtlamıyorsa kanca HİÇBİR ŞEY yazmaz:
 * e-posta yolu (OTP kanıtlı misafir bağlama, e-posta/şifre kaydı) paket,
 * kit, trial ALMAZ ve "bağlı" sayılmaz — posta kutusu kanıtı bedava çoğalır,
 * 10.000 $'lık kesiği tutmaz. E-posta hesabı oyundan atılmaz: CH hesabıdır,
 * Classic'i ve uyanışı oynar; para basan kapılar Apple/Google bağlanınca
 * açılır (sheet `connectPrompt` ile iki kez önerir).
 * (2) ve (3) CH uçlarıdır: kanca `/sk/wallet` ile AYNI kapının (şemsiye +
 * `SK_WALLET_ENABLED`, kullanıcı-bazlı) arkasındadır; kapalıyken hiçbir şey
 * yazmaz — 1.3 sözleşmesi bayrak açılana dek birebir aynı. Kanca hatası
 * yükselir: istemcinin tekrar denemesi (`alreadyLinked` / idempotent 200)
 * kancayı yeniden koşar ve eksik kalanı tamamlar.
 * Yalnız ileriye dönük: KARAR 36'dan önce yazılmış kayıtlara dokunulmaz
 * (dal birleşmedi, canlı veri yok).
 *
 * ═══ YENİDEN SORMA (plan §0.3 Hesap, Reader KARAR 2026-09-24) ════════════
 * *"zorlama yok, trial biterken bir kez daha sorulur (sunucu erteleme
 * sayısını tutar, kararı istemci verir)"* ⇒ soru hakkı İKİ: strike sonu +
 * trial bitişi. Sunucu sayar ve hakkı söyler (`connectPrompt`); ne zaman
 * soracağına istemci karar verir. Bağlı hesapta hak 0.
 *
 * ⚠ SAHTE ADRES YOK: prototipin `demoAddress`/`makeHandle` üretimi taşınmadı
 *   (`sk_saf_kural_guard` K4). Oyuncunun görünen adı CH kullanıcı adıdır.
 */
import { Prisma, SkWalletProvider } from '@prisma/client';

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { applyMutation, applyMutationTx, type EconomyMutationKind } from '../memoryCore/economy.service';
import { createMemoryCore } from '../memoryCore/memoryCore.service';
import { BASLANGIC_PAKETI_DOLAR, dolardanP1x, h2odanCenti } from '../sk-cekirdek/para.rules';
import { DEMO } from '../sk-cekirdek/sk.config';
import { skAcikMi, skModulAcikMi } from '../sk/sk.service';
import { klavyeDTO, klavyeYarat, kusanilmisKlavye, type SkKeyboardDTO } from '../sk-klavye/klavye.service';
import { skCuzdanDurt } from './cuzdan.socket';
import { trialBaslat } from '../sk-ilerleme/deneme.service';
import { keysKazanilir } from '../sk-kesim/kesim.kaynak';
import { bagliSatir } from '../sk-ilerleme/hesap';
import { isRewardEligible } from '../user/account-link.guard';
import { linkGuestAccount } from '../user/guest.service';

export const PAKET_ANAHTARI = (uid: string) => `sk-starter-pack:${uid}`;
export const KIT_ANAHTARI = (uid: string) => `sk-starter-kit:${uid}`;

/**
 * `/sk/wallet`in modül bayrağı — `sk.kimlikli.route.ts` `SK_CUZDAN_BAYRAGI`
 * ile AYNI dize (eşitliği `sk-cuzdan-paket` testi sınar). Route dosyası
 * buradan ithal edilmez: CH'nin `user.controller`ı bu servisi ithal ediyor,
 * route ithali bütün `/sk` router'ını o grafa çekerdi.
 */
export const CUZDAN_MODUL_BAYRAGI = 'SK_WALLET_ENABLED';

/** Plan §0.3 Hesap KARAR: strike sonu + trial bitişi = iki soru (dosya başlığı). */
export const BAGLAMA_SORU_HAKKI = 2;

/** G4 kiti — sayılar `sk.config`ten (M0 KARARI), burada yalnız okunur. */
export const BASLANGIC_KITI = {
  gold: DEMO.starterPack.gold,
  h2oCenti: h2odanCenti(DEMO.starterPack.h2o),
  copy: DEMO.forge.kit.copy,
  boost: DEMO.forge.kit.boost,
} as const;

/** Cüzdanın etkinlik listesi kaç kayıt taşır (§4.5). */
export const ETKINLIK_SAYISI = 30;

/**
 * Cüzdan geçmişinin DIŞINDA kalan iz türleri — ADIYLA (DERSLER KARAR 115 S1, Blok 361).
 * "Hareketler" = oyunun tek defterindeki para taşıyan her satır (`deltaP1x`/`deltaGold`/
 * `deltaKeyUnits` ≠ 0 ya da eşya dolu); bu türler para taşımayan izdir (deneme başlangıcı,
 * çetele, çağrılmayan basamak mührü) ya da Gold bedeli aynı tx'te `consumeUserItemByCode`
 * ile düşen ve satırı 0 taşıyan izdir (KARAR 115 §6 A-2: fasad negatif Gold'u taşıyana dek).
 * Enum'daki her tür ya görünür ya bu listededir: `tests/sk/cuzdan-gecmisi-361.test.ts` G1.
 * (Blok 359'un `ETKINLIK_EK_TURLERI = ['LFA_HARVEST']` izin listesi bunun yerine geçti.)
 */
export const ETKINLIK_DISI_TURLERI: readonly EconomyMutationKind[] = [
  'TRIAL_GRANT',
  'TALLY_MARK',
  'STREAK_MILESTONE',
  'IDENTITY_RENAME',
  'SHOWCASE_SLOT_PURCHASE',
  'NAME_COLOR_PURCHASE',
  'CARAVAN_OFFICIAL_PURCHASE',
];

/** Sheet seçeneği → Firebase sağlayıcı kimliği. */
export const FIREBASE_SAGLAYICI: Record<SkWalletProvider, string> = {
  APPLE: 'apple.com',
  GOOGLE: 'google.com',
};

/** Token'dan okunan, bağlamanın kanıtı olan alanlar. */
export interface BaglamaTokeni {
  uid: string;
  email?: string | null;
  emailVerified: boolean;
  signInProvider?: string | null;
  identities?: Record<string, unknown> | null;
}

export interface CuzdanDurumu {
  connected: boolean;
  provider: SkWalletProvider | null;
  connectedAt: string | null;
  deferCount: number;
  lastDeferredAt: string | null;
  /** CH hesabının gerçeği — sheet'in "zaten bağlı" dalı buna bakar. */
  account: { guest: boolean; linked: boolean };
  /** h.34 başlangıç paketi: sanal $ ve verildiği an (henüz verilmediyse null). */
  starterPack: { usd: number; grantedAt: string | null };
  /** Kalan soru hakkı (plan §0.3 Hesap); ne zaman sorulacağı istemcinin kararı. */
  connectPrompt: { canAsk: boolean; asksLeft: number };
}

/** §4.5 genişlemesi — bakiye, kuşanılmış klavye, kit, SK etkinliği. */
export interface CuzdanGovdesi extends CuzdanDurumu {
  balances: { usdCents: number; gold: number; h2oCenti: number; keyUnits: number };
  /**
   * DERSLER KARAR 55 (c, f): KEYS bugün kazanılabilir mi — KEYS ödeyen bir
   * kesim kulvarı açık mı (`sk-kesim/kesim.kaynak` › `keysKazanilir`, sahibi `sk-craft-kulvar`;
   * paket kataloğunun `keys` sütunuyla AYNI yüklem). İstemci KEYS kaynak
   * satırını buradan seçer. Add-only.
   */
  keysEarnable: boolean;
  keyboard: { equipped: SkKeyboardDTO | null };
  starterKit: { grantedAt: string | null };
  activity: Array<{
    kind: string;
    usdCents: number;
    gold: number;
    items: Array<{ itemCode: string; quantity: number }>;
    createdAt: string;
  }>;
}

type CuzdanSatiri = {
  provider: SkWalletProvider | null;
  connectedAt: Date | null;
  deferCount: number;
  lastDeferredAt: Date | null;
} | null;

type HesapSatiri = { isGuest: boolean; linkedAt: Date | null; isVerified: boolean };

/** Soru hakkı — bağlıysa 0, değilse iki haktan ertelemeler düşülür. */
export function soruHakki(connected: boolean, deferCount: number): CuzdanDurumu['connectPrompt'] {
  const asksLeft = connected ? 0 : Math.max(0, BAGLAMA_SORU_HAKKI - deferCount);
  return { canAsk: asksLeft > 0, asksLeft };
}

function durum(satir: CuzdanSatiri, hesap: HesapSatiri, paketAni: Date | null): CuzdanDurumu {
  const connected = bagliSatir(satir);
  return {
    connected,
    provider: satir?.provider ?? null,
    connectedAt: satir?.connectedAt?.toISOString() ?? null,
    deferCount: satir?.deferCount ?? 0,
    lastDeferredAt: satir?.lastDeferredAt?.toISOString() ?? null,
    account: { guest: hesap.isGuest, linked: isRewardEligible(hesap) },
    starterPack: { usd: BASLANGIC_PAKETI_DOLAR, grantedAt: paketAni?.toISOString() ?? null },
    connectPrompt: soruHakki(connected, satir?.deferCount ?? 0),
  };
}

/** Paketin verildiği an — ekonomi geçidinin kaydından okunur, ayrı bayrak tutulmaz. */
async function paketAni(uid: string): Promise<Date | null> {
  const m = await prisma.economyMutation.findUnique({ where: { idempotencyKey: PAKET_ANAHTARI(uid) }, select: { createdAt: true } });
  return m?.createdAt ?? null;
}

/**
 * h.34 paketi — yalnız BAĞLI (Apple/Google kanıtlı) hesaba, bir kez; tek
 * çağıran `baglamayiYaz`. MemoryCore yoksa
 * açılır (kalıcı hesaplarda eksik olabilir; `createMemoryCore` varsa dokunmaz).
 */
async function paketVer(uid: string): Promise<boolean> {
  await createMemoryCore(uid);
  const { replayed } = await applyMutation({
    userId: uid,
    kind: 'SK_STARTER_PACK',
    source: 'SYSTEM',
    deltaP1x: dolardanP1x(BASLANGIC_PAKETI_DOLAR),
    idempotencyKey: PAKET_ANAHTARI(uid),
    pool: 'MAIN',
    description: `SK starter pack $${BASLANGIC_PAKETI_DOLAR} (h.34)`,
  });
  if (!replayed) logger.info('sk.wallet.starter_pack_granted', { userId: uid, usd: BASLANGIC_PAKETI_DOLAR });
  return !replayed;
}

/**
 * G4 kiti — yalnız BAĞLI hesaba, bir kez (`baglamayiYaz` + geriye dönük
 * okuma + uyanışın sonu; üçü de `bagliSatir`a bakar). Anahtar geçitte sahiplenilir;
 * replay ise hiçbir şey yazılmaz. Klavye ancak kuşanılmış klavye yoksa
 * kuşanılır (trial klavyesi önce geldiyse ona dokunulmaz).
 */
export async function kitVer(uid: string, now: Date = new Date()): Promise<void> {
  const verildi = await prisma.$transaction(async (tx) => {
    const { replayed } = await applyMutationTx(tx, {
      userId: uid,
      kind: 'SK_STARTER_KIT',
      source: 'SYSTEM',
      deltaGold: BASLANGIC_KITI.gold,
      items: [
        { itemCode: 'H2O', quantity: BASLANGIC_KITI.h2oCenti },
        { itemCode: 'REFINEMENT_COPY_SCROLL', quantity: BASLANGIC_KITI.copy },
        { itemCode: 'REFINEMENT_BOOST_SCROLL', quantity: BASLANGIC_KITI.boost },
      ],
      acquisition: 'UNKNOWN',
      acquisitionLabel: 'Starter kit',
      idempotencyKey: KIT_ANAHTARI(uid),
      description: 'SK starter kit (G4): gold, H2O, Standard keyboard, Master, scrolls',
    });
    if (replayed) return false;
    const kusanili = await kusanilmisKlavye(tx, uid);
    const ortak = { origin: 'EARNED', acquisition: 'UNKNOWN', sourceLabel: 'Starter kit' } as const;
    await klavyeYarat(tx, uid, { kind: 'KEYBOARD', equipped: !kusanili, ...ortak });
    await klavyeYarat(tx, uid, { kind: 'MASTER', ...ortak });
    await tx.skWallet.update({ where: { userId: uid }, data: { kitGrantedAt: now } });
    return true;
  });
  if (verildi) {
    logger.info('sk.wallet.starter_kit_granted', { userId: uid });
    skCuzdanDurt(uid, 'starterKit');
  }
}

async function esyaMiktari(uid: string, itemCode: string): Promise<number> {
  const r = await prisma.userItem.aggregate({ where: { userId: uid, item: { itemCode } }, _sum: { quantity: true } });
  return r._sum.quantity ?? 0;
}

function kalemler(json: Prisma.JsonValue | null): Array<{ itemCode: string; quantity: number }> {
  if (!Array.isArray(json)) return [];
  return json
    .filter((x): x is { itemCode: string; quantity: number } =>
      typeof x === 'object' && x != null && typeof (x as { itemCode?: unknown }).itemCode === 'string')
    .map((x) => ({ itemCode: x.itemCode, quantity: Number(x.quantity) }));
}

/**
 * §4.5 `balances` — TEK kaynak: cüzdan gövdesi ve paket cevapları (S2-c)
 * aynı biçimi buradan okur (100 P1X = 1 $ ⇒ P1X = cent; H2O centi).
 */
export async function skBakiyeleri(uid: string): Promise<CuzdanGovdesi['balances']> {
  const [core, gold, h2oCenti, cuzdan] = await Promise.all([
    prisma.memoryCore.findUnique({ where: { userId: uid }, select: { p1xBalance: true } }),
    esyaMiktari(uid, 'GOLD'),
    esyaMiktari(uid, 'H2O'),
    prisma.skWallet.findUnique({ where: { userId: uid }, select: { keyUnits: true } }),
  ]);
  return {
    usdCents: core ? Math.round(Number(core.p1xBalance)) : 0,
    gold,
    h2oCenti,
    // KEYS defteri (M3 S3-A): yalnız kesim basar, Legend harcar; 1 KEYS = 1e8
    // keyUnits. `Number` — `/sk/legend` `haveKeyUnits` ile aynı biçim.
    keyUnits: cuzdan ? Number(cuzdan.keyUnits) : 0,
  };
}

/**
 * Cüzdan geçmişinin kapsamı (DERSLER KARAR 115 S1, Blok 361): iz türleri adıyla dışarıda;
 * kalan satır PARA taşıyorsa (`deltaP1x` · `deltaGold` · `deltaKeyUnits` ≠ 0 ya da eşya dolu)
 * görünür. `SK_*` satırları 361'den önceki gibi her hâlde görünür: `SK_PACK_OPEN` (gold/H2O),
 * `SK_LAUNCH_FEE`, `SK_GIFT_SEND`, `SK_TRIAL` ve likidasyon kapanışı defterde 0 taşır ama
 * oyuncunun listesindeydi — düşürmek eksiltme olurdu (CLAUDE.md "Eksiltme yasak").
 */
export function etkinlikKosulu(uid: string): Prisma.EconomyMutationWhereInput {
  return {
    userId: uid,
    kind: { notIn: [...ETKINLIK_DISI_TURLERI] },
    OR: [
      { kind: { startsWith: 'SK_' } },
      { deltaP1x: { not: 0 } },
      { deltaGold: { not: 0 } },
      { deltaKeyUnits: { not: BigInt(0) } },
      { AND: [{ NOT: { itemsJson: { equals: Prisma.AnyNull } } }, { NOT: { itemsJson: { equals: [] } } }] },
    ],
  };
}

/** §4.5: taban gövdeye bakiye · klavye · kit · etkinlik eklenir. */
async function govde(uid: string, taban: CuzdanDurumu): Promise<CuzdanGovdesi> {
  const [balances, klavye, cuzdan, etkinlik, keysEarnable] = await Promise.all([
    skBakiyeleri(uid),
    prisma.skKeyboard.findFirst({ where: { userId: uid, equipped: true } }),
    prisma.skWallet.findUnique({ where: { userId: uid }, select: { kitGrantedAt: true } }),
    prisma.economyMutation.findMany({
      where: etkinlikKosulu(uid),
      // aynı milisaniyede iki kayıt (paket + kit) olabilir: cuid zaman sıralıdır, eşitliği o çözer
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: ETKINLIK_SAYISI,
      select: { kind: true, deltaP1x: true, deltaGold: true, itemsJson: true, createdAt: true },
    }),
    keysKazanilir(),
  ]);
  return {
    ...taban,
    balances,
    keysEarnable,
    keyboard: { equipped: klavye ? klavyeDTO(klavye) : null },
    starterKit: { grantedAt: cuzdan?.kitGrantedAt?.toISOString() ?? null },
    activity: etkinlik.map((m) => ({
      kind: m.kind,
      usdCents: Math.round(Number(m.deltaP1x)), // 100 P1X = 1 $ ⇒ P1X = cent
      gold: m.deltaGold,
      items: kalemler(m.itemsJson),
      createdAt: m.createdAt.toISOString(),
    })),
  };
}

const HESAP_SECIMI = { isGuest: true, linkedAt: true, isVerified: true } as const;
const CUZDAN_SECIMI = { provider: true, connectedAt: true, deferCount: true, lastDeferredAt: true, kitGrantedAt: true } as const;

/**
 * CH hesabı yoksa 409 `ACCOUNT_REQUIRED`. 404 DEĞİL: kapalı yüzeyin 404'üyle
 * karışırdı. Uyanış kapıdan (Guest SET OUT) sonra başlar; satır yoksa
 * istemci önce `POST /users/guest`i tamamlamalıdır.
 */
async function hesabiOku(uid: string): Promise<HesapSatiri> {
  const hesap = await prisma.user.findUnique({ where: { id: uid }, select: HESAP_SECIMI });
  if (!hesap) {
    throw new HttpError(409, 'Create the account before the wallet sheet', undefined, 'ACCOUNT_REQUIRED');
  }
  return hesap;
}

export async function cuzdanDurumu(uid: string): Promise<CuzdanGovdesi> {
  const hesap = await hesabiOku(uid);
  const satir = await prisma.skWallet.findUnique({ where: { userId: uid }, select: CUZDAN_SECIMI });
  // G4 geriye dönük bir kez: M2'den önce bağlanmış hesap kiti burada alır.
  if (bagliSatir(satir) && !satir!.kitGrantedAt) await kitVer(uid);
  return govde(uid, durum(satir, hesap, await paketAni(uid)));
}

/** Token, iddia edilen sağlayıcıyı GERÇEKTEN taşıyor mu. */
export function saglayiciKanitli(token: BaglamaTokeni, provider: SkWalletProvider): boolean {
  const kimlik = FIREBASE_SAGLAYICI[provider];
  const ids = token.identities ?? {};
  const kayit = (ids as Record<string, unknown>)[kimlik];
  if (Array.isArray(kayit) && kayit.length > 0) return true;
  return token.signInProvider === kimlik;
}

/**
 * Token hangi sağlayıcıyı kanıtlıyor — giriş sağlayıcısı önce, sonra
 * kimlikler (APPLE, GOOGLE sırasıyla). E-posta/şifre ya da anonim token: null.
 */
export function kanitlananSaglayici(token: BaglamaTokeni): SkWalletProvider | null {
  const hepsi = Object.keys(FIREBASE_SAGLAYICI) as SkWalletProvider[];
  return hepsi.find((p) => token.signInProvider === FIREBASE_SAGLAYICI[p])
    ?? hepsi.find((p) => saglayiciKanitli(token, p))
    ?? null;
}

/**
 * BAĞLAMA — TEK YAZIM (KARAR 36 b). Üç yol Apple/Google kanıtını kendi
 * kapısında okur, hesabın kalıcı ve ödül-yeterli olduğunu doğrular, sonra
 * BUNU çağırır: aynı anda `connectedAt` + `provider`, h.34 paketi, G4 kiti,
 * trial. Hepsi idempotent: kaç yoldan, kaç kez gelirse gelsin bir kez.
 *
 * İLK YAZAN KAZANIR: satır zaten bağlıysa ona dokunulmaz (sağlayıcı
 * değişmez); yalnız eksik kalan paket/kit/trial tamamlanır.
 * Yarış: satır yoksa `create`, varsa (yalnız "Not now" satırı) koşullu
 * `updateMany` — `connectedAt: null` koşulu eşzamanlı isteklerden yalnız
 * birine yazdırır. ⚠ Transaction İÇİNDE değil: P2002 bir Postgres
 * transaction'ını düşürür ve ardından gelen sorgu da ölürdü. Paket bağlama
 * yazımından ayrı transaction'dır: düşerse bir sonraki çağrı tamamlar.
 */
async function baglamayiYaz(
  uid: string,
  provider: SkWalletProvider,
  yol: 'sheet' | 'ch-link' | 'signup',
  now: Date,
): Promise<{ satir: CuzdanSatiri; yazilan: boolean }> {
  const once = await prisma.skWallet.findUnique({ where: { userId: uid }, select: CUZDAN_SECIMI });
  let yazilan = false;
  if (!bagliSatir(once)) {
    try {
      await prisma.skWallet.create({ data: { userId: uid, provider, connectedAt: now } });
      yazilan = true;
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) throw error;
      const r = await prisma.skWallet.updateMany({
        where: { userId: uid, connectedAt: null },
        data: { provider, connectedAt: now },
      });
      yazilan = r.count === 1;
    }
  }
  if (yazilan) logger.info('sk.wallet.connected', { userId: uid, provider, yol });
  const paketIndi = await paketVer(uid); // h.34: bağlanınca, bir kez
  await kitVer(uid, now); // G4: aynı olay, ikinci mutasyon, bir kez (kendi dürtüsünü atar)
  await trialBaslat(uid, now); // S2-d: uyanış bittiyse trial bağlanınca başlar
  if (yazilan || paketIndi) skCuzdanDurt(uid, 'starterPack');
  const satir = await prisma.skWallet.findUnique({ where: { userId: uid }, select: CUZDAN_SECIMI });
  return { satir, yazilan };
}

export async function cuzdanBagla(
  token: BaglamaTokeni,
  provider: SkWalletProvider,
  now: Date = new Date(),
  /** Ham doğum tarihi — yalnız doğum tarihsiz (WEB) misafirde okunur (S-web-1). */
  birthDate?: unknown,
): Promise<CuzdanGovdesi & { created: boolean }> {
  if (!saglayiciKanitli(token, provider)) {
    throw new HttpError(
      403,
      `Link ${provider === 'APPLE' ? 'Apple' : 'Google'} in Firebase before connecting`,
      undefined,
      'PROVIDER_PROOF_REQUIRED',
    );
  }

  let hesap = await hesabiOku(token.uid);

  if (hesap.isGuest) {
    // Tek geçiş yolu: CH'nin kendi bağlama fonksiyonu (dosya başlığı).
    // EMAIL_PROOF_REQUIRED (403) / EMAIL_TAKEN (409) olduğu gibi yükselir.
    await linkGuestAccount({
      uid: token.uid,
      tokenEmail: token.email ?? null,
      emailVerified: token.emailVerified,
      provider: FIREBASE_SAGLAYICI[provider],
      identities: (token.identities as Record<string, string[]> | null) ?? null,
      // S-web-1: doğum tarihsiz misafir bu yoldan da yaş kapısından geçer
      // (yoksa 400 BIRTH_DATE_REQUIRED, 17 altı 403) — `/users/me/link` ile aynı.
      birthDate,
    });
    hesap = await hesabiOku(token.uid);
  }

  // Bağlanmış ama doğrulanmamış hesap cüzdan açamaz (B2 ile aynı predikat).
  if (!isRewardEligible(hesap)) {
    throw new HttpError(403, 'Link your account to continue', undefined, 'ACCOUNT_LINK_REQUIRED');
  }

  const { satir, yazilan } = await baglamayiYaz(token.uid, provider, 'sheet', now);
  return { ...(await govde(token.uid, durum(satir, hesap, await paketAni(token.uid)))), created: yazilan };
}

/**
 * "Not now". Sayı ve an kaydedilir; ne zaman yeniden sorulacağına istemci
 * karar verir (plan §0.3 önerisi: trial biterken bir kez daha). Bağlanmış
 * cüzdanda sayılmaz — "bağlıyken ertelemek" diye bir hâl yok.
 */
export async function cuzdanErtele(uid: string, now: Date = new Date()): Promise<CuzdanGovdesi> {
  const hesap = await hesabiOku(uid);
  const once = await prisma.skWallet.findUnique({ where: { userId: uid }, select: CUZDAN_SECIMI });
  if (bagliSatir(once)) return govde(uid, durum(once, hesap, await paketAni(uid)));

  const satir = await prisma.skWallet.upsert({
    where: { userId: uid },
    create: { userId: uid, deferCount: 1, lastDeferredAt: now },
    update: { deferCount: { increment: 1 }, lastDeferredAt: now },
    select: CUZDAN_SECIMI,
  });
  return govde(uid, durum(satir, hesap, null)); // "Not now" paket/kit vermez (h.34: bağlama şartı durur)
}

/** CH yolunun kapısı: `/sk/wallet` ile aynı (şemsiye + modül, kullanıcı-bazlı). */
async function cuzdanAcikMi(uid: string): Promise<boolean> {
  return (await skAcikMi()) && (await skModulAcikMi(uid, CUZDAN_MODUL_BAYRAGI));
}

/**
 * (2) ve (3)'ün ortak gövdesi: token Apple/Google'ı KANITLAMIYORSA (e-posta,
 * OTP, şifre) hiçbir şey yazmaz; kanıtlıyorsa kalıcı + ödül-yeterli hesapta
 * sheet ile AYNI bağlamayı yazar. Kapı kapalıysa hiçbir şey yazmaz.
 */
async function kanitliBaglama(token: BaglamaTokeni, yol: 'ch-link' | 'signup', now: Date): Promise<boolean> {
  const provider = kanitlananSaglayici(token);
  if (provider == null || !(await cuzdanAcikMi(token.uid))) return false;
  const hesap = await prisma.user.findUnique({ where: { id: token.uid }, select: HESAP_SECIMI });
  if (!hesap || hesap.isGuest || !isRewardEligible(hesap)) return false;
  await baglamayiYaz(token.uid, provider, yol, now);
  return true;
}

/**
 * (2) CH `POST /users/me/link` kancası — `linkGuestAccount` başarıyla döndükten
 * sonra (ilk geçiş YA DA `alreadyLinked` tekrarı).
 */
export async function chBaglamaKancasi(token: BaglamaTokeni, now: Date = new Date()): Promise<boolean> {
  return kanitliBaglama(token, 'ch-link', now);
}

/** (3) Yeni kalıcı hesap `POST /users` kancası — kayıt doğduktan (ya da idempotent tekrar) sonra. */
export async function yeniHesapKancasi(token: BaglamaTokeni, now: Date = new Date()): Promise<boolean> {
  return kanitliBaglama(token, 'signup', now);
}
