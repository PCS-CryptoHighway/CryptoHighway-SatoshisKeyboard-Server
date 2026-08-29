/**
 * CIRCIR — KAPATILMAYAN PRISMA İSTEMCİSİ GERİ GELMESİN (2026-08-29).
 *
 * ═══ NEDEN VAR: KAPI KENDİSİ YALAN SÖYLÜYORDU ════════════════════════════
 * Tam süit iki kez üst üste koşuldu ve şu çıktı:
 *     koşum-1 : 18 kırmızı / 4 süit
 *     koşum-2 : 86 kırmızı / 14 süit   ← KURBANLAR TAMAMEN FARKLI
 * Ortak olan yalnız belgeli `tests/store/` ikilisiydi. Kırmızıların hiçbiri
 * gerçek değildi: Postgres `max_connections = 100` ve süit boyunca bağlantı
 * sayısı süit başına ~1 artıyordu (43. süitte 49 · 151. süitte 96). Tavana
 * varıldığı andan sonra koşan SUÇSUZ testler
 * `FATAL: sorry, too many clients already` ile düşüyordu.
 *
 * Kök neden: `tests/setup/test-teardown.ts` her süitten sonra Prisma
 * SINGLETON'ını `$disconnect` ediyordu — ama 19 dosya kendi istemcisini
 * açıyor ve hiçbiri kapanmıyordu. Jest her test DOSYASI için modül kaydını
 * sıfırladığından bu istemciler her süitte yeniden doğuyordu; en pahalısı
 * `src/seed/start.ts` (neredeyse her süit onu import ediyor).
 * Düzeltmeden sonra: 32. süitte açık bağlantı **0**, süit sonunda kırmızı
 * **tam olarak belgeli 11**.
 *
 * ⚠ Bu nöbetin asıl işi "bir bug'ı" korumak değil: **kapıyı ölçülebilir
 * tutmak**. "11 belgeli kırmızı artmadı" ölçütü ancak sayı KARARLIYSA anlam
 * taşır; kararsız bir kapı, kapı olmamaktan kötüdür — hem hayalet kırmızı
 * üretir hem GERÇEK bir regresyonu onun içinde gizler.
 *
 * ⚠ Ve bu bir YASAK değil, bir MUHASEBEDİR: ayrı bağlantı meşru olabilir
 * (advisory-lock emsali), ama kapatılması ZORUNLUDUR.
 */
import fs from 'fs';
import path from 'path';

const KOK = path.join(__dirname, '../..');
const SINGLETON = 'src/core/config/db.ts';

/**
 * 🔴 DESEN PARÇALARDAN KURULUR — YOKSA NÖBET KENDİNİ VURUR.
 *
 * İlk yazımda desen bu dosyada DÜZ METİN olarak duruyordu; tarama kendi
 * kaynağını okuyunca kendini ihlal saydı. Aynı aile: düzeltmenin açıklama
 * yorumları da o literali içeriyordu ve 18 masum dosya ihlal görünüyordu
 * ([[feedback_yokluk_iddiasi]] — yorumun kodu taklit etmesi).
 * ⇒ Ad hiçbir yerde bitişik geçmez; hem yorumlar hem bu dosya güvende.
 */
const SINIF = 'Prisma' + 'Client';
const DESEN = new RegExp(`new\\s+${SINIF}\\s*\\(`);

/**
 * 🔬 KAPSAM ÖLÇÜLDÜ, KOLAYLIĞA GÖRE SEÇİLMEDİ ([[feedback_arac_kapsami]]).
 *
 * Kusur JEST'e özgüdür: jest modül kaydını her test dosyası için sıfırlar,
 * yani `src/` ve `tests/` altındaki her istemci HER SÜİTTE yeniden doğar ve
 * süreç boyunca birikir. `scripts/` böyle değil — onlar tek atımlık CLI
 * koşumları; süreç bitince işletim sistemi bağlantıyı kapatır ve hiçbir
 * süite bulaşmaz. O yüzden taramanın kapsamı `src/` + `tests/`.
 *
 * ⚠ AMA BU BİR MUAFİYET DEĞİL, BİR SINIR — ve sınır ÖLÇÜLÜYOR. İlk yazımda
 * iddia *"hiçbir test `scripts/` altından import etmez"* idi ve **ÇÜRÜDÜ**:
 * bugün **3 test** ediyor (`metrics-rollup` · `asc-metadata-drift` ·
 * `audit-underwater-positions.core`). Üçü de kendi istemcisini açmıyor, yani
 * sızıntı yok — ama doğru kural "import etme" değil, **"jest'ten
 * ERİŞİLEBİLEN betik de kurala uyar"**. Kapsam artık bunu hesaplıyor:
 * `src` + `tests` + oradan (geçişli olarak) ulaşılan `scripts/` dosyaları.
 */
const KAPSAM = ['src', 'tests'];

/**
 * MEŞRU İSTİSNA — gerekçesiyle birlikte, adıyla.
 *
 * `tme.cron.test.ts` advisory kilidi BAŞKA BİR OTURUMDAN tutmak zorunda:
 * aynı istemciyle alınan kilit `pg_try_advisory_lock`u engellemez, yani test
 * hiçbir şey ölçmezdi. O dosya istemciyi `finally` içinde `$disconnect`
 * ediyor — sızıntı yok. Listeye yeni satır eklemek, o dosyanın da
 * kapatmayı KANITLAMASINI gerektirir; istisna bedava değildir.
 */
const MESRU: Record<string, string> = {
  'tests/tme/tme.cron.test.ts':
    'advisory kilit ayrı oturum ister; aynı istemci kendi kilidini bloke etmez',
};

/**
 * 🔴 KANIT AÇILAN İSTEMCİYE BAĞLANIR — VE BU BİR MUTASYONLA ÖĞRENİLDİ.
 *
 * İlk yazımda kanıt deseni düz `/\$disconnect\(\)/` idi. `tme.cron`
 * dosyasının 97. satırında zaten `prisma.$disconnect()` var — SINGLETON'ın
 * kendisi — ve o, ayrı açılan `holder` istemcisi hiç kapatılmasa bile deseni
 * doyuruyordu. Mutasyon (kapatmayı sök) **yeşil kaldı**; teşhis
 * [[feedback_mutasyon_yesil_kalirsa]]'nın ikinci şıkkı: *iddia YANLIŞ ŞEKLİ
 * eşleştiriyor*.
 *
 * ⇒ Artık ad KAYNAKTAN türetiliyor: `const X = new …Client(` ne diyorsa,
 *   kanıt `X.$disconnect(` olmak zorunda. Başka bir değişkenin kapatılması
 *   bu istemciyi kapatmaz ve artık öyle sayılmıyor.
 */
function kapatilmayanIstemciler(kaynak: string): string[] {
  const acilan = [...kaynak.matchAll(new RegExp(`(?:const|let|var)\\s+(\\w+)\\s*=\\s*new\\s+${SINIF}\\s*\\(`, 'g'))]
    .map(m => m[1]);
  return acilan.filter(ad => !new RegExp(`\\b${ad}\\.\\$disconnect\\s*\\(`).test(kaynak));
}

/** Yorumlar sökülür: sorulan tek şey ÇALIŞAN KOD. */
function yorumsuz(kaynak: string): string {
  return kaynak.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

function tsDosyalari(dizin: string, biriken: string[] = []): string[] {
  for (const ad of fs.readdirSync(dizin)) {
    if (ad === 'node_modules' || ad === 'dist' || ad.startsWith('.')) continue;
    const tam = path.join(dizin, ad);
    if (fs.statSync(tam).isDirectory()) tsDosyalari(tam, biriken);
    else if (ad.endsWith('.ts')) biriken.push(path.relative(KOK, tam));
  }
  return biriken;
}

/** Bir dosyanın göreli import hedeflerini (`.ts` olarak) çözer. */
function importHedefleri(rel: string): string[] {
  const kaynak = yorumsuz(fs.readFileSync(path.join(KOK, rel), 'utf-8'));
  const hedefler: string[] = [];
  // ⚠ `from` ile tırnak arasındaki BOŞLUK: ilk yazımda `\s*` yoktu ve
  // desen HİÇBİR import'u yakalamadı — kapsam sessizce BOŞ döndü. Vakum
  // testi (aşağıda) tam da bu yüzden `toContain` ile çivili.
  for (const m of kaynak.matchAll(/(?:from|require\(\s*)\s*'(\.[^']+)'/g)) {
    const coz = path.relative(KOK, path.resolve(path.dirname(path.join(KOK, rel)), m[1]));
    for (const aday of [`${coz}.ts`, path.join(coz, 'index.ts')]) {
      if (fs.existsSync(path.join(KOK, aday))) hedefler.push(aday);
    }
  }
  return hedefler;
}

/**
 * Jest'in GERÇEKTEN yüklediği yüzey: `src` + `tests`, ARTI oradan geçişli
 * olarak ulaşılan `scripts/` dosyaları. Geçişli olması şart — erişilen bir
 * betik başka bir betiği import edip istemciyi ORADA açabilir.
 */
function kapsamdakiler(): string[] {
  const taban = KAPSAM.flatMap(d => tsDosyalari(path.join(KOK, d)));
  const gorulen = new Set(taban);
  const kuyruk = [...taban];
  while (kuyruk.length) {
    for (const hedef of importHedefleri(kuyruk.pop() as string)) {
      if (hedef.startsWith('scripts/') && !gorulen.has(hedef)) {
        gorulen.add(hedef);
        kuyruk.push(hedef);
      }
    }
  }
  return [...gorulen];
}

describe('Prisma bağlantı sızıntısı — CIRCIR', () => {
  it('🔴 kendi istemcisini açan dosya YOK; istisna kapatmayı KANITLAR', () => {
    const ihlaller: string[] = [];
    for (const rel of kapsamdakiler()) {
      if (rel === SINGLETON) continue;
      const kaynak = yorumsuz(fs.readFileSync(path.join(KOK, rel), 'utf-8'));
      if (!DESEN.test(kaynak)) continue;

      if (!(rel in MESRU)) {
        ihlaller.push(`${rel} — kendi istemcisini açıyor (singleton'ı import et)`);
        continue;
      }
      // İSTİSNA BEDAVA DEĞİL: açtığı HER istemciyi kapattığını kanıtlamalı.
      for (const ad of kapatilmayanIstemciler(kaynak)) {
        ihlaller.push(`${rel} — istisna, ama \`${ad}\` için \`$disconnect\` KANITI YOK`);
      }
    }
    expect(ihlaller).toEqual([]);
  });

  it('🔴 SINIR ÖLÇÜLÜYOR: erişilebilen `scripts/` dosyaları kapsama GİRİYOR', () => {
    // Bu iddia bir YASAK değil bir MUHASEBE: `scripts/` altından import
    // etmek serbest, ama edilen dosya birinci testin kapsamına GİRER.
    // ⚠ İlk yazımda buraya "hiç import edilmez" yazmıştım ve ölçüm çürüttü.
    // Çivilenen şey bir sayı değil, mekanizmanın CANLI olduğudur.
    const erisilen = kapsamdakiler().filter(r => r.startsWith('scripts/'));
    expect(erisilen).toContain('scripts/metrics-rollup.ts');
    expect(erisilen).toContain('scripts/asc-metadata-drift.ts');
    expect(erisilen).toContain('scripts/audit-underwater-positions.core.ts');
  });

  it('🔴 VAKUM KORUMASI: tarama GERÇEKTEN dosya görüyor ve desen CANLI', () => {
    // `all([])` her zaman doğrudur — kapsam ölçülmezse bu nöbet, bir dizin
    // adı değişince sessizce YEŞİL kalırdı ([[feedback_vakum_basari]]).
    const hepsi = kapsamdakiler();
    expect(hepsi.length).toBeGreaterThan(400);
    expect(hepsi).toContain(SINGLETON);

    // Singleton deseni GERÇEKTEN taşıyor ⇒ desen bugün hâlâ eşleşiyor.
    expect(yorumsuz(fs.readFileSync(path.join(KOK, SINGLETON), 'utf-8'))).toMatch(DESEN);

    // Ve yorum körlüğü çalışıyor: yorumdaki literal sayılmaz.
    expect(yorumsuz(`// const x = new ${SINIF}();`)).not.toMatch(DESEN);
    expect(yorumsuz(`/* new ${SINIF}() */`)).not.toMatch(DESEN);
  });
});
