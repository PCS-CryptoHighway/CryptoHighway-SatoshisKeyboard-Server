/**
 * KAZANIM MÜHRÜ — İÇERİK NÖBETİ (21.6). Yasalar adlandırılmıştır:
 *
 *   Y1 KANALSIZ İÇERİK YOK   — her içerik satırı CANLI bir grant yoluna çakılı
 *   Y2 İÇERİKSİZ KANAL YOK   — kafesin her basamağı ya içerik ya SEBEP taşır
 *   Y3 İKİ DİL AYRIDIR       — kazanılan mühürlü, satın alınan NÖTR
 *   Y4 SAHTE KANIT YOK       — mühürsüz satır kaynak etiketi TAŞIYAMAZ
 *   Y5 MÜHÜR SATILMAZ        — mührü açan/zorlayan bir kapı YOKTUR
 *   Y6 SAHTE ACİLİYET YOK    — geri sayım / "son şans" sözlüğü yasak
 *   Y7 KAFESLER KARIŞMAZ     — damga, öteki kafesin ('origin') kelimesi olamaz
 *
 * ⚠ KAPSAM SINIRI AÇIKÇA (kapsamadığını bilmek, kapsadığını sanmaktan iyidir):
 * Y1'in grant-yolu yarısı METİN ÇİVİSİDİR — dosyayı okur ve kanal değerinin +
 * bugünkü etiketin orada GEÇTİĞİNİ arar. Bir metin çivisi "kaç kez · nerede ·
 * hangi rolle" sorusuna cevap VERMEZ ([[feedback_varlik_sorgusu_kordur]]);
 * yakaladığı tek şey, kanalın/etiketin kaynaktan SESSİZCE KAYBOLMASIDIR — ve
 * bu defterin en olası çürüme biçimi tam olarak odur. Kanalın gerçekten satır
 * yazdığını sınayan nöbetler ayrıdır ve DB ile koşar:
 *   tests/user/kazanim-kafesi.test.ts · tests/user/regalia-provenance.test.ts
 *   tests/leaderboard/unvan-kokeni.test.ts
 */
import fs from 'fs';
import path from 'path';
import { KAZANIM_SIRASI, kazanilmisMi } from '../../src/features/user/item/kazanim';
import {
  MUHUR_DAMGASI,
  MUHUR_MANTRASI,
  MUHUR_BOS_HAL,
  MUHUR_BOS_HAL_TR,
  MUHUR_KANALLARI,
  MUHURSUZ_SEBEP,
  muhurGorunumu,
  kanalIcerigi,
  defterAcigi,
} from '../../src/features/user/item/kazanim-muhru';

const KOK = path.resolve(__dirname, '..', '..');

/** Geri sayım / kıtlık sözlüğü — referansın vitrin dilinden ALINMAYANLAR. */
const ACILIYET_SOZLUGU = [
  'son şans',
  'last chance',
  'auto refresh',
  'countdown',
  'geri sayım',
  'expires',
  'süre doluyor',
  'only today',
  'hurry',
];

/**
 * Ödeme sözlüğü — mühür bir mal değildir, fiyatı olamaz.
 *
 * 🔴 DAR KAPSAM, VE BU BİR ÖLÇÜMDEN DOĞDU: ilk yazımda listede `satın al`
 * vardı ve nöbet İLK KOŞUDA kırmızı yandı — kendi doktrin cümlemizi yakaladı:
 * *"Orada olmak sonradan SATIN ALINAMAZ."* Türkçe eklemeli bir dildir;
 * `satın alınamaz` / `satın alınmaz` yasağın TAM TERSİNİ söylerken aynı kökü
 * taşır. Yanlış alarm veren nöbet bir hafta içinde KAPATILIR — o yüzden burada
 * aranan şey KÖK değil, TEKLİF ŞEKLİDİR (fiyat · "şunu al" · "şununla aç").
 * Kapsam dışı kalanı bilmek, kapsadığını sanmaktan iyidir.
 */
const ODEME_SOZLUGU = [
  'price',
  'fiyat',
  'buy now',
  'purchase for',
  'unlock for',
  'p1x',
  'gold ile aç',
  '$',
  '€',
];

const TUM_METINLER = [
  MUHUR_DAMGASI,
  MUHUR_MANTRASI,
  MUHUR_BOS_HAL,
  MUHUR_BOS_HAL_TR,
  ...MUHUR_KANALLARI.flatMap(k => [k.ad, k.baslik, k.lore, k.loreTR]),
  ...Object.values(MUHURSUZ_SEBEP),
];

describe('kazanım mührü — içerik yasaları', () => {
  it('🔴 VAKUM: defter gerçekten dolu ve her alan yazılı', () => {
    // Boş bir defter her yasadan geçerdi: `all([])` her zaman true'dur
    // ([[feedback_vakum_basari]]).
    expect(MUHUR_KANALLARI.length).toBeGreaterThanOrEqual(3);
    for (const k of MUHUR_KANALLARI) {
      for (const [alan, deger] of Object.entries(k)) {
        expect(`${k.kanal}.${alan}=${String(deger).trim()}`).not.toBe(`${k.kanal}.${alan}=`);
      }
      // EN kanonik + TR paritesi AYRI cümlelerdir; birini ötekine kopyalamak
      // "parite var" görüntüsü üretir, parite üretmez.
      expect(k.lore).not.toBe(k.loreTR);
    }
    expect(TUM_METINLER.length).toBeGreaterThanOrEqual(15);
  });

  it('Y1 KANALSIZ İÇERİK YOK — her içerik satırı kafeste ve KAZANIM basamağında', () => {
    expect(defterAcigi().kanalsizIcerik).toEqual([]);
    for (const k of MUHUR_KANALLARI) {
      expect(KAZANIM_SIRASI).toContain(k.kanal);
      expect(kazanilmisMi(k.kanal)).toBe(true);
    }
  });

  it('Y1 KANALSIZ İÇERİK YOK — kanalın grant yolu DİSKTE ve izi orada yazılı', () => {
    for (const k of MUHUR_KANALLARI) {
      const yol = path.join(KOK, k.dosya);
      expect({ kanal: k.kanal, dosyaVar: fs.existsSync(yol) }).toEqual({
        kanal: k.kanal,
        dosyaVar: true,
      });
      const kaynak = fs.readFileSync(yol, 'utf8');
      // Kanal değeri o dosyada GEÇMİYORSA musluk taşınmış ya da kapanmıştır;
      // defter o an bir HİKÂYEYE dönüşür.
      expect({ kanal: k.kanal, izYazili: kaynak.includes(`'${k.kanal}'`) }).toEqual({
        kanal: k.kanal,
        izYazili: true,
      });
      expect({ kanal: k.kanal, etiket: kaynak.includes(k.bugunkuEtiket) }).toEqual({
        kanal: k.kanal,
        etiket: true,
      });
    }
  });

  it('Y2 İÇERİKSİZ KANAL YOK — kafesin her basamağı ya içerik ya SEBEP taşır', () => {
    // Yeni bir basamak doğduğu gün bu test kırılır ve yazan kişi KARAR VERİR.
    // Sessiz üçüncü yol (basamak var, cümlesi yok) kapalıdır.
    expect(defterAcigi().iceriksizKanal).toEqual([]);
    for (const basamak of KAZANIM_SIRASI) {
      const icerik = kanalIcerigi(basamak);
      if (kazanilmisMi(basamak)) {
        expect({ basamak, icerik: icerik !== null }).toEqual({ basamak, icerik: true });
      } else {
        expect({ basamak, icerik: icerik !== null }).toEqual({ basamak, icerik: false });
        expect(String(MUHURSUZ_SEBEP[basamak] ?? '').length).toBeGreaterThan(10);
      }
    }
  });

  it('Y3 İKİ DİL AYRIDIR — kazanılan mühürlü, kazanılmayan NÖTR', () => {
    for (const basamak of KAZANIM_SIRASI) {
      const g = muhurGorunumu(basamak, 'Sezon 3 · Rütbe 12');
      if (kazanilmisMi(basamak)) {
        expect({ basamak, muhur: g.muhur, dil: g.dil, damga: g.damga }).toEqual({
          basamak,
          muhur: true,
          dil: 'KAZANILMIS',
          damga: MUHUR_DAMGASI,
        });
      } else {
        expect({ basamak, muhur: g.muhur, dil: g.dil, damga: g.damga }).toEqual({
          basamak,
          muhur: false,
          dil: 'NOTR',
          damga: null,
        });
      }
    }
  });

  it('Y4 SAHTE KANIT YOK — mühürsüz satır kaynak etiketi TAŞIYAMAZ', () => {
    // Etiket sunucudan gelse bile (göç · elle grant · gelecekteki bir hata)
    // satın alınmış bir kalemin altında "Sezon 3 · Rütbe 12" DURAMAZ.
    for (const basamak of KAZANIM_SIRASI.filter(b => !kazanilmisMi(b))) {
      expect({ basamak, kaynak: muhurGorunumu(basamak, 'Sıralama · daily').kaynak }).toEqual({
        basamak,
        kaynak: null,
      });
    }
    // Ve tersi: kazanılmış satırda etiket GÖRÜNÜR (yoksa kanıt gizlenmiş olur).
    expect(muhurGorunumu('EARNED_RANK', 'Sıralama · daily').kaynak).toBe('Sıralama · daily');
    // Boş etiket bir etiket değildir.
    expect(muhurGorunumu('EARNED_RANK', '   ').kaynak).toBeNull();
  });

  it('Y5 MÜHÜR SATILMAZ — mührü zorlayacak bir kapı YOK', () => {
    // Görünüm YALNIZ ize bakar: ikinci bir "zorla mühürle" parametresi
    // eklendiği gün bu sayı değişir ve nöbet kırılır.
    expect(muhurGorunumu.length).toBe(2);
    const govde = fs.readFileSync(
      path.join(KOK, 'src/features/user/item/kazanim-muhru.ts'),
      'utf8',
    );
    // Modül ödeme/katalog katmanına HİÇ bağlanmaz — bağlanırsa mühür bir
    // ürün hâline gelir.
    for (const yasak of ['purchase', 'storefront', 'offer', 'price']) {
      const kacak = new RegExp(`(from|require)\\([^)]*${yasak}`, 'i').test(govde);
      expect({ yasak, importVar: kacak }).toEqual({ yasak, importVar: false });
    }
    const dusuk = TUM_METINLER.map(m => m.toLowerCase());
    for (const kelime of ODEME_SOZLUGU) {
      expect({ kelime, gecti: dusuk.some(m => m.includes(kelime)) }).toEqual({
        kelime,
        gecti: false,
      });
    }
    // VAKUM — dedektör ısırıyor mu: gerçek bir TEKLİF yakalanmalı.
    const isirir = (m: string) => ODEME_SOZLUGU.some(k => m.toLowerCase().includes(k));
    expect(isirir('Unlock for 250 Gold')).toBe(true);
    // KONTROL NUMUNESİ — ve doktrinin KENDİ cümlesi ihlal SAYILMAMALI. Bu
    // satır olmasaydı sözlük "satın al" köküne geri dönebilir ve nöbet kendi
    // yasasını yasak ilan ederdi (ilk koşuda tam olarak bu oldu).
    expect(isirir('Orada olmak sonradan satın alınamaz.')).toBe(false);
  });

  it('Y6 SAHTE ACİLİYET YOK — geri sayım / son-şans sözlüğü yasak', () => {
    const dusuk = TUM_METINLER.map(m => m.toLowerCase());
    for (const kelime of ACILIYET_SOZLUGU) {
      expect({ kelime, gecti: dusuk.some(m => m.includes(kelime)) }).toEqual({
        kelime,
        gecti: false,
      });
    }
    // VAKUM: dedektör gerçekten ısırıyor mu — numune ihlal SAYILMALI.
    expect(['auto refresh time: 05:16:14'].some(m => m.includes('auto refresh'))).toBe(true);
  });

  it('Y7 KAFESLER KARIŞMAZ — damga öteki kafesin kelimesi olamaz', () => {
    // 'EARNED' / 'PURCHASE' = `origin` (PARA GÜVENLİĞİ) kafesinin değerleri.
    // Damga onlardan biri olsaydı, ekrandaki kelimeyi kodda arayan biri mührü
    // YANLIŞ kafese bağlardı — ve rütbeyle kazanılmış kalemin Gold'la alınan
    // ikinci kopyası kanıtı silerdi.
    expect(['EARNED', 'PURCHASE']).not.toContain(MUHUR_DAMGASI);
    expect(KAZANIM_SIRASI as readonly string[]).not.toContain(MUHUR_DAMGASI);
    expect(MUHUR_DAMGASI).toMatch(/^[A-Z]+$/); // mono damga, tek kelime
    expect(MUHUR_MANTRASI).toMatch(/^[A-Z0-9 .,'—-]+$/); // doktrin damgası EN kalır
  });
});
