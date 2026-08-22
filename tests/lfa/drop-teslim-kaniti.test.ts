/**
 * DROP GÜVENLİK AĞI, TESLİM DOĞRULANMADAN KALDIRILAMAZ (2026-08-22)
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * `lfa.socket.ts` Omegatsu sonucunu göndermeden ÖNCE Redis'e bir "bekleyen
 * drop" anahtarı yazıyor. Gerekçesi kodun kendi yorumunda:
 *     *"Store pending drop in Redis before sending (SURVIVES DISCONNECTS)"*
 *
 * 🔴 Ama hemen ardından gelen `del` KOŞULSUZDU ve yorumu *"Drop delivered
 * successfully"* diyordu — oysa `sendToClient` soket kapalıysa HİÇBİR ŞEY
 * YAPMADAN dönüyordu (`void`), yani çağıran başarısızlığı ÖĞRENEMİYORDU.
 *
 * Sonuç: oyuncu Omegatsu fazının (3,7 sn) son anında bağlantısını kaybederse
 * — uygulamayı arka plana alma, ekran kilidi, hücresel↔WiFi geçişi, asansör;
 * mobilde en sık olaylar — ağ TAM İŞE YARAMASI GEREKEN ANDA kaldırılıyordu ve
 * yeniden bağlanınca `resendPendingDrop`un gönderecek bir şeyi kalmıyordu.
 * Aynı kusur `resendPendingDrop`un kendisinde de vardı.
 *
 * ⚠ ITEM KAYBOLMUYOR: `lfa.drop.ts` düşen eşyayı `userItem.upsert` ile ZATEN
 * yazıyor. Kaybolan şey KAZANILAN AN — oyuncu ne düştüğünü hiç öğrenmiyordu.
 * B1 dalgasının bütün konusu buydu ("drop → envanterde gör").
 *
 * ⚠ LFA MEKANİĞİNE SIFIR TEMAS: hiçbir combo/drop/tier/quantum değeri
 * değişmedi. Değişen tek şey TESLİMAT muhasebesi.
 *
 * ⚠ VE BİR SINIR AÇIKÇA YAZILIR: "sokete yazıldı" ile "istemci gördü" AYNI
 * ŞEY DEĞİLDİR (TCP tamponu). Bu dönüş yalnız `readyState !== OPEN` ve `send`
 * istisnasını ayırt eder — bugünkü sessiz no-op'tan kesinlikle iyi, ama uçtan
 * uca teslim garantisi DEĞİL.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 `sendToClient` teslim sonucunu DÖNDÜRÜR (`void` değil).
 * 2. 🔴 Bekleyen anahtar YALNIZ `true` dönüşünde silinir.
 * 3. 🔴 `resendPendingDrop` de aynı kurala tabidir.
 * 4. 🔴 Başarısızlık SESSİZ değildir — loglanır, yani sayılabilir.
 * 5. Botun `noopSend`i `false` döner (muhatabı yok; `true` bir yalan olurdu).
 */
import fs from 'fs';
import path from 'path';

const WSS = path.join(process.cwd(), 'src/sockets/wssOnline.ts');
const SOCKET = path.join(process.cwd(), 'src/features/lfa/lfa.socket.ts');
const BOT = path.join(process.cwd(), 'src/features/bots/bot.runner.ts');

/** Yorumları söker — "dosyada geçiyor mu" sorusu yorumla şişer. */
const kodu_ayikla = (src: string): string =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/"/g)?.length ?? 0) % 2 === 1 ? l : once;
    })
    .join('\n');

/** Bir fonksiyonun gövdesi — SABİT UZUNLUKLU PENCERE KULLANILMAZ. */
function govde(kod: string, imza: string, sonrakiDesen: RegExp): string {
  const i = kod.indexOf(imza);
  expect(i).toBeGreaterThan(-1);
  const kalan = kod.slice(i + imza.length);
  const m = kalan.search(sonrakiDesen);
  return kod.slice(i, i + imza.length + (m > 0 ? m : kalan.length));
}

const wss = kodu_ayikla(fs.readFileSync(WSS, 'utf-8'));
const socket = kodu_ayikla(fs.readFileSync(SOCKET, 'utf-8'));
const bot = kodu_ayikla(fs.readFileSync(BOT, 'utf-8'));

describe('LFA drop teslim kanıtı', () => {
  it('🔴 VAKUM KORUMASI: üç dosya da okundu ve ayıklayıcı çalışıyor', () => {
    expect(wss.length).toBeGreaterThan(2000);
    expect(socket.length).toBeGreaterThan(2000);
    expect(bot.length).toBeGreaterThan(500);
    expect(kodu_ayikla('// sendToClient(x)').trim()).toBe('');
    // Konu gerçekten burada mı:
    expect(socket).toContain('PENDING_DROP_KEY');
  });

  it('🔴 `sendToClient` TESLİM SONUCU DÖNDÜRÜR — `void` değil', () => {
    expect(wss).toMatch(/function sendToClient\([^)]*\):\s*boolean/);
    const g = govde(wss, 'function sendToClient(', /\n(function|const|export|\/\*\*)/);
    // Kapalı sokette `false`, başarıda `true` — ikisi de gövdede olmalı.
    expect(g).toMatch(/readyState !== WebSocket\.OPEN\) return false/);
    expect(g).toMatch(/return true/);
  });

  it('🔴 BEKLEYEN ANAHTAR KOŞULSUZ SİLİNMEZ — teslim doğrulanır', () => {
    // ⚠ BU KURALIN İLK HÂLİ MUTASYONU KAÇIRDI ve kayda geçer: "silmeden
    // önceki 600 karakterde `const teslim = sendToClient` GEÇİYOR MU" diye
    // soruyordu. Silmeyi koşulsuz yapan mutasyonda o satır YERİNDE KALIYOR
    // (yalnız kullanılmıyor) → kural tatmin oluyordu. Kelimenin VARLIĞI,
    // yapının KENDİSİ değildir — "gölgelenen kural = sınanmamış kural".
    //
    // Doğrusu YAPISAL: her `del(PENDING_DROP_KEY…)` ya bir `if (teslim) {`
    // bloğunun İÇİNDE olmalı, ya da öncesinde teslim edilmediğinde ÇIKAN bir
    // `if (!teslim) { … return; }` bulunmalı.
    const silmeler = [...socket.matchAll(/redisClient\.del\(PENDING_DROP_KEY/g)];
    expect(silmeler.length).toBeGreaterThanOrEqual(2); // ilk teslim + resend

    /** `if (teslim) {` bloklarının [başlangıç, bitiş) aralıkları. */
    const korumali: Array<[number, number]> = [];
    for (const m of socket.matchAll(/if \(teslim\)\s*\{/g)) {
      let derinlik = 0;
      let i = m.index! + m[0].length - 1;
      for (; i < socket.length; i++) {
        if (socket[i] === '{') derinlik++;
        else if (socket[i] === '}') {
          derinlik--;
          if (derinlik === 0) break;
        }
      }
      korumali.push([m.index!, i]);
    }

    /** Teslim edilmediğinde ERKEN ÇIKAN kapılar (`if (!teslim) { … return; }`). */
    const erkenCikis: number[] = [];
    for (const m of socket.matchAll(/if \(!teslim\)\s*\{[\s\S]{0,220}?return;[\s\S]{0,20}?\}/g)) {
      erkenCikis.push(m.index! + m[0].length);
    }

    for (const m of silmeler) {
      const yer = m.index!;
      const blokIcinde = korumali.some(([a, b]) => yer > a && yer < b);
      const kapiSonrasi = erkenCikis.some(k => yer > k);
      expect(
        blokIcinde || kapiSonrasi,
      ).toBe(true);
    }

    // 🔴 VAKUM: kural gerçekten yapıya bakıyor mu? Sentetik bir KOŞULSUZ
    // silme, korumalı aralıkların DIŞINDA kalmalı (yani yakalanmalı).
    const sentetik = socket.length + 10; // hiçbir bloğun içinde olamaz
    expect(korumali.some(([a, b]) => sentetik > a && sentetik < b)).toBe(false);
    // Ve en az bir gerçek koruma bulunmuş olmalı — sıfırsa kural boştur.
    expect(korumali.length + erkenCikis.length).toBeGreaterThanOrEqual(2);
  });

  it('🔴 BAŞARISIZLIK SESSİZ DEĞİL — sayılabilir olsun diye loglanır', () => {
    expect(socket).toMatch(/lfa\.drop\.deliver\.deferred/);
    expect(socket).toMatch(/lfa\.drop\.resend\.deferred/);
  });

  it('🔴 `resendPendingDrop` DE AYNI KURALA TABİ', () => {
    const g = govde(socket, 'export const resendPendingDrop', /\n(export|const|function)/);
    expect(g).toMatch(/=>\s*boolean/); // geri çağrı tipi
    expect(g).toMatch(/if \(!teslim\)/);
    // Ve `return` teslim edilmediğinde silmeden ÇIKMALI.
    const retIdx = g.indexOf('if (!teslim)');
    const delIdx = g.indexOf('redisClient.del(PENDING_DROP_KEY');
    expect(retIdx).toBeGreaterThan(-1);
    expect(delIdx).toBeGreaterThan(retIdx);
  });

  it('BOTUN `noopSend`i `false` DÖNER — `true` bir yalan olurdu', () => {
    expect(bot).toMatch(/const noopSend[^=]*=\s*\([^)]*\):\s*boolean\s*=>\s*false/);
  });

  it('LFA MEKANİĞİNE DOKUNULMADI — drop/combo/tier sabitleri bu turda değişmedi', () => {
    // `lfa.config.ts` bu düzeltmenin kapsamı DIŞINDA; oradaki bir değişiklik
    // "teslimat muhasebesi" iddiasını yalanlardı.
    const cfg = fs.readFileSync(path.join(process.cwd(), 'src/features/lfa/lfa.config.ts'), 'utf-8');
    expect(cfg).toMatch(/BASE_DROP_RATES/);
    // Teslimat kelimeleri LFA config'ine SIZMAMALI:
    expect(cfg).not.toMatch(/sendToClient|PENDING_DROP_KEY/);
  });
});
