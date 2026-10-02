/**
 * Maçın klavyesi — kuşanılmış `SkKeyboard`dan kaldıraç ve batarya (M4 bağları · S5-c', 2026-10-02)
 *
 * Prototip `startDuel` (store.ts:1863-1866): kuşanılmış klavyenin
 * `leverageOf(tier, plus)`'ı maçın kaldıracıdır; batarya K1 kuralı
 * (`batteryCost('play', leverage)` = kaldıraç × 1 gold, en az 1). Sunucuda
 * bu bilgi TEK yerden okunur: `macKlavyesi`. Düello kuruluşu ve kuyruk ön
 * kontrolü buradan okur; maç satırı (`SkDuel.aTier`…`bBatteryGold`) anlık görüntüyü saklar.
 *
 *  · Kuşanılmış klavye yoksa (ya da deneme süresi bitmiş / EMBER) maç Fun
 *    varsayılanıyla oynanır: Standard +0 = 1,0×, 1 gold (K3) — kademe/plus
 *    `null` döner, uydurulmaz.
 *  · BİRLEŞİM (Server-3 dalgası, 2026-10-02): okuma S2-b'nin `kusanma.service`
 *    kuralından — terminalle TEK cevap: `SK_TERMINAL_KLAVYE_ENABLED` kapalıyken
 *    maç Fun varsayılanıyla kurulur (bataryayı kaldıraçla alıp pozisyonu 1,0×
 *    açmak oyuncuya bedelsiz yük olurdu); açıkken kuşanılı klavye kuruluş
 *    transaction'ında `FOR SHARE` kilidiyle okunur (`kusanilmisKilitli`).
 *    Biten deneme önce işlenir (`macKlavyesiHazirla` → `trialIsle`, transaction
 *    DIŞINDA): kuşanılı deneme düştüyse oyuncunun kendi klavyesi gelir.
 *  · Terminalin maç dalı pozisyon kaldıracını anlık görüntüden okur
 *    (`duelloKaldiraci`, `terminal.service` `macKaldiraci`): düello ortasında
 *    klavye değiştirmek kaldıracı değiştirmez — batarya maç başında o
 *    kaldıraçla alındı.
 */
import prisma, { type Tx, type TxOnly } from '../../core/config/db';
import { skModulAcikMi } from '../sk/sk.service';
import { trialIsle } from '../sk-ilerleme/deneme.service';
import { leverageOf, type Tier } from '../sk-klavye/keyboard.rules';
import { kusanilmisGorunum, kusanilmisKilitli, SK_TERMINAL_KLAVYE_BAYRAGI } from '../sk-klavye/kusanma.service';
import { FUN_KALDIRACI, klavyeOzeti, type KlavyeOzeti } from '../sk-terminal/terminal.rules';
import { macBataryasi } from './mac.rules';

export type MacKlavyesi = { tier: Tier | null; plus: number | null; leverage: number; batteryGold: number };
/** Kuruluşta okunan klavye + kimliği (anlık görüntüye yazılır; DTO `keyboard` alanı kimliksiz kalır). */
export type MacKlavyesiKaydi = MacKlavyesi & { keyboardId: string | null };

/** Maç okumasından ÖNCE, transaction DIŞINDA: biten deneme EMBER (terminalin `kusanilmisKlavye` sırası). */
export async function macKlavyesiHazirla(uid: string, now: Date): Promise<void> {
  if (await skModulAcikMi(uid, SK_TERMINAL_KLAVYE_BAYRAGI)) await trialIsle(uid, now);
}

/** Oyuncunun maça götürdüğü klavye (bayrak kapalı / kuşanılı yok / kullanılamaz → Fun varsayılanı). */
export async function macKlavyesi(tx: TxOnly, uid: string, now: Date): Promise<MacKlavyesiKaydi> {
  const k = (await skModulAcikMi(uid, SK_TERMINAL_KLAVYE_BAYRAGI)) ? await kusanilmisKilitli(tx, uid, now) : null;
  if (!k) return { tier: null, plus: null, leverage: FUN_KALDIRACI, batteryGold: macBataryasi(FUN_KALDIRACI), keyboardId: null };
  const leverage = leverageOf(k.tier, k.plus);
  return { tier: k.tier, plus: k.plus, leverage, batteryGold: macBataryasi(leverage), keyboardId: k.id };
}

/**
 * Maç pozisyonunun `keyboard`u (LFK/Arena/Royale uçları, 2026-10-02): pozisyon
 * varsayılan yuvada açılır (maç bankrolu) → `pozisyonDto` Standard +0 derdi;
 * burada maça götürülen klavye yazılır (anlık görüntüdeki kimlik → `kusanma.service`
 * görünümü). Kimlik yoksa (klavyesiz / bayrak kapalı / eski satır) varsayılan yuva.
 * Odak seansı (`lfk.service` `odakPozisyonu`) aynı kuralı seansın `keyboardId`siyle uygular.
 */
export async function macPozisyonKlavyesi(keyboardId: string | null | undefined, tx: Tx = prisma): Promise<KlavyeOzeti> {
  const k = keyboardId ? await tx.skKeyboard.findUnique({ where: { id: keyboardId } }) : null;
  return klavyeOzeti(k ? kusanilmisGorunum(k) : null);
}

/** Düelloda bir tarafın kaldıracı (maç başındaki anlık görüntü; eski satırda Fun 1,0×). */
export async function duelloKaldiraci(duelId: string, uid: string, tx: Tx = prisma): Promise<number | null> {
  const d = await tx.skDuel.findUnique({ where: { id: duelId }, select: { aUserId: true, bUserId: true, aLeverage: true, bLeverage: true } });
  if (!d || (d.aUserId !== uid && d.bUserId !== uid)) return null;
  const k = d.aUserId === uid ? d.aLeverage : d.bLeverage;
  return k == null ? FUN_KALDIRACI : Number(k);
}

/**
 * Royale koltuğunun kaldıracı (LFK/Arena/Royale uçları, 2026-10-02): koltuk
 * alınırken donan anlık görüntü (`SkRoyaleSeat.leverage`, düelloyla aynı kural).
 * Koltuk yoksa null; eski koltukta (sütun null) Fun 1,0×.
 */
export async function royaleKaldiraci(royaleId: string, uid: string, tx: Tx = prisma): Promise<number | null> {
  const k = await tx.skRoyaleSeat.findUnique({ where: { royaleId_userId: { royaleId, userId: uid } }, select: { leverage: true } });
  if (!k) return null;
  return k.leverage == null ? FUN_KALDIRACI : Number(k.leverage);
}
