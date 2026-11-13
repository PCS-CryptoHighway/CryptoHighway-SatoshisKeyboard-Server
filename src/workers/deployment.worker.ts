// src/workers/OrderWorker.ts — Grid Feed (CoinGecko) polling
import { Decimal } from '@prisma/client/runtime/library';
import { NotificationTopic, Deployment } from '@prisma/client';
import { PubSubEvent } from '../core/config/redis';
import { sendNotificationEvent } from '../features/notification/notification.queue';
// Bkz. deployment.service.ts — korumasız `getCurrentPrice` bu dosyadan da çıktı.
import { getQuotedPrice } from '../features/leverage/data-provider/grid-feed.service';
import {
  getReforgeTrialGrantForFill,
  consumeReforgeTrialUseTx,
} from '../features/trial/trial.service';
import { tickQuest } from '../features/quest/quest.service';
import {
  hydratePubSubOrder,
  directionTitle,
  orderDictionary,
  shouldFillLimitOrder,
  withSideFields,
} from '../features/leverage/sanitize-side';
import { terminalFiyatKaynagi, type TerminalFiyatKaynagi } from '../features/sk-terminal/terminal.fiyat';
import { klasikPazari } from '../features/sk-terminal/terminal.klasik.pazar';
import { klasikSk1Doldur } from '../features/sk-terminal/terminal.klasik';
import { ikiDilde, sayiDizesiMetni } from '../features/sk-cekirdek/sayi.rules';
import { ucustakiIs } from '../core/process/surec-kapanisi';

type Deps = {
  prisma: any;
  logger: any;
  publisher: any;
  subscriber: any;
  createActiveMissionWithEvent: (data: any) => Promise<any>;
  /** S1-h30: SK_1 pazarının canlı tik kaynağı (testler önek enjekte eder). */
  terminalFiyat?: TerminalFiyatKaynagi;
};

const GRID_STREAM_ENABLED = process.env.GRID_STREAM_ENABLED !== 'false';
const POLL_INTERVAL_MS = Number(process.env.GRID_POLL_INTERVAL_MS || 5000);

export class DeploymentWorker {
  private prisma;
  private logger;
  private pub;
  private sub;
  private started = false;
  private pollTimer: ReturnType<typeof setInterval> | null = null;

  private readonly ORD_CHANGE_CHANNEL = 'orders:change';

  private pendingBySymbol = new Map<string, Deployment[]>();
  private fillingSet = new Set<string>();

  private unsubOrdersChange: (() => Promise<void>) | null = null;

  private createActiveMissionWithEvent: Deps['createActiveMissionWithEvent'];
  private terminalFiyat: TerminalFiyatKaynagi;

  constructor(deps: Deps) {
    this.terminalFiyat = deps.terminalFiyat ?? terminalFiyatKaynagi();
    this.prisma = deps.prisma;
    this.logger = deps.logger;
    this.pub = deps.publisher;
    this.sub = deps.subscriber;
    this.createActiveMissionWithEvent = deps.createActiveMissionWithEvent;
  }

  public async start() {
    if (this.started) return;
    this.started = true;
    this.logger.info('[DeploymentWorker] starting...');

    await this.subscribeOrderChanges();
    await this.loadPendingLimitOrders();
    if (!GRID_STREAM_ENABLED) {
      this.logger.warn('[DeploymentWorker] Grid stream disabled (GRID_STREAM_ENABLED=false)');
      return;
    }

    this.startPolling();

    // X207: sinyali tek ortak kapanış (`run-worker` › `surecKapanisiKur`) dinler; stop()'u o çağırır.
  }

  public async stop() {
    if (!this.started) return;
    this.started = false;
    this.logger.info('[DeploymentWorker] stopping...');

    try {
      await this.unsubOrdersChange?.();
    } catch {}
    this.unsubOrdersChange = null;

    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }

    this.pendingBySymbol.clear();
    this.fillingSet.clear();

    this.logger.info('[DeploymentWorker] stopped.');
  }

  private async subscribeOrderChanges() {
    const handler = async (raw: string) => {
      let evt: PubSubEvent<Deployment> | null = null;
      try {
        evt = JSON.parse(raw) as PubSubEvent<Deployment>;
      } catch {
        return;
      }
      if (!evt?.payload) return;

      // Payload yayın sınırında İSTEMCİ sözlüğüne çevrilmiş geliyor
      // (`withSideFields` → `side` = "LONG"/"SHORT"). Ham hâliyle cache'e
      // konursa dolum kuralı `side === 'ATTACK'` ile HİÇ tutmaz ve taze limit
      // emirleri ters yönde/anında dolar; dolduğunda da pozisyon açan çağrı
      // `nativeEnum` reddiyle patlar. DB'den yüklenen hâle eşitle:
      const ord = hydratePubSubOrder(
        evt.payload as unknown as Record<string, unknown>,
      ) as unknown as Deployment;
      const sym = String(ord.symbol).toUpperCase();
      const cur = this.pendingBySymbol.get(sym) ?? [];
      const filtered = cur.filter(o => o.id !== ord.id);

      const isPendingLimit = ord.status === 'PENDING' && ord.type === 'LIMIT' && !!ord.price;

      if (evt.type === 'CANCELED' || !isPendingLimit) {
        if (filtered.length) this.pendingBySymbol.set(sym, filtered);
        else {
          this.pendingBySymbol.delete(sym);
        }
      } else {
        filtered.push(ord);
        this.pendingBySymbol.set(sym, filtered);
      }
    };

    await this.sub.subscribe(this.ORD_CHANGE_CHANNEL, handler);
    this.unsubOrdersChange = async () => {
      await this.sub.unsubscribe(this.ORD_CHANGE_CHANNEL, handler);
    };
    this.logger.info(`[DeploymentWorker] subscribed: ${this.ORD_CHANGE_CHANNEL}`);
  }

  private async loadPendingLimitOrders(): Promise<string[]> {
    this.logger.info('[DeploymentWorker] loading pending limit orders...');
    const rows: Deployment[] = await this.prisma.deployment.findMany({
      where: { status: 'PENDING', type: 'LIMIT', price: { not: null } },
      select: {
        id: true,
        userId: true,
        symbol: true,
        side: true,
        type: true,
        price: true,
        powerMultiplier: true,
        mode: true,
        baseEnergy: true,
        fee: true,
        status: true,
        // SÖZLÜK İŞARETİ — dolum yönü buna bağlı. Seçilmezse `orderDictionary`
        // her emre 'V1' der ve V2 istemcisinin Long limiti (piyasanın altında)
        // ANINDA dolar. Kaçış kapısını CANLI tutan satır budur.
        sideSemantics: true,
        // S1-h30: SK_1 dolumunda pozisyona taşınır; `source` rezervin havuzu.
        trailPct: true,
        source: true,
      },
    });

    this.pendingBySymbol.clear();
    for (const o of rows) {
      const sym = String(o.symbol).toUpperCase();
      if (!this.pendingBySymbol.has(sym)) this.pendingBySymbol.set(sym, []);
      this.pendingBySymbol.get(sym)!.push(o);
    }
    const symbols = Array.from(this.pendingBySymbol.keys());
    this.logger.info(
      `[DeploymentWorker] loaded ${rows.length} pending limit orders across ${symbols.length} symbols`,
    );
    return symbols;
  }

  private startPolling() {
    this.logger.info(`[DeploymentWorker] polling started (${POLL_INTERVAL_MS}ms interval)`);
    this.pollTimer = setInterval(() => void ucustakiIs(this.pollPrices()), POLL_INTERVAL_MS);
    this.pollTimer.unref?.();
  }

  private async pollPrices() {
    if (!this.started) return;
    const symbols = Array.from(this.pendingBySymbol.keys());
    if (!symbols.length) return;

    for (const symbol of symbols) {
      try {
        // Aynı kalkan (bkz. deployment.service.ts): besleme karardığında
        // LIMIT emirleri UYDURMA fiyata karşı değerlendirilip dolduruluyordu.
        // FALLBACK'te o sembol ATLANIR — `activeMission.worker.ts:234-243`
        // ile birebir aynı davranış (kimse yer tutucu fiyattan dolmaz).
        // S1-h30 (h.30): SK_1 pazarında (BTC · ETH · SOL) dolum kararı ve giriş
        // YALNIZ canlı tikten (≤ 5 s); `proxy:price`/yedek fiyat okunmaz
        // (FK6JTC1W). Tik yoksa bu tur atlanır — emir bekler, uydurma dolum yok.
        const skPazar = klasikPazari(symbol);
        let mid: Decimal;
        if (skPazar) {
          const tik = await this.terminalFiyat.olc(skPazar.id, Date.now());
          if (!tik) continue;
          mid = new Decimal(tik.price);
        } else {
          const quoted = await getQuotedPrice(symbol);
          if (quoted.source !== 'PROXY') continue;
          mid = quoted.price;
        }
        const list = this.pendingBySymbol.get(symbol);
        if (!list?.length) continue;

        for (const ord of [...list]) {
          if (this.fillingSet.has(ord.id)) continue;
          if (ord.type !== 'LIMIT' || ord.status !== 'PENDING' || !ord.price) continue;

          const limit = new Decimal(ord.price);

          // Dolum yönü emrin DB enum'una değil, o emri AÇAN İSTEMCİNİN
          // sözlüğüne bağlı (aynı enum iki istemcide zıt niyet demek). Bu
          // yüzden kural emrin kalıcı işaretinden okunur, zamandan DEĞİL:
          // eski istemci kesim anından sonra da emir açar, zaman kapısı o
          // emirleri ters yönde doldururdu.
          //
          // `sideSemantics` kolonu VAR (`schema.prisma` Deployment.sideSemantics,
          // `0_baseline/migration.sql`; yukarıdaki select :157'de seçiliyor).
          // NULL satır ⇒ 'V1' (eski dolum kuralı), 'V2' ⇒ yeni sözlük — yorum
          // 2026-09-04'e kadar "kolon henüz yok" diyordu; kod hiç öyle değildi.
          // Kural tek yerde: features/leverage/sanitize-side.ts.
          if (
            !shouldFillLimitOrder({
              side: ord.side,
              dictionary: orderDictionary(ord),
              mid,
              limit,
            })
          )
            continue;

          await this.fillOrderAndOpenPosition(ord, mid);
        }
      } catch (e) {
        this.logger.error('[DeploymentWorker] pollPrices error', { symbol, err: String(e) });
      }
    }
  }

  private async fillOrderAndOpenPosition(ord: Deployment, filled: Decimal) {
    if (this.fillingSet.has(ord.id)) return;
    this.fillingSet.add(ord.id);

    try {
      // REFORGE TRIAL — doğrulayıcı fix'i: LIMIT order'ın trial hakkı CREATE'te
      // değil FILL anında düşer (iptal, hakkı sessizce yakmaz — dürüst pencere).
      // Flag kapalıysa getReforgeTrialGrantForFill null döner → sıfır iz.
      let trialCarried = false;
      let trialConsumed = false;
      let realLeverage = ord.powerMultiplier;
      try {
        const trialGrant = await getReforgeTrialGrantForFill(ord.userId);
        if (trialGrant) {
          const equipped = await this.prisma.userItemEquipment.findFirst({
            where: {
              userId: ord.userId,
              gameSlug: 'crypto',
              userItem: { item: { itemCode: 'KEYBOARD' } },
            },
            select: { userItem: { select: { level: true } } },
          });
          // deployment.resolveKeyboardMultiplier ile hizalı (MAX 11010 → ≤11011x);
          // klavye takılı değilse 1x taban (fill reddedilmez — mevcut davranış).
          realLeverage =
            equipped?.userItem?.level != null
              ? Math.min(equipped.userItem.level, 11010) + 1
              : 1;
          // Order gerçek klavyenin üstünde güç taşıyorsa bunu yalnız trial
          // meşrulaştırır → fill anında koşullu consume (ya da güce düşüş).
          trialCarried = ord.powerMultiplier > realLeverage;
        }
      } catch (e) {
        this.logger.warn('[DeploymentWorker] trial fill check failed', {
          orderId: ord.id,
          err: String(e),
        });
      }

      const skPazar = ord.source === 'MISSION' ? null : klasikPazari(ord.symbol);
      let skSatir: any = null;
      const updated = await this.prisma.$transaction(async (tx: any) => {
        skSatir = null;
        const res = await tx.deployment.updateManyAndReturn({
          where: { id: ord.id, userId: ord.userId, status: 'PENDING' },
          data: { status: 'FILLED', filledPrice: filled.toString(), triggeredAt: new Date() },
        });
        if (!res.length) return null;
        let row = res[0];
        // REFORGE TRIAL — koşullu consume AYNI tx'te (yarış-güvenli, koşullu
        // updateMany). Hak kalmadıysa (409 TRIAL_EXHAUSTED) order gerçek
        // klavye leverage'ına düşerek dolar — fill asla reddedilmez.
        if (trialCarried) {
          try {
            await consumeReforgeTrialUseTx(tx, ord.userId);
            trialConsumed = true;
          } catch (err) {
            if ((err as { code?: string })?.code === 'TRIAL_EXHAUSTED') {
              row = await tx.deployment.update({
                where: { id: ord.id },
                data: { powerMultiplier: realLeverage },
              });
            } else {
              throw err;
            }
          }
        }
        if (skPazar) {
          // Dolum + rezerv serbest + SK_1 açılışı TEK transaction: biri düşerse
          // emir PENDING kalır, para oynamaz.
          const { satir, pos } = await klasikSk1Doldur(tx, ord, {
            leverage: row.powerMultiplier,
            keyboardLevel: null,
            market: skPazar,
            markPrice: Number(filled.toString()),
            now: new Date(),
          });
          skSatir = satir;
          row = await tx.deployment.update({
            where: { id: ord.id },
            data: { filledPrice: pos.entryPrice.toFixed(6) },
          });
        }
        return row;
      });
      if (!updated) return;

      if (skSatir) {
        void this.pub
          .publish(
            'activeMissions:change',
            JSON.stringify({
              version: 'v1',
              type: 'CREATED',
              payload: withSideFields(skSatir as Record<string, unknown>),
              meta: { ts: new Date().toISOString(), source: 'order-worker' },
            }),
          )
          .catch((err: any) =>
            this.logger.error('activeMissions.change.publish_failed', { orderId: ord.id, err: String(err) }),
          );
      } else await this.createActiveMissionWithEvent({
        orderId: ord.id,
        symbol: ord.symbol,
        side: ord.side,
        // REFORGE TRIAL — trial hakkı fill'de tükenmişse updated satırı gerçek
        // klavye gücüne düşürülmüştür; pozisyon her zaman updated'ı izler.
        powerMultiplier: updated.powerMultiplier,
        mode: ord.mode,
        baseEnergy: ord.baseEnergy.toString(),
        fee: ord.fee,
        deploymentIndex: filled.toString(),
        userId: ord.userId,
      });

      if (trialConsumed) {
        // Quest köprüsü — fire-and-forget (tanımlı quest yoksa/flag kapalıysa no-op).
        void tickQuest(ord.userId, 'REFORGE_TRIAL_USE');
      }

      // Yön çözülemezse UYDURMA kelime basılmaz; anomali SESSİZ de kalmaz.
      const yonKelimesi = directionTitle(ord.side);
      if (!yonKelimesi) {
        this.logger.error('notification.unresolved_direction', {
          templateKey: 'trade_order_filled',
          orderId: ord.id,
          side: String(ord.side),
        });
      }
      void sendNotificationEvent({
        userId: ord.userId,
        topic: NotificationTopic.TRADE,
        templateKey: 'trade_order_filled',
        data: {
          symbol: ord.symbol,
          // ÇIKIŞ SINIRI 6/7 — bildirim metni. 20.16 (2026-09-06): burada
          // LEGACY kelime basılıyordu (ATTACK → "Long") ve sahadaki kart
          // AYNI emir için "Short" yazıyordu. Gerekçe "kartla tutarlı olmak"tı
          // ama iOS 2026-04-28'den beri kartı `direction`dan yazıyor ⇒ mühür
          // kendi amacının tersini üretiyordu. Tek kaynak: sanitize-side.ts.
          side: yonKelimesi ?? '',
          price: ikiDilde(dil => sayiDizesiMetni(filled.toFixed(2), dil)),
          path: 'market',
        },
      });

      // ÇIKIŞ SINIRI 5/7 — pub/sub öncesi sunum sözlüğü (tek kaynak):
      // `side` donuk legacy kelime (ATTACK → 'LONG'), yanına additive
      // `direction` (ATTACK → 'SHORT'). Eski istemci fazla alanı yok sayar.
      const wireOrder = withSideFields(updated as Record<string, unknown>);

      void this.pub
        .publish(
          this.ORD_CHANGE_CHANNEL,
          JSON.stringify({
            version: 'v1',
            type: 'UPDATED',
            payload: { ...wireOrder, status: 'FILLED' },
            meta: { ts: new Date().toISOString(), source: 'order-worker' },
          }),
        )
        .catch((err: any) =>
          this.logger.error('orders.change.publish_failed', { orderId: ord.id, err: String(err) }),
        );

      const sym = String(ord.symbol).toUpperCase();
      const cur = this.pendingBySymbol.get(sym) ?? [];
      const next = cur.filter(o => o.id !== ord.id);

      if (next.length) {
        this.pendingBySymbol.set(sym, next);
      } else {
        this.pendingBySymbol.delete(sym);
      }
    } catch (e) {
      this.logger.error('[DeploymentWorker] fillOrderAndOpenPosition failed', {
        orderId: ord.id,
        err: String((e as any)?.message ?? e),
      });
    } finally {
      const timer = setTimeout(() => this.fillingSet.delete(ord.id), 3000);
      timer.unref?.();
    }
  }
}
