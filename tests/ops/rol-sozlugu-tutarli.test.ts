/**
 * 🔴 K-14 · KODUN ATIF YAPTIĞI HER ROL GERÇEKTEN DOĞMALI (2026-08-29)
 *
 * ═══ KUSUR ══════════════════════════════════════════════════════════════
 * `src/seed/role.seed.json` yalnız **SUPER_ADMIN** ve **USER** yaratıyordu.
 * Oysa kod **86 yerde** `ADMIN` rolüne atıf yapıyor (67 `allowRoles` + 19
 * `hasRole('ADMIN')`). O rol hiçbir zaman DOĞMADIĞI için:
 *   · `hasRole('ADMIN')` **daima false** ⇒ ör. `deleteUser`de bir yöneticinin
 *     başka bir hesabı silmesi imkânsız,
 *   · `allowRoles: ['ADMIN']` taşıyan **41 yalnız-admin kapısı** yalnızca
 *     SUPER_ADMIN'in kısa devresiyle (`checkPermission:31`) geçilebilir.
 *
 * 🔴 VE PROD ÖLÇÜMÜ (2026-08-29, salt-okur) bunu bitiriyor:
 *       SUPER_ADMIN → 0 kullanıcı ·  USER → 69 kullanıcı
 *   Yani yükseltilmiş rolü **taşıyan kimse yok**: admin yüzeyinin tamamı
 *   bugün fiilen ulaşılamaz. (Yalnız `ADMIN_API_SECRET` ile korunan 3 dosya
 *   ayrı bir yoldan erişilebilir kalıyor.)
 *
 * ═══ NEDEN NÖBET, NEDEN YORUM DEĞİL ═════════════════════════════════════
 * Eksik rolü tohuma eklemek KUSURU kapatır; bu nöbet **SINIFI** kapatır:
 * yarın biri `allowRoles: ['MODERATOR']` yazarsa kapı sessizce hiç kimseye
 * açılmaz ve kimse fark etmez ([[feedback_hatirlamak_mekanizma_degil]]:
 * kusur ikinci kez doğduysa ilk çözüm bir YORUMDU).
 *
 * ⚠ SENTETİK ROL AYRIMI: bir rol DB satırı olmadan da meşru olabilir —
 * `SERVICE` tam olarak öyle: `refund.service.ts:376` bağlamı bellekte
 * enjekte ediyor (`roles: ['SERVICE']`), kullanıcıya atanmıyor. Nöbet bu
 * ayrımı UYDURMAZ: sentetik sayılan her rol için, kodda gerçekten bir
 * enjeksiyon noktası olduğunu AYRICA ölçer.
 */
import fs from 'fs';
import path from 'path';

const KOK = path.join(__dirname, '../..');
const SRC = path.join(KOK, 'src');

/** Sentetik roller — DB'de değil, bağlamda enjekte edilir. */
const SENTETIK = ['SERVICE'];

function kaynakDosyalari(dizin: string, birikim: string[] = []): string[] {
  for (const ad of fs.readdirSync(dizin)) {
    const tam = path.join(dizin, ad);
    // `logs/` altında günlük dosyaları var ve içlerinde rol adları geçiyor;
    // onları taramak sayıyı 10 katına çıkarır ve hüküm veremez hâle getirir
    // ([[feedback_ham_sayi_yaniltir]]).
    if (ad === 'logs' || ad === 'node_modules') continue;
    const st = fs.statSync(tam);
    if (st.isDirectory()) kaynakDosyalari(tam, birikim);
    else if (ad.endsWith('.ts')) birikim.push(tam);
  }
  return birikim;
}

const DOSYALAR = kaynakDosyalari(SRC);
const GOVDE = DOSYALAR.map(f => fs.readFileSync(f, 'utf-8')).join('\n');

/** `allowRoles: ['A','B']` ve `hasRole('A')` içinden geçen rol adları. */
function atifYapilanRoller(metin: string): Set<string> {
  const roller = new Set<string>();
  for (const m of metin.matchAll(/allowRoles:\s*\[([^\]]*)\]/g)) {
    for (const r of m[1].matchAll(/'([A-Z][A-Z_]*)'/g)) roller.add(r[1]);
  }
  for (const m of metin.matchAll(/hasRole\(\s*'([A-Z][A-Z_]*)'\s*\)/g)) roller.add(m[1]);
  // `OWN_` bir izin ön ekidir, rol değil.
  roller.delete('OWN_');
  return roller;
}

function tohumdakiRoller(): string[] {
  const ham = fs.readFileSync(path.join(SRC, 'seed/role.seed.json'), 'utf-8');
  return (JSON.parse(ham) as Array<{ name: string }>).map(r => r.name);
}

describe('K-14 · rol sözlüğü tutarlı', () => {
  it('🔴 VAKUM KORUMASI: tarama GERÇEKTEN rol buluyor', () => {
    // Bu olmadan "eksik rol yok" iddiası boşluğa bakar: regex hiçbir şey
    // bulmasa da liste boş çıkardı ([[feedback_vakum_basari]]).
    const roller = atifYapilanRoller(GOVDE);
    expect(DOSYALAR.length).toBeGreaterThan(100);
    expect(roller.size).toBeGreaterThanOrEqual(3);
    expect([...roller]).toEqual(expect.arrayContaining(['USER', 'ADMIN']));
  });

  it('🔴 ASIL İDDİA: atıf yapılan her rol ya TOHUMDA ya SENTETİK', () => {
    const atif = [...atifYapilanRoller(GOVDE)];
    const tohum = tohumdakiRoller();
    const yetim = atif.filter(r => !tohum.includes(r) && !SENTETIK.includes(r));
    expect(yetim).toEqual([]);
  });

  it('🔴 SENTETİK LİSTESİ UYDURMA DEĞİL — her biri kodda enjekte ediliyor', () => {
    // Aksi hâlde "sentetik" listesi, eksik rolü gizlemenin kolay yolu olurdu.
    for (const rol of SENTETIK) {
      const enjeksiyon = new RegExp(`roles:\\s*\\[\\s*'${rol}'`);
      expect(GOVDE).toMatch(enjeksiyon);
    }
  });

  it('🔴 TOHUMDAKİ ROL ADLARI BENZERSİZ (aynı ad iki kimlikle doğmaz)', () => {
    const tohum = tohumdakiRoller();
    expect(new Set(tohum).size).toBe(tohum.length);
  });
});
