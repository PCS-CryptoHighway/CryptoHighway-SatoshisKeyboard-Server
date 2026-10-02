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
 *  · ⚠ Okuma bugün `sk-klavye/klavye.service.kusanilmisKlavye`dan; S2-b'nin
 *    `kusanma.service`i `sk`ye inince bu fonksiyonun gövdesi ona bağlanır
 *    (tek satır). Terminalin maç dalındaki pozisyon kaldıracı (`terminal.service`
 *    `FUN_KALDIRACI`) S2-b''nindir; o dal maç kaldıracını `duelloKaldiraci`
 *    ile okur.
 */
import prisma, { type Tx, type TxOnly } from '../../core/config/db';
import { leverageOf, type Tier } from '../sk-klavye/keyboard.rules';
import { ENUM_TIER, kusanilmisKlavye } from '../sk-klavye/klavye.service';
import { FUN_KALDIRACI } from '../sk-terminal/terminal.rules';
import { macBataryasi } from './mac.rules';

export type MacKlavyesi = { tier: Tier | null; plus: number | null; leverage: number; batteryGold: number };

/** Oyuncunun maça götürdüğü klavye (yoksa Fun varsayılanı). */
export async function macKlavyesi(tx: TxOnly, uid: string, now: Date): Promise<MacKlavyesi> {
  const k = await kusanilmisKlavye(tx, uid);
  const gecerli = k && k.status === 'ACTIVE' && (k.trialEndsAt == null || k.trialEndsAt.getTime() > now.getTime());
  if (!gecerli) return { tier: null, plus: null, leverage: FUN_KALDIRACI, batteryGold: macBataryasi(FUN_KALDIRACI) };
  const tier = ENUM_TIER[k.tier];
  const leverage = leverageOf(tier, k.plus);
  return { tier, plus: k.plus, leverage, batteryGold: macBataryasi(leverage) };
}

/** Düelloda bir tarafın kaldıracı (maç başındaki anlık görüntü; eski satırda Fun 1,0×). */
export async function duelloKaldiraci(duelId: string, uid: string, tx: Tx = prisma): Promise<number | null> {
  const d = await tx.skDuel.findUnique({ where: { id: duelId }, select: { aUserId: true, bUserId: true, aLeverage: true, bLeverage: true } });
  if (!d || (d.aUserId !== uid && d.bUserId !== uid)) return null;
  const k = d.aUserId === uid ? d.aLeverage : d.bLeverage;
  return k == null ? FUN_KALDIRACI : Number(k);
}
