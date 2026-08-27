/**
 * ŞEMADA VAR, KİMSE OKUMUYOR — CIRCIR (2026-08-27)
 *
 * ═══ 🔴 NEDEN VAR: AYNI KUSUR BU OTURUMDA DÖRT KEZ ═══════════════════════
 * Hepsi elle, tek tek, tesadüfen bulundu:
 *   · `ApiKey.rateLimitPerMin`     → 0 okuyucu. Sınır bir NİYET BEYANIYDI:
 *     operatör sayı giriyor, sistem uygulamıyordu.
 *   · `Participant.lastMinedAt`    → 0 okuyucu. `mine` istendiği kadar hızlı
 *     çağrılabiliyordu; alan tam bu iş için konmuş, hiç bağlanmamıştı.
 *   · `Participant.comboCount`     → 0 okuyucu.
 *   · `Room.tier` / `Room.dimension` → 0 YAZICI. Üç kademeli bir merdiven
 *     tanımlıydı ve iki basamağı ULAŞILAMAZDI.
 *
 * Dördü de SESSİZDİ: hiçbir test kırılmadı, hiçbir log kırmızı yanmadı.
 * Dördü de ancak biri ŞEMAYA BAKIP *"bunu kim okuyor?"* diye sorunca çıktı.
 *
 * ⚠ ELLE BULMAK MEKANİZMA DEĞİLDİR ([[feedback_hatirlamak_mekanizma_degil]]:
 * kusur ikinci kez olduysa ilk çözüm YORUMDU). Bu cırcır o soruyu HER
 * KOŞUDA sorar.
 *
 * ═══ SINIR YAZILI ══════════════════════════════════════════════════════
 * Bu bir VARLIK ölçümüdür, ANLAM değil: `X.foo` yazılmış olması onun DOĞRU
 * okunduğunu kanıtlamaz. Cırcır yalnız **hiç geçmeyeni** yakalar. Ölçemediğini
 * ölçmüş gibi göstermek bu deponun kayıtlı kusurudur
 * ([[feedback_var_olmak_anlamli_degil]]).
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const SEMA = path.join(KOK, 'prisma/schema.prisma');
const SRC = path.join(KOK, 'src');
const TABAN_DOSYA = path.join(KOK, 'tools/sahipsiz-alan-taban.json');

/** Gerçekten SKALER alanlar (ilişki ve enum değil). */
const SKALER = /^(String|Int|BigInt|Float|Decimal|Boolean|DateTime|Json|Bytes)(\?|\[\])?$/;

/** Prisma'nın kendi omurgası — desenden, elle liste değil. */
const OMURGA = new Set(['id', 'createdAt', 'updatedAt']);

interface Alan {
  model: string;
  alan: string;
}

function semaAlanlari(): Alan[] {
  const metin = fs.readFileSync(SEMA, 'utf8');
  const cikti: Alan[] = [];
  let model: string | null = null;
  for (const ham of metin.split('\n')) {
    const satir = ham.trim();
    const m = /^model\s+(\w+)\s*\{/.exec(satir);
    if (m) {
      model = m[1];
      continue;
    }
    if (satir === '}') {
      model = null;
      continue;
    }
    if (!model || satir.startsWith('//') || satir.startsWith('@@')) continue;
    const f = /^(\w+)\s+(\S+)/.exec(satir);
    if (!f) continue;
    const [, alan, tip] = f;
    if (OMURGA.has(alan)) continue;
    if (!SKALER.test(tip)) continue;
    cikti.push({ model, alan });
  }
  return cikti;
}

function srcMetni(): string {
  const parcalar: string[] = [];
  const gez = (d: string) => {
    for (const ad of fs.readdirSync(d)) {
      const tam = path.join(d, ad);
      if (fs.statSync(tam).isDirectory()) gez(tam);
      else if (ad.endsWith('.ts')) parcalar.push(fs.readFileSync(tam, 'utf8'));
    }
  };
  gez(SRC);
  return parcalar.join('\n');
}

/**
 * Alan adı gövdede GEÇİYOR mu — **kelime sınırıyla**.
 *
 * 🔴 SINIR ŞART VE AYRI BİR FONKSİYON, çünkü mutasyonu bugünkü 32 kalemlik
 * tabanda AYRIŞMIYOR (sökülünce sonuç değişmiyor). Ölçülemeyen bir koruma,
 * bir gün sessizce yanlış cevap verir: `tier` araması `tierLevel`i yakalarsa
 * cırcır *"okunuyor"* der ve GERÇEK bir sahipsiz alanı gizler.
 * ⇒ Kural burada, kendi testiyle çivili ([[feedback_mutasyon_yesil_kalirsa]]).
 */
export function alanGeciyorMu(alan: string, govde: string): boolean {
  return new RegExp(`\\b${alan}\\b`).test(govde);
}

function sahipsizler(): string[] {
  const govde = srcMetni();
  return semaAlanlari()
    .filter(({ alan }) => !alanGeciyorMu(alan, govde))
    .map(({ model, alan }) => `${model}.${alan}`)
    .sort();
}

describe('şemada var, kimse okumuyor — cırcır', () => {
  it('🔴 VAKUM: şema ve kaynak gerçekten okunuyor', () => {
    expect(semaAlanlari().length).toBeGreaterThan(100);
    expect(srcMetni().length).toBeGreaterThan(100000);
  });

  it('🔴 KELİME SINIRI — `tier` araması `tierLevel`i YAKALAYAMAZ', () => {
    // Sınır olmasaydı cırcır "okunuyor" der ve GERÇEK bir sahipsiz alanı
    // gizlerdi. Bugünkü tabanda ayrışmıyor, o yüzden BURADA ölçülüyor.
    expect(alanGeciyorMu('tier', 'const x = room.tierLevel;')).toBe(false);
    expect(alanGeciyorMu('tier', 'const x = room.tier;')).toBe(true);
    expect(alanGeciyorMu('depth', 'riftDepthOf(x)')).toBe(false);
    expect(alanGeciyorMu('depth', 'room.depth')).toBe(true);
  });

  it('🔴 SAHİPSİZ ALAN SAYISI ARTAMAZ', () => {
    const bugun = sahipsizler();
    if (!fs.existsSync(TABAN_DOSYA)) {
      fs.writeFileSync(
        TABAN_DOSYA,
        JSON.stringify({ sayi: bugun.length, alanlar: bugun }, null, 2) + '\n',
      );
      // ⚠ Taban yokken "geçti" DEMEZ: ölçemeyen kapı başarı kodu döndüremez.
      throw new Error(`TABAN YAZILDI (${bugun.length} sahipsiz alan) — testi tekrar koş.`);
    }
    const taban = JSON.parse(fs.readFileSync(TABAN_DOSYA, 'utf8')) as {
      sayi: number;
      alanlar: string[];
    };
    const yeniler = bugun.filter(a => !taban.alanlar.includes(a));
    expect(yeniler).toEqual([]);
    expect(bugun.length).toBeLessThanOrEqual(taban.sayi);
  });
});
