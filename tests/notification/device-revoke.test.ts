/**
 * CİHAZ TOKEN'I — çıkış, oyuncuya seslenmeyi de bitirir (2026-08-21)
 *
 * ═══ NEDEN YAZILDI ═══════════════════════════════════════════════════════
 * `tests/notification/` altında cihaz token'ına dokunan TEK BİR test yoktu —
 * oysa bu yol push'un tamamını taşıyor ve prod'da **12 cihaz kayıtlı** (hepsi
 * iOS, en sonu bugün güncellenmiş).
 *
 * İstemci tarafındaki kusur ayrı bir commit'te kapandı: `SessionManager.signOut()`
 * ne yerel hatırlatıcıları iptal ediyor ne sunucu token'ını düşürüyordu, yani
 * ÇIKMIŞ oyuncunun cihazı push almaya devam ediyordu. Bu süit o düzeltmenin
 * dayandığı SUNUCU sözleşmesini çiviler — istemci doğru çağrıyı yapsa bile
 * sunucu yanlış davranırsa kazanç sıfırdır.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 Revoke edilen token push listesinden DÜŞER (`enabled` VE `revokedAt`
 *    ikisi birden filtreleniyor — biri unutulursa token geri sızar).
 * 2. 🔴 IDOR: başkasının token'ı revoke EDİLEMEZ (audit HIGH bulgusu).
 * 3. Aynı cihazda HESAP DEĞİŞİMİ sahipliği devreder ve eski sahibin token'ı
 *    devre dışı kalır — "çıkış yapılmadan başka hesaba geçildi" senaryosu.
 * 4. Yeniden kayıt, revoke edilmiş token'ı DİRİLTİR (aynı cihaz geri döner).
 */
import prisma from '../../src/core/config/db';
import {
  createOrRefreshDeviceToken,
  getActiveDeviceTokensByUserId,
  revokeDeviceToken,
} from '../../src/features/notification/device/device.service';
import { HttpError } from '../../src/core/types/error';
import { resetDatabase } from '../utils/resetDatabase';

const EK = `dev${Date.now()}`;

async function kullanici(ad: string) {
  const u = await prisma.user.create({
    data: {
      id: `${EK}-${ad}`,
      email: `${EK}-${ad}@t.local`,
      username: `${EK}-${ad}`,
      identities: {},
      provider: 'password',
      platform: 'ios',
      status: 'ACTIVE',
    } as any,
  });
  return u.id;
}

const kaydet = (userId: string, token: string) =>
  createOrRefreshDeviceToken({
    userId,
    token,
    platform: 'IOS',
    locale: 'en-US',
    timezone: 'Etc/UTC',
    appVersion: '1.2',
  });

beforeAll(async () => {
  await resetDatabase();
}, 180000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('Cihaz token — çıkış sonrası push gitmez', () => {
  it('🔴 VAKUM KORUMASI: kayıt GERÇEKTEN çalışıyor ve token AKTİF listede', async () => {
    const uid = await kullanici('a');
    const d = await kaydet(uid, `${EK}-token-a`);
    expect(d.id).toBeTruthy();
    const aktif = await getActiveDeviceTokensByUserId(uid);
    // Pozitif yol çalışmıyorsa aşağıdaki "artık yok" iddiaları boş kalır.
    expect(aktif.map(x => x.token)).toContain(`${EK}-token-a`);
  }, 60000);

  it('🔴 REVOKE → token AKTİF listeden DÜŞER (çıkışın sunucu yarısı)', async () => {
    const uid = `${EK}-a`;
    const d = await prisma.deviceToken.findFirstOrThrow({ where: { token: `${EK}-token-a` } });
    await revokeDeviceToken(d.id, uid, 'sign_out');

    const aktif = await getActiveDeviceTokensByUserId(uid);
    expect(aktif.map(x => x.token)).not.toContain(`${EK}-token-a`);

    // Ve satır SİLİNMEDİ — iz kalır, yalnız devre dışı.
    const satir = await prisma.deviceToken.findUniqueOrThrow({ where: { id: d.id } });
    expect(satir.enabled).toBe(false);
    expect(satir.revokedAt).toBeInstanceOf(Date);
  }, 60000);

  it('🔴 IDOR: BAŞKASININ token\'ı revoke EDİLEMEZ', async () => {
    const sahip = await kullanici('sahip');
    const saldirgan = await kullanici('saldirgan');
    const d = await kaydet(sahip, `${EK}-token-sahip`);

    await expect(revokeDeviceToken(d.id, saldirgan, 'idor')).rejects.toBeInstanceOf(HttpError);

    // Ve token HÂLÂ aktif — saldırı kurbanı push'tan düşmedi.
    const aktif = await getActiveDeviceTokensByUserId(sahip);
    expect(aktif.map(x => x.token)).toContain(`${EK}-token-sahip`);
  }, 60000);

  it('AYNI CİHAZDA HESAP DEĞİŞİMİ: sahiplik devreder, eski sahip push ALMAZ', async () => {
    // "Çıkış yapılmadan başka hesaba geçildi" — istemci revoke göndermese bile
    // sunucunun kendi savunması. Bu yüzden istemci tarafı "en iyi çaba"
    // olabiliyor.
    const eski = await kullanici('eski');
    const yeni = await kullanici('yeni');
    const paylasilan = `${EK}-token-paylasilan`;

    await kaydet(eski, paylasilan);
    expect((await getActiveDeviceTokensByUserId(eski)).map(x => x.token)).toContain(paylasilan);

    await kaydet(yeni, paylasilan); // aynı token, yeni kullanıcı

    expect((await getActiveDeviceTokensByUserId(eski)).map(x => x.token)).not.toContain(paylasilan);
    expect((await getActiveDeviceTokensByUserId(yeni)).map(x => x.token)).toContain(paylasilan);
  }, 60000);

  it('YENİDEN KAYIT revoke edilmiş token\'ı DİRİLTİR (aynı cihaz geri döndü)', async () => {
    const uid = `${EK}-a`; // ilk testte revoke edilmişti
    await kaydet(uid, `${EK}-token-a`);
    const aktif = await getActiveDeviceTokensByUserId(uid);
    expect(aktif.map(x => x.token)).toContain(`${EK}-token-a`);
    const satir = await prisma.deviceToken.findFirstOrThrow({ where: { token: `${EK}-token-a` } });
    expect(satir.enabled).toBe(true);
    expect(satir.revokedAt).toBeNull();
  }, 60000);

  it('🔴 TEK AKTİF CİHAZ: yeni kayıt, AYNI kullanıcının eski cihazını düşürür', async () => {
    // ⚠ BU TEST BİR MUTASYON BOŞLUĞUNDAN DOĞDU (2026-08-21): "sahiplik devri"
    // testi yazılmıştı ama `createOrRefreshDeviceToken`in İKİNCİ işini
    // (kullanıcının DİĞER token'larını devre dışı bırakma) hiçbir test
    // çivilemiyordu — o bloğu tamamen silen mutasyon YEŞİL geçti.
    //
    // Sahiplik devri `upsert`in kendisinden geliyor (aynı satır, yeni userId);
    // bu blok bambaşka bir kuralı uyguluyor: kullanıcı başına TEK AKTİF CİHAZ.
    // Kural kodda yazılı ve kazara değişmemeli — bir oyuncunun eski telefonu
    // push almaya devam ederse "çıkış yaptım" hissi yine yalan olur.
    const uid = await kullanici('cokCihaz');
    await kaydet(uid, `${EK}-token-telefon1`);
    await kaydet(uid, `${EK}-token-telefon2`);

    const aktif = (await getActiveDeviceTokensByUserId(uid)).map(x => x.token);
    expect(aktif).toContain(`${EK}-token-telefon2`);
    expect(aktif).not.toContain(`${EK}-token-telefon1`);
    expect(aktif).toHaveLength(1);
  }, 60000);

  it('🔴 AKTİF FİLTRESİ İKİ ALANI BİRDEN OKUR — biri unutulursa token geri sızar', async () => {
    // Yapısal: davranış testi `enabled` VE `revokedAt` ikisinin de
    // filtrelendiğini ayrı ayrı gösteremez (revoke ikisini birlikte yazar).
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const ham = fs.readFileSync(
      path.join(process.cwd(), 'src/features/notification/device/device.service.ts'),
      'utf-8',
    );
    const kod = ham
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map(l => {
        const i = l.indexOf('//');
        return i < 0 ? l : l.slice(0, i);
      })
      .join('\n');
    expect(kod).toMatch(/getActiveDeviceTokensByUserId/); // vakum: gövde okundu
    expect(kod).toMatch(/where:\s*\{\s*userId,\s*enabled:\s*true,\s*revokedAt:\s*null\s*\}/);
  });
});
