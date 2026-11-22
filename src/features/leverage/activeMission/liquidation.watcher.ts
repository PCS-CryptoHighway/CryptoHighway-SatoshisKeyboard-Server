import {
  ActiveMission,
  ActiveMissionCloseReason,
  ActiveMissionStatus,
} from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { publisher, PubSubEvent, subscriber } from '../../../core/config/redis';
import { calculatePnL } from '../../../utils/p1xelScore';
import { closeActiveMission } from './activeMission.service';
import { hydratePubSubMission } from '../sanitize-side';
import {
  beginObserveWindow,
  decideLiquidation,
} from './liquidation.safety';
import { decideTpSl } from './tp-sl.decision';
import { HttpError } from '../../../core/types/error';
import { terminalGozcusu } from '../../sk-terminal/terminal.gozcu';
import { ucustakiIs } from '../../../core/process/surec-kapanisi';

const POS_CHANGE_CHANNEL = 'activeMissions:change';
const PRICE_UPDATE_CHANNEL = 'market:price_update';

export const LIQUIDATION_WATCHER_HEARTBEAT_KEY =
  'health:heartbeat:liquidationWatcher';
const HEARTBEAT_TTL_SEC = 10;

const QUOTE_SUFFIXES = ['USDT', 'USD', 'P1X'] as const;

function baseOf(symbol: string): string | null {
  const sym = symbol.toUpperCase();
  for (const q of QUOTE_SUFFIXES) {
    if (sym.endsWith(q)) return sym.slice(0, -q.length);
  }
  return null;
}

class LiquidationWatcher {
  private started = false;
  private byBase = new Map<string, ActiveMission[]>();
  private closing = new Set<string>();

  /* ── GÜVENLİK PENCERESİ (bkz. liquidation.safety.ts) ─────────────────────
   * `hydratePubSubMission` düzeltmesi, pub/sub yolundan gelip bugüne kadar
   * HİÇ likidasyon kontrolü görmemiş pozisyonları ilk tick'te topluca
   * likide ederdi. Boot'tan sonraki ilk pencerede eşiği aşanlar yalnız
   * LOGLANIR. Kural ve gerekçe tek dosyada: `liquidation.safety.ts`. */
  private startedAt = 0;
  private observeWindowMs = 0;
  private observedIds = new Set<string>();
  private observeSummaryTimer: NodeJS.Timeout | null = null;

  /**
   * X219 · API ortak kapanışı: yeni olay alınmaz (iki kanaldan çıkılır), gözcü nabzı durur. Koşan fiyat turu ve SK_1 olayı
   * `ucustakiIs` ile kayıtlı; kapanış onları bekler.
   */
  async stop(): Promise<void> {
    if (!this.started) return;
    this.started = false;
    terminalGozcusu.durdur();
    if (this.observeSummaryTimer) clearTimeout(this.observeSummaryTimer);
    this.observeSummaryTimer = null;
    await this.dinleyicileriSok();
  }

  /* #466 · bekçinin KENDİ dinleyicileri. `market:price_update` ve
   * `activeMissions:change` kanallarını WS köprüsü (`wssOnline`) de aynı
   * subscriber'da dinler; dinleyicisiz `unsubscribe(kanal)` o kanaldaki BÜTÜN
   * dinleyicileri sökerdi (telefona fiyat da kesilirdi). Yalnız bunlar sökülür. */
  private gorevDinleyici: ((raw: string) => void) | null = null;
  private fiyatDinleyici: ((raw: string) => void) | null = null;

  private async dinleyicileriSok(): Promise<void> {
    const f = this.fiyatDinleyici;
    const g = this.gorevDinleyici;
    this.fiyatDinleyici = null;
    this.gorevDinleyici = null;
    if (f) await subscriber.unsubscribe(PRICE_UPDATE_CHANNEL, f);
    if (g) await subscriber.unsubscribe(POS_CHANGE_CHANNEL, g);
  }

  /**
   * #466: açılış yarıda düşerse (DB okuması, abonelik) bekçi "başladı" sanılıp
   * KİLİTLİ kalmaz — kurulan geri alınır, hata çağırana gider; Redis hazır
   * kurulumu (`core/process/redis-hazir-kurulum`) sonraki `ready`de yeniden dener.
   */
  async start() {
    if (this.started) return;
    this.started = true;
    try {
      await this.baslat();
    } catch (err) {
      this.started = false;
      terminalGozcusu.durdur();
      await this.dinleyicileriSok().catch(() => {});
      throw err;
    }
  }

  private async baslat() {
    // Süreçteki TEK pencere (bkz. liquidation.safety.beginObserveWindow).
    // `activeMission.worker` da aynı fonksiyonu çağırır — aynı süreçte aynı
    // pencere, ayrı süreçte aynı kural ve aynı süre.
    const win = beginObserveWindow();
    this.startedAt = win.startedAt;
    this.observeWindowMs = win.windowMs;
    // SK_1 gözcüsü aynı pencereyi paylaşır ve kendi nabzını başlatır
    // (fiyat olayı hiç gelmese de OFFLINE'ı görür).
    terminalGozcusu.baslat({ startedAt: win.startedAt, windowMs: win.windowMs });

    await this.loadOpenMissions();

    this.gorevDinleyici = raw => this.onMissionChange(raw);
    await subscriber.subscribe(POS_CHANGE_CHANNEL, this.gorevDinleyici);
    // X219: fiyat turu kayıtlı (likidasyon / SK_1 kapanışı) — API kapanışı onu yarıda kesmez.
    this.fiyatDinleyici = raw => void ucustakiIs(this.onPriceUpdate(raw));
    await subscriber.subscribe(PRICE_UPDATE_CHANNEL, this.fiyatDinleyici);

    logger.info(
      `[LiquidationWatcher] started — tracking ${this.totalCount()} open positions across ${this.byBase.size} base symbols`,
    );

    if (this.observeWindowMs > 0) {
      logger.warn(
        `[LiquidationWatcher] SAFETY WINDOW ACTIVE — ilk ${this.observeWindowMs}ms boyunca eşiği aşan pozisyonlar KAPATILMAZ, yalnız WOULD_LIQUIDATE olarak loglanır. Kapatmak için LIQUIDATION_OBSERVE_ONLY_MS=0. Deploy öncesi sayım: scripts/audit-underwater-positions.ts`,
      );
      this.observeSummaryTimer = setTimeout(() => {
        logger.warn(
          `[LiquidationWatcher] SAFETY WINDOW CLOSED — pencerede ${this.observedIds.size} benzersiz pozisyon eşiği aştı; normal likidasyon başlıyor.`,
        );
        this.observedIds.clear();
      }, this.observeWindowMs);
      this.observeSummaryTimer.unref?.();
    } else {
      logger.info('[LiquidationWatcher] safety window disabled (LIQUIDATION_OBSERVE_ONLY_MS=0)');
    }
  }

  /**
   * AÇIK POZİSYONLARIN TAMAMINI BELLEĞE ALIR — ve bu BİLEREK sınırsızdır.
   *
   * ─────────────────────────────────────────────────────────────────────
   * KAPASİTE DENETİMİ (2026-08-17, plan §1A "N-kullanıcı maliyeti")
   *
   * Yapı SAĞLAM: bu sorgu süreç ömründe **BİR KEZ** koşar (`start()`),
   * sonrasında harita `POS_CHANGE_CHANNEL` pub/sub'ıyla artımlı güncellenir.
   * Fiyat tıkında **DB'ye gidilmez** — yalnız bellekteki harita gezilir.
   * Yani maliyet kullanıcı sayısıyla DOĞRUSAL DEĞİL; tık başına iş yalnız
   * o sembolün açık pozisyonlarıdır ve fiyat akışı ~30 sn'de bir.
   *
   * ⚠ `take` EKLENMEDİ — VE EKLENMEYECEK. Refleks "sayfalama" burada bir
   * GÜVENLİK DEĞİL, PARA HATASI olurdu: tavanın ötesindeki pozisyon hiç
   * izlenmez, su altına girdiğinde likide edilmez. Likidasyon izleyicisinde
   * sessiz tavan = sessiz kayıp ([[feedback-money-in]] · "sessiz tavan
   * yasağı").
   *
   * Doğru önlem sınırlamak değil GÖRÜNÜR KILMAK: yüklenen sayı boot'ta
   * loglanır ki büyüme operatörün gözünde olsun. Bugünkü ölçüm (prod,
   * 2026-08-17): **1 açık pozisyon** (toplam 534) — eşiğin çok altında.
   * Gerçek sınır bellek: satır başına ~0,5 KB kabaca; 100k açık pozisyon
   * ≈ 50 MB + Prisma yükü. O rakama yaklaşıldığında çözüm sayfalama değil,
   * izleyicinin sembol bazında BÖLÜNMESİDİR (her süreç bir sembol kümesi).
   */
  private async loadOpenMissions() {
    const rows = await prisma.activeMission.findMany({
      where: { status: ActiveMissionStatus.OPEN },
    });
    this.byBase.clear();
    // 🔴 SESSİZ DÜŞÜM NÖBETÇİSİ (2026-08-17). Aşağıdaki `continue`, sembolü
    // çözülemeyen pozisyonu haritaya HİÇ ALMAZ — yani o pozisyon bir daha
    // izlenmez ve su altına girse bile LİKİDE EDİLMEZ. Bu sessiz bir para
    // kaybıdır ve bugüne dek hiçbir yerde sayılmıyordu.
    //
    // "started — tracking N" logu ZATEN vardı ama TEK BAŞINA yanıltıcı:
    // yalnız haritaya GİRENİ sayıyor. Nöbetçi iki sayının FARKIDIR.
    let atlanan = 0;
    let sk1 = 0;
    for (const pos of rows) {
      // DAĞITIM (M1-D S1-c, not §4.1): SK_1 satırı bu haritaya GİRMEZ —
      // CH_13 formülü (`calculatePnL` + `decideLiquidation`) ona uygulanmaz;
      // tetiklerini `terminal.gozcu` kendi kuralıyla değerlendirir.
      if (pos.rulesVersion === 'SK_1') {
        terminalGozcusu.ekle(pos);
        sk1++;
        continue;
      }
      const base = baseOf(pos.symbol);
      if (!base) {
        atlanan++;
        continue;
      }
      const list = this.byBase.get(base) ?? [];
      list.push(pos);
      this.byBase.set(base, list);
    }
    // Sessiz tavan yasağının kardeşi: sessiz BÜYÜME de, sessiz DÜŞÜM de yasak.
    logger.info('[LiquidationWatcher] açık pozisyon yüklendi', {
      yuklenen: rows.length,
      izlenen: rows.length - atlanan - sk1,
      skTerminal: terminalGozcusu.izlenenSayisi,
      atlanan,
    });
    if (atlanan > 0) {
      logger.error(
        '[LiquidationWatcher] 🔴 SEMBOLÜ ÇÖZÜLEMEYEN POZİSYON İZLENMİYOR — su altına girse LİKİDE EDİLMEZ',
        { atlanan, ornekSymbol: rows.find(r => !baseOf(r.symbol))?.symbol },
      );
    }
  }

  private onMissionChange(raw: string) {
    let evt: PubSubEvent<ActiveMission> | null = null;
    try {
      evt = JSON.parse(raw) as PubSubEvent<ActiveMission>;
    } catch {
      return;
    }
    if (!evt?.type || !evt?.payload) return;
    // CANLI HATA DÜZELTMESİ — `activeMission.worker` ile aynı kök: HAM payload
    // doğrudan `byBase`'e giriyordu, aşağıdaki `calculatePnL(pos, price)`
    // `baseEnergy.times is not a function` fırlatıyor, catch `continue`
    // ediyordu ⇒ pub/sub yolundan gelen pozisyonlar HİÇ likidasyon kontrolü
    // görmüyordu. `side` de istemci kelimesine çevrilmiş geliyordu (bkz.
    // hydratePubSubMission) — Decimal'i tek başına düzeltmek likidasyonu ters
    // matematikle çalıştırırdı.
    const pos = hydratePubSubMission(
      evt.payload as unknown as Record<string, unknown>,
    ) as unknown as ActiveMission;
    // SK_1 → gözcü (satırı DB'den yeniden okur; payload'a güvenmez).
    if ((pos as { rulesVersion?: string }).rulesVersion === 'SK_1') {
      void ucustakiIs(terminalGozcusu
        .olay(evt.type, pos.id))
        .catch(err => logger.error('[LiquidationWatcher] sk-terminal olay failed', { positionId: pos.id, err: String(err) }));
      return;
    }
    const base = baseOf(pos.symbol);
    if (!base) return;

    const cur = this.byBase.get(base) ?? [];
    const without = cur.filter(p => p.id !== pos.id);

    if (
      (evt.type === 'CREATED' || evt.type === 'UPDATED') &&
      pos.status === ActiveMissionStatus.OPEN
    ) {
      without.push(pos);
    }

    if (without.length) this.byBase.set(base, without);
    else this.byBase.delete(base);
  }

  private async onPriceUpdate(raw: string) {
    // Heartbeat first — proves watcher is consuming the price stream.
    publisher
      .setEx(
        LIQUIDATION_WATCHER_HEARTBEAT_KEY,
        HEARTBEAT_TTL_SEC,
        Date.now().toString(),
      )
      .catch(err =>
        logger.error('[LiquidationWatcher] heartbeat failed', {
          err: String(err),
        }),
      );

    let evt: PubSubEvent<{ prices: Record<string, number> }> | null = null;
    try {
      evt = JSON.parse(raw) as PubSubEvent<{ prices: Record<string, number> }>;
    } catch {
      return;
    }
    const prices = evt?.payload?.prices;
    if (!prices) return;

    // SK_1 gözcüsü: olayın yaşı `meta.ts`ten (> 5 s ⇒ OFFLINE, tetik yok).
    const metaTs = Date.parse(String((evt as { meta?: { ts?: unknown } }).meta?.ts ?? ''));
    void terminalGozcusu
      .tik(prices, Number.isFinite(metaTs) ? metaTs : null, Date.now())
      .catch(err => logger.error('[LiquidationWatcher] sk-terminal tick failed', { err: String(err) }));

    for (const [baseRaw, priceNum] of Object.entries(prices)) {
      const base = baseRaw.toUpperCase();
      const positions = this.byBase.get(base);
      if (!positions?.length) continue;
      if (!Number.isFinite(priceNum) || priceNum <= 0) continue;
      const price = new Decimal(priceNum);

      for (const pos of positions) {
        if (this.closing.has(pos.id)) continue;
        let pnl: Decimal;
        try {
          pnl = calculatePnL(pos, price);
        } catch (err) {
          logger.error('[LiquidationWatcher] pnl calc failed', {
            positionId: pos.id,
            err: String(err),
          });
          continue;
        }
        // Eşik kuralı (BİRLEŞTİRİLMİŞ tek eşik = teminatın tamamı; gerekçe
        // liquidation.safety.ts başlığında) + boot güvenlik penceresi TEK
        // karar noktasında. Ham karşılaştırma YASAK — `activeMission.worker`
        // yıllarca kendi ham eşiğini taşıdığı için iki farklı eşik oluştu.
        const decision = decideLiquidation({
          pnl,
          baseEnergy: new Decimal(pos.baseEnergy),
          observerStartedAt: this.startedAt,
          now: Date.now(),
          observeWindowMs: this.observeWindowMs,
        });
        if (decision === 'OBSERVE_ONLY') {
          // `closing` set'ine EKLENMEZ: pencere kapandığında aynı pozisyon
          // normal yoldan tekrar değerlendirilir.
          if (!this.observedIds.has(pos.id)) {
            this.observedIds.add(pos.id);
            logger.warn('[LiquidationWatcher] WOULD_LIQUIDATE (safety window)', {
              positionId: pos.id,
              symbol: pos.symbol,
              side: pos.side,
              entry: String(pos.deploymentIndex),
              price: price.toString(),
              margin: String(pos.baseEnergy),
              pnl: pnl.toFixed(2),
              observedSoFar: this.observedIds.size,
            });
          }
          continue;
        }

        if (decision === 'LIQUIDATE') {
          this.closing.add(pos.id);
          void this.safeClose(pos, price, ActiveMissionCloseReason.LIQUIDATION);
          continue;
        }

        /* TP/SL — YALNIZ 'HEALTHY' dalında. Sıra kasıtlı ve gerekçesi
         * `tp-sl.decision.ts` başlığında: LIQUIDATE önce (tavan yalnız
         * LIQUIDATION'a uygulanır), OBSERVE_ONLY de susturur (pencere
         * bypass edilemez). Ham karşılaştırma YOK — tek karar noktası. */
        const tpsl = decideTpSl({
          side: pos.side,
          takeProfit: (pos as { takeProfit?: Decimal | null }).takeProfit ?? null,
          stopLoss: (pos as { stopLoss?: Decimal | null }).stopLoss ?? null,
          tickPrice: price,
          pnlAtTick: pnl,
          positionId: pos.id,
        });
        if (tpsl.fire) {
          this.closing.add(pos.id);
          void this.safeClose(pos, price, tpsl.closeReason);
        }
      }
    }
  }

  private async safeClose(
    pos: ActiveMission,
    price: Decimal,
    reason: ActiveMissionCloseReason,
  ) {
    try {
      await closeActiveMission({
        positionId: pos.id,
        userId: pos.userId,
        closePrice: price.toString(),
        closeReason: reason,
      });
      logger.warn(
        `[LiquidationWatcher] ${reason} ${pos.id.slice(0, 8)} ${pos.symbol} @ ${price.toFixed(2)}`,
      );
    } catch (err) {
      // Yarışı KAYBETMEK beklenen ve SAĞLIKLI bir sonuçtur: aynı pozisyonu
      // worker da değerlendiriyor, kazanan `updateMany`'nin koşullu where'i
      // ile belirlenir ve kaybedenin transaction'ı (yatırdığı para dâhil)
      // geri alınır. Bunu `error` diye basmak gerçek hataları gürültüde boğar.
      if (err instanceof HttpError && err.code === 'POSITION_STATE_CHANGED') {
        logger.info('tpsl.close.lost_race', {
          positionId: pos.id,
          reason,
          watcher: true,
        });
      } else {
        logger.error('[LiquidationWatcher] close failed', {
          positionId: pos.id,
          reason,
          err: String(err),
        });
      }
    } finally {
      const t = setTimeout(() => this.closing.delete(pos.id), 5000);
      t.unref?.();
    }
  }

  private totalCount() {
    let n = 0;
    this.byBase.forEach(list => {
      n += list.length;
    });
    return n;
  }
}

export const liquidationWatcher = new LiquidationWatcher();
export const startLiquidationWatcher = () => liquidationWatcher.start();
export const stopLiquidationWatcher = () => liquidationWatcher.stop();
