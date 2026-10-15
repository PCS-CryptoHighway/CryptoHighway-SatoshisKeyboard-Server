import { JsonValue } from '@prisma/client/runtime/library';

export interface UserItemListView {
  id: string;
  userId: string;
  itemId: string;
  itemCode: string;
  quantity: number;
  availableQuantity: number;
  level?: number;
  consumable?: boolean;
  name: string;
  description: string;
  imageUrl: string;
  metadata: JsonValue;
  /// Veteran yaldızlama (kozmetik — kullanımla kazanılır, satılamaz).
  masteryCount?: number;
  gildedAt?: string | null;
  /**
   * Kopyanın KÖKENİ — `EARNED` | `PURCHASE` (GEREK-1353).
   *
   * ⚠ İstemci için GÖRÜNÜRLÜK alanı, yetki değil: `PURCHASE` bir kopya
   * hediye/takas/ilan edilemez ve o kapı `transferUserItem`in İÇİNDEDİR.
   * Bu alan yalnız oyuncunun kuralı ÇARPMADAN ÖNCE görmesini sağlar.
   *
   * 🔴 Alan mapRow'da vardı ama TİPTE YOKTU — yani cevap, sözleşmesinin
   * söylemediği bir şey taşıyordu. Tip bir belgedir; eksik beyan, bir gün
   * `include`u `select`e çeviren birinin alanı sessizce düşürmesidir.
   */
  origin?: string;
  /**
   * KAZANIM İZİ — `UNKNOWN` | `PURCHASED_CASH` | `GRANT_SUB` |
   * `PURCHASED_GOLD` | `EARNED_EVENT` | `EARNED_DROP` | `EARNED_RANK`
   * (PK-doktrin-09). Rozet YALNIZ `EARNED_*` izde basılır.
   *
   * ⚠ `origin`in İKİZİ DEĞİL, TERS YÖNLÜ ikinci bir kafes: `origin`
   * "satılabilir mi" (para güvenliği, karışımda EN KISITLAYICI yapışır),
   * bu "kazanıldı mı" (mülkiyet kanıtı, EN GÜÇLÜ KAZANIM yapışır).
   * Sözlük ve çökme kuralı: `./kazanim.ts`.
   */
  acquisition?: string;
  /** Rozetin altındaki satır ("Sezon 3 · Rütbe 12"). `UNKNOWN` izde YOK. */
  sourceLabel?: string | null;
  /**
   * S2-k · SK EŞYASININ GERÇEK HÂLİ (2026-10-02). Yalnız SK satırlarında dolu
   * (`SK_KEYBOARD` · `SK_MASTER` · `SK_COSMETIC` · `H2O`), öteki her satırda
   * alan YOK.
   *
   * 🔴 NİYE: bu satırlarda `level` kademe DEĞİL, hesap içi SERİ NO'dur
   * (`UserItem` tekilliği örnekleri onunla ayırır) ve H2O `quantity`si
   * centi'dir. Genel envanter `level`den kademe/"+N" türetince seri 3 olan
   * Standard +0 klavye "+3" görünüyordu; 40 H2O 4000 sayılıyordu; her
   * kozmetik "Keyboard Cosmetic" adını taşıyordu. Doğru sayı burada; `name`
   * de SK satırlarında eşyanın gerçek adıdır.
   */
  sk?: SkEsyaGorunumu;
  /**
   * COİN SATIRI (Server COIN dilimi, 2026-10-02 · h.31 "coin = sıradan eşya").
   * Yalnız `quantityE8` dolu satırda var; genel satırda alan YOK. Coin adedi
   * taban birimdir (1 coin = 10⁸), **tamsayı METNİ** ("50000000" = 0,5 coin;
   * `number` 2⁵³'te hassasiyet kaybeder). `quantity` coin satırında daima 0
   * (DB kilidi) — istemci coin adedini buradan okur. Sıfır bakiye "0" döner.
   */
  coinSymbol?: string | null;
  quantityE8?: string;
  /** = quantityE8 − açık pazar emri rezervi (E8, tamsayı metni, ≥ 0). */
  availableQuantityE8?: string;
}

/** SK eşyasının envanterdeki gerçek hâli — `kind` ile ayrışır. */
export type SkEsyaGorunumu =
  | {
      kind: 'KEYBOARD' | 'MASTER';
      keyboardId: string;
      tier: string;
      plus: number;
      leverage: number;
      name: string;
      /** = `level` (hesap içi seri no; ekranda "No. 7"). */
      serial: number;
      season: number;
      equipped: boolean;
      trial: boolean;
      trialEndsAt: string | null;
      status: string;
      legend: boolean;
      /** Aktarılamaz (hediye/takas/mağaza/exchange 409) — `sk-klavye/aktarim.rules`. */
      transferable: false;
    }
  | {
      kind: 'COSMETIC';
      cosmeticId: string | null;
      name: string;
      rarity: string | null;
      cosmeticKind: string | null;
      serial: number;
      /** Aktarılamaz (hediye/takas/mağaza/exchange 409) — DERSLER KARAR 46. */
      transferable: false;
    }
  | {
      kind: 'CURRENCY';
      unit: 'H2O';
      /** H2O birimiyle (iki ondalık); `quantity` centi kalır (tamsayı sözleşmesi). */
      amount: number;
      unitScale: number;
    };

export interface UserItemDetailView extends UserItemListView {
  gameId?: string;
  categoryId?: string;
  game?: string;
  category?: string;
}

export interface UserGameItemView {
  id: string;
  itemCode: string;
  name: string;
  description: string;
  imageUrl: string;
  metadata: JsonValue;
  availableQuantity: number;
  categoryId?: string | null;
  /**
   * KARAR 106 K2 · Blok 300 (add-only): `UserItem.level` aynen (NOT NULL,
   * default 0). Aynı `itemCode` farklı seviyede ayrı satırdır; sahip olunan
   * ama kuşanılmamış kart da gerçek seviyeyi bu alandan okur.
   */
  level: number;
}

export interface EquippedGameItemView extends UserGameItemView {
  equippedSlot: number | null; // null = not equipped
  /**
   * 🔴 KUŞANMA KIYASININ ÜÇ EKSENİ (indeks:21.6 · köken mührü, 2026-09-11).
   *
   * Bu üç alan buraya bir SESSİZ KAYIP ölçüldüğü için eklendi. `UserItem`
   * birincil anahtarı `@@unique([userId, itemId, level])` olduğundan AYNI
   * `itemCode` FARKLI SEVİYELERDE AYRI SATIRLARDIR — ve kuşanma listesi tam
   * da o satırların yan yana durduğu tek yüzeydir. Eski DTO alanları elle
   * seçiyordu ve üçü de düşüyordu; iki satır istemcide BİREBİR AYNI
   * görünüyordu (aynı `name` · `imageUrl` · `itemCode`; ayrışan tek alan `id`).
   *
   * Kayıp kozmetik DEĞİLDİ: KEYBOARD'ın `level`i KALDIRAÇTIR
   * (`resolveKeyboardMultiplier` → `leverage = cappedLevel + 1`). Rütbeyle
   * kazanılmış `level: 11010` bir KEYBOARD (11011x) ile satın alınmış
   * `level: 0` kopya (1x) ayırt edilemiyordu; oyuncu yanlış satırı kuşanıp
   * kazanılmış gücünü SESSİZCE kullanamıyordu.
   *
   * ⚠ `acquisition` bir YETKİ alanı değil GÖRÜNÜRLÜK alanıdır: hiçbir güç,
   *   çarpan, skor ya da drop oranı ona bakmaz (pay-to-win yapısal imkânsız;
   *   skor çiğ APS). `level` GÜCÜ söyler, `acquisition` GEÇMİŞİ söyler ve
   *   ikisi karıştırılmaz. Sözlük + çökme kuralı: `./kazanim.ts`.
   */
  level: number;
  /** Kazanım izi — rozet YALNIZ `EARNED_*`te basılır, `UNKNOWN` basmaz. */
  acquisition: string;
  /** Rozetin altındaki satır ("Sıralama · Primal"). `UNKNOWN` izde YOK. */
  sourceLabel: string | null;
}
