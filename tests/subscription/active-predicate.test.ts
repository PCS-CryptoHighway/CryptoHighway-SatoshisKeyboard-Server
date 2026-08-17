import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  aktifAbonelikWhere,
  kullanicininAktifAboneligiWhere,
} from '../../src/features/subscription/subscription.predicate';

/**
 * "BU ABONELİK AKTİF Mİ" — TEK YÜKLEM, VE KURALIN KENDİSİ ÇİVİLENİYOR.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN VAR (2026-08-17)
 *
 * Bu soruyu soran DÖRT kopya vardı (subscription / vip / caravan-ad-reward /
 * mission.progress) ve her biri `where`ini ELLE yazıyordu. Ölçüm dördünün de
 * bugün doğru olduğunu gösterdi — ama bu bir tasarım değil, N-29 düzeltmesinin
 * kalıntısı: o gün `mission.progress` yalnız `expiresAt > now` bakıyor ve
 * SÜRESİZ abonelikleri dışlıyordu; prod'da aboneliklerin %83'ü tam da o
 * hattandı (ömür boyu Basic). Düzeltmenin yorumu kuralı yazmıştı:
 *
 *   *"İki fonksiyon 'bu abonelik aktif mi' sorusuna farklı cevap veremez."*
 *
 * Kural doğruydu ama MEKANİZMASI yoktu. Bu süit iki şeyi ayrı ayrı çiviler:
 *
 *   A) YÜKLEMİN DAVRANIŞI — üç hâl (süresiz / süreli-geçerli / süresi geçmiş)
 *      ve `status` şartı.
 *   B) 🔴 KURALIN KENDİSİ — `src/` içinde yüklemi ELLE yazan başka dosya
 *      olmayacak. (A) tek başına yetmez: yeni bir servis kendi kopyasını
 *      yazarsa (A) yeşil kalır ve sapma yine olur. Kırılan tam olarak buydu.
 *
 * MUTASYON KANITI (2026-08-17, üçü de ayrı ayrı koşuldu):
 *   · `{ expiresAt: null }` dalı silinir → "SÜRESİZ" testi kırılır.
 *   · `{ expiresAt: { gt: now } }` dalı silinir → "SÜRELİ" testi kırılır.
 *   · `status` şartı silinir → "İPTAL EDİLMİŞ" testi kırılır.
 *   · Bir servise elle kopya geri yazılır → (B) kırılır.
 */

const LIFETIME = 'pred-lifetime';
const DATED = 'pred-dated';
const EXPIRED = 'pred-expired';
const CANCELED = 'pred-canceled';

const YEAR_AHEAD = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
const YEAR_AGO = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);

let planId: string;

async function makeUser(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20),
      email: `${id}@cryptohighway.test`,
      provider: 'password',
      platform: 'IOS',
      identities: {},
      status: 'ACTIVE',
    },
  });
}

async function subscribe(userId: string, expiresAt: Date | null, status = 'ACTIVE') {
  await prisma.userSubscription.create({
    data: {
      userId,
      subscriptionPlanId: planId,
      platform: 'APPLE',
      status: status as never,
      expiresAt,
    },
  });
}

beforeAll(async () => {
  await resetDatabase();
  const role = await prisma.role.create({ data: { name: 'pred-test-role', status: 'ACTIVE' } });
  const plan = await prisma.subscriptionPlan.create({
    data: { name: 'Pred Tier 1', tierLevel: 1, roleToAssignId: role.id },
  });
  planId = plan.id;
  for (const u of [LIFETIME, DATED, EXPIRED, CANCELED]) await makeUser(u);

  await subscribe(LIFETIME, null);
  await subscribe(DATED, YEAR_AHEAD);
  await subscribe(EXPIRED, YEAR_AGO);
  await subscribe(CANCELED, YEAR_AHEAD, 'CANCELED');
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

/** Yüklemin o kullanıcı için verdiği cevap. */
async function aktifMi(userId: string, now = new Date()): Promise<boolean> {
  const row = await prisma.userSubscription.findFirst({
    where: kullanicininAktifAboneligiWhere(userId, now),
    select: { id: true },
  });
  return row != null;
}

describe('A) yüklemin davranışı', () => {
  it('SÜRESİZ (expiresAt = null) AKTİFTİR — prod abonelerinin çoğunluğu bu hattan', async () => {
    // Ömür boyu Basic, ilk-10.000 kurucu ödülünden gelir; uydurma bir hâl değil.
    expect(await aktifMi(LIFETIME)).toBe(true);
  }, 30000);

  it('SÜRELİ ve henüz dolmamış AKTİFTİR', async () => {
    expect(await aktifMi(DATED)).toBe(true);
  }, 30000);

  it('SÜRESİ GEÇMİŞ, status ACTIVE olsa BİLE aktif DEĞİLDİR', async () => {
    // 🔴 Bu satır prod'da GERÇEKTEN var (ölçüm 2026-08-17): ACTIVE → EXPIRED
    // geçişini yalnız Apple webhook'u yapıyor; webhook düşerse status bayat
    // kalır. `status` tek başına okunursa hak sonsuza dek verilir.
    expect(await aktifMi(EXPIRED)).toBe(false);
  }, 30000);

  it('İPTAL EDİLMİŞ, süresi ileride olsa bile aktif DEĞİLDİR', async () => {
    expect(await aktifMi(CANCELED)).toBe(false);
  }, 30000);

  it('ZAMAN SINIRI: aynı satır, farklı `now` ile farklı cevap verir', async () => {
    // Yüklem `now`u parametre alıyor; içeride `new Date()` çağırsaydı bu
    // sınır sınanamazdı.
    const birazSonra = new Date(YEAR_AHEAD.getTime() + 1000);
    expect(await aktifMi(DATED)).toBe(true);
    expect(await aktifMi(DATED, birazSonra)).toBe(false);
  }, 30000);

  it('kullanıcı kısıtı ÇAĞIRANA aittir — çıplak yüklem kullanıcı süzmez', async () => {
    const hepsi = await prisma.userSubscription.findMany({
      where: aktifAbonelikWhere(new Date()),
      select: { userId: true },
    });
    const idler = hepsi.map(r => r.userId).sort();
    expect(idler).toEqual([DATED, LIFETIME].sort());
  }, 30000);
});

describe('B) KURALIN KENDİSİ — elle kopya yazılamaz', () => {
  it('`src/` içinde abonelik yüklemini ELLE yazan başka dosya yok', () => {
    const kok = path.join(__dirname, '../../src');
    const KANONIK = path.join(kok, 'features/subscription/subscription.predicate.ts');

    // Yalnız KOD satırları taranır: bu depo kararlarını yorumda uzun uzun
    // yazıyor ve o yorumlar yüklemi ALINTILIYOR. Yorumu ihlal saymak, doğru
    // belgelenmiş kodu cezalandırırdı.
    const kodSatirlari = (s: string) =>
      s
        .split('\n')
        .filter(l => {
          const t = l.trim();
          return t && !t.startsWith('//') && !t.startsWith('*') && !t.startsWith('/*');
        })
        .join('\n');

    const ihlaller: string[] = [];
    const gez = (dizin: string) => {
      for (const ad of fs.readdirSync(dizin)) {
        const tam = path.join(dizin, ad);
        const st = fs.statSync(tam);
        if (st.isDirectory()) {
          gez(tam);
        } else if (ad.endsWith('.ts') && tam !== KANONIK) {
          const kod = kodSatirlari(fs.readFileSync(tam, 'utf8'));
          // İmza: AYNI where içinde hem userSubscription bağlamı hem de
          // `expiresAt: null` + `expiresAt: { gt` ikilisi.
          const abonelikBaglami = /userSubscription/.test(kod);
          const ikili = /expiresAt:\s*null\s*\}\s*,\s*\{\s*expiresAt:\s*\{\s*gt/.test(kod);
          if (abonelikBaglami && ikili) ihlaller.push(path.relative(kok, tam));
        }
      }
    };
    gez(kok);

    expect(ihlaller).toEqual([]);
  });
});
