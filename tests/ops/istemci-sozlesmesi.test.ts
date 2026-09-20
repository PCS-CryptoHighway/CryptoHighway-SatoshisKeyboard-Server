/**
 * 🔴 SUNUCU ↔ İSTEMCİ SÖZLEŞMESİ — gönderilen alan OKUNUYOR mu?
 *
 * ═══ İKİ GÜN ÜST ÜSTE AYNI KUSUR, İKİSİNİ DE READER YAKALADI ═════════════
 * 2026-08-30 · O-4 iOS düzeltmesi commit'lendi, push'landı, **hiçbir build'e
 *              girmedi** — Reader sordu: *"ilerliyor musun?"*
 * 2026-08-31 · `namingLine` sunucuda üretiliyordu, **iOS modelinde alan
 *              YOKTU** — Reader sordu: *"oyuncu gözünden deneyimi
 *              yaşatabiliyor musun?"*
 *
 * 🔴 MEKANİZMA: Swift `JSONDecoder` **bilinmeyen anahtarı SESSİZCE yok
 * sayar**. Sunucu alanı gönderir, istemci okumaz, **hiçbir yerde hata
 * çıkmaz**, hiçbir test kırılmaz. Yanlışın şekli doğrunun şekliyle aynıdır
 * ([[feedback_vakum_basari]]) — ve sonuç **bir öğretinin oyuncuya hiç
 * ulaşmaması**dır. Bir string üretmek onu YAŞATMAK değildir
 * ([[feedback_icerik_kazanimla_gelir]]: kanalı olmayan içerik ölüdür).
 *
 * ⇒ Kusur iki kez doğduysa ilk çözüm bir YORUMDU
 * ([[feedback_hatirlamak_mekanizma_degil]]). Bu nöbet o kapıdır.
 *
 * ═══ KAPSAM — dürüst ve dar ═════════════════════════════════════════════
 * Ölçülen sözleşme: `GET /tme/home` gövdesinin ÜST DÜZEY alanları ile iOS
 * `TmeHome` struct'ının alanları. TME seçildi çünkü **doktrinin sesi orada**
 * (`askLine` · `namingLine`) ve kaybın bedeli en yüksek orası.
 *
 * ⚠ SINIR YAZILI: bu nöbet iç içe struct'ları (`state`, `today`, `league`…)
 * ölçmez ve "alan okunuyor" ile "ekranda GÖRÜNÜYOR" AYNI ŞEY DEĞİLDİR —
 * `namingLine` modele eklenip hiç render edilmeseydi bu kapı yine yeşil
 * olurdu. Kapı bir DECODE sözleşmesidir, bir yüzey kanıtı değil.
 * ⚠ iOS deposu yoksa (başka makine) test ATLANIR, ama atlama SESSİZ DEĞİLDİR.
 */
import fs from 'fs';
import path from 'path';

const SUNUCU = path.join(process.cwd(), 'src/features/tme/tme.service.ts');
const IOS_MODEL = `${(process.env.CHW_IOS_KOK ?? (process.env.CHW_IOS_KOK ?? '/Users/ustareader/Documents/CryptoHighwayIOS'))}/CryptoHighway/Model/TrueMind.swift`;

function koduAyikla(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/'/g) ?? []).length % 2 === 1 ? l : once;
    })
    .join('\n');
}

/** Sunucunun `TmeHome` TS arayüzündeki üst düzey alanlar. */
function sunucuAlanlari(): string[] {
  const kod = koduAyikla(fs.readFileSync(SUNUCU, 'utf-8'));
  const bas = kod.indexOf('interface TmeHome');
  expect(bas).toBeGreaterThan(-1); // vakum: arayüz bulundu
  const son = kod.indexOf('\n}', bas);
  expect(son).toBeGreaterThan(bas); // vakum: arayüz kapanışı bulundu
  const govde = kod.slice(bas, son);
  // Yalnız ÜST düzey: girintisi tek seviye olan `ad:` satırları.
  return [...govde.matchAll(/^ {2}(\w+)\??:/gm)].map(m => m[1]);
}

/** iOS `TmeHome` struct'ındaki `let` alanları. */
function istemciAlanlari(): string[] {
  const kod = koduAyikla(fs.readFileSync(IOS_MODEL, 'utf-8'));
  const bas = kod.indexOf('struct TmeHome');
  expect(bas).toBeGreaterThan(-1); // vakum: struct bulundu
  const son = kod.indexOf('\n}', bas);
  expect(son).toBeGreaterThan(bas);
  const govde = kod.slice(bas, son);
  return [...govde.matchAll(/\blet\s+(\w+)\s*:/g)].map(m => m[1]);
}

const iosVar = fs.existsSync(IOS_MODEL);

describe('sunucu ↔ istemci · TmeHome sözleşmesi', () => {
  it('VAKUM — sunucu arayüzü okunuyor ve gövdeli', () => {
    const a = sunucuAlanlari();
    expect(a.length).toBeGreaterThan(8);
    expect(a).toContain('askLine');
    expect(a).toContain('namingLine');
  });

  // ⚠ ATLAMA SESSİZ DEĞİL: iOS deposu yoksa bu test AÇIKÇA söyler ve
  // "yeşil" görünmez. Sessiz atlama, ölçmemekle aynı şeydir.
  (iosVar ? it : it.skip)('VAKUM — iOS struct`ı okunuyor ve gövdeli', () => {
    const b = istemciAlanlari();
    expect(b.length).toBeGreaterThan(8);
    expect(b).toContain('askLine');
  });

  /**
   * 🔒 BİLİNEN BORÇ — af DEĞİL, TARİHLİ bir kayıt (2026-08-31'de ölçüldü).
   *
   * Bu kapı kurulduğunda `namingLine` dışında ÜÇ alan daha sessizce düşüyordu.
   * Swift genelinde arandı, **sıfır isabet** — hiçbir yerde okunmuyorlar:
   *
   * | Alan | Ne kayboluyor |
   * |---|---|
   * | ~~`stand`~~ | ✅ **KAPANDI aynı turda** — `TmeStand` modele girdi, `TrueMindCard.durusBolumu` çiziyor |
   * | `evidence` | `presenceDays` · `vigilDays` · `seasonTier` — kanıt satırları |
   * | `askKind` | sorunun TÜRÜ (istemci sıralamaz ama türü bilmek yüzey seçimine yarar) |
   *
   * 🪞 **VE BU LİSTE BİR KEZ KENDİ BAYATLIĞINI YAKALADI:** `stand` iOS'ta
   * okunmaya başlayınca *"borç listesi bayat değil"* testi **kırmızı yandı**
   * ve kaydı düzeltmeye zorladı. Af, gerekçesi ortadan kalkınca **yaşayamaz**
   * — bir yorumda olsaydı bugün hâlâ orada duruyor olurdu.
   *
   * ⚠ Kalan ikisi **kapatılmadı çünkü her biri bir YÜZEY işidir**, bir alan
   * ekleme değil. Tek satırlık bir decode onları GÖRÜNÜR yapmaz, yalnız
   * kapıyı susturur — ve susturulmuş kapı, kapı değildir.
   *
   * 🔴 VE LİSTE **BÜYÜYEMEZ**: bundan sonra sunucuya eklenen her alan ya
   * iOS'ta decode edilir ya buraya GEREKÇESİYLE yazılır. Sessizce düşen alan
   * dönemi biter — `namingLine` iki gün tam olarak öyle yaşadı.
   */
  // 19.8 (2026-09-10): `evidence` ve `askKind` iOS'ta okunuyor — af listesi BOŞ.
  // Boş liste bir vakum değil, kapının TAM hâlidir: sunucunun her alanı iOS'ta okunur.
  const BILINEN_BORC: string[] = [];

  (iosVar ? it : it.skip)(
    '🔴 SUNUCUNUN GÖNDERDİĞİ HER ALAN iOS`ta DECODE EDİLİYOR (bilinen borç hariç)',
    () => {
      const okunmayan = sunucuAlanlari()
        .filter(a => !istemciAlanlari().includes(a))
        .filter(a => !BILINEN_BORC.includes(a));
      // Boş liste = YENİ bir alan sessizce düşmedi. Dolu liste = tam olarak
      // `namingLine`ın iki gün yaşadığı hâl, yeniden doğdu.
      expect(okunmayan).toEqual([]);
    },
  );

  // Borç listesi BAYATLAYAMAZ: bir alan iOS'ta okunmaya başladıysa af
  // gereksizdir ve sessizce bir kapıyı açık bırakır.
  (iosVar ? it : it.skip)('borç listesi bayat değil — her borç GERÇEKTEN okunmuyor', () => {
    const okunanlar = istemciAlanlari();
    const gereksizAf = BILINEN_BORC.filter(a => okunanlar.includes(a));
    expect(gereksizAf).toEqual([]);
  });

  // Ve borçların sunucuda GERÇEKTEN üretildiği çivilenir: sunucu alanı
  // kaldırırsa borç kaydı da anlamsızlaşır ve temizlenmelidir.
  it('borç listesi gerçek — her borç sunucu sözleşmesinde VAR', () => {
    const gonderilen = sunucuAlanlari();
    expect(BILINEN_BORC.filter(a => !gonderilen.includes(a))).toEqual([]);
  });

  it('iOS deposu bulunamazsa bu AÇIKÇA bilinir', () => {
    // Kapının kendi kapsamını ilan etmesi: "koştu ve temiz" ile "hiç koşmadı"
    // aynı şekle sahip olamaz.
    if (!iosVar) {
      // eslint-disable-next-line no-console
      console.warn(`⚠ iOS modeli bulunamadı (${IOS_MODEL}) — sözleşme ÖLÇÜLMEDİ.`);
    }
    expect(typeof iosVar).toBe('boolean');
  });
});
