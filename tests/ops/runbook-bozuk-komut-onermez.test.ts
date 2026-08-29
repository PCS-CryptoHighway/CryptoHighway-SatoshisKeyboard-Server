/**
 * CIRCIR — RUNBOOK MÜHÜRLÜ (ÇALIŞMAYAN) BİR KOMUTU ÖNEREMEZ (2026-08-29)
 *
 * ═══ NEDEN VAR: AYNI PAHALI HATA AYNI GÜN İKİ KEZ YAPILDI ════════════════
 *   02:28  `READER_RUNBOOK §4q` "artık TEK KOMUT: `kapi:ilistir`" diye
 *          yazıldı — araç O ANDA HİÇ KOŞULMAMIŞTI.
 *   03:30  Araç koşuldu: adım 1-2 gönderimi İPTAL ETTİ, adım 3'te 14/14
 *          kalem düştü. Kök neden ölçüldü ve commit'lendi (`e207d6a`).
 *          ⚠ Ama §4q DÜZELTİLMEDİ — hâlâ o komutu öneriyordu.
 *   16:43  Bir sonraki oturum §4q'yu okudu, komutu koştu, AYNI yere düştü.
 *          Kuyruk bedeli (~47 saat) İKİNCİ KEZ ödendi.
 *
 * Kayıp bilgi eksikliğinden değil, **KAYDIN GÜNCELLENMEMESİNDEN** doğdu.
 * Ve ilk çözüm bir commit mesajıydı — yani bir YORUM
 * ([[feedback_hatirlamak_mekanizma_degil]]).
 *
 * ⇒ Bu nöbet mekanizmadır: bir betik MÜHÜRLÜ ise (yazma modunda kendini
 *   kapatıyorsa) runbook onu ÖNEREMEZ. Öneriyorsa build kırılır.
 *
 * ⚠ Ve mühür ADIYLA değil ŞEKLİYLE aranır: `MUHURLU` sabiti + yazma
 *   dalında `process.exit`. Yalnız adı aramak, mührü söküp adı bırakan bir
 *   düzenlemede sessizce yeşil kalırdı ([[feedback_muhur_kapsami_tiptir]]).
 */
import fs from 'fs';
import path from 'path';

const KOK = path.join(__dirname, '../..');
const RUNBOOK = path.join(KOK, 'READER_RUNBOOK.md');

/** Yorumlar sökülür: sorulan tek şey ÇALIŞAN KOD. */
const yorumsuz = (k: string) =>
  k.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/** `package.json` script'inden gerçek `.ts` dosyasını çöz. */
function betikYolu(komut: string): string | null {
  const pkg = JSON.parse(fs.readFileSync(path.join(KOK, 'package.json'), 'utf-8')) as {
    scripts: Record<string, string>;
  };
  const satir = pkg.scripts[komut];
  if (!satir) return null;
  const m = satir.match(/(scripts\/[\w.-]+\.ts)/);
  return m ? m[1] : null;
}

/**
 * Bir betik MÜHÜRLÜ mü — ŞEKİLDEN türetilir, addan değil:
 * `MUHURLU` sabiti VAR **ve** yazma dalında `process.exit` ile duruyor.
 */
function muhurluMu(rel: string): boolean {
  const tam = path.join(KOK, rel);
  if (!fs.existsSync(tam)) return false;
  const k = yorumsuz(fs.readFileSync(tam, 'utf-8'));
  // ⚠ İlk yazımda pencere `{0,400}` idi ve kapı bloğu ondan UZUNDU ⇒ mühürlü
  // betik mühürsüz göründü. Çözüm sayıyı büyütmek DEĞİL (o da keyfî olurdu):
  // `process.exit` artık BLOĞUN İÇİNDE aranıyor — kapanış `\n  }` görülene
  // kadar. Yani "if var ama çıkış başka yerde" hâli yeşil kalamaz.
  const kapi = /if\s*\(\s*MUHURLU\s*&&\s*ALLOW\s*\)\s*\{(?:(?!\n {2}\})[\s\S])*?process\.exit/;
  return /const\s+MUHURLU\s*=\s*true/.test(k) && kapi.test(k);
}

describe('RUNBOOK bozuk komut önermez — CIRCIR', () => {
  it('🔴 VAKUM KORUMASI: runbook GERÇEKTEN komut içeriyor (boş küme hüküm veremez)', () => {
    const rb = fs.readFileSync(RUNBOOK, 'utf-8');
    const komutlar = [...rb.matchAll(/npm run (kapi:[\w-]+)/g)].map(m => m[1]);
    expect(komutlar.length).toBeGreaterThan(0);
    // Ve en az biri gerçekten `package.json`da çözülüyor — tarama canlı.
    expect(komutlar.some(k => betikYolu(k) !== null)).toBe(true);
  });

  it('🔴 VAKUM KORUMASI: mühür tespiti GERÇEKTEN çalışıyor', () => {
    // Mühürlü olduğu BİLİNEN betik mühürlü görünmeli; olmayan görünmemeli.
    // Bu olmadan aşağıdaki iddia, tespit bozulduğunda sessizce yeşil kalırdı.
    expect(muhurluMu('scripts/asc-urunleri-ilistir.ts')).toBe(true);
    expect(muhurluMu('scripts/asc-gonderimi-tamamla-v2.ts')).toBe(false);
  });

  it('🔴 RUNBOOK MÜHÜRLÜ BİR BETİĞİ ÖNERMİYOR', () => {
    // ⚠ ÖNERİ ile ANLATI ayrımı YAPIDAN türetiliyor, kelimeden değil.
    // İlk yazımda aynı satırda "MÜHÜR/ÇALIŞMIYOR" arıyordum ve iki ANLATI
    // satırını ("eski hâli şu komutu veriyordu", "koşuldu") ihlal saydı.
    // Kelime avı kırılgandır; runbook'un YAPISI net: koşulacak komut daima
    // ``` kod bloğunda verilir, anlatı düz metinde geçer.
    const satirlar = fs.readFileSync(RUNBOOK, 'utf-8').split('\n');
    const ihlaller: string[] = [];
    let kodBlogunda = false;

    for (const satir of satirlar) {
      if (/^\s*```/.test(satir)) {
        kodBlogunda = !kodBlogunda;
        continue;
      }
      if (!kodBlogunda) continue; // düz metin = anlatı, öneri değil
      for (const ham of satir.match(/npm run (kapi:[\w-]+)/g) ?? []) {
        const komut = ham.replace('npm run ', '');
        const yol = betikYolu(komut);
        if (yol && muhurluMu(yol)) {
          ihlaller.push(`${komut} → ${yol} (MÜHÜRLÜ) · satır: ${satir.trim().slice(0, 80)}`);
        }
      }
    }
    expect(ihlaller).toEqual([]);
  });

  it('🔴 VAKUM KORUMASI: kod bloğu taraması GERÇEKTEN komut görüyor', () => {
    // Yukarıdaki iddia yalnız kod bloklarına bakıyor. Ayraç mantığı bozulup
    // hiçbir satır "blok içinde" sayılmazsa test bedavaya yeşil kalırdı.
    const satirlar = fs.readFileSync(RUNBOOK, 'utf-8').split('\n');
    let kodBlogunda = false;
    let blokIciKomut = 0;
    for (const satir of satirlar) {
      if (/^\s*```/.test(satir)) {
        kodBlogunda = !kodBlogunda;
        continue;
      }
      if (kodBlogunda) blokIciKomut += (satir.match(/npm run kapi:/g) ?? []).length;
    }
    expect(blokIciKomut).toBeGreaterThan(0);
  });
});
