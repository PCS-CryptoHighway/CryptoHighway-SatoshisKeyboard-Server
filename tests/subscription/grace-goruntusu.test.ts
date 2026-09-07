/**
 * ABONELİK GÖRÜNTÜSÜ — grace ÇIKARILMAZ, KANITLANIR (PK-ekonomi-05, 2026-09-07)
 *
 * ═══ KAPATILAN KUSUR ═══════════════════════════════════════════════════════
 * Apple'ın billing-retry penceresinde webhook `status`u ACTIVE bırakır ve
 * `expiresAt`e DOKUNMAZ — yani expiresAt geçmişte kalır. `/subscriptions/active`
 * yüklemi `expiresAt > now` istediği için **NULL** dönüyordu: ödeyen oyuncu
 * uygulamada *"aboneliğin yok"* görüyordu. Aynı anda `subscription-role.guard`
 * (status ACTIVE/PAST_DUE, zaman şartı YOK) ona hakkını vermeye devam
 * ediyordu. **İki defter, iki gerçek** — ve kaybedilen şey GERİ KAZANILABİLİR
 * gelirdi: oyuncuya kartını düzeltmesi hiç söylenmiyordu.
 *
 * ═══ NİYE MOCK GERÇEKTEN SÜZÜYOR ══════════════════════════════════════════
 * `findFirst` çağrıldı mı diye bakmak bir SÜS olurdu ([[feedback_varlik_sorgusu_kordur]]):
 * yüklemden `graceStartedAt` şartını silen bir mutasyon yine "çağrıldı" derdi.
 * O yüzden buradaki sahte istemci `where`i GERÇEKTEN uygular — küçük bir
 * eşleştirici. Böylece yüklem değişince SONUÇ değişir, çağrı sayısı değil.
 *
 * ═══ EN ÖNEMLİ VAKA: DÜŞEN WEBHOOK ════════════════════════════════════════
 * `subscription.predicate.ts`in kendi başlığı prod ölçümüyle yazıyor:
 * ACTIVE → EXPIRED geçişini YALNIZ Apple webhook'u yapar; webhook düşerse satır
 * **sonsuza dek ACTIVE** kalır ve `expiresAt` geçmişte olur. Bu satır grace'teki
 * satırla BİREBİR AYNI görünür. Ona *"Apple yeniden deniyor"* demek, sessiz
 * kalmaktan KÖTÜDÜR — bir yalandır. Kanıt (`graceStartedAt`) tam olarak bu
 * ikisini ayırmak için var ve aşağıdaki üçüncü test onu çiviler.
 */
import type { Prisma } from '@prisma/client';

jest.mock('../../src/core/config/db', () => {
  const userSubscription = { findFirst: jest.fn() };
  return { __esModule: true, default: { userSubscription } };
});

import prisma from '../../src/core/config/db';
import { getSubscriptionView } from '../../src/features/subscription/subscription.service';

const db = prisma as unknown as { userSubscription: { findFirst: jest.Mock } };

interface Satir {
  id: string;
  userId: string;
  status: 'ACTIVE' | 'PAST_DUE' | 'EXPIRED' | 'CANCELED';
  expiresAt: Date | null;
  graceStartedAt: Date | null;
  subscriptionPlan: { tierLevel: number };
  createdAt: Date;
}

const GECMIS = new Date(Date.now() - 3 * 86_400_000);
const GELECEK = new Date(Date.now() + 3 * 86_400_000);

function satir(y: Partial<Satir> & { id: string }): Satir {
  return {
    userId: 'u-1',
    status: 'ACTIVE',
    expiresAt: GELECEK,
    graceStartedAt: null,
    subscriptionPlan: { tierLevel: 1 },
    createdAt: new Date(),
    ...y,
  } as Satir;
}

/**
 * `where`i GERÇEKTEN uygulayan minik eşleştirici. Yalnız bu yüklemlerin
 * kullandığı biçimleri bilir; bilmediği bir anahtar görürse **FIRLATIR** —
 * sessizce "eşleşti" demek, yüklem değiştiğinde testi kör bırakırdı.
 */
function esles(s: Satir, where: Prisma.UserSubscriptionWhereInput): boolean {
  for (const [k, v] of Object.entries(where)) {
    if (k === 'userId') {
      if (s.userId !== v) return false;
    } else if (k === 'status') {
      if (typeof v === 'string') {
        if (s.status !== v) return false;
      } else if (v && typeof v === 'object' && 'in' in v) {
        if (!(v.in as string[]).includes(s.status)) return false;
      } else {
        throw new Error(`status yüklemi tanınmadı: ${JSON.stringify(v)}`);
      }
    } else if (k === 'graceStartedAt') {
      if (v && typeof v === 'object' && 'not' in v && (v as any).not === null) {
        if (s.graceStartedAt === null) return false;
      } else {
        throw new Error(`graceStartedAt yüklemi tanınmadı: ${JSON.stringify(v)}`);
      }
    } else if (k === 'expiresAt') {
      // `expiresAt: null` = SÜRESİZ hak dalı (ömür boyu Basic). Prisma'da bu
      // bir operatör değil, doğrudan değer eşitliğidir; eşleştirici bunu
      // tanımayınca ilk koşuda dört test 500 verdi — KOD DEĞİL TESTİM eksikti.
      if (v === null) {
        if (s.expiresAt !== null) return false;
      } else if (v && typeof v === 'object' && 'lte' in v) {
        if (s.expiresAt === null || s.expiresAt > (v as any).lte) return false;
      } else if (v && typeof v === 'object' && 'gt' in v) {
        if (s.expiresAt === null || s.expiresAt <= (v as any).gt) return false;
      } else {
        throw new Error(`expiresAt yüklemi tanınmadı: ${JSON.stringify(v)}`);
      }
    } else if (k === 'OR') {
      if (!(v as any[]).some(o => esles(s, o))) return false;
    } else {
      throw new Error(`bilinmeyen yüklem anahtarı: ${k}`);
    }
  }
  return true;
}

function kur(satirlar: Satir[]) {
  db.userSubscription.findFirst.mockImplementation(async ({ where }: any) => {
    return satirlar.find(s => esles(s, where)) ?? null;
  });
}

describe('getSubscriptionView — oyuncuya gösterilecek üç hâl', () => {
  beforeEach(() => jest.clearAllMocks());

  it('süresi dolmamış ACTIVE → "active"', async () => {
    kur([satir({ id: 's1', expiresAt: GELECEK })]);
    const r = await getSubscriptionView('u-1');
    expect(r.state).toBe('active');
    expect(r.subscription?.id).toBe('s1');
  });

  it('süresiz hak (expiresAt NULL, ömür boyu Basic) → "active"', async () => {
    // Prod'da aktif aboneliklerin çoğu bu hattan (ilk-10.000 kurucu ödülü);
    // grace düzeltmesi onları DIŞLAMAMALI.
    kur([satir({ id: 's-omur', expiresAt: null })]);
    expect((await getSubscriptionView('u-1')).state).toBe('active');
  });

  it('🔴 GRACE: kanıt VAR + bitiş geçmiş → "inGrace" (oyuncu artık görülüyor)', async () => {
    kur([
      satir({
        id: 's-grace',
        status: 'ACTIVE',
        expiresAt: GECMIS,
        graceStartedAt: new Date(),
      }),
    ]);
    const r = await getSubscriptionView('u-1');
    expect(r.state).toBe('inGrace');
    expect(r.subscription?.id).toBe('s-grace');
  });

  it('🔴 DÜŞEN WEBHOOK: kanıt YOK + bitiş geçmiş + ACTIVE → "none", grace DEĞİL', async () => {
    // BU TESTİN VARLIK SEBEBİ: yüklemden `graceStartedAt` şartını silen
    // mutasyon (MG5) yalnız burada kırmızı yanar. O şart olmadan bu satır
    // "inGrace" görünür ve çoktan bitmiş oyuncuya "Apple yeniden deniyor"
    // denirdi — sessiz kalmaktan kötü bir YALAN.
    kur([
      satir({
        id: 's-oksuz',
        status: 'ACTIVE',
        expiresAt: GECMIS,
        graceStartedAt: null,
      }),
    ]);
    const r = await getSubscriptionView('u-1');
    expect(r.state).toBe('none');
    expect(r.subscription).toBeNull();
  });

  it('PAST_DUE + kanıt VAR → "inGrace" (Google/diğer hat da kapsanır)', async () => {
    kur([
      satir({
        id: 's-pd',
        status: 'PAST_DUE',
        expiresAt: GECMIS,
        graceStartedAt: new Date(),
      }),
    ]);
    expect((await getSubscriptionView('u-1')).state).toBe('inGrace');
  });

  it('EXPIRED + kanıt VAR → "none" (grace bitti, hak yok)', async () => {
    kur([
      satir({
        id: 's-exp',
        status: 'EXPIRED',
        expiresAt: GECMIS,
        graceStartedAt: new Date(),
      }),
    ]);
    expect((await getSubscriptionView('u-1')).state).toBe('none');
  });

  it('hiç abonelik yok → "none"', async () => {
    kur([]);
    const r = await getSubscriptionView('u-1');
    expect(r.state).toBe('none');
    expect(r.subscription).toBeNull();
  });

  it('AKTİF ABONELİK GRACE\'İ EZER — iki satırda karışıklık olmaz', async () => {
    kur([
      satir({ id: 's-eski', expiresAt: GECMIS, graceStartedAt: new Date() }),
      satir({ id: 's-yeni', expiresAt: GELECEK }),
    ]);
    const r = await getSubscriptionView('u-1');
    expect(r.state).toBe('active');
    expect(r.subscription?.id).toBe('s-yeni');
  });
});
