/**
 * READER RUNBOOK — LİSTE VERMEK İŞ DEVRETMEK DEĞİLDİR (2026-09-07)
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * TALEP-70 (Reader, 2026-08-18): *"bende bekleyen bir şeyi NASIL yapacağımı
 * da anlatır mısın… nerden bilicem"*. `READER_RUNBOOK.md` o itirazdan doğdu
 * ve her Reader kalemine BEŞ PARÇA sözü verdi:
 *     NE · NİYE SENDE · ADIM ADIM · DOĞRULAMA · BANA NE SÖYLE
 *
 * Ama söz bir MEKANİZMA DEĞİLDİR ([[feedback_hatirlamak_mekanizma_degil]]).
 * Bir kalem beş parçasız yazıldığında hiçbir şey kırılmıyordu; yalnız Reader
 * yeniden *"nerden bilicem"* diyordu. Bu dosya sözü bir KAPIYA çevirir.
 *
 * TALEP-67'nin ölçülebilir yarısı da buradadır: **NİYE SENDE** bölümü, üç
 * soruluk yetki testinin hangi basamağında durduğumuzu YAZMAK zorundadır.
 * Anayasa *"Reader'a giden dördüncü bir yol yoktur"* diyor; gerekçesiz
 * devredilen kalem o dördüncü yoldur.
 *
 * ═══ AÇIK KALEM NASIL AYIRT EDİLİR — bir kör dedektör dersi ══════════════
 * İlk ölçümüm başlıkta "AÇIK" kelimesini aradı ve ÜÇ KAPALI kalemi açık
 * sandı: *"BILLING GRACE PERIOD **AÇIK**"* ve *"BUILD KAPISI ZATEN
 * **AÇIK**MIŞ"* — orada "açık" *etkin* demek, *bekliyor* değil.
 * [[feedback_varlik_sorgusu_kordur]]: doğru soru "kelime geçiyor mu" değil.
 * Ayırt edici işaret BAŞLIKTAKİ DURUM SİMGESİDİR: 🔴 açık · ✅ kapalı.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 🔴 işaretli (açık) her bölüm BEŞ PARÇAYI da taşır.
 * 2. 🔴 Açık bölümün **ADIM ADIM**'ı boş olamaz — başlık koymak reçete değil.
 * 3. 🔴 Kapalı bölüm 🔴 ve ✅ işaretlerini AYNI ANDA taşıyamaz (durum tekil).
 * 4. 🔴 VAKUM: en az bir açık bölüm bulunmalı ve dosya gerçekten okunmalı;
 *       "0 açık kalem" bir başarı değil, ayıklayıcının kırıldığının işareti
 *       olabilir ([[feedback_vakum_basari]]).
 */
import fs from 'fs';
import path from 'path';

const RUNBOOK = path.join(__dirname, '../../READER_RUNBOOK.md');
const metin = fs.readFileSync(RUNBOOK, 'utf8');

const BES_PARCA = ['NE', 'NİYE SENDE', 'ADIM ADIM', 'DOĞRULAMA', 'BANA NE SÖYLE'];

/**
 * 🔴 BAŞLIK SATIRA ÇAPALANIR — bir mutasyon bunu öğretti (MR1).
 * İlk hâl `govde.includes('### NİYE SENDE')` diyordu; mutasyon başlığı
 * `### NİYE SENDEX` yapınca sınav YEŞİL KALDI, çünkü bozuk başlık doğrusunu
 * ALT DİZE olarak içeriyordu. Yani yazım hatasıyla bozulmuş bir başlık
 * "var" sayılıyordu ([[feedback_varlik_sorgusu_kordur]] — "geçiyor mu"
 * yanlış sorudur). Başlık artık TAM SATIR olarak aranır.
 *
 * ⚠ EK İZNİ KASTEN DARDIR. `### DOĞRULAMA (BENİM)` meşrudur — ek, doğrulamanın
 *   KİMDE olduğunu söyler ve bilgi taşır (canlı runbook §5 böyle yazar). Ama ek
 *   yalnız boşluk + `(` / `—` / `:` ile başlayabilir. `### NE OLDUĞUNU 30
 *   SANİYEDE` bu yüzden `NE` sayılmaz: serbest bir ek izni BAŞKA bir bölümü
 *   `NE` diye saydırır ve kapı sessizce genişlerdi
 *   ([[feedback_muhur_kapsami_tiptir]] — kimsenin vermediği af).
 */
const parcaVar = (govde: string, parca: string) =>
  new RegExp(`^### ${parca.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\s+[—(:].*)?\\s*$`, 'm').test(
    govde,
  );

type Bolum = { baslik: string; govde: string; acik: boolean };

const bolumler: Bolum[] = (() => {
  const basliklar = [...metin.matchAll(/^## (.+)$/gm)];
  return basliklar.map((m, i) => {
    const bas = m.index!;
    const son = i + 1 < basliklar.length ? basliklar[i + 1].index! : metin.length;
    const baslik = m[1];
    // Durum BAŞLIKTAKİ SİMGEDEN okunur, kelimeden DEĞİL: "…GRACE PERIOD AÇIK"
    // kapalı bir kalemdir ve "açık" orada *etkin* anlamındadır.
    return {
      baslik,
      govde: metin.slice(bas, son),
      acik: baslik.includes('🔴') && !baslik.includes('✅'),
    };
  });
})();

const acikBolumler = bolumler.filter(b => b.acik);

describe('READER RUNBOOK — her devredilen kalem REÇETE taşır', () => {
  it('§0 · VAKUM: dosya okundu ve açık kalem ayıklandı', () => {
    expect(metin.length).toBeGreaterThan(5000);
    expect(bolumler.length).toBeGreaterThanOrEqual(20);
    expect(acikBolumler.length).toBeGreaterThanOrEqual(1);
    // Ayıklayıcı her bölümü açık sanmıyor (tersi de bir körlüktür)
    expect(acikBolumler.length).toBeLessThan(bolumler.length);
  });

  it('§1 · açık her bölüm BEŞ PARÇAYI taşır (NE · NİYE SENDE · ADIM ADIM · DOĞRULAMA · BANA NE SÖYLE)', () => {
    const eksikler = acikBolumler
      .map(b => ({
        baslik: b.baslik.slice(0, 60),
        eksik: BES_PARCA.filter(p => !parcaVar(b.govde, p)),
      }))
      .filter(x => x.eksik.length > 0);
    expect(eksikler).toEqual([]);
  });

  it("§2 · açık bölümün ADIM ADIM'ı GÖVDELİ — başlık koymak reçete değildir", () => {
    const bos = acikBolumler
      .map(b => {
        const i = b.govde.search(/^### ADIM ADIM(?:\s+[—(:].*)?\s*$/m);
        const kalan = b.govde.slice(i + '### ADIM ADIM'.length);
        const sonrakiBaslik = kalan.search(/\n### /);
        const govde = (sonrakiBaslik === -1 ? kalan : kalan.slice(0, sonrakiBaslik)).trim();
        return { baslik: b.baslik.slice(0, 60), uzunluk: govde.length };
      })
      .filter(x => x.uzunluk < 40);
    expect(bos).toEqual([]);
  });

  it('§3 · bir bölüm 🔴 ve ✅ işaretlerini AYNI ANDA taşımaz (durum tekildir)', () => {
    const ikili = bolumler
      .filter(b => b.baslik.includes('🔴') && b.baslik.includes('✅'))
      .map(b => b.baslik.slice(0, 60));
    expect(ikili).toEqual([]);
  });

  it('§4 · KONTROL ÖRNEĞİ: dedektör reçetesiz bir kalemi GERÇEKTEN görür', () => {
    // §1'in iddiası boş kümede de doğru olurdu. Ayıklayıcı uydurma bir
    // eksik-kalemle sınanır: bulamazsa §1 bir SÜSTÜR.
    const uydurma: Bolum = {
      baslik: '99 · 🔴 **AÇIK — KONTROL ÖRNEĞİ**',
      govde: '## 99 · 🔴 **AÇIK — KONTROL ÖRNEĞİ**\n\n### NE\nbir şey\n',
      acik: true,
    };
    const eksik = BES_PARCA.filter(p => !parcaVar(uydurma.govde, p));
    expect(eksik).toEqual(['NİYE SENDE', 'ADIM ADIM', 'DOĞRULAMA', 'BANA NE SÖYLE']);
    // Ve TAM bir kalem eksiksiz sayılmalı — dedektör her şeye kızmıyor.
    const tam = uydurma.govde + BES_PARCA.map(p => `### ${p}\nx`).join('\n');
    expect(BES_PARCA.filter(p => !parcaVar(tam, p))).toEqual([]);
    // Ve YAZIM HATALI başlık "var" SAYILMAZ — MR1'in açtığı delik.
    const bozuk = '## 99 · 🔴 **AÇIK**\n### NİYE SENDEX\nx\n';
    expect(parcaVar(bozuk, 'NİYE SENDE')).toBe(false);
    // Anlam taşıyan ek MEŞRU: canlı runbook §5 `### DOĞRULAMA (BENİM)` yazar.
    expect(parcaVar('### DOĞRULAMA (BENİM)\nx', 'DOĞRULAMA')).toBe(true);
    expect(parcaVar('### DOĞRULAMA — bende\nx', 'DOĞRULAMA')).toBe(true);
    // Ama SERBEST ek DEĞİL: başka bir bölüm `NE` diye sayılamaz.
    expect(parcaVar('### NE OLDUĞUNU 30 SANİYEDE\nx', 'NE')).toBe(false);
  });
});
