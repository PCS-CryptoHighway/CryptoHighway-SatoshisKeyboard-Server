/**
 * WS kapısında `equityUpdate` tek toplam (X165-S2 · KARAR 153 K2 + Ek, 2026-11-13)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * İki yayıncı `equity:update`e KISMİ kare yollar: worker (ayrı süreç) bakiye +
 * CH_13 parçası, gözcü (API süreci) bakiye + SK_1 parçası (`rulesVersion:'SK_1'`).
 * İstemci seçmez ve toplamaz (KARAR 61) → toplamı burada, istemciye giden
 * kapıda kurarız. Yayıncılar birbirini bilmez; worker'a dokunulmaz.
 *
 *  · Kullanıcının hangi türlerde açık pozisyonu olduğu DB'den okunur (bağlantının
 *    ilk karesinde ve her `activeMissions:change` olayında). Kare kendi parçasını
 *    söyler; tür açık değilse o parça sayılmaz.
 *  · Tek tür açık (ya da hiç) → kare AYNEN geçer: yalnız-CH_13 kullanıcının karesi
 *    bayt bayt bugünkü (Classic eksilmez); yalnız-SK_1 X165-S davranışı.
 *  · İki tür açık → iki parça da bilinmeden kare YOLLANMAZ (kısmi toplam 0);
 *    bilinince tek toplam: bakiye en yeni kareden, teminat ve PnL iki parçanın
 *    toplamı. `asOf` yalnız bütün parçaların anı biliniyorsa ve en eskisidir —
 *    CH_13 parçası an taşımadığı için birleşik karede `asOf` yok (KARAR 97).
 *  · Son pozisyonu kapanan türün parçası değişim olayında düşer (TTL değil:
 *    worker değişmeyen projected'i yeniden yayınlamaz). Düşüşte kare
 *    YOLLANMAZ — bakiye ödemeyi henüz içermeyebilir; kalan yayıncının bir
 *    sonraki karesi taze bakiyeyle gelir.
 *  · Tür seti kendini onarır (X165-S2b): değişim olayı kaybolabilir (Redis
 *    pub/sub en çok bir kez). Set ≥ `TUR_TAZELEME_MS` eskiyse ve gelen karenin
 *    türü sette yoksa ya da kullanıcı karmaysa (kaybolan kapanış bayat parça
 *    bırakmasın) set yeniden okunur ve O kare yeni setle değerlendirilir —
 *    kullanıcı başına en çok 5 sn'de bir sorgu. Set hiç okunamadıysa (DB hatası)
 *    kare düşer ve sonraki karede yeniden denenir (kalıcı susma yok).
 *  · Durum yalnız bu kapıya bağlı kullanıcılar için tutulur; bağlantı kopunca
 *    ya da `pcs` aboneliği bitince silinir. Çok örnekli kapıda her kapı kendi
 *    soketleri için birleştirir.
 */
import { Decimal } from '@prisma/client/runtime/library';

export type EquityKaresi = {
  userId: string;
  balanceP1x: string;
  reservedP1x: string;
  baseEnergy: string;
  pendingCraftP1x: string;
  projectedP1x: string;
  asOf?: string;
  rulesVersion?: string;
};

export type EquityTuru = 'CH_13' | 'SK_1';
export type TurSorgusu = (userId: string) => Promise<Set<EquityTuru>>;
export type KareGonderici = (userId: string, payload: EquityKaresi) => void;

type Parca = { baseEnergy: string; pendingCraftP1x: string; asOf?: string };
type Durum = {
  turler: Set<EquityTuru> | null;
  sorgu: Promise<void> | null;
  /** Sorgu sürerken gelen değişim: sorgu bitince bir kez daha okunur. */
  kirli: boolean;
  parca: Partial<Record<EquityTuru, Parca>>;
  son: EquityKaresi | null;
  sonBirlesik: string | null;
  /** Son tür sorgusunun başladığı an (kare kaynaklı yenileme sınırı). */
  sonSorgu: number;
};

/** Kare kaynaklı tür seti yenilemesi için kullanıcı başına en kısa aralık. */
export const TUR_TAZELEME_MS = 5_000;

export const kareTuru = (k: { rulesVersion?: string }): EquityTuru =>
  k.rulesVersion === 'SK_1' ? 'SK_1' : 'CH_13';

export class EquityBirlestirici {
  private readonly durum = new Map<string, Durum>();

  constructor(
    private readonly turSorgusu: TurSorgusu,
    private readonly gonder: KareGonderici,
    private readonly hata: (uid: string, e: unknown) => void = () => undefined,
    private readonly simdi: () => number = Date.now,
  ) {}

  get kullaniciSayisi(): number {
    return this.durum.size;
  }

  /** Redis `equity:update` karesi (abonelik/bağlantı süzgecinden geçmiş). */
  async kare(k: EquityKaresi): Promise<void> {
    const uid = k.userId;
    const d = this.al(uid);
    const tur = kareTuru(k);
    d.parca[tur] = {
      baseEnergy: k.baseEnergy,
      pendingCraftP1x: k.pendingCraftP1x,
      ...(k.asOf ? { asOf: k.asOf } : {}),
    };
    d.son = k;
    if (d.turler === null) {
      await this.tazele(uid);
    } else if (
      (!d.turler.has(tur) || d.turler.size === 2) &&
      this.simdi() - d.sonSorgu >= TUR_TAZELEME_MS
    ) {
      // Kaybolan değişim olayı: set dışı tür ya da karma kullanıcı → yeniden oku.
      await this.tazele(uid);
    }
    // Sorgu beklenirken bağlantı kopmuş olabilir.
    if (this.durum.get(uid) !== d || d.turler === null) return;
    this.degerlendir(uid, d, k);
  }

  /** `activeMissions:change` — açık türler yeniden okunur; kare yollanmaz. */
  async pozisyonDegisti(uid: string): Promise<void> {
    if (!this.durum.has(uid)) return;
    await this.tazele(uid);
  }

  /** Bağlantı koptu / `pcs` aboneliği bitti. */
  unut(uid: string): void {
    this.durum.delete(uid);
  }

  private al(uid: string): Durum {
    let d = this.durum.get(uid);
    if (!d) {
      d = { turler: null, sorgu: null, kirli: false, parca: {}, son: null, sonBirlesik: null, sonSorgu: 0 };
      this.durum.set(uid, d);
    }
    return d;
  }

  private async tazele(uid: string): Promise<void> {
    const d = this.durum.get(uid);
    if (!d) return;
    if (d.sorgu) {
      d.kirli = true;
      return d.sorgu;
    }
    d.sorgu = (async () => {
      do {
        d.kirli = false;
        d.sonSorgu = this.simdi();
        try {
          const turler = await this.turSorgusu(uid);
          d.turler = turler;
          for (const t of Object.keys(d.parca) as EquityTuru[]) {
            if (!turler.has(t)) delete d.parca[t];
          }
        } catch (e) {
          this.hata(uid, e);
          break;
        }
      } while (d.kirli);
      d.sorgu = null;
    })();
    return d.sorgu;
  }

  private degerlendir(uid: string, d: Durum, k: EquityKaresi): void {
    const turler = d.turler!;
    const tur = kareTuru(k);
    if (turler.size < 2) {
      // Tek tür: kare kendi türündense aynen; açık olmayan türün karesi
      // (geç gelen ya da açılış yarışı) yollanmaz — kısmi olabilir.
      if (turler.size === 0 || turler.has(tur)) {
        d.sonBirlesik = null;
        this.gonder(uid, k);
      }
      return;
    }
    const ch = d.parca.CH_13;
    const sk = d.parca.SK_1;
    if (!ch || !sk || !d.son) return;

    const bakiye = new Decimal(d.son.balanceP1x);
    const teminat = new Decimal(ch.baseEnergy).plus(sk.baseEnergy);
    const pnl = new Decimal(ch.pendingCraftP1x).plus(sk.pendingCraftP1x);
    const anlar = [ch.asOf, sk.asOf];
    const asOf = anlar.every((a): a is string => typeof a === 'string')
      ? anlar.reduce((a, b) => (Date.parse(a) <= Date.parse(b) ? a : b))
      : undefined;
    const birlesik: EquityKaresi = {
      userId: uid,
      balanceP1x: d.son.balanceP1x,
      reservedP1x: d.son.reservedP1x,
      baseEnergy: teminat.toFixed(2),
      pendingCraftP1x: pnl.toFixed(2),
      projectedP1x: bakiye.plus(teminat).plus(pnl).toFixed(2),
      ...(asOf ? { asOf } : {}),
    };
    const imza = JSON.stringify(birlesik);
    if (imza === d.sonBirlesik) return;
    d.sonBirlesik = imza;
    this.gonder(uid, birlesik);
  }
}
