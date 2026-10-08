/**
 * Deneme bitince ya da taht kaybında manipülasyon pozisyonu da kapanır — `trial-ended` ·
 * `legend-lost` (KARAR 75 b, 2026-10-08)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Prototip `store/engine.ts:188-192`: klavyesi düşen manipülasyon pozisyonu
 * `trial-ended` ile kapanır. Terminal bunu 2026-10-01'de (S2-b′,
 * `sk-terminal/terminal.deneme.ts`) yaptı; manipülasyon K3 istisnasıyla hiç
 * klavyeye bağlanmadığı için kapanacak bir şey yoktu. KARAR 75 (b) istisnayı
 * kapattı: pozisyon kuşanılmış klavyeyle açılır, deneme klavyesiyle açılan da
 * deneme bitince kapanır.
 *
 * KURAL: bitişi geçmiş (`trialEndsAt ≤ now`) deneme klavyesiyle açılmış OPEN
 * pozisyon, manuel kapanışla AYNI yoldan (`pozisyonuDenemeIleKapat` → eğriye
 * gerçek satış, `closePayoutP1x`, `SK_MANIP_CLOSE`) kapanır. Fiyat eğrinin o
 * anki gerçek fiyatıdır: eğri bir AMM'dir, geçmiş bir anın fiyatına satılamaz
 * (terminalin "bitiş anının tiki" bir piyasa beslemesi okur; burada besleme
 * yok, satış eğrinin kendisidir). Yedek fiyat YOK.
 *
 * ÇAĞIRANLAR: (1) `deneme.service` › `trialIsle` EMBER yazdıktan sonra
 * (oyuncuya özel; modül çağrı anında yüklenir, döngüsel ithal yok); (2)
 * terminal gözcüsünün nabzı (`terminal.gozcu` › `manipDenemeTara`, 2 sn) —
 * oyuncu hiç dönmese de pozisyon kapanır.
 *
 * TAHT KAYBI (`legend-lost`, aynı gün): prototip `engine.ts:188-192` klavyesi düşen HER
 * manip pozisyonunu kapatır; taht el değiştirince Satoshi's Keyboard LOST olur. Terminal
 * aynı pozisyonu `legend-lost` ile kapatır → manip de (KARAR 75 b "aynı klavye kuralı").
 * ÇAĞIRANLAR: (1) `efsane.service` › `tahtiAl` devirden hemen sonra (kaybeden için);
 * (2) aynı gözcü nabzı (`manipDenemeTara`) — devir sonrası adım düşse de kapanır.
 */
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { VARSAYILAN_KLAVYE } from '../sk-terminal/terminal.rules';
import { pozisyonuDenemeIleKapat, pozisyonuEfsaneKaybiIleKapat } from './manip.service';

/** Bitişi geçmiş deneme klavyesiyle açılmış OPEN pozisyonlar. `uid` verilirse yalnız onun. */
async function bitenler(now: Date, uid?: string): Promise<string[]> {
  const acik = await prisma.skManipPosition.findMany({
    where: { ...(uid ? { userId: uid } : {}), status: 'OPEN', keyboardId: { not: null } },
    select: { id: true, keyboardId: true },
  });
  const kbIds = [...new Set(acik.map((p) => p.keyboardId!).filter((k) => k !== VARSAYILAN_KLAVYE))];
  if (kbIds.length === 0) return [];
  const biten = await prisma.skKeyboard.findMany({
    where: { id: { in: kbIds }, trialEndsAt: { not: null, lte: now } },
    select: { id: true },
  });
  const set = new Set(biten.map((k) => k.id));
  return acik.filter((p) => set.has(p.keyboardId!)).map((p) => p.id);
}

/** Bitmiş denemelerdeki açık manipülasyon pozisyonlarını kapat; kapanan sayısı. */
export async function denemesiBitenManipleriKapat(now: Date, secim: { uid?: string } = {}): Promise<number> {
  let n = 0;
  for (const id of await bitenler(now, secim.uid)) {
    try {
      if (await pozisyonuDenemeIleKapat(id, now)) n++;
    } catch (e) {
      logger.error('sk-manip:trial_close.failed', { positionId: id, err: String(e) });
    }
  }
  return n;
}

/**
 * Kaybedilmiş Satoshi's Keyboard'la (`legend && EMBER`, DERSLER KARAR 28 b) açılmış OPEN
 * pozisyonlar. `uid` verilirse yalnız onun. Seçim terminalin `terminal.efsane` › `kaybedilenler`iyle
 * aynı ölçüt; deneme klavyesi (`trialEndsAt`) efsane değildir, iki küme ayrıktır.
 */
async function kaybedilenler(uid?: string): Promise<string[]> {
  const acik = await prisma.skManipPosition.findMany({
    where: { ...(uid ? { userId: uid } : {}), status: 'OPEN', keyboardId: { not: null } },
    select: { id: true, keyboardId: true },
  });
  const kbIds = [...new Set(acik.map((p) => p.keyboardId!).filter((k) => k !== VARSAYILAN_KLAVYE))];
  if (kbIds.length === 0) return [];
  const kayip = await prisma.skKeyboard.findMany({
    where: { id: { in: kbIds }, legend: true, status: 'EMBER' },
    select: { id: true },
  });
  const set = new Set(kayip.map((k) => k.id));
  return acik.filter((p) => set.has(p.keyboardId!)).map((p) => p.id);
}

/**
 * Taht kaybında manipülasyon pozisyonu da kapanır — `legend-lost` (KARAR 75 b: manip,
 * terminalle aynı klavye kuralı; terminal tarafı efsane #8 `terminal.efsane`). Deneme
 * bitişiyle AYNI yol (`pozisyonuEfsaneKaybiIleKapat` → eğriye gerçek satış,
 * `closePayoutP1x`); fiyat eğrinin o anki gerçek fiyatı (yukarıdaki gerekçe). Kapanan sayısı.
 */
export async function efsaneKaybindaManipleriKapat(now: Date, secim: { uid?: string } = {}): Promise<number> {
  let n = 0;
  for (const id of await kaybedilenler(secim.uid)) {
    try {
      if (await pozisyonuEfsaneKaybiIleKapat(id, now)) n++;
    } catch (e) {
      logger.error('sk-manip:legend_close.failed', { positionId: id, err: String(e) });
    }
  }
  return n;
}
