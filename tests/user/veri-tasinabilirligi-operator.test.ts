import { readFileSync, existsSync } from 'fs';
import { spawnSync } from 'child_process';
import { resolve } from 'path';

/**
 * 🔴 HAKKIN OPERATÖR YOLU (18.4 · GDPR m.20 / KVKK m.11 · 2026-09-07).
 *
 * ═══ KALEM BAYAT ÇIKTI, AMA YARISI GERÇEKTEN AÇIKTI ══════════════════════
 * İndeks satırı *"veri dışa aktarma — üç platformda da YOK"* diyordu.
 * SUNUCU yarısı 08-29'da inmiş: `data-export.service.ts` kapsamı Prisma
 * DMMF'den TÜRETİYOR (elle liste yok), sırları maskeliyor, kesmeyi görünür
 * kılıyor; `tests/user/veri-tasinabilirligi.test.ts` 10 iddia + iki bağımsız
 * türetimi karşılaştıran bir vakum kapısı taşıyor.
 *
 * ⚠ AMA `exportUserData`ın TEK çağıranı vardı: `GET /users/me/export` —
 * yani **oyuncunun kendi jetonu**. Gizlilik Politikası §10 ise her hak
 * talebini e-postaya yönlendiriyor (*"contact us at <destek>"*). Talep
 * e-postayla geldiğinde onu karşılayacak alet YOKTU: cevap elle yazılmış
 * SQL olurdu — servisin kendi başlığının önlemek için var olduğu şey.
 *
 * Bu nöbet o yarıyı çivileşir. Dört yasa:
 *   1. Operatör yolu VAR ve kapsam kuralını YENİDEN YAZMAZ (tek çekirdek).
 *   2. SALT-OKUR — bir hak talebini karşılamak veri değiştirmez.
 *   3. SESSİZ VARSAYILAN YOK — çıktı yolu zorunlu (davranışsal sınav).
 *   4. KESME GÖRÜNÜR — "tam kopya" yalanı üretilemez.
 *   5. E-POSTA LOGA YAZILMAZ — kimlik çözmek, kimliği kaydetmek değildir.
 */

const KOK = resolve(__dirname, '../..');
const BETIK = resolve(KOK, 'scripts/veri-disa-aktar.ts');

/**
 * ⚠ YORUMLAR AYIKLANIR. Bu dosyanın ve betiğin yorumları kusuru ANLATIYOR;
 * ham metin taraması onları kanıt sanardı ([[feedback_yorum_kodu_taklit_eder]]).
 * ㊺'de bir mühür mutasyonu tam olarak bu yüzden ısırmamıştı.
 */
const yorumsuz = (metin: string): string =>
  metin
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter(l => !l.trim().startsWith('//'))
    .join('\n');

describe('18.4 — veri taşınabilirliğinin OPERATÖR yolu', () => {
  const kod = existsSync(BETIK) ? yorumsuz(readFileSync(BETIK, 'utf8')) : '';

  it('🔴 VAKUM: betik gerçekten var ve boş değil', () => {
    // Tarayıcının BAŞARISIZLIĞI başarısıyla aynı şekle sahiptir: yoksa
    // aşağıdaki her kural boş dizede "ihlal yok" derdi.
    expect(existsSync(BETIK)).toBe(true);
    expect(kod.length).toBeGreaterThan(500);
  });

  it('🔴 KURAL TEK YERDE — operatör yolu kapsamı YENİDEN TÜRETMEZ', () => {
    // Çekirdek çağrılmalı...
    expect(kod).toMatch(/exportUserData\s*\(/);
    // ...ve kapsam/maskeleme burada YENİDEN yazılmamalı. İkinci bir uygulama,
    // ilkinin sessizce daralmasına izin verirdi (FKLESS_USER_TABLES dersi).
    expect(kod).not.toMatch(/dmmf/i);
    expect(kod).not.toMatch(/redacted/);
    // Kimlik çözümü dışında ham tablo taraması yok: tek `findUnique` serbest,
    // `findMany` ile kendi kapsamını kurmak yasak.
    expect(kod).not.toMatch(/\.findMany\s*\(/);
  });

  it('🔴 SALT-OKUR — hak talebini karşılamak veri DEĞİŞTİRMEZ', () => {
    expect(kod).not.toMatch(
      /\.(create|createMany|update|updateMany|upsert|delete|deleteMany|executeRaw|executeRawUnsafe)\s*\(/,
    );
  });

  it('🔴 KESME GÖRÜNÜR — "tam kopya" yalanı üretilemez', () => {
    // `kesilen` OKUNMALI ve operatöre söylenmeli; sessiz kesme
    // "hepsi bu" ile "gerisi kesildi"yi aynı şekle sokar.
    expect(kod).toMatch(/veri\.kesilen\.length/);
    expect(kod).toMatch(/TAM DEĞİL/);
  });

  it('🔴 E-POSTA LOGA YAZILMAZ — kimlik çözmek, kimliği kaydetmek değildir', () => {
    // Audit satırı hesap kimliğini taşır; e-posta değişkeni oraya girmez.
    const auditBlogu = kod.slice(kod.indexOf('user.export.operator'));
    expect(auditBlogu.length).toBeGreaterThan(0);
    expect(auditBlogu).not.toMatch(/emailArg/);
  });

  it('🔴 SESSİZ VARSAYILAN YOK — çıktı yolu zorunlu (DAVRANIŞSAL)', () => {
    // ⚠ Bu iddia METİN değil DAVRANIŞ ölçer: metin kuralı "if (!cikti)"
    // yazısını görüp yeşil kalabilirdi. Betik argümansız koşturulur ve
    // veritabanına DOKUNMADAN çıkmalı (kapı sorgudan ÖNCE).
    const r = spawnSync('npx', ['tsx', BETIK], {
      cwd: KOK,
      encoding: 'utf8',
      timeout: 60_000,
      env: { ...process.env },
    });
    expect(r.status).toBe(2);
    expect(`${r.stderr}`).toMatch(/ZORUNLU/);
  }, 70_000);
});
