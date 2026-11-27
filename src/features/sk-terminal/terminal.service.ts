/**
 * SK terminali — sunucu açar, sunucu kapatır, sunucu imzalar
 * (M1-D S1-b.2, 2026-09-27; sözleşme `M1D-MIMARI-NOTU.md` §4.2 · §4.3)
 * ══════════════════════════════════════════════════════════════════════════
 *
 *  · TEK DEFTER (h.30): pozisyon `ActiveMission` satırıdır, `rulesVersion
 *    SK_1`, kaynak `SK_TERMINAL`. Dönüşüm yalnız `terminal.adapter`.
 *  · TEK HAVUZ (h.34): teminat MAIN'den düşer, ödeme MAIN'e döner; ekonomi
 *    geçidi `applyMutationTx`, anahtarlar `sk-pos-open:<id>` /
 *    `sk-pos-close:<id>`. Açılışta gold + teminat + satır TEK transaction.
 *  · FİYAT yalnız canlı tik (≤ 5 s, `terminal.fiyat`); yoksa 409
 *    `PRICE_OFFLINE`, kapanışta pozisyon açık kalır. Yedek fiyat YOK.
 *  · KARARLAR (DURUM › "K1–K4"): Fun kaldıracı 1,0× (K3) · batarya
 *    `max(1, floor(kaldıraç))` gold (K1) · Ranked 409 `RANKED_NOT_OPEN` (K2)
 *    · anahtar yoksa kapanış olur, imza üç alan null (K4).
 *  · Klavye başına tek açık (prototip `store.ts:864`): açılış MemoryCore
 *    satırını kilitler (para yolunun kilidi), SONRA açık pozisyona bakar —
 *    aynı oyuncunun eşzamanlı iki açılışı sıraya girer, ikincisi 409.
 *  · S2-b' (2026-10-01): kaldıraç kuşanılmış `SkKeyboard`dan (`leverageOf`,
 *    `SK_TERMINAL_KLAVYE_ENABLED`); yuva = o klavye (`keyboardRef`). Kilit
 *    altında klavye yeniden okunur: arada kuşanma/forge değiştiyse 409
 *    `KEYBOARD_CHANGED`. Her yeni açılış seriyi işler (`recordActivity
 *    EXECUTE`, forge/manip kalıbı). Fun tahtası oyuncunun CANLI pozisyonunu
 *    taşır (ya da flat / hidden); First Strike işlem defterinde imzalı satır.
 *
 * Saat: her yazma sunucu saatidir; testler `now` enjekte eder.
 */
import { randomUUID } from 'crypto';

import { ActiveMission, Prisma, SkStrikeDurum, type SkKeyboard, type SkStrike } from '@prisma/client';

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { publisher } from '../../core/config/redis';
import { HttpError, istemciHatasi } from '../../core/types/error';
import { kesinJsonYaz } from '../../utils/kesinJson';
import { remapSideForClient } from '../leverage/sanitize-side';
import { applyMutationTx } from '../memoryCore/economy.service';
import { recordActivity } from '../mission/mission.progress.service';
import { consumeUserItemByCode } from '../user/item/user.item.service';
import { MARKET_BY_ID, MARKETS, type MarketId } from '../sk-cekirdek/sk.config';
import { kusanilmisGorunum, kusanilmisKilitli, kusanilmisKlavye } from '../sk-klavye/kusanma.service'; // S2-b'
import {
  closePosition,
  markPosition,
  openPosition,
  quote,
  type CloseReason,
  type CostBreakdown,
  type Position,
} from '../sk-piyasa/perps.rules';
import { istemciDolari, kapanisOdemesiAsagiP1x, pozisyonP1x, sayi, usdToP1x } from './p1x';
import {
  dbdenYon,
  klavyeRefi,
  klavyeYuvasiKosulu,
  satirdanKapanis,
  satirdanPozisyon,
  sebeptenDb,
  pozisyondanSatir,
  type KapanmisSatir,
  type TerminalKapanisSebebi,
} from './terminal.adapter';
import { kaydiImzalaVarsa } from './terminal.imza';
import { rankedAcikMi } from './terminal.kapi'; // sk-craft-kulvar: Ranked kapısı tek yüklem
import { craftOlculeri } from '../sk-kesim/kesim.rules'; // sk-craft-kulvar: Craft ölçüsü tek kural
import { klasikKapanisYanEtkileri, klasikSatirMi } from './terminal.klasik.kapanis'; // Server-3: Classic SK_1 kapanışının 1.3 yan etkileri
import { macBaglami, macKilidi, macNakdi, type MacBaglami } from '../sk-arena/mac.baglam'; // M4 · S5-c
import { duelloKaldiraci, royaleKaldiraci } from '../sk-arena/mac.klavye'; // Server-3: düello kaldıracı anlık görüntüden · royale koltuğundan (LFK/Arena/Royale uçları)
import { odakKaldiraci } from '../sk-lfk/lfk.klavye'; // Server-3: FOCUS kaldıracı seanstan
import { EN_AZ_TEMINAT_P1X } from '../sk-arena/mac.rules'; // M4 · S5-c
import { akisOlayi } from '../sk-akis/akis.service'; // M3-S4-D
import { AKIS_ESIK_USD, AKIS_PENCERE_MS } from '../sk-akis/akis.rules'; // M3-S4-D
import { terminalFiyatKaynagi, type TerminalFiyatKaynagi } from './terminal.fiyat';
import {
  FUN_KALDIRACI,
  GIZLILIK_YOK,
  VARSAYILAN_KLAVYE,
  ayBasi,
  cikisKaymasiTahminiUsd,
  funBataryasi,
  gunBasi,
  imzaliKayit,
  karne,
  klavyeKaldiraci,
  klavyeOzeti,
  kopyaSorunu,
  modKlavyeSorunu,
  sonrakiKesim,
  strikeKaydi,
  tahtaCanli,
  tetikSorunu,
  type Batarya,
  type Gizlilik,
  type KlavyeOzeti,
  type TahtaCanli,
  type TerminalKlavyesi,
  type TerminalModu,
} from './terminal.rules';
import type { AcilisGovdesi, GizlilikGovdesi, KotasyonGovdesi, TetikGovdesi } from './terminal.schema';

type Satir = ActiveMission;
/** S2-b': klavyesi yüklenmiş satır (pozisyon DTO'sunun `keyboard` özeti için). */
type KlavyeliSatir = Satir & { skKeyboard?: SkKeyboard | null };
const KLAVYELI = { skKeyboard: true } as const;

// ── Hatalar (not §4.2) ──────────────────────────────────────────────────────
const fiyatYok = (m: MarketId) =>
  istemciHatasi(409, `Live ${m} price is not available`, { marketId: m }, 'PRICE_OFFLINE');
const rankedKapali = () =>
  new HttpError(409, 'Ranked is closed right now.', undefined, 'RANKED_NOT_OPEN');
const tetikGecersiz = (field: string) =>
  istemciHatasi(422, `Trigger ${field} is not valid for this side and price`, { field }, 'TRIGGER_INVALID');
const bulunamadi = () => new HttpError(404, 'Position not found', undefined, 'POSITION_NOT_FOUND');
// S2-b'
const denemeRankedde = () =>
  new HttpError(409, 'Trial keyboards stay in Fun', undefined, 'TRIAL_IN_RANKED');
const klavyeDegisti = () =>
  new HttpError(409, 'The equipped keyboard changed; quote again', undefined, 'KEYBOARD_CHANGED');

/** Kuşanılmış klavye satırı → terminalin gördüğü klavye (yoksa varsayılan yuva). */
const terminalKlavyesi = (k: SkKeyboard | null | undefined): TerminalKlavyesi | null => (k ? kusanilmisGorunum(k) : null);

/** SK_1 satırının klavye özeti: `keyboardRef` null / `'std-default'` = varsayılan yuva. */
function satirKlavyesi(r: KlavyeliSatir): KlavyeOzeti | null {
  if (r.keyboardRef == null || r.keyboardRef === VARSAYILAN_KLAVYE) return klavyeOzeti(null);
  return r.skKeyboard ? klavyeOzeti(terminalKlavyesi(r.skKeyboard)) : null;
}

async function hesapVarMi(uid: string): Promise<void> {
  const u = await prisma.user.findUnique({ where: { id: uid }, select: { id: true } });
  if (!u) throw new HttpError(409, 'Create the account before trading', undefined, 'ACCOUNT_REQUIRED');
}

// ── Olay yayını (not §4.4 · §4.7) ─────────────────────────────────────────
/**
 * `activeMissions:change` — mevcut kanal, yeni kanal yok. Üç tüketici:
 * `liquidation.watcher` (SK_1 → gözcü; satırı DB'den yeniden okur, payload'a
 * güvenmez), `activeMission.worker` (SK_1'i atlar) ve `wssOnline` (CLOSED →
 * `positionClosedDetail` + `positionsDirty`). CLOSED yükü `skTrade` taşır:
 * imzalı karnenin kendisi (`ClosedTradeDTO`), WS onu olduğu gibi iletir.
 * Transaction DIŞINDA ve SONRA çağrılır: geri sarılan yazmanın olayı çıkmaz.
 */
export type TerminalOlayi = 'CREATED' | 'UPDATED' | 'CLOSED';

export function terminalOlayiYayinla(type: TerminalOlayi, r: Satir): void {
  let payload: Record<string, unknown>;
  try {
    payload = { ...remapSideForClient(r as unknown as Record<string, unknown>) };
    if (type === 'CLOSED') payload.skTrade = kapanisDto(r);
  } catch (e) {
    logger.error('sk-terminal:event.build_failed', { positionId: r.id, type, err: String(e) });
    return;
  }
  // M3-S4-D: büyük açılış/kapanış ve her likidasyon → `sk:flow` (akış paneli + dünya sohbeti sistem satırı).
  akisOlayi(type, r);
  publisher
    .publish(
      'activeMissions:change',
      JSON.stringify({ version: 'v1', type, payload, meta: { ts: new Date().toISOString(), source: 'sk-terminal' } }),
    )
    .catch((e) => logger.error('sk-terminal:event.publish_failed', { positionId: r.id, type, err: String(e) }));
}

// ── DTO'lar (not §4.2 `PositionDTO` · §4.3 `ClosedTradeDTO`) ─────────────────
const modAdi = (m: string | null): TerminalModu | 'classic' => (m === 'RANKED' ? 'ranked' : m === 'FUN' ? 'fun' : 'classic');

export function pozisyonDto(r: KlavyeliSatir, now: number) {
  if (r.rulesVersion !== 'SK_1') return ch13Dto(r);
  const p = satirdanPozisyon(r);
  const liq = markPosition(p, p.entryPrice, now).liqPrice;
  return {
    id: r.id,
    marketId: p.marketId,
    side: p.side,
    mode: modAdi(r.skMode),
    rulesVersion: 'SK_1' as const,
    leverage: p.leverage,
    marginUsd: istemciDolari(p.margin),
    collateralUsd: istemciDolari(p.collateral),
    sizeUsd: istemciDolari(p.size),
    qty: p.qty,
    entryPrice: p.entryPrice,
    markAtOpen: p.markAtOpen,
    openedAt: r.openedAt.toISOString(),
    tp: p.tp,
    sl: p.sl,
    trailPct: p.trailPct,
    trailAnchor: p.trailPct == null ? null : p.trailAnchor,
    feeSnapshot: r.feeSnapshot,
    costsSoFar: {
      open: istemciDolari(p.openFee),
      impact: istemciDolari(p.impactFee),
      slipEntry: istemciDolari(p.entrySlippageUsd),
    },
    liqPrice: liq,
    status: r.status,
    /** S2-b' (ekleme): pozisyonun açıldığı klavye (prototip `PositionPanel.tsx:61`); varsayılan yuva Standard +0. Kademe bugünküdür, kaldıraç satırda donmuştur. */
    keyboard: satirKlavyesi(r),
  };
}

/**
 * 1.3 döneminden açık satır (CH_13) — tek liste gereği aynı dizide, kendi
 * formülüyle yaşar (S1-c gözcü dağıtımı). SK_1 kuralının alanları bu satırda
 * YOKTUR ⇒ null (uydurma sayı yok). SÖZLEŞME: DURUM › S1-b.2 satırı.
 */
function ch13Dto(r: Satir) {
  const size = (sayi(r.energyP1x) ?? 0) / 100;
  const entry = sayi(r.deploymentIndex);
  return {
    id: r.id,
    marketId: r.symbol,
    side: dbdenYon(r.side),
    mode: 'classic' as const,
    rulesVersion: 'CH_13' as const,
    leverage: r.powerMultiplier,
    marginUsd: istemciDolari((sayi(r.baseEnergy) ?? 0) / 100),
    collateralUsd: null,
    sizeUsd: istemciDolari(size),
    qty: entry ? size / entry : null,
    entryPrice: entry,
    markAtOpen: null,
    openedAt: r.openedAt.toISOString(),
    tp: sayi(r.takeProfit),
    sl: sayi(r.stopLoss),
    trailPct: null,
    trailAnchor: null,
    feeSnapshot: null,
    costsSoFar: null,
    liqPrice: null,
    status: r.status,
    keyboard: null,
  };
}

/**
 * Kapanış karnesi. Sayılar İMZALANAN kaydın sayılarıdır (yuvarlanmaz):
 * istemci `canonicalTrade` metnini bunlardan AYNEN kurar — `mode` kanonda
 * `play` (Fun) / `craft` (Ranked), `openedAt`/`closedAt` ISO'nun ms'si,
 * `waived=false`. İmza yoksa (K4) üç alan birlikte null.
 */
export function kapanisDto(r: Satir) {
  const { pos, closeMark, d } = satirdanKapanis(r as unknown as KapanmisSatir);
  const t = imzaliKayit(d);
  const k = karne(t, pos.markAtOpen, closeMark);
  const imzali = r.signature != null && r.signatureKeyId != null && r.signatureVersion != null;
  return {
    id: t.id,
    marketId: t.marketId,
    side: t.side,
    mode: modAdi(r.skMode),
    leverage: t.leverage,
    marginUsd: t.margin,
    sizeUsd: t.size,
    entryPrice: t.entryPrice,
    exitPrice: t.exitPrice,
    openedAt: new Date(t.openedAt).toISOString(),
    closedAt: new Date(t.closedAt).toISOString(),
    reason: t.reason,
    payoutUsd: t.payout,
    pnlNetUsd: t.pnlNet,
    pnlPct: t.pnlPct,
    gross: k.gross,
    costs: t.costs,
    breakEvenMovePct: k.breakEvenMovePct,
    movePct: k.movePct,
    atr15m: null,
    signature: imzali ? r.signature : null,
    signatureKeyId: imzali ? r.signatureKeyId : null,
    signatureVersion: imzali ? r.signatureVersion : null,
    /** S2-b' (ekleme): kaydın kaynağı · maliyeti kim ödedi (terminal: cüzdan). */
    source: 'terminal' as const,
    costsGifted: false,
  };
}

// ── S2-b' · First Strike imzalı kayıt (prototip `TradeHistory.tsx:10-18, 74`) ──
/** Strike'ın KARAR 10 dökümü (`strike.rules` › `SonucDokumu`; JSON olarak satırda). */
type StrikeDokumu = {
  exitPrice: number;
  gross: number;
  costs: CostBreakdown;
  pnlNet: number;
  pnlPct: number;
  movePct: number;
  breakEvenMovePct: number;
};

/** SETTLED strike satırının kanon kaydı — imza ve DTO aynı fonksiyondan (aynı sayılar). */
export function strikeKaydiSatirdan(s: Pick<SkStrike, 'id' | 'position' | 'result' | 'closedAt' | 'closeReason'>) {
  const d = s.result as unknown as StrikeDokumu | null;
  if (!d || !s.closedAt) throw new Error(`SkStrike ${s.id} is not settled`);
  return {
    d,
    t: strikeKaydi({
      id: s.id,
      position: s.position as unknown as Position,
      closedAt: s.closedAt.getTime(),
      reason: (s.closeReason ?? 'strike-timer') as CloseReason,
      exitPrice: d.exitPrice,
      pnlNet: d.pnlNet,
      pnlPct: d.pnlPct,
      costs: d.costs,
    }),
  };
}

/**
 * First Strike karnesi — terminal karnesiyle AYNI anahtarlar. `reason`
 * `strike-timer` (süre doldu) ya da `manual`; `source: 'first-strike'`;
 * `costsGifted: true` (strike'ın teminatı ve maliyetleri uyanışın hediyesi,
 * cüzdandan düşmedi). Maliyet sayıları GERÇEK (ücret affı yok, KARAR 3 + 10).
 */
export function strikeKapanisDto(s: SkStrike) {
  const { d, t } = strikeKaydiSatirdan(s);
  const imzali = s.signature != null && s.signatureKeyId != null && s.signatureVersion != null;
  return {
    id: t.id,
    marketId: t.marketId,
    side: t.side,
    mode: 'fun' as const,
    leverage: t.leverage,
    marginUsd: t.margin,
    sizeUsd: t.size,
    entryPrice: t.entryPrice,
    exitPrice: t.exitPrice,
    openedAt: new Date(t.openedAt).toISOString(),
    closedAt: new Date(t.closedAt).toISOString(),
    reason: t.reason,
    payoutUsd: t.payout,
    pnlNetUsd: t.pnlNet,
    pnlPct: t.pnlPct,
    gross: d.gross,
    costs: t.costs,
    breakEvenMovePct: d.breakEvenMovePct,
    movePct: d.movePct,
    atr15m: null,
    signature: imzali ? s.signature : null,
    signatureKeyId: imzali ? s.signatureKeyId : null,
    signatureVersion: imzali ? s.signatureVersion : null,
    source: 'first-strike' as const,
    costsGifted: true,
  };
}

// ── GET /markets ────────────────────────────────────────────────────────────
export async function pazarlar(kaynak: TerminalFiyatKaynagi, now: Date = new Date()) {
  const t = now.getTime();
  try {
    return await Promise.all(
      MARKETS.map(async (m) => {
        const [taze, son] = await Promise.all([kaynak.olc(m.id, t), kaynak.son(m.id)]);
        return {
          id: m.id,
          symbol: m.symbol,
          name: m.name,
          openFeeBps: m.openFeeBps,
          closeFeeBps: m.closeFeeBps,
          borrowPctPerHour: m.borrowPctPerHour,
          slippageBps: m.slippageBps,
          impactUsdPerBps: m.impactUsdPerBps,
          feed: {
            status: taze ? ('live' as const) : ('offline' as const),
            ageMs: son ? Math.max(0, t - son.at) : null,
            price: son?.price ?? null,
          },
        };
      }),
    );
  } catch {
    throw new HttpError(503, 'Price store is not reachable', undefined, 'FEED_UNAVAILABLE');
  }
}

// ── POST /quote ─────────────────────────────────────────────────────────────
// sk-craft-kulvar: tek yüklem `terminal.kapi` › `rankedAcikMi` (bugün false = K2); kesimin Craft kulvarı aynı kapıyı okur.
async function modKapisi(mode: TerminalModu): Promise<void> {
  if (mode === 'ranked' && !(await rankedAcikMi())) throw rankedKapali();
}

/** Teminat tamsayı cent'e iner (defter cent tutar); kural o cent'le hesaplar. */
const centTeminat = (margin: number) => usdToP1x(margin) / 100;

export async function kotasyon(uid: string, b: KotasyonGovdesi, kaynak: TerminalFiyatKaynagi, now: Date = new Date()) {
  await hesapVarMi(uid);
  // S2-b': kaldıraç kuşanılmış klavyeden; deneme klavyesi Ranked'e giremez (önce sorulur).
  const kb = await kusanilmisKlavye(uid, now);
  if (modKlavyeSorunu(b.mode, kb)) throw denemeRankedde();
  await modKapisi(b.mode);
  const market = MARKET_BY_ID[b.marketId as MarketId];
  const f = await kaynak.olc(market.id, now.getTime());
  if (!f) throw fiyatYok(market.id);
  const leverage = klavyeKaldiraci(kb);
  const margin = centTeminat(b.margin);
  const q = quote(market, b.side, margin, leverage, f.price);
  // KARAR 161 (a): çıkış kayması da açmadan önce söylenir (yalnız ekleme; `quote` ve para yolu aynen).
  const exitSlippageUsd = cikisKaymasiTahminiUsd(market, b.side, margin, leverage, f.price);
  const battery: Batarya = funBataryasi(leverage);
  return { ...q, exitSlippageUsd, leverage, battery, markPrice: f.price, priceAt: new Date(f.at).toISOString(), keyboard: klavyeOzeti(kb) };
}

/**
 * Maç pozisyonunun kaldıracı — maçın başında donmuş anlık görüntü (Server-3
 * birleşimi, 2026-10-02): FOCUS seansın `leverage`ı (S5-a′ `odakKaldiraci`),
 * DUEL oyuncunun tarafı (S5-c′ `duelloKaldiraci`). Kuşanılı klavyeyi maç
 * ortasında değiştirmek kaldıracı değiştirmez. ROYALE koltuğun anlık
 * görüntüsü (`royaleKaldiraci`, 2026-10-02; düelloyla aynı kural). Satır yoksa Fun 1,0×.
 */
async function macKaldiraci(uid: string, mac: MacBaglami): Promise<number> {
  if (mac.context === 'FOCUS') return (await odakKaldiraci(mac.matchId)) ?? FUN_KALDIRACI;
  if (mac.context === 'DUEL') return (await duelloKaldiraci(mac.matchId, uid)) ?? FUN_KALDIRACI;
  return (await royaleKaldiraci(mac.matchId, uid)) ?? FUN_KALDIRACI;
}

// ── POST /positions ─────────────────────────────────────────────────────────
export async function pozisyonAc(
  uid: string,
  b: AcilisGovdesi,
  kaynak: TerminalFiyatKaynagi,
  now: Date = new Date(),
): Promise<{ yeni: boolean; dto: ReturnType<typeof pozisyonDto> }> {
  await hesapVarMi(uid);

  // Aynı clientKey → aynı satır (ağ tekrarı ikinci pozisyon açmaz).
  const onceki = await prisma.activeMission.findUnique({ where: { userId_clientKey: { userId: uid, clientKey: b.clientKey } }, include: KLAVYELI });
  if (onceki) return { yeni: false, dto: pozisyonDto(onceki, now.getTime()) };

  // S2-b': terminal açılışı kuşanılmış klavyeyle. Maç pozisyonu varsayılan YUVADA
  // kalır (klavyenin maç dışı tek açık pozisyonunu doldurmaz); kaldıracı maçın
  // anlık görüntüsünden (`macKaldiraci`).
  const kb = b.matchId ? null : await kusanilmisKlavye(uid, now);
  if (modKlavyeSorunu(b.mode, kb)) throw denemeRankedde();
  await modKapisi(b.mode);
  const market = MARKET_BY_ID[b.marketId as MarketId];
  // M4 · S5-c: maç bağlamı — piyasa maçın piyasasıdır; teminat cüzdandan değil maç bankrolundan.
  const mac: MacBaglami | null = b.matchId ? await macBaglami(uid, b.matchId, now) : null;
  if (mac && mac.market !== market.id) {
    // KARAR 85 (Blok 136): istemci "Bu maç {{market}} üzerinde oynanıyor." der — açılan yalnız maçın piyasa adı.
    throw istemciHatasi(409, `This match is played on ${mac.market}`, { marketId: mac.market }, 'MATCH_MARKET');
  }
  const f = await kaynak.olc(market.id, now.getTime());
  if (!f) throw fiyatYok(market.id);

  const tp = b.tp ?? null;
  const sl = b.sl ?? null;
  const trailPct = b.trailPct ?? null;
  const sorun = tetikSorunu(b.side, f.price, tp, sl, trailPct);
  if (sorun) throw tetikGecersiz(sorun);

  const margin = centTeminat(b.margin);
  const id = randomUUID();
  // Server-3 birleşimi: maç pozisyonu maçın DONMUŞ kaldıracıyla açılır (batarya maç
  // girişinde o kaldıraçla alındı); maç dışı açılış kuşanılmış klavyeden (S2-b').
  const leverage = mac ? await macKaldiraci(uid, mac) : klavyeKaldiraci(kb);
  const keyboardId = kb?.id ?? VARSAYILAN_KLAVYE;
  const pos = openPosition({
    id,
    market,
    side: b.side,
    margin,
    leverage,
    markPrice: f.price,
    now: now.getTime(),
    keyboardId,
    mode: 'play',
    tp,
    sl,
    trailPct,
  });
  if (!(pos.collateral > 0)) {
    throw istemciHatasi(422, 'Margin does not cover the opening costs', { field: 'margin' }, 'MARGIN_TOO_SMALL');
  }
  const gold = funBataryasi(leverage).gold;

  try {
    await prisma.$transaction(async (tx) => {
      // Maç kapısı kilidin ALTINDA yeniden okunur (yarış onarımı 2026-09-30): yukarıdaki
      // `macBaglami` okuması ile bu transaction arasında maç bitebilir. Sıra: maç → MemoryCore.
      if (mac) await macKilidi(tx, uid, mac, now);
      // Para yolunun kilidi: aynı oyuncunun açılışları burada sıraya girer.
      await tx.$queryRaw`SELECT 1 FROM "MemoryCore" WHERE "userId" = ${uid} FOR UPDATE`;
      if (mac) {
        // M4 · S5-c — MAÇ DALI (not §3.1): maç başına tek açık; teminat maç
        // nakdinden (bankrol − Σ teminat + Σ ödeme); cüzdana ve bataryaya
        // DOKUNULMAZ (maç girişinde alındı). Kalan nakit < 1 $ ise açılamaz.
        const macAcik = await tx.activeMission.findFirst({ where: { userId: uid, matchId: mac.matchId, status: 'OPEN' }, select: { id: true } });
        if (macAcik) throw istemciHatasi(409, 'You already have an open position in this match', { positionId: macAcik.id }, 'POSITION_OPEN');
        const nakit = await macNakdi(tx, uid, mac.matchId, mac.bankrollP1x);
        if (nakit < EN_AZ_TEMINAT_P1X || usdToP1x(margin) > nakit) {
          throw new HttpError(402, 'Not enough of your match stake left for this margin', { availableUsd: Math.max(0, nakit) / 100 }, 'NO_FUNDS');
        }
        const alanlar = pozisyondanSatir(pos, market, b.clientKey);
        await tx.activeMission.create({
          data: {
            id,
            userId: uid,
            source: 'SK_TERMINAL',
            ...alanlar,
            feeSnapshot: Prisma.DbNull,
            matchContext: mac.context,
            matchId: mac.matchId,
          },
        });
        await kesinJsonYaz(tx, 'ActiveMission', id, { feeSnapshot: alanlar.feeSnapshot });
        return;
      }
      // S2-b': kuşanılı klavye kilit altında yeniden okunur (FOR SHARE: forge/kuşanma
      // bu transaction bitene dek bekler). Arada değiştiyse kotasyonun kaldıracı yanlış olurdu.
      const kilitli = kb ? await kusanilmisKilitli(tx, uid, now) : null;
      if (kb && (kilitli?.id !== kb.id || kilitli.tier !== kb.tier || kilitli.plus !== kb.plus)) throw klavyeDegisti();
      // S1-h30: Classic'in SK_1 satırı (kaynak MARKETPLACE, SK klavyesi yok)
      // bu yuvayı DOLDURMAZ — Classic'in çoklu pozisyonu klavyeye bağlı değil
      // (not §3.5). Kural yalnız terminalin kendi satırlarını sayar.
      // Server-3 birleşimi: maç pozisyonu da yuvayı doldurmaz (`matchId: null`) — maç
      // bankrolundan açılır, bataryası maç girişinde alındı; kuşanma ekranı
      // (`kusanma.service` › `acikPozisyonlar`) aynı yuvayı aynı kuralla gösterir.
      const acik = await tx.activeMission.findFirst({
        where: { userId: uid, rulesVersion: 'SK_1', source: 'SK_TERMINAL', status: 'OPEN', matchId: null, ...klavyeYuvasiKosulu(keyboardId) },
        select: { id: true },
      });
      if (acik) throw istemciHatasi(409, 'This keyboard already has an open position', { positionId: acik.id }, 'POSITION_OPEN');

      try {
        await consumeUserItemByCode(tx, uid, 'GOLD', gold);
      } catch (e) {
        if (e instanceof HttpError && (e.code === 'INSUFFICIENT_GOLD' || e.statusCode === 404)) {
          throw istemciHatasi(409, `Not enough gold to load the battery (${gold})`, { gold }, 'NO_BATTERY');
        }
        throw e;
      }
      try {
        await applyMutationTx(tx, {
          userId: uid,
          kind: 'SK_POSITION_OPEN',
          source: 'GAMEPLAY',
          deltaP1x: -usdToP1x(margin),
          idempotencyKey: `sk-pos-open:${id}`,
          refId: id,
          pool: 'MAIN',
          description: `SK terminal open ${market.id} ${b.side} $${margin} ${leverage}x (battery ${gold} gold)`,
        });
      } catch (e) {
        if (e instanceof HttpError && e.code === 'INSUFFICIENT_USD') {
          throw new HttpError(402, 'Not enough virtual dollars for this margin', undefined, 'NO_FUNDS');
        }
        throw e;
      }
      const alanlar = pozisyondanSatir(pos, market, b.clientKey);
      await tx.activeMission.create({
        data: {
          id,
          userId: uid,
          source: 'SK_TERMINAL',
          ...alanlar,
          feeSnapshot: Prisma.DbNull,
        },
      });
      // `feeSnapshot` kapanış imzasına ve PnL'e girer (`terminal.adapter` › `anlikOku`) →
      // HAM `::jsonb`; Prisma Json yazımı double'ı 16 haneye kırpar (DENETIM-PRISMA-JSON-2026-10-02 › C).
      await kesinJsonYaz(tx, 'ActiveMission', id, { feeSnapshot: alanlar.feeSnapshot });
    });
  } catch (e) {
    // Aynı clientKey ile eşzamanlı iki istek: kaybedenin parası geri sarıldı.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      const kazanan = await prisma.activeMission.findUnique({
        where: { userId_clientKey: { userId: uid, clientKey: b.clientKey } },
        include: KLAVYELI,
      });
      if (kazanan) return { yeni: false, dto: pozisyonDto(kazanan, now.getTime()) };
    }
    throw e;
  }
  const s = await prisma.activeMission.findUniqueOrThrow({ where: { id }, include: KLAVYELI });
  terminalOlayiYayinla('CREATED', s);
  // Server-3 birleşimi (KARAR 3 · arşiv KARAR 23 "biten deneyim tek Daily Streak'i
  // tetikler"): maç pozisyonu seriyi AYRICA işlemez — maçın kendisi tek tetiktir
  // (düello/royale bitişi `m4.seri`, odak seansı başlangıcı `lfk.service`).
  if (!mac) await seriyiIsle(uid, id);
  return { yeni: true, dto: pozisyonDto(s, now.getTime()) };
}

/**
 * S2-b' · M2 notu :129 — "SK pozisyon açılışı … SK ucu kendi
 * `recordActivity(…, 'EXECUTE')` çağrısını yapar" (prototip `OrderPanel.tsx:118`
 * `markStreak`). CH'nin tek seri sayacı; gün başına tek artış servisin kuralı.
 * Forge/manip kalıbı: transaction DIŞINDA, kendi transaction'ında; seri hatası
 * açılışı geri almaz, yalnız günlüğe yazılır (sayı uydurulmaz).
 */
async function seriyiIsle(uid: string, positionId: string): Promise<void> {
  try {
    await recordActivity(uid, 'EXECUTE');
  } catch (error) {
    logger.warn('sk-terminal:streak_failed', { positionId, error: String((error as Error)?.message ?? error) });
  }
}

// ── GET /positions ──────────────────────────────────────────────────────────
export async function pozisyonlar(uid: string, now: Date = new Date()) {
  await hesapVarMi(uid);
  const satirlar = await prisma.activeMission.findMany({
    // M4 · S5-c: maç pozisyonları (matchId) terminal listesinde YOK (not §3.1) — maç ekranı gösterir.
    where: { userId: uid, status: 'OPEN', matchId: null },
    orderBy: { openedAt: 'desc' },
    include: KLAVYELI,
  });
  return { open: satirlar.map((r) => pozisyonDto(r, now.getTime())) };
}

async function acikSk1(uid: string, id: string): Promise<Satir> {
  const r = await prisma.activeMission.findFirst({ where: { id, userId: uid, rulesVersion: 'SK_1' } });
  if (!r) throw bulunamadi();
  return r;
}

// ── PATCH /positions/:id/triggers ───────────────────────────────────────────
export async function tetikleriGuncelle(
  uid: string,
  id: string,
  b: TetikGovdesi,
  kaynak: TerminalFiyatKaynagi,
  now: Date = new Date(),
) {
  await hesapVarMi(uid);
  const r = await acikSk1(uid, id);
  if (r.status !== 'OPEN') throw bulunamadi();
  const p = satirdanPozisyon(r);
  const f = await kaynak.olc(p.marketId, now.getTime());
  if (!f) throw fiyatYok(p.marketId);

  const tp = b.tp === undefined ? p.tp : b.tp;
  const sl = b.sl === undefined ? p.sl : b.sl;
  const trailPct = b.trailPct === undefined ? p.trailPct : b.trailPct;
  // Yalnız DEĞİŞEN alan denetlenir: duran eski seviye, fiyat ona yaklaştı diye reddedilmez.
  const sorun = tetikSorunu(
    p.side,
    f.price,
    b.tp === undefined ? null : tp,
    b.sl === undefined ? null : sl,
    b.trailPct === undefined ? null : trailPct,
  );
  if (sorun) throw tetikGecersiz(sorun);

  // Trail ilk kez konunca çapa = şimdiki tik; kaldırılınca çapa da gider.
  // Trail AYNI kalıyorsa çapa YAZILMAZ: gözcü onu okumamızla yazmamız
  // arasında ileri taşımış olabilir (ratchet geri gitmez).
  const trailDegisti = b.trailPct !== undefined && trailPct !== p.trailPct;
  const cipa = trailPct == null ? null : p.trailPct == null ? f.price : p.trailAnchor;
  const u = await prisma.activeMission.updateMany({
    where: { id, status: 'OPEN' },
    data: {
      takeProfit: tp == null ? null : tp.toFixed(6),
      stopLoss: sl == null ? null : sl.toFixed(6),
      trailPct: trailPct == null ? null : trailPct.toFixed(6),
      ...(trailDegisti ? { trailAnchor: cipa == null ? null : cipa.toFixed(6) } : {}),
    },
  });
  if (u.count === 0) {
    throw istemciHatasi(409, 'The position closed before the change', { positionId: id }, 'POSITION_STATE_CHANGED');
  }
  const guncel = await prisma.activeMission.findUniqueOrThrow({ where: { id }, include: KLAVYELI });
  terminalOlayiYayinla('UPDATED', guncel);
  return pozisyonDto(guncel, now.getTime());
}

// ── Kapanış (manuel uç · gözcü · "hepsini kapat" · Classic tekli kapanış: TEK yol) ──
/**
 * OPEN → CLOSED koşullu yazma sahiplenmedir: gözcü ile manuel kapanış
 * yarışırsa yalnız biri yazar (öteki `null` alır). Ödeme aynı transaction'da,
 * `sk-pos-close:<id>` anahtarıyla — ikinci kez ödenmez. Kayıt defterden
 * kurulur ve (anahtar varsa) aynı transaction'da imzalanır. Commit'ten SONRA
 * `activeMissions:change` CLOSED yayını (WS karnesi + gözcü/worker haritası).
 *
 * `craftedP1x` = net (ödeme − teminat), P1X: 1.3 okuyucuları (Activity,
 * True Position, `positionClosedDetail.pnl`) aynı satırdan aynı neti görür.
 * `closeKey` yalnız terminalin manuel ucundan gelir; öteki yollar null yazar.
 * Classic satırı (S1-h30) commit sonrası 1.3'ün kapanış yan etkilerini alır
 * (`terminal.klasik.kapanis`); `toplu` = "hepsini kapat" (seri yok, TrueMind
 * tek agrege tik çağıranda).
 */
export async function pozisyonuKapat(
  id: string,
  price: number,
  now: Date,
  reason: TerminalKapanisSebebi,
  closeKey: string | null = null,
  toplu = false,
): Promise<Satir | null> {
  const kapanmis = await kapanisTransaction(id, price, now, reason, closeKey);
  if (kapanmis) {
    terminalOlayiYayinla('CLOSED', kapanmis);
    // KARAR 162 (a)+(e): kapanış / kâr al / zarar durdur bildiriminin `{{price}}`'ı DOLUM
    // (SK kapanış cevabının `exitPrice`'ı); şablon metni değişmez. Kurulamazsa mark (log'lu).
    klasikKapanisYanEtkileri(kapanmis, reason, klasikSatirMi(kapanmis) ? (klasikCikisDolumu(kapanmis) ?? price) : price, toplu);
  }
  return kapanmis;
}

/**
 * KARAR 162 (b): Classic yüzeylerin «kapanış» sayısı = DOLUM. Kapanmış SK_1
 * satırında `satirdanKapanis().d.exitPrice` — SK kapanış cevabının (`kapanisDto`)
 * `exitPrice`'ı ile AYNI sayı (aynı fonksiyon). SK_1 olmayan (1.3, kaymasız)
 * ya da kapanmamış satırda null: alan yazılmaz, istemci `closePrice`'a düşer.
 * `closePrice` kolonu ve anlamı (mark tiki) DEĞİŞMEZ: gözcü, likidasyon,
 * Reckoning ve 1.3 okuyucuları onu aynen okur.
 */
export function klasikCikisDolumu(r: {
  id?: unknown;
  rulesVersion?: unknown;
  status?: unknown;
  closePrice?: unknown;
  closedAt?: unknown;
}): number | null {
  if (r.rulesVersion !== 'SK_1' || r.status !== 'CLOSED' || r.closePrice == null || r.closedAt == null) return null;
  try {
    const dolum = satirdanKapanis(r as unknown as KapanmisSatir).d.exitPrice;
    return Number.isFinite(dolum) ? dolum : null;
  } catch (err) {
    logger.error('sk-terminal:klasik.exit_fill_failed', { positionId: r.id, err: String(err) });
    return null;
  }
}

function kapanisTransaction(
  id: string,
  price: number,
  now: Date,
  reason: TerminalKapanisSebebi,
  closeKey: string | null,
): Promise<Satir | null> {
  return prisma.$transaction(async (tx) => {
    const r = await tx.activeMission.findUnique({ where: { id } });
    if (!r || r.status !== 'OPEN' || r.rulesVersion !== 'SK_1') return null;
    const pos = satirdanPozisyon(r);
    const t = closePosition(pos, price, now.getTime(), reason as CloseReason);
    // KARAR 160 (a): ödeme cent'e AŞAĞI (alt-cent ücret ve zarar oyuncunun lehine kaybolmaz).
    const odemeP1x = kapanisOdemesiAsagiP1x(t.payout);
    const w = await tx.activeMission.updateMany({
      where: { id, status: 'OPEN' },
      data: {
        status: 'CLOSED',
        closedAt: now,
        closePrice: price.toFixed(6),
        closeReason: sebeptenDb(reason),
        costBorrowP1x: pozisyonP1x(t.costs.borrow),
        costCloseP1x: pozisyonP1x(t.costs.close),
        costSlipExitP1x: pozisyonP1x(pos.qty * Math.abs(price - t.exitPrice)),
        payoutP1x: String(odemeP1x),
        craftedP1x: new Prisma.Decimal(odemeP1x).minus(r.baseEnergy),
        closeClientKey: closeKey,
        // M2 geçişi: M2 öncesi satırın `'std-default'`i null'a yazılır (ikisi de varsayılan
        // yuva, `klavyeRefi`). Aşağıdaki imza yazması bu transaction'ın kendi satır sürümünü
        // günceller; Postgres o sürümde FK'yi (NOT VALID olsa da) yeniden denetler ve eski
        // değer kapanışı düşürürdü (ölçüldü: P2003).
        ...(r.keyboardRef !== null && klavyeRefi(r.keyboardRef) === null ? { keyboardRef: null } : {}),
      },
    });
    if (w.count === 0) return null;

    // M4 · S5-c — MAÇ DALI: ödeme cüzdana DEĞİL maç nakdine yazılır (satırın
    // `payoutP1x`i nakdin kaynağıdır); bankrol maç bitince MAIN'e döner.
    if (r.matchId) {
      const kapanmisMac = await tx.activeMission.findUniqueOrThrow({ where: { id } });
      const imzaMac = kaydiImzalaVarsa(imzaliKayit(satirdanKapanis(kapanmisMac as unknown as KapanmisSatir).d));
      if (!imzaMac) return kapanmisMac;
      return tx.activeMission.update({ where: { id }, data: imzaMac });
    }

    await applyMutationTx(tx, {
      userId: r.userId,
      kind: 'SK_POSITION_CLOSE',
      source: 'GAMEPLAY',
      deltaP1x: odemeP1x,
      idempotencyKey: `sk-pos-close:${id}`,
      refId: id,
      pool: 'MAIN',
      description: `SK terminal close ${pos.marketId} ${pos.side} (${reason}) payout $${odemeP1x / 100}`,
    });

    const kapanmis = await tx.activeMission.findUniqueOrThrow({ where: { id } });
    const imza = kaydiImzalaVarsa(imzaliKayit(satirdanKapanis(kapanmis as unknown as KapanmisSatir).d));
    if (!imza) return kapanmis;
    return tx.activeMission.update({ where: { id }, data: imza });
  });
}

// ── POST /positions/:id/close ───────────────────────────────────────────────
/**
 * Pozisyon zaten kapalıysa: AYNI `clientKey` ile kapanmışsa aynı karne 200
 * (istemcinin tekrarı); başka bir yol (gözcü, "hepsini kapat", Classic)
 * kapattıysa 409 `POSITION_STATE_CHANGED {reason}` — istemci aynı kaydı
 * `GET /trades`ten alır. (S1-b.2 sapma iii kapandı: ayrım artık sebep değil
 * anahtar; "hepsini kapat" da MANUAL yazar ama anahtarsızdır.)
 */
export async function pozisyonuKapatUc(
  uid: string,
  id: string,
  clientKey: string,
  kaynak: TerminalFiyatKaynagi,
  now: Date = new Date(),
) {
  await hesapVarMi(uid);
  const r = await acikSk1(uid, id);
  const kapaliyken = (s: Satir) => {
    if (s.closeClientKey != null && s.closeClientKey === clientKey) return kapanisDto(s);
    throw istemciHatasi(409, 'The position was closed elsewhere', { positionId: id, reason: s.closeReason }, 'POSITION_STATE_CHANGED');
  };
  if (r.status !== 'OPEN') return kapaliyken(r);

  const p = satirdanPozisyon(r);
  const f = await kaynak.olc(p.marketId, now.getTime());
  if (!f) throw fiyatYok(p.marketId); // pozisyon açık kalır

  const kapanmis = await pozisyonuKapat(id, f.price, now, 'manual', clientKey);
  if (kapanmis) return kapanisDto(kapanmis);
  return kapaliyken(await prisma.activeMission.findUniqueOrThrow({ where: { id } }));
}

// ── 1.3 yollarından SK_1 kapanışı ("hepsini kapat" · Classic tekli kapanış) ──
/**
 * Tek liste gereği Classic'in "hepsini kapat"ı ve tekli kapanışı SK_1
 * satırını da görür; formül SK'nindir (not §4.4). Fiyat yalnız canlı tik:
 * tik yoksa o satır AÇIK kalır (`atlanan`), yedek fiyat okunmaz (FK6JTC1W).
 */
export async function sk1SatirlariniKapat(
  satirlar: Satir[],
  kaynak: TerminalFiyatKaynagi,
  now: Date = new Date(),
): Promise<{ kapanan: Satir[]; atlanan: Array<{ id: string; sebep: 'PRICE_OFFLINE' | 'ALREADY_CLOSED' }> }> {
  const kapanan: Satir[] = [];
  const atlanan: Array<{ id: string; sebep: 'PRICE_OFFLINE' | 'ALREADY_CLOSED' }> = [];
  for (const r of satirlar) {
    if (r.rulesVersion !== 'SK_1') continue;
    const f = await kaynak.olc(r.symbol as MarketId, now.getTime());
    if (!f) {
      atlanan.push({ id: r.id, sebep: 'PRICE_OFFLINE' });
      continue;
    }
    const k = await pozisyonuKapat(r.id, f.price, now, 'manual', null, true);
    if (k) kapanan.push(k);
    else atlanan.push({ id: r.id, sebep: 'ALREADY_CLOSED' });
  }
  if (atlanan.length) logger.warn('sk-terminal:bulk_close.skipped', { atlanan });
  return { kapanan, atlanan };
}

// ── GET /trades ─────────────────────────────────────────────────────────────
/**
 * İmzalı işlem defteri. S2-b': uyanışın First Strike'ları (SETTLED `SkStrike`)
 * terminal kapanışlarıyla AYNI listede, aynı sırada (`closedAt` azalan, eşitlikte
 * id azalan). İmleç iki tablodan birinin id'sidir; sayfa iki sıralı listenin
 * birleşimidir (her tablodan en çok `limit + 1`, DB sırası korunur).
 * `monthCostsUsd` cüzdanın ÖDEDİĞİ maliyettir: First Strike'ın maliyeti
 * hediyedir (`costsGifted`), sayılmaz.
 */
export async function islemler(uid: string, cursor: string | undefined, limit = 20, now: Date = new Date()) {
  await hesapVarMi(uid);
  const terminalNerede = { userId: uid, rulesVersion: 'SK_1' as const, status: 'CLOSED' as const, matchId: null }; // M4 · S5-c: maç işlemleri terminal defterinde değil
  const strikeNerede = { userId: uid, status: SkStrikeDurum.SETTLED };
  let sonra: { OR: Array<Record<string, unknown>> } | Record<string, never> = {};
  if (cursor) {
    const c =
      (await prisma.activeMission.findFirst({ where: { ...terminalNerede, id: cursor }, select: { id: true, closedAt: true } })) ??
      (await prisma.skStrike.findFirst({ where: { ...strikeNerede, id: cursor }, select: { id: true, closedAt: true } }));
    // Bilinmeyen imleç: Prisma imleci gibi boş sayfa (uydurma konum yok).
    if (!c?.closedAt) return { items: [], next: null, monthCostsUsd: await ayMaliyeti(uid, now) };
    sonra = { OR: [{ closedAt: { lt: c.closedAt } }, { closedAt: c.closedAt, id: { lt: c.id } }] };
  }
  const [terminal, strike] = await Promise.all([
    prisma.activeMission.findMany({
      where: { ...terminalNerede, ...sonra },
      orderBy: [{ closedAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    }),
    prisma.skStrike.findMany({
      where: { ...strikeNerede, ...sonra },
      orderBy: [{ closedAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    }),
  ]);
  // İki sıralı listenin birleşimi; eşit anda terminal önce (DB sırası tablolar içinde korunur).
  const satirlar: Array<{ id: string; dto: () => ReturnType<typeof kapanisDto> | ReturnType<typeof strikeKapanisDto> }> = [];
  let i = 0;
  let j = 0;
  while (satirlar.length < limit + 1 && (i < terminal.length || j < strike.length)) {
    const t = terminal[i];
    const s = strike[j];
    if (t && (!s || (t.closedAt as Date).getTime() >= (s.closedAt as Date).getTime())) {
      satirlar.push({ id: t.id, dto: () => kapanisDto(t) });
      i++;
    } else {
      satirlar.push({ id: s.id, dto: () => strikeKapanisDto(s) });
      j++;
    }
  }
  const sayfa = satirlar.slice(0, limit);
  return {
    items: sayfa.map((x) => x.dto()),
    next: satirlar.length > limit ? sayfa[sayfa.length - 1].id : null,
    monthCostsUsd: await ayMaliyeti(uid, now),
  };
}

async function ayMaliyeti(uid: string, now: Date): Promise<number> {
  const ay = await prisma.activeMission.aggregate({
    where: { userId: uid, rulesVersion: 'SK_1', status: 'CLOSED', matchId: null, closedAt: { gte: new Date(ayBasi(now.getTime())) } },
    _sum: {
      costOpenP1x: true,
      costImpactP1x: true,
      costSlipEntryP1x: true,
      costBorrowP1x: true,
      costCloseP1x: true,
      costSlipExitP1x: true,
    },
  });
  const toplamP1x = Object.values(ay._sum).reduce<number>((n, v) => n + (sayi(v) ?? 0), 0);
  return istemciDolari(toplamP1x / 100);
}

// ── GET /flow ───────────────────────────────────────────────────────────────
/**
 * Anonim akış eşiği — TEK DEĞİŞKEN `sk-akis/akis.rules` (M3-S4-D, kaynak izi
 * `EPMAMFDP`: başlangıç paketi × Fun kaldıracı ÷ 10 = bugün 1.000 $, `≥`).
 * M1-D'nin 1.000.000 $'ı bugünkü 10.000 $ kapasiteyle ulaşılamazdı. Bu uç
 * (M1-D sözleşmesi, iOS I-d `SKAkisPaneli`) aynen kalır; yeni ortak sözleşme
 * `/sk/flow` (web + iOS). I4-D paneli `/sk/flow`a bağlar.
 */
export { AKIS_ESIK_USD, AKIS_PENCERE_MS };

export async function akis(now: Date = new Date()) {
  const bas = new Date(now.getTime() - AKIS_PENCERE_MS);
  const esikP1x = String(usdToP1x(AKIS_ESIK_USD));
  const [acilislar, likidasyonlar] = await Promise.all([
    prisma.activeMission.findMany({
      // S1-h30: yalnız Fun/Ranked (Classic akışa girmez — `sk-akis` `SK_SATIRI` ile aynı kural).
      where: { rulesVersion: 'SK_1', skMode: { not: null }, openedAt: { gte: bas, lte: now }, energyP1x: { gte: esikP1x } },
      select: { id: true, side: true, symbol: true, energyP1x: true, openedAt: true },
    }),
    prisma.activeMission.findMany({
      where: { rulesVersion: 'SK_1', skMode: { not: null }, status: 'CLOSED', closeReason: 'LIQUIDATION', closedAt: { gte: bas, lte: now } },
      select: { id: true, side: true, symbol: true, energyP1x: true, closedAt: true },
    }),
  ]);
  const boyut = (x: { toString(): string }) => (sayi(x) ?? 0) / 100;
  const items = [
    ...acilislar.map((r) => ({ id: `o-${r.id}`, kind: 'open' as const, side: dbdenYon(r.side), marketId: r.symbol, sizeUsd: istemciDolari(boyut(r.energyP1x)), at: r.openedAt })),
    ...likidasyonlar
      .filter((r) => boyut(r.energyP1x) >= AKIS_ESIK_USD)
      .map((r) => ({ id: `l-${r.id}`, kind: 'liquidation' as const, side: dbdenYon(r.side), marketId: r.symbol, sizeUsd: istemciDolari(boyut(r.energyP1x)), at: r.closedAt as Date })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .map((x) => ({ ...x, at: x.at.toISOString() }));
  const liq10m = { longs: 0, shorts: 0 };
  for (const r of likidasyonlar) {
    if (dbdenYon(r.side) === 'long') liq10m.longs += boyut(r.energyP1x);
    else liq10m.shorts += boyut(r.energyP1x);
  }
  return { items, liq10m: { longs: istemciDolari(liq10m.longs), shorts: istemciDolari(liq10m.shorts) } };
}

// ── GET /board (Fun) · GET /lanes (Ranked) ──────────────────────────────────
type Kapanis = { userId: string; symbol: string; baseEnergy: Prisma.Decimal; payoutP1x: Prisma.Decimal | null; closedAt: Date | null };

/** Oyuncu başına net PnL % = Σ net / Σ teminat (bakiye anlık görüntüsü yok; DURUM'da yazılı). */
function oyuncuOzeti(satirlar: Kapanis[]) {
  const m = new Map<string, { pnl: number; margin: number; son: Kapanis }>();
  for (const s of satirlar) {
    const margin = (sayi(s.baseEnergy) ?? 0) / 100;
    const pnl = (sayi(s.payoutP1x) ?? 0) / 100 - margin;
    const o = m.get(s.userId) ?? { pnl: 0, margin: 0, son: s };
    o.pnl += pnl;
    o.margin += margin;
    if ((s.closedAt?.getTime() ?? 0) >= (o.son.closedAt?.getTime() ?? 0)) o.son = s;
    m.set(s.userId, o);
  }
  return m;
}

export const TAHTA_SATIR = 20;

const varsayilanKaynak = terminalFiyatKaynagi();

/**
 * S2-b' — oyuncuların ŞU ANKİ canlı durumu (tahta satırı + kopya ucu tek
 * yoldan): en son açtıkları Fun pozisyonu (maç dışı), o pozisyonun klavyesi,
 * gizlilikleri ve piyasanın taze tiki. Fiyat okunamazsa PnL null.
 */
async function canliDurumlar(ids: string[], kaynak: TerminalFiyatKaynagi, now: Date): Promise<Map<string, TahtaCanli>> {
  if (ids.length === 0) return new Map();
  const [acik, gizlilik] = await Promise.all([
    prisma.activeMission.findMany({
      where: { userId: { in: ids }, rulesVersion: 'SK_1', skMode: 'FUN', status: 'OPEN', matchId: null },
      orderBy: [{ openedAt: 'desc' }, { id: 'desc' }],
      include: KLAVYELI,
    }),
    prisma.skTerminalPrivacy.findMany({ where: { userId: { in: ids } } }),
  ]);
  const enSon = new Map<string, KlavyeliSatir>();
  for (const r of acik) if (!enSon.has(r.userId)) enSon.set(r.userId, r);
  const gizli = new Map<string, Gizlilik>(gizlilik.map((g) => [g.userId, { hideLive: g.hideLive, blockCopy: g.blockCopy }]));
  const pazarlar = [...new Set([...enSon.values()].map((r) => r.symbol as MarketId))];
  const fiyat = new Map<MarketId, number | null>();
  await Promise.all(
    pazarlar.map(async (m) => {
      try {
        fiyat.set(m, (await kaynak.olc(m, now.getTime()))?.price ?? null);
      } catch {
        fiyat.set(m, null); // fiyat deposu okunamıyor: PnL null, uydurulmaz
      }
    }),
  );
  const sonuc = new Map<string, TahtaCanli>();
  for (const id of ids) {
    const r = enSon.get(id) ?? null;
    let pos: Position | null = null;
    try {
      pos = r ? satirdanPozisyon(r) : null;
    } catch (e) {
      logger.error('sk-terminal:board.row_unreadable', { positionId: r?.id, err: String(e) });
    }
    const kb = r?.skKeyboard ? terminalKlavyesi(r.skKeyboard) : null;
    sonuc.set(id, tahtaCanli(gizli.get(id) ?? GIZLILIK_YOK, pos, kb, pos ? (fiyat.get(pos.marketId) ?? null) : null, now.getTime()));
  }
  return sonuc;
}

/**
 * Fun tahtası (prototip `BoardPanel.tsx`). Sıralama DEĞİŞMEDİ: bugün Fun işlem
 * kapatanlar, gün PnL'i ÷ teminat. S2-b': `marketId` artık oyuncunun ŞU AN
 * tuttuğu pozisyonun piyasası ya da null (flat / gizli) — "son kapanan sembol"
 * anlamı kalktı. Ekler: `side`, `state` (live · flat · hidden), `position`
 * (giriş · kaldıraç · kademe+plus · yaş · PnL%), `copyable`, `keyboard`
 * (oyuncunun kuşanılı klavyesi; yoksa null).
 */
export async function tahta(uid: string, now: Date = new Date(), kaynak: TerminalFiyatKaynagi = varsayilanKaynak) {
  await hesapVarMi(uid);
  const satirlar = await prisma.activeMission.findMany({
    where: { rulesVersion: 'SK_1', skMode: 'FUN', status: 'CLOSED', matchId: null, closedAt: { gte: new Date(gunBasi(now.getTime())), lte: now } }, // M4 · S5-c: maçlar arena tahtasında
    select: { userId: true, symbol: true, baseEnergy: true, payoutP1x: true, closedAt: true },
  });
  const ozet = oyuncuOzeti(satirlar);
  const kullanicilar = await prisma.user.findMany({
    where: { id: { in: [...ozet.keys()] } },
    select: { id: true, username: true },
  });
  const ad = new Map(kullanicilar.map((u) => [u.id, u.username]));
  const sirali = [...ozet.entries()]
    .map(([id, o]) => ({ id, handle: ad.get(id) ?? '', pnlPct: o.margin > 0 ? (o.pnl / o.margin) * 100 : 0 }))
    .sort((a, b) => b.pnlPct - a.pnlPct)
    .map((x, i) => ({ ...x, rank: i + 1 }));
  const ust = sirali.slice(0, TAHTA_SATIR);
  const ben = sirali.find((x) => x.id === uid) ?? null;
  const ids = [...new Set([...ust.map((x) => x.id), ...(ben ? [ben.id] : [])])];
  const [canli, kusanili] = await Promise.all([
    canliDurumlar(ids, kaynak, now),
    prisma.skKeyboard.findMany({
      // Bitişi geçmiş deneme (henüz EMBER yazılmamış) kuşanılı sayılmaz — `kusanma` kuralı.
      where: { userId: { in: ids }, equipped: true, status: 'ACTIVE', OR: [{ trialEndsAt: null }, { trialEndsAt: { gt: now } }] },
    }),
  ]);
  const klavye = new Map(kusanili.map((k) => [k.userId, klavyeOzeti(kusanilmisGorunum(k))]));
  const satir = (x: (typeof sirali)[number]) => {
    const c = canli.get(x.id)!;
    return {
      ...x,
      marketId: c.marketId,
      side: c.side,
      state: c.state,
      position: c.position,
      copyable: c.copyable,
      keyboard: klavye.get(x.id) ?? null,
    };
  };
  return { players: sirali.length, rows: ust.map(satir), me: ben ? satir(ben) : null };
}

/**
 * POST /board/:userId/copy — prototip `BoardPanel.tsx:100-107`: kopya yalnız
 * PİYASA + YÖN'ü forma yazar; kaldıraç kopyalayanın kendi klavyesinden
 * (`keyboard`), teminatı ve tuşu oyuncu seçer. Hedef gizliyse ya da kopyayı
 * kapattıysa 409 `COPY_BLOCKED`; açık pozisyonu yoksa 409 `NOTHING_TO_COPY`.
 */
export async function kopyala(uid: string, hedefId: string, kaynak: TerminalFiyatKaynagi, now: Date = new Date()) {
  await hesapVarMi(uid);
  const hedef = await prisma.user.findUnique({ where: { id: hedefId }, select: { id: true, username: true } });
  if (!hedef) throw new HttpError(404, 'Player not found', undefined, 'PLAYER_NOT_FOUND');
  const c = (await canliDurumlar([hedef.id], kaynak, now)).get(hedef.id)!;
  const sorun = kopyaSorunu(c);
  if (sorun === 'COPY_BLOCKED') throw new HttpError(409, `${hedef.username} does not allow copying`, undefined, 'COPY_BLOCKED');
  if (sorun === 'NOTHING_TO_COPY') throw new HttpError(409, `${hedef.username} has no open position`, undefined, 'NOTHING_TO_COPY');
  const kb = await kusanilmisKlavye(uid, now);
  return { marketId: c.marketId!, side: c.side!, from: { id: hedef.id, handle: hedef.username }, keyboard: klavyeOzeti(kb) };
}

// ── GET/PUT /privacy (prototip `craftPrivacy`, `CraftPanel.tsx:120-131`) ─────
export async function gizlilikOku(uid: string): Promise<Gizlilik> {
  await hesapVarMi(uid);
  const g = await prisma.skTerminalPrivacy.findUnique({ where: { userId: uid } });
  return g ? { hideLive: g.hideLive, blockCopy: g.blockCopy } : { ...GIZLILIK_YOK };
}

export async function gizlilikYaz(uid: string, b: GizlilikGovdesi): Promise<Gizlilik> {
  await hesapVarMi(uid);
  const g = await prisma.skTerminalPrivacy.upsert({
    where: { userId: uid },
    create: { userId: uid, hideLive: b.hideLive ?? false, blockCopy: b.blockCopy ?? false },
    // Açık anahtarlar (yayılım değil): `update` hiçbir zaman boş değil (şema en az birini ister) →
    // Prisma tek deyim `INSERT … ON CONFLICT DO UPDATE` koşar, eşzamanlı ilk yazım yarışmaz
    // (`sk-upsert-yarisi` Y3). `undefined` alan = dokunma.
    update: { hideLive: b.hideLive, blockCopy: b.blockCopy },
  });
  return { hideLive: g.hideLive, blockCopy: g.blockCopy };
}

export async function kulvar(uid: string, now: Date = new Date()) {
  await hesapVarMi(uid);
  const satirlar = await prisma.activeMission.findMany({
    where: { userId: uid, rulesVersion: 'SK_1', skMode: 'RANKED', status: 'CLOSED', matchId: null, closedAt: { gte: new Date(gunBasi(now.getTime())), lte: now } }, // M4 · S5-c
    select: { userId: true, symbol: true, baseEnergy: true, payoutP1x: true, closedAt: true },
  });
  const cutoffAt = new Date(sonrakiKesim(now.getTime())).toISOString();
  if (satirlar.length === 0) return { tradePnlAvg: null, accountPct: null, cutoffAt };
  // sk-craft-kulvar: kesimin Craft kulvarlarıyla AYNI kural (`kesim.rules` › `craftOlculeri`), iki yüzey tek söz.
  const o = craftOlculeri(satirlar.map((s) => ({ userId: s.userId, marginUsd: (sayi(s.baseEnergy) ?? 0) / 100, payoutUsd: (sayi(s.payoutP1x) ?? 0) / 100 })))[0];
  return {
    tradePnlAvg: o?.tradeAvg ?? null,
    accountPct: o?.account ?? null,
    cutoffAt,
  };
}

// ── GET /token-card/:market ─────────────────────────────────────────────────
/** Gerçek kaynak bağlanana dek dürüst kapalı (not §9 D2). */
export function tokenKarti(): never {
  throw new HttpError(503, 'Token card source is not connected yet', undefined, 'SOURCE_OFFLINE');
}

