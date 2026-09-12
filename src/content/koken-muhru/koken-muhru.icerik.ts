/**
 * ═══════════════════════════════════════════════════════════════════════════
 * KÖKEN MÜHRÜ — THE ORIGIN SEAL · İÇERİK BİLDİRİMİ (indeks:21.6, 2026-09-11)
 * tür: item-ailesi
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ⚠ BU DOSYA BİR SERVİS DEĞİLDİR. Route yok · Prisma yazımı yok · socket yok.
 *   Yalnız İÇERİK + KURAL bildirir; `tests/icerik/koken-muhru-nobet.test.ts`
 *   bunu okur. Üretim kodu yok, üretimin ŞARTNAMESİ var.
 *
 * İLKE — "Kazanım ekranın değil EŞYANIN özelliğidir."
 *   Bir rozet ekrana çizilen bir süs değildir: eşyanın kendisi nasıl geldiğini
 *   taşır ve aynı eşyanın satın alınmış kopyası o izi ASLA taşımaz.
 *
 * ═══ BU BİLDİRİM NE DEĞİL — ÜÇ KOMŞUSUNUN ÜSTÜNE YAZMAZ ════════════════════
 *  · KAFES        `src/features/user/item/kazanim.ts` — TEK gerçek kaynak.
 *    `kazanilmisMi` · `yukselirMi` · `kokenEtiketiGosterilir` İTHAL EDİLİR.
 *  · EKRAN DAMGASI `src/features/user/item/kazanim-muhru.ts` — damga kelimesi
 *    (`PROVEN`), kanal defteri, mühürsüz hâlin cümlesi. ORADA yazılı, burada
 *    TEKRARLANMAZ (kural iki yerde dururken mutasyon yeşil kalır).
 *  · KÜL          `src/features/user/item/kul-kaynagi.ts` — ödeme rayı olan
 *    parçada SPLIT kapalı. Aynı ölçümün ikizi burada YENİDEN yapılmaz.
 *
 * BU DOSYANIN KENDİ İŞİ, ötekilerin kapsamadığı TEK soru:
 *   **HANGİ EŞYA AİLESİNDE mühür ne anlama gelir, ve künye/kuşanma
 *   yüzeyinde ne YAZAR?**
 *
 * ═══ 🔴 BRIEF DÜZELTMESİ — "yan yana duran iki kopya" ÖLÇÜLDÜ ═══════════════
 * Aday metin şunu vaat ediyordu: *"Aynı kodlu iki eşya yan yana durduğunda
 * hangisinin kazanıldığı gizlenemez."* Şema bunu OLDUĞU GİBİ desteklemiyor:
 *   `@@unique([userId, itemId, level], name: "user_item_unique_user_item")`
 * ⇒ AYNI KOD + AYNI SEVİYE İKİ KOPYA **YAN YANA DURMAZ, BİRLEŞİR**
 *   (`addUserItemByCode` → `upsert.update.quantity.increment`). Yığın tektir,
 *   iz tektir ve `kazanimIziniYukselt` onu EN GÜÇLÜ değere çeker.
 *
 * Vaadin DOĞRU olduğu tek hâl: **SEVİYE FARKI**. `level` birincil anahtarın
 * parçası olduğu için aynı `itemCode` farklı seviyelerde AYRI SATIRLARDIR —
 * ve kanallar bilerek farklı seviyelerde teslim eder (§2). Rütbe-1 Primal bir
 * KEYBOARD `level: 11010`, satın alınan kopya `level: 0` doğar: İKİ SATIR,
 * yan yana, aynı ad, aynı görsel. "Yan yana" işte BURADA gerçektir.
 *
 * ⇒ Bu yüzden künye metni "iki kopya" demez; **YIĞIN** ve **SATIR** der.
 *   Olmayan bir yüzeyi anlatan içerik ölü içeriktir.
 *
 * ═══ 🔴 KAPATTIĞI SESSİZ KAYIP (ağırlık merdiveni 1) ═══════════════════════
 * `getEquippedGameItems` — kuşanma listesinin TA KENDİSİ, slottaki ile adayın
 * yan yana durduğu tek yüzey — alanları ELLE seçen bir `.map()` ile dönüyordu
 * ve üçü birden düşüyordu: `acquisition` · `sourceLabel` · `level`.
 * Sonuç ölçülebilir bir kayıptı, kozmetik değil:
 *   · KEYBOARD'ın `level`i KALDIRAÇTIR (`resolveKeyboardMultiplier`:
 *     `leverage = cappedLevel + 1`). Rütbeyle kazanılmış `level: 11010` bir
 *     KEYBOARD ile satın alınmış `level: 0` kopya, kuşanma listesinde
 *     BİREBİR AYNI görünüyordu (aynı `name` · aynı `imageUrl` · aynı
 *     `itemCode`; ayrışan tek alan `id`).
 *   · Oyuncu yanlış satırı kuşanırsa 11011x yerine 1x ile pozisyon açar ve
 *     bunu HİÇBİR YERDE görmez. Kazanılmış güç sessizce kullanılamaz olur.
 * Alan DB'de vardı, iki uçta (`liste`, `detay`) gönderiliyordu, tam da
 * KIYASIN YAPILDIĞI yerde düşüyordu — [[feedback_var_olmak_anlamli_degil]].
 */
import {
  ItemAcquisition,
  KAZANIM_SIRASI,
  kazanilmisMi,
  kokenEtiketiGosterilir,
} from '../../features/user/item/kazanim';
import { MUHUR_DAMGASI, MUHUR_KANALLARI } from '../../features/user/item/kazanim-muhru';
import { DOKTRIN_RELIK_ONEKLERI } from '../../features/lfa/relik-onekleri';

// ═══════════════════════════════════════════════════════════════════════════
// 1. AİLE SINIFLARI — ölçümden doğdu, elle uydurulmadı
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Bir eşya ailesinin mühür GERÇEĞİ, o aileye ULAŞAN kanallardan türer.
 * Dört sınıf da kaynaktan okundu (çapa: SEMBOL, satır no değil — satır kayar,
 * [[feedback_satir_referansi_curur]]).
 */
export type AileSinifi =
  | 'DOKTRIN_RELIGI'
  | 'ETKINLIK_UCLUSU'
  | 'KUSANILABILIR'
  | 'SARF_VE_PARA';

export type AileTanimi = {
  sinif: AileSinifi;
  /** EN kanonik ad — doktrin damgası, çeviri tablosuna GİRMEZ. */
  ad: string;
  /** Aileyi seçen ölçüt (kod içindeki gerçek yüklem). */
  olcut: string;
  /** Bu aileye ULAŞAN kanallar — `MUHUR_KANALLARI` değerleriyle aynı sözlük. */
  kanallar: readonly ItemAcquisition[];
  /** Ulaşmayan kanal ve NİYE ulaşmadığı (boşsa hepsi ulaşır). */
  ulasmayan: Readonly<Record<string, string>>;
  /** Künyede mühür satırı GÖSTERİLİR Mİ — §4'teki yasa. */
  muhurGosterilir: boolean;
  /** Gösterilmiyorsa dürüst sebep; gösteriliyorsa null. */
  gizlemeSebebi: string | null;
  /** Ailenin TME tonundaki tek satırı — EN kanonik. */
  lore: string;
  /** Oyuncuya görünen normal metnin TR paritesi. */
  loreTR: string;
  /** Kanıt çapası: bu sınıfın ölçüldüğü dosya. */
  capa: string;
};

export const AILE_DEFTERI: readonly AileTanimi[] = [
  {
    sinif: 'DOKTRIN_RELIGI',
    ad: 'RELICS OF THE ORDERS',
    olcut: `itemCode ${DOKTRIN_RELIK_ONEKLERI.join(' | ')} öneklerinden biriyle başlar`,
    // Rütbe havuzu relik DIŞLAMAZ; drop havuzu `RELIK_DISLAMA` ile dışlar.
    kanallar: ['EARNED_RANK'],
    ulasmayan: {
      EARNED_DROP:
        'LFA drop havuzu relikleri DIŞLAR (`RELIK_DISLAMA`). Kimlik nesnesi rastgele düşmez.',
      EARNED_EVENT:
        'Erken oyuncu üçlüsü relik içermez (`EARLY_USER_REWARD_ITEMS`).',
      EARNED_QUEST:
        'Görev ödül tablosu relik ÖDEMEZ: `quest.katalogu.ts`in tüm satırları Gold + iki ' +
        'yenileme parşömeni. Kimlik nesnesi günlük bir görevden doğmaz.',
      EARNED_SEASON:
        'Sezon ödül tablosu da relik ödemez (`seed-season-3.ts#items` yalnız iki parşömen). ' +
        'RELIC ROAD tam bu boşluğu kapatmak için tasarlandı ve eşikleri ÖLÇÜM BEKLİYOR.',
    },
    muhurGosterilir: true,
    gizlemeSebebi: null,
    lore: 'A relic answers to rank alone. Nothing random ever carried this one.',
    loreTR: 'Relik yalnız rütbeye cevap verir. Bunu hiçbir rastlantı taşımadı.',
    capa: 'src/features/lfa/lfa.drop.ts#RELIK_DISLAMA · relik-onekleri.ts#DOKTRIN_RELIK_ONEKLERI',
  },
  {
    sinif: 'ETKINLIK_UCLUSU',
    ad: 'THE FIRST TEN THOUSAND',
    olcut: "itemCode ∈ EARLY_USER_REWARD_ITEMS ['FIRE_MASTER','KEYBOARD','REFINE_MASTER']",
    kanallar: ['EARNED_EVENT', 'EARNED_DROP', 'EARNED_RANK'],
    ulasmayan: {
      EARNED_QUEST:
        'Görev tablosu bu üç kodu (FIRE_MASTER · KEYBOARD · REFINE_MASTER) vermiyor; ' +
        'ödediği tek şey Gold ve iki yenileme parşömeni.',
      EARNED_SEASON:
        'Sezon kademe tablosu da bu üç kodu vermiyor. Üçlü SAYIYA bağlıdır (ilk 10.000) ve ' +
        'sezon o sayıyı taşımaz.',
    },
    muhurGosterilir: true,
    gizlemeSebebi: null,
    // Üç kanalın da ulaştığı TEK aile: aynı adın üç ayrı kanıtı olabilir.
    lore: 'One name, three different proofs. The seal says which road you walked.',
    loreTR: 'Tek ad, üç ayrı kanıt. Mühür hangi yoldan yürüdüğünü söyler.',
    capa: 'src/features/reward/early-user-reward.service.ts#EARLY_USER_REWARD_ITEMS',
  },
  {
    sinif: 'KUSANILABILIR',
    ad: 'THE WORKING GEAR',
    olcut: "status ACTIVE · consumable false · temel sarf değil · relik değil",
    kanallar: ['EARNED_DROP', 'EARNED_RANK'],
    ulasmayan: {
      EARNED_EVENT: 'Etkinlik yalnız üç kodu verir; bu aile o listede yok.',
      EARNED_QUEST:
        'Görev ödülü kuşanılabilir parça ÖDEMİYOR — ölçüldü: `quest.katalogu.ts`in dokuz ' +
        'satırının tamamı Gold + sarf. Bu bir tasarım kararı değil BUGÜNKÜ TABLO; tablo ' +
        'değişirse Y14 kırmızı yanar.',
      EARNED_SEASON:
        'Sezon kademesi de kuşanılabilir parça ödemiyor (`seed-season-3.ts#items`). RELIC ' +
        'ROAD bunu değiştirecek yoldur ve eşiği yazılmadan canlıya çıkamaz.',
    },
    muhurGosterilir: true,
    gizlemeSebebi: null,
    lore: 'Gear remembers the hour it was won. You cannot buy that hour back.',
    loreTR: 'Teçhizat kazanıldığı saati hatırlar. O saat sonradan satın alınmaz.',
    capa: 'src/features/lfa/lfa.drop.ts#kademeliDropHavuzu · lfa-leaderboard-reward.worker.ts#grantRewardItem',
  },
  {
    sinif: 'SARF_VE_PARA',
    ad: 'STORES AND COIN',
    olcut: "itemCode ∈ BASIC_CONSUMABLE_CODES ['GOLD','REFINEMENT_BOOST_SCROLL','REFINEMENT_COPY_SCROLL']",
    // DB'de iz VAR (resolveBasicDrop `EARNED_DROP` yazar, rank Basic kademesi
    // `EARNED_RANK` yazar) — ama künyede GÖSTERİLMEZ. Sebep §4'te.
    //
    // 🔴 2026-09-12 ÖLÇÜMÜ — GÖREV VE SEZON YALNIZ BURAYA DÜŞÜYOR. İz taşıma
    //    işi bittiğinde (`acquisition` artık çağırandan geliyor) iki yeni kanal
    //    doğdu; ikisinin de ödediği HER ŞEY bu ailenin üç kodundan biri:
    //    `quest.katalogu.ts` dokuz satır → Gold + iki parşömen;
    //    `seed-season-3.ts#items` → aynı iki parşömen + Gold.
    //    ⇒ İz DB'ye YAZILIYOR ama oyuncu bugün YENİ BİR ROZET GÖRMÜYOR.
    //      Bunu gizlemek "kazanım kanıtı geldi" diye yanlış bir zafer ilan
    //      etmek olurdu; `GORUNMEZ_KANALLAR` onu ADIYLA yazıyor ve Y14
    //      tablo değiştiği gün kırmızı yanar.
    kanallar: ['EARNED_DROP', 'EARNED_RANK', 'EARNED_QUEST', 'EARNED_SEASON'],
    ulasmayan: {
      EARNED_EVENT: 'Etkinlik üçlüsü sarf içermez.',
    },
    muhurGosterilir: false,
    gizlemeSebebi:
      'Mislî yığın kopya başına kanıt taşıyamaz: bu üç kod nakit paketlerinde SATILIYOR ve ' +
      'abonelikte `origin: PURCHASE` ile teslim ediliyor. Satın alınan kopya kazanılmış kopyayla ' +
      'AYNI yığında birleşir, iz yalnız yukarı çıkar ⇒ yığının tamamı "kazanılmış" ilan edilirdi. ' +
      'Bu bir pay-to-win değil ama KANIT ENFLASYONUDUR ve bu deponun para etiği onu yasaklar.',
    lore: 'Coin proves nothing. It is spent, not earned.',
    loreTR: 'Para hiçbir şey kanıtlamaz. O harcanır, kazanılmaz.',
    capa: 'src/features/user/item/kul-kaynagi.ts (aynı ölçüm) · lfa.drop.ts#resolveBasicDrop',
  },
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 2. SEVİYE GERÇEĞİ — "yan yana"nın TEK gerçek hâli
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Kanalların TESLİM SEVİYELERİ. Bu tablo bir tasarım tercihi değil, üç canlı
 * yazıcının BUGÜN yazdığı değerlerin aynasıdır. Önemi: `level` birincil
 * anahtarın parçasıdır ⇒ farklı seviye = AYRI SATIR = gerçek "yan yana".
 *
 * ⚠ LFA DONUK: bu tablo LFA'yı TARİF EDER, BELİRLEMEZ. Kaynağı değişirse
 *   burası DEĞİL, nöbet kırmızı yanar ve bildirim kaynağa göre düzeltilir.
 */
export type SeviyeSatiri = {
  kanal: ItemAcquisition;
  kademe: string;
  seviye: number;
  /** Bu seviyenin oyuncu için ölçülebilir karşılığı (varsa). */
  karsilik: string | null;
};

export const TESLIM_SEVIYELERI: readonly SeviyeSatiri[] = [
  { kanal: 'EARNED_RANK', kademe: 'Primal (rütbe 1)', seviye: 11010, karsilik: 'KEYBOARD ise kaldıraç 11011x' },
  { kanal: 'EARNED_RANK', kademe: 'Ancient (rütbe 2-3)', seviye: 1010, karsilik: 'KEYBOARD ise kaldıraç 1011x' },
  { kanal: 'EARNED_RANK', kademe: 'Paragon (rütbe 4-10)', seviye: 10, karsilik: 'KEYBOARD ise kaldıraç 11x' },
  { kanal: 'EARNED_RANK', kademe: 'Normal (rütbe 11-25)', seviye: 0, karsilik: 'KEYBOARD ise kaldıraç 1x' },
  { kanal: 'EARNED_RANK', kademe: 'Basic (rütbe 26-100)', seviye: 0, karsilik: null },
  { kanal: 'EARNED_DROP', kademe: 'Primal', seviye: 11010, karsilik: 'KEYBOARD ise kaldıraç 11011x' },
  { kanal: 'EARNED_DROP', kademe: 'Ancient', seviye: 1010, karsilik: 'KEYBOARD ise kaldıraç 1011x' },
  { kanal: 'EARNED_DROP', kademe: 'Paragon', seviye: 10, karsilik: 'KEYBOARD ise kaldıraç 11x' },
  { kanal: 'EARNED_DROP', kademe: 'Normal', seviye: 0, karsilik: 'KEYBOARD ise kaldıraç 1x' },
  { kanal: 'EARNED_EVENT', kademe: 'İlk 10.000 oyuncu', seviye: 0, karsilik: null },
] as const;

/**
 * YIĞIN GERÇEĞİ — künyenin üçüncü satırı. Oyuncu şunu sorar: "iki tane var,
 * hangisi benim kazandığım?" Cevap ŞEMADAN gelir ve iki hâli vardır.
 */
export const YIGIN_GERCEGI = {
  /** Aynı kod + AYNI seviye: tek satır. Kopyalar birleşir. */
  birlesikEN:
    'Copies at the same level share one line. Buying another cannot unmake this seal.',
  birlesikTR:
    'Aynı seviyedeki kopyalar tek satırda durur. Bir tane daha satın almak bu mührü bozmaz.',
  /** Aynı kod + FARKLI seviye: ayrı satırlar, ayrı izler. */
  ayrikEN: 'Different levels are different lines. Each one carries its own origin.',
  ayrikTR: 'Farklı seviyeler farklı satırlardır. Her biri kendi kökenini taşır.',
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 3. KUŞANMA KIYASI — slottaki ile aday
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Kuşanma listesinde iki satır kıyaslanırken oyuncunun görmesi gereken ÜÇ
 * eksen. Sıra ANLAMLIDIR: önce ölçülebilir olan (seviye), sonra kanıt.
 *
 * 🔴 KÖKEN BİR ÜSTÜNLÜK EKSENİ DEĞİLDİR. Mühür güç vermez: çarpanı yoktur,
 * sıralamaya dokunmaz (skor çiğ APS), drop oranına etki etmez. Kıyasta
 * `seviye` GÜCÜ söyler, `mühür` GEÇMİŞİ söyler ve ikisi KARIŞTIRILMAZ —
 * karışsaydı "kazanılmış olan daha güçlüdür" yalanı doğardı ve bir gün
 * o yalan bir SKU'ya bağlanırdı.
 */
export type KiyasEkseni = {
  eksen: 'SEVIYE' | 'MUHUR' | 'KAYNAK';
  /** DTO alanı — sunucunun GÖNDERDİĞİ ad. */
  alan: 'level' | 'acquisition' | 'sourceLabel';
  baslikEN: string;
  baslikTR: string;
  /** Bu eksen bir güç iddiası taşır mı. */
  gucIddiasi: boolean;
};

export const KIYAS_EKSENLERI: readonly KiyasEkseni[] = [
  { eksen: 'SEVIYE', alan: 'level', baslikEN: 'LEVEL', baslikTR: 'SEVİYE', gucIddiasi: true },
  { eksen: 'MUHUR', alan: 'acquisition', baslikEN: 'ORIGIN', baslikTR: 'KÖKEN', gucIddiasi: false },
  { eksen: 'KAYNAK', alan: 'sourceLabel', baslikEN: 'EARNED AT', baslikTR: 'KAZANILDIĞI YER', gucIddiasi: false },
] as const;

/** Kuşanma listesinin bu üç alanı TAŞIMASI ŞARTTIR — nöbet DTO'ya bakar. */
export const KUSANMA_ZORUNLU_ALANLAR: readonly string[] = KIYAS_EKSENLERI.map(e => e.alan);

// ═══════════════════════════════════════════════════════════════════════════
// 4. GÖRSEL DİL — kazanılan ile satın alınan aynı dili KONUŞMAZ
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Token'lar. `brandGold` = `Color.swift#brandGold` (FFD700), QuestStripView'da
 * "kazanılmış → brandGold" olarak zaten yaşıyor — yeni bir renk DOĞMAZ.
 *
 * ⚠ SATIN ALINAN AŞAĞILANMAZ: nötr token KENDİ BAŞINA tamdır. Üstü çizilmez,
 *   soluklaştırılmaz, "sahte/temel/sıradan" denmez, uyarı ikonu almaz.
 *   Ayrım TEK YÖNLÜDÜR: kazanılmışın bir izi VARDIR, ötekinin YOKTUR.
 */
export const GORSEL_DIL = {
  kazanilmis: { token: 'brandGold', damga: MUHUR_DAMGASI },
  satinAlinmis: { token: 'brandMuted', damga: null },
  /** Aşağılama sözlüğü — nöbet bu kelimeleri metinlerde ARAR ve yasaklar. */
  yasakliAsagilama: [
    'fake', 'sahte', 'merely', 'sadece satın', 'just bought', 'lesser',
    'inferior', 'not real', 'gerçek değil', 'basit kopya',
  ],
} as const;

/** Mühür bir mal değildir: teklif şekli taşıyan hiçbir cümle doğamaz. */
export const SATIS_YASAGI = {
  satilirMi: false,
  gerekce:
    'Satılan kanıt kanıt değildir. Mühür ÖDÜL vermez (çarpan yok · sıralama yok · ' +
    'drop oranı yok), yükseltilemez, rotasyona girmez, tamamlanmaz.',
  /** Var olmayacak ürünler — ad olarak çivilenir ki biri "ekleyelim" diyemesin. */
  dogmayacakUrunler: [
    'mührü tamamla paketi',
    'köken yükseltme',
    'mühür rotasyonu',
    'mühür kozmetiği',
  ],
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 5. HAREKET SÖZLEŞMESİ
// ═══════════════════════════════════════════════════════════════════════════

/**
 * 🔴 MÜHÜR HAREKET ETMEZ — VE BU BİR ÖLÇÜM KARARIDIR, ZEVK DEĞİL.
 *
 * Mühür bir KUTLAMA değil bir KÜNYE SATIRIDIR: envanterde yüzlerce kez, kaydırma
 * sırasında saniyede onlarca kez çizilir. Kaydırmada tekrarlanan her efekt
 * [[feedback_siklik_olcumdur]] gereği "her karede" maliyetidir ve iPhone Air
 * tabanında ana iş parçacığı bütçesi 8.33 ms'dir.
 *
 * ⇒ EK MALİYET: **0 ms.** Dayanak ölçüm değil YOKLUKTUR — çizilen şey statik
 *   bir metin + token rengidir; `Animatable` yok, `TimelineView` yok,
 *   `repeatForever` yok, gölge/blur/maske yok. Bir efekti ölçmeden eklemek bu
 *   deponun yasak listesinde; ölçmeden EKLEMEMEK ise ücretsizdir.
 *
 * REDUCE MOTION: hiçbir fark yok — kapalıyken de açıkken de AYNI statik satır.
 *   Kapatılacak bir hareket olmadığı için dürüst hâl ZATEN tek hâldir.
 *
 * YAŞAM DÖNGÜSÜ: yok (başlayan bir şey yok ⇒ durdurulacak bir şey yok).
 *   `onDisappear` gerektiren tek şey `repeatForever`dır ve burada YOKTUR.
 *
 * GEÇİŞ — tek hareketli an: kuşanma listesinde slot değiştiğinde satırın
 *   yeniden düzenlenmesi. O geçiş MÜHRE AİT DEĞİLDİR, listenin kendisine
 *   aittir ve `RDLMotion.honest(...)` üzerinden gider (doğrudan
 *   `withAnimation(.easeInOut(duration:))` Reduce Motion kapısını atlar).
 *   Mühür o geçişte AYRICA animasyon almaz — kanıt "belirmez", zaten oradadır.
 */
export const HAREKET_SOZLESMESI = {
  ekMaliyetMs: 0,
  dayanak: 'Statik metin + token rengi; Animatable/TimelineView/repeatForever/blur YOK.',
  reduceMotion: 'Fark yok — tek ve aynı statik satır.',
  yasamDongusu: 'Yok; başlayan hareket olmadığı için durdurulacak hareket de yok.',
  gecisYolu: 'RDLMotion.honest',
  /** Ölçüm tabanı olmadığı için PARK EDİLEN tek fikir — üretilmedi. */
  parkEdilen: {
    ne: 'Mühür ilk kez basıldığında kutlama (yığın birleşmesine rağmen iz ayakta kaldığı an).',
    niye:
      'iOS tarafında bu yüzeyin kare ölçümü YOK (ölçüm borcu). Kutlama grameri ' +
      'PnLCelebrationOverlay DNA’sına ve achievement host’a bağlanmalı; taban ölçümü ' +
      'olmadan maliyet EKLENMEZ.',
    durum: 'PARK-OLCUM',
  },
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 6. UX SÖZLEŞMESİ
// ═══════════════════════════════════════════════════════════════════════════

export const UX_SOZLESMESI = {
  yuzeyler: [
    {
      ad: 'Envanter künyesi',
      dokunus: 1,
      not: 'Envanter → eşya. Künye satırı zaten orada; mühür o satırın İÇİNDE, yeni ekran YOK.',
    },
    {
      ad: 'Kuşanma listesi (slottaki ↔ aday)',
      dokunus: 2,
      not: 'Aktivite → slot. Kıyas üç ekseni yan yana gösterir (§3).',
    },
  ],
  /** Boş durum: kanıt uydurmayan, özür dilemeyen tek cümle. */
  bosDurumEN: 'Nothing sealed yet. The first drop writes the first line.',
  bosDurumTR: 'Henüz mühürlü bir şey yok. İlk düşüş ilk satırı yazar.',
  hedefAlaniPt: 44,
  /** Mühür DOKUNULABİLİR DEĞİLDİR: bilgi taşır, eylem açmaz. */
  dokunulabilirMi: false,
  /**
   * VoiceOver: mühür bir DÜĞME DEĞİL bir ETİKETTİR (dokunma eylemi yok).
   * Düğme demek, olmayan bir eylemi vaat etmektir. Tek metinde okunur ki
   * ekran okuyucu iki ayrı parça diye bölmesin.
   */
  voiceOverRolu: 'text',
  voiceOverKalibiEN: '{itemName}, level {level}, proven, earned at {sourceLabel}',
  voiceOverKalibiTR: '{itemName}, seviye {level}, mühürlü, {sourceLabel} kazanıldı',
  /** Mühürsüz satırda köken HİÇ OKUNMAZ — "satın alındı" diye duyurmak aşağılamaktır. */
  voiceOverMuhursuzEN: '{itemName}, level {level}',
  /** Sahte aciliyet sözlüğü — nöbet metinlerde arar. */
  yasakliAciliyet: [
    'son şans', 'last chance', 'countdown', 'geri sayım', 'expires',
    'hurry', 'only today', 'süre doluyor',
  ],
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 7. KOPYALANMAYANLAR — referanstan ALMADIKLARIMIZ ve NİYE
// ═══════════════════════════════════════════════════════════════════════════

export const KOPYALANMAYANLAR: readonly { ne: string; niye: string }[] = [
  {
    ne: 'Nadirlik teşhiri (harf-derece ikonografisi: S/A/B kartları)',
    niye:
      'Derece bir KITLIK dramıdır; bizde kanıt ne kadar ENDER değil, nasıl KAZANILDIĞIdır. ' +
      'Mühür tek biçimlidir: PROVEN ya vardır ya yoktur, kademesi yoktur.',
  },
  {
    ne: 'Sunucu geneli çekiliş duyuru bandı',
    niye:
      'Başkasının şansını senin üstünde baskıya çeviren bir kalemdir. Loot box/gacha yok, ' +
      'whale-avı yok, sahte kıtlık yok.',
  },
  {
    ne: 'Kart-açılış nadirlik sinematiği',
    niye:
      'Açılış sineması bir kumar ritmidir; ayrıca ölçülmemiş kare maliyetidir. ' +
      'Mühür belirmez, zaten oradadır.',
  },
  {
    ne: 'Dolap dili ("Unlocked" tek kelimesi)',
    niye:
      'Rozetle alınanı nakitle alınanla aynı cümleye sokar — doğrudan "zorluk GİZLENEMEZ" ihlali.',
  },
  {
    ne: 'Özel isimler · şehir/karakter/hamle adları · ikonografi',
    niye: 'IP taşınmaz. Sözlük kendi evrenimizin: odak · sabır · zincir · eşik · döngünün ortası.',
  },
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 8. SAF YARDIMCILAR — nöbet bunları çağırır (kural TEK YERDE durur)
// ═══════════════════════════════════════════════════════════════════════════

/** Bir itemCode hangi aile sınıfına düşer. Sıra ANLAMLIDIR: en dar ölçüt önce. */
export function aileSinifi(itemCode: string, consumable: boolean): AileSinifi {
  if (DOKTRIN_RELIK_ONEKLERI.some(onek => itemCode.startsWith(onek))) return 'DOKTRIN_RELIGI';
  if (['GOLD', 'REFINEMENT_BOOST_SCROLL', 'REFINEMENT_COPY_SCROLL'].includes(itemCode))
    return 'SARF_VE_PARA';
  if (['FIRE_MASTER', 'KEYBOARD', 'REFINE_MASTER'].includes(itemCode)) return 'ETKINLIK_UCLUSU';
  return consumable ? 'SARF_VE_PARA' : 'KUSANILABILIR';
}

export function aileTanimi(sinif: AileSinifi): AileTanimi {
  const t = AILE_DEFTERI.find(a => a.sinif === sinif);
  if (!t) throw new Error(`Aile tanımı yok: ${sinif}`);
  return t;
}

export type KunyeGorunumu = {
  muhur: boolean;
  damga: string | null;
  kaynak: string | null;
  /** Gizlendiyse dürüst sebep (aile kuralı) — oyuncuya değil, deftere. */
  gizlemeSebebi: string | null;
};

/**
 * KAFESTE GERÇEKTEN VAR MI — ve niye `kazanilmisMi` TEK BAŞINA YETMİYOR.
 *
 * 🔴 BU KAPI BİR NÖBET KIRMIZISINDAN DOĞDU (M0, 2026-09-11). `kazanilmisMi`
 * bir ÖNEK testidir (`a.startsWith('EARNED_')`), ÜYELİK testi değil. Sonuç:
 * kafeste OLMAYAN `'EARNED_FROM_NOWHERE'` gibi bir dize rozet BASTIRIYOR.
 *
 * Bu teorik değil, çünkü `UserItem.acquisition` şemada serbest bir `String`
 * (`@default("UNKNOWN")`): göç, elle grant, backfill ya da kafese eklenmeden
 * yazılmış yeni bir kanal oraya herhangi bir dize koyabilir — ve o dize
 * `EARNED_` ile başlıyorsa oyuncuya KANIT diye sunulurdu. Kanıt uydurmanın
 * en sessiz biçimi budur.
 *
 * ⚠ `kazanim.ts` KASTEN DEĞİŞTİRİLMEDİ: o kafes paylaşılan bir hükümdür ve
 *   `kazanimGucu` (−1) ile `yukselirMi` (fail-closed) tam da bilinmeyen değeri
 *   hesaba katarak yazılmış. Yani dosyanın kendi felsefesi FAIL-CLOSED; tek
 *   fail-open uç `kazanilmisMi`. Onu tek taraflı değiştirmek kafesin ÖTEKİ
 *   tüketicilerini de (DB yükseltme yolu, ekran damgası) etkilerdi — kapsamı
 *   bu kalemin dışındadır. Burada kapı KENDİ katmanımızda kapatılır ve durum
 *   rapora yazılır.
 */
function kafesteKazanimMi(acquisition: string): boolean {
  return KAZANIM_SIRASI.includes(acquisition as ItemAcquisition) && kazanilmisMi(acquisition);
}

/**
 * KÜNYE SATIRI — kafes + aile kuralının BİRLEŞİMİ.
 *
 * İki kapı arka arkaya: önce KAFES (`kafesteKazanimMi`), sonra AİLE
 * (`muhurGosterilir`). Aile kapısı DB'yi düzeltmez, EKRANI dürüst tutar:
 * mislî yığında iz DB'de durur ama künyede kanıt diye SUNULMAZ.
 *
 * ⚠ FAIL-CLOSED İKİ YÖNDE: aile çözümlenemezse VE iz kafeste tanınmıyorsa
 *   mühür BASILMAZ. "Bilmiyorum" ile "kazanılmış" aynı şey değildir.
 */
export function kunyeGorunumu(
  itemCode: string,
  consumable: boolean,
  acquisition: string,
  sourceLabel: string | null,
): KunyeGorunumu {
  const aile = aileTanimi(aileSinifi(itemCode, consumable));
  if (!aile.muhurGosterilir) {
    return { muhur: false, damga: null, kaynak: null, gizlemeSebebi: aile.gizlemeSebebi };
  }
  const muhur = kafesteKazanimMi(acquisition);
  return {
    muhur,
    damga: muhur ? MUHUR_DAMGASI : null,
    // Kaynak satırı mührün ALTINDADIR: mühür yoksa etiket de çıkmaz.
    kaynak: muhur && kokenEtiketiGosterilir(acquisition, sourceLabel) ? sourceLabel : null,
    gizlemeSebebi: null,
  };
}

/**
 * 🔴 GÖRÜNMEZ KANALLAR — iz YAZILIYOR ama oyuncu ROZET GÖRMÜYOR.
 *
 * Bir kanalın ulaştığı TEK aile mührü gizliyorsa (`muhurGosterilir: false`),
 * o kanal veritabanında dürüst bir iz bırakır ama künyede hiçbir şey
 * göstermez. Bu bir kusur DEĞİLDİR — mislî yığında kopya başına kanıt
 * taşınamaz — ama SESSİZ kalırsa bir YALANA dönüşür: "kazanım izi bağlandı"
 * cümlesi, oyuncunun ekranında bir karşılığı varmış gibi okunur.
 *
 * ⇒ Burada ADIYLA yazılır. Ve tablo değiştiği gün (bir görev ödülü ilk kez
 *   kuşanılabilir bir parça ödediğinde) hesaplanan küme küçülür, bildirim
 *   eskir ve Y14 KIRMIZI yanar — yani rozetin görünür hâle geldiği an
 *   KARAR İSTEYEN bir ana dönüşür, fark edilmeyen bir ana değil.
 */
export const GORUNMEZ_KANALLAR: Readonly<Record<string, string>> = {
  EARNED_QUEST:
    'Görev ödülü bugün YALNIZ mislî yığına düşüyor (Gold + iki yenileme parşömeni). İz ' +
    'DB\'ye yazılır — `kul-kaynagi` ve köken okumaları onu görür — ama künye rozet ' +
    'BASMAZ, çünkü aynı yığın nakit paketlerinde de satılıyor.',
  EARNED_SEASON:
    'Sezon kademesi de yalnız mislî yığına düşüyor (aynı iki parşömen + Gold). Rozetin ' +
    'görünür olacağı yol RELIC ROAD\'dur ve o yol eşiği yazılmadan açılamaz.',
} as const;

/** İz yazan ama hiçbir GÖSTEREN aileye ulaşmayan kanallar — HESAPLANIR. */
export function gorunmezKanallar(): string[] {
  return MUHUR_KANALLARI.map(k => k.kanal as string).filter(kanal => {
    const tasiyan = AILE_DEFTERI.filter(a =>
      (a.kanallar as readonly string[]).includes(kanal),
    );
    return tasiyan.length > 0 && tasiyan.every(a => !a.muhurGosterilir);
  });
}

/**
 * Defter açığı — ailelerin bildirdiği kanallar kafeste GERÇEKTEN var mı,
 * ve her kazanım kanalına EN AZ BİR aile ulaşıyor mu.
 * ("kanalsız içerik yok" ∧ "içeriksiz kanal yok", aile ekseninde.)
 */
export function aileDefteriAcigi(): { kafesDisiKanal: string[]; ailesizKanal: string[] } {
  const bildirilen = new Set<string>(AILE_DEFTERI.flatMap(a => a.kanallar as readonly string[]));
  const canliKanallar = MUHUR_KANALLARI.map(k => k.kanal as string);
  return {
    // Ailelerin saydığı ama kafeste kazanım OLMAYAN bir kanal.
    kafesDisiKanal: [...bildirilen].filter(
      k => !KAZANIM_SIRASI.includes(k as ItemAcquisition) || !kazanilmisMi(k),
    ),
    // Canlı kanal defterinde olup hiçbir ailenin taşımadığı kanal.
    ailesizKanal: canliKanallar.filter(k => !bildirilen.has(k)),
  };
}
