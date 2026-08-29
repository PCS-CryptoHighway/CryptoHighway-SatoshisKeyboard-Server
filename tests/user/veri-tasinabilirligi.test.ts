/**
 * D25-EK · VERİ TAŞINABİLİRLİĞİ (GDPR m.20 / KVKK m.11) — KUŞAK 0.3, 2026-08-29
 *
 * ═══ KAPATILAN AÇIK ══════════════════════════════════════════════════════
 * Gizlilik Politikası §10 taşınabilirliği VAAT EDİYOR ("Request portability
 * of the data you provided to us"). Sunucuda karşılığı **hiç yoktu** — rapor
 * 06 §D25'in yanındaki regülasyon notu üç ayrı yazımla ölçmüş ve 0 eşleşme
 * bulmuştu. Politika doğru, karşılığı yok: KATMAN 0.5.A'nın 2. ağırlığı.
 *
 * ═══ NÖBETİN ASIL İŞİ: KAPSAMIN DARALMASINI YAKALAMAK ════════════════════
 * Bu deponun kayıtlı kusuru **elle yazılan listenin sessizce küçülmesi**
 * (`FKLESS_USER_TABLES` 23 modelden 22'sini tanıyordu). Dışa aktarma o
 * yüzden liste değil TÜRETME kullanıyor — ama türetmenin kendisi de
 * bozulabilir.
 *
 * ⇒ Bu nöbet kapsamı İKİNCİ KEZ, BAĞIMSIZ bir yoldan türetir: servis
 * Prisma DMMF'den okur, nöbet `schema.prisma` METNİNDEN okur. İkisi
 * ayrışırsa kırmızı. Tek kaynağa iki kez sormak bir doğrulama değildir.
 */
import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  exportUserData,
  kapsamiCikar,
  SIR_DESENI,
  EXPORT_SATIR_TAVANI,
} from '../../src/features/user/data-export.service';

const EK = `exp${Date.now()}`.slice(0, 12);
const SAHIP = `${EK}sah`;
const YABANCI = `${EK}yab`;

const sema = fs.readFileSync(path.join(process.cwd(), 'prisma/schema.prisma'), 'utf-8');

/**
 * ŞEMA METNİNDEN bağımsız kapsam türetimi — servisin DMMF yolundan AYRI.
 * Kullanıcıya işaret eden sütun: adı `userId`, ya da `User` tipli bir
 * ilişkinin `fields: [...]` dayanağı.
 */
function semadanKapsam(): string[] {
  const bulunan: string[] = [];
  const re = /model\s+(\w+)\s*\{([\s\S]*?)\n\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sema)) !== null) {
    const [, ad, govde] = m;
    if (ad === 'User') continue;
    const userIdVar = /^\s*userId\s+String/m.test(govde);
    // `<alan> User @relation(fields: [...])` — tip tam `User` olmalı;
    // `UserItem` gibi başka modeller kimlik DEĞİLDİR.
    const iliskiVar = /^\s*\w+\s+User(\?|\[\])?\s+@relation\(/m.test(govde);
    if (userIdVar || iliskiVar) bulunan.push(ad);
  }
  return bulunan.sort();
}

beforeAll(async () => {
  await resetDatabase();
  for (const id of [SAHIP, YABANCI]) {
    await prisma.user.create({
      data: {
        id,
        username: id,
        email: `${id}@t.local`,
        identities: {},
        provider: 'password',
        platform: 'IOS',
        status: 'ACTIVE',
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any,
    });
    await prisma.analyticsEvent.create({
      data: { userId: id, name: `event_${id}`, platform: 'ios' },
    });
    await prisma.economyMutation.create({
      data: {
        userId: id,
        kind: 'GENERIC_REWARD',
        source: 'SYSTEM',
        deltaP1x: 0,
        deltaGold: 0,
        idempotencyKey: `exp:${id}`,
      },
    });
    // 🔴 SIR FİKSTÜRÜ — bu satır olmadan maskeleme testi HİÇBİR ŞEY ölçmez.
    // Ölçüldü: maskelemeyi söken mutasyon (M2) YEŞİL kaldı, çünkü fikstürde
    // `SIR_DESENI`ne uyan tek bir dolu alan yoktu ([[feedback_vakum_basari]]).
    // `DeviceToken.token` gerçek bir push jetonudur; kullanıcıya bağlıdır ve
    // dışa aktarmada düz gitmesi bir kimlik bilgisi sızıntısıdır.
    await prisma.deviceToken.create({
      data: {
        userId: id,
        token: `push-token-${id}`,
        platform: 'IOS',
        locale: 'en',
        timezone: 'UTC',
      },
    });
  }
}, 180000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('D25-EK · kapsam — iki bağımsız türetim AYNI cevabı vermeli', () => {
  it('🔴 VAKUM KORUMASI: türetim gerçekten model buluyor (kör değil)', () => {
    const dmmf = kapsamiCikar();
    const metin = semadanKapsam();
    // Sayı büyüyebilir ama SIFIR olamaz; sıfır, aşağıdaki her iddiayı
    // bedavaya yeşil yapardı.
    expect(dmmf.length).toBeGreaterThan(40);
    expect(metin.length).toBeGreaterThan(40);
    expect(dmmf.map(k => k.model)).toContain('AnalyticsEvent');
  });

  it('🔴 DMMF türetimi ile ŞEMA METNİ türetimi AYRIŞMIYOR', () => {
    const dmmf = kapsamiCikar().map(k => k.model).sort();
    const metin = semadanKapsam();
    const dmmfEksik = metin.filter(m => !dmmf.includes(m));
    const metinEksik = dmmf.filter(m => !metin.includes(m));
    expect({
      dmmfEksik,
      metinEksik,
      neden:
        'Kapsam tek kaynaktan türerse o kaynak bozulduğunda kimse görmez. ' +
        'İki bağımsız türetim, kapsamın sessizce daralmasını yakalar.',
    }).toMatchObject({ dmmfEksik: [], metinEksik: [] });
  });

  it('ADI `userId` OLMAYAN kimlik sütunları da kapsamda', () => {
    // `ChatMessage.senderId` adı `userId` DEĞİL ama aynı kişiyi gösterir.
    // Adı kovalayan bir kapsam onu kaçırırdı — bu deponun kayıtlı hatası.
    const k = kapsamiCikar().find(x => x.model === 'ChatMessage');
    expect(k?.sutunlar).toContain('senderId');
  });
});

describe('D25-EK · dışa aktarma davranışı', () => {
  it('🔴 VAKUM: dışa aktarma GERÇEKTEN veri döndürüyor', async () => {
    const d = await exportUserData(SAHIP);
    expect(d.hesap).not.toBeNull();
    expect(Object.keys(d.tablolar).length).toBeGreaterThan(0);
    expect(d.tablolar.AnalyticsEvent?.length).toBe(1);
  }, 120000);

  it('🔴 BAŞKASININ VERİSİ AKTARILMAZ', async () => {
    const d = await exportUserData(SAHIP);
    const yabanciIz: string[] = [];
    for (const [model, satirlar] of Object.entries(d.tablolar)) {
      for (const s of satirlar) {
        if (JSON.stringify(s).includes(YABANCI)) yabanciIz.push(model);
      }
    }
    expect({
      yabanciIz,
      neden: 'Taşınabilirlik kendi verinin kopyasıdır, başkasınınkinin değil.',
    }).toMatchObject({ yabanciIz: [] });
  }, 120000);

  it('🔴 SIR AKTARILMAZ — desene uyan alan maskelenir, ŞEKİL korunur', async () => {
    const d = await exportUserData(SAHIP);
    const sizan: string[] = [];
    const tara = (etiket: string, satir: Record<string, unknown>) => {
      for (const [k, v] of Object.entries(satir)) {
        if (SIR_DESENI.test(k) && v != null && v !== '[redacted]') {
          sizan.push(`${etiket}.${k}`);
        }
      }
    };
    if (d.hesap) tara('hesap', d.hesap);
    for (const [model, satirlar] of Object.entries(d.tablolar)) {
      for (const s of satirlar) tara(model, s);
    }

    // 🔴 VAKUM KORUMASI ÖNCE: maskelenecek bir alan GERÇEKTEN geldi mi?
    // "sızan yok" tek başına, hiç sır alanı olmayan bir cevapta da doğrudur.
    const jeton = d.tablolar.DeviceToken?.[0];
    expect({
      satirGeldi: jeton != null,
      maskelendi: jeton?.token,
      sizan,
    }).toEqual({ satirGeldi: true, maskelendi: '[redacted]', sizan: [] });
  }, 120000);

  it('SÖZLEŞME ALANLARI VAR — kesme SESSİZ olamaz', async () => {
    const d = await exportUserData(SAHIP);
    expect(d).toMatchObject({ sema: 1, userId: SAHIP, kesilen: [] });
    // Tavan bir SAYI olarak dışa açık: "hepsi bu" ile "gerisi kesildi"
    // ayırt edilebilsin diye cevapta `kesilen` listesi var.
    expect(EXPORT_SATIR_TAVANI).toBeGreaterThan(1000);
    expect(d.kapsananModel).toBe(kapsamiCikar().length);
  }, 120000);

  it('SALT-OKUR — dışa aktarma hiçbir satır silmez', async () => {
    const once = await prisma.analyticsEvent.count({ where: { userId: SAHIP } });
    await exportUserData(SAHIP);
    const sonra = await prisma.analyticsEvent.count({ where: { userId: SAHIP } });
    expect({ once, sonra }).toEqual({ once: 1, sonra: 1 });
  }, 120000);
});

describe('D25 · kendi hesabını silme sözleşmesi', () => {
  const rota = fs.readFileSync(
    path.join(process.cwd(), 'src/features/user/user.route.ts'),
    'utf-8',
  );

  it('🔴 `/me` uçları `/:id` KAYITLARINDAN ÖNCE — yoksa "me" bir id sanılır', () => {
    const meSil = rota.indexOf("router.delete('/me'");
    const meExport = rota.indexOf("router.get('/me/export'");
    const idSil = rota.indexOf("router.delete('/:id'");
    const idGet = rota.indexOf("router.get('/:id'");
    expect({
      meSilVar: meSil > 0,
      meExportVar: meExport > 0,
      silmeSirasi: meSil > 0 && idSil > 0 && meSil < idSil,
      okumaSirasi: meExport > 0 && idGet > 0 && meExport < idGet,
    }).toEqual({ meSilVar: true, meExportVar: true, silmeSirasi: true, okumaSirasi: true });
  });

  it('kendi-hesabını-sil ucu YÖNETİM İZNİ istemez', () => {
    const satir = rota.split('\n').find(l => l.includes("router.delete('/me'"));
    expect(satir).toBeDefined();
    // `requirePermission` taşısaydı istemcinin kendi hesabını silmesi bir
    // kullanıcı-yönetimi yetkisine bağlanırdı — D25'in tespit ettiği hata.
    expect(satir).not.toMatch(/requirePermission/);
  });
});
