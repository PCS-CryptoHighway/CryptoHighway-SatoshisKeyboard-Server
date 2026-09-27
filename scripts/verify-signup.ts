/**
 * KAYIT KANITI — uçtan uca, gerçek üretim zinciri.
 *
 * NEDEN VAR (2026-08-05): "Arkadaşlarım üye olamıyor" bildirimi geldiğinde
 * kaydın çalışıp çalışmadığını söyleyebilecek TEK yol elle sondaj yapmaktı.
 * Profesyonel standart bu değil: kayıt bozulduğunda kullanıcıdan duymayı
 * beklemezsin, kendin ölçersin. Bu script gerçek zinciri baştan sona koşar,
 * gerçek bir hesap açar, sonra izini tamamen siler.
 *
 * ZİNCİR (istemcinin yaptığının BİREBİR aynısı):
 *   1. POST /auth/check-email
 *   2. POST /auth/verifications          (SMTP burada senkron çalışır)
 *   3. Redis'ten doğrulama kodunu oku
 *   4. POST /auth/verifications/confirm  type='pre-verify'  ← iOS bunu gönderir
 *   5. POST /auth/check-username
 *   6. Firebase REST accounts:signUp     ← istemci burada hesabı açar
 *   7. POST /users  (Bearer token)       ← hesabın gerçekten doğduğu an
 *
 * TEMİZLİK: her koşuda DB satırı + Firebase hesabı + Redis anahtarları silinir.
 * Adım 7'den sonra patlasa bile `finally` temizler — çöp hesap bırakmaz.
 *
 * ÇIKIŞ KODU: 0 = kayıt çalışıyor. 1 = KAYIT BOZUK (hangi adımda, neden).
 * Her adımın SÜRESİ basılır: istemci timeout'u 15 sn olduğu için buradaki
 * yavaşlama, kullanıcıya timeout olarak dönmeden önce burada görünür.
 *
 * KULLANIM (sunucuda çalışmalı — Redis ve Firebase admin erişimi gerekir):
 *   npx tsx scripts/verify-signup.ts --execute
 *   npx tsx scripts/verify-signup.ts --base https://api.cryptohighway.app --execute
 *   npm run verify:signup -- --execute
 *
 * ⚠ `--execute` ZORUNLUDUR (2026-08-22) — gerekçesi aşağıda SONDA KAPISI'nda.
 */

import '../src/core/config/env'; // ORTAM İLK — redis.ts REDIS_URL'i .env'den görsün (2026-09-27)
import admin from '../src/core/config/firebase';
import prisma from '../src/core/config/db';
import redisClient from '../src/core/config/redis';

/**
 * Anahtar biçimi BİLEREK burada yeniden yazılır, `src/utils/redisKey.ts`'ten
 * import EDİLMEZ.
 *
 * Sebep: doğrulayıcı, doğruladığı kodu kullanırsa tautoloji olur. Anahtar
 * üreticisinde bir hata olsaydı (ki 2026-08-05'te tam olarak bu oldu —
 * normalleştirme yoktu ve kayıt kilitleniyordu) script aynı hatalı anahtarı
 * üretir ve "kayıt çalışıyor" derdi. Burada yazan şey ÜRÜNÜN DAVRANIŞI değil,
 * SÖZLEŞMENİN kendisi: "kod, e-postanın normalleştirilmiş hâli altında durur."
 * Ürün bundan saparsa 3. adım kırmızıya döner — istenen budur.
 */
const expectedVerificationKey = (email: string) =>
  `verification:${email.trim().toLowerCase()}`;
const expectedPreVerifiedKey = (email: string) =>
  `pre-verified:${email.trim().toLowerCase()}`;

const BASE_URL = argValue('--base') ?? process.env.PROBE_BASE_URL ?? 'http://127.0.0.1:3000';
/**
 * Firebase Identity Toolkit web anahtarı — istemcinin kullandığının aynısı
 * (GoogleService-Info.plist içinde ve her istemcide açıkta durur; gizli değil,
 * tanımlayıcıdır). Depoda zaten `FIREBASE_API_KEY` konvansiyonu var.
 */
const FIREBASE_WEB_API_KEY =
  process.env.FIREBASE_API_KEY ?? process.env.FIREBASE_WEB_API_KEY ?? '';

/** İstemcinin timeout'u (APIClient.swift). Bunu aşan adım kullanıcıyı düşürür. */
const CLIENT_TIMEOUT_MS = 15_000;
/** Uyarı eşiği: bu sürenin üstü "henüz kırılmadı ama kırılmak üzere" demektir. */
const SLOW_STEP_MS = 8_000;

type StepResult = { name: string; ms: number; ok: boolean; detail?: string };
const steps: StepResult[] = [];

function argValue(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

/* ─── SONDA KAPISI (2026-08-22) ──────────────────────────────────────────────
 *
 * KUSUR NEYDİ: bu script adında "verify" taşır ama gerçek bir hesap YARATIR
 * (Firebase kaydı + `POST /users` ile DB satırı) ve sonunda `prisma.user
 * .deleteMany` ile siler. Dosyada `process.argv` GEÇİYORDU ama sembolü
 * `argValue(flag)` — yalnız bayrağın DEĞERİNİ okuyan bir yardımcı; korkuluk
 * DEĞİL. Yani `npx tsx scripts/verify-signup.ts` yazan biri, ne yazdığını
 * bilmeden canlı Firebase projesinde hesap açıp siliyordu.
 *
 * NASIL GÖRÜNÜRDÜ: çoğu zaman hiç görünmezdi — script kendi izini temizler.
 * Görünür hâli ancak 7. adımdan SONRA bir kesinti olduğunda ortaya çıkar:
 * `finally` bloğu bir "leftovers" uyarısı basar ve canlıda sonda hesabı kalır.
 *
 * NEDEN BU ÇÖZÜM — ve neden verify-rewards.ts'ten FARKLI:
 *   • Kapı bayraktır, DATABASE_URL host kontrolü DEĞİLDİR. Bu script tasarımı
 *     gereği ÜRETİME karşı koşar (bkz. başlıktaki `--base https://api…` ve
 *     temizlikteki SCAN gerekçesi: "bu script üretimde de koşar"). Host'a
 *     "yerel olmalı" demek aleti tamamen öldürürdü — kusuru değil, ölçümü
 *     kaldırmak olurdu. Burada korunması gereken şey HEDEF değil NİYETTİR.
 *   • Kapı main()'in TAMAMINI kapsar. YARATMA ile TEMİZLİK aynı kapının
 *     ardındadır; ayırmak yasaktır — yalnız silmeyi kapatan bir "salt-okur"
 *     mod, açtığı hesabı silemeden çıkar ve prod'da çöp hesap bırakırdı.
 *     Düzeltme yeni sızıntı doğuramaz.
 *   • KURU ÇALIŞTIRMA MODU YOK, bilerek: 1-5. adımlar tek başlarına "kayıt
 *     çalışıyor" diyemez; hesabın gerçekten doğduğu an 7. adımdır. Yarım
 *     koşup yeşil basan bir sonda vakum başarıdır — kapı olmamaktan kötüdür.
 *
 * DESEN EMSALİ: scripts/audit-storefront-integrity.ts → `const APPLY`.
 * NÖBET: tests/scripts/dogrulama-scriptleri-salt-okunur.test.ts
 * ────────────────────────────────────────────────────────────────────────── */
const EXECUTE = process.argv.includes('--execute');

if (!EXECUTE) {
  console.error('\nSALT-OKUR MOD — sonda KOŞMADI, hiçbir hesap açılmadı.');
  console.error(
    'Bu script salt-okur değildir: GERÇEK bir Firebase hesabı ve DB satırı yaratır,\n' +
      'sonra siler. Yaratma ile temizlik aynı kapının ardındadır — yarım koşu\n' +
      'üretimde çöp hesap bırakır. Bu yüzden niyet açıkça yazılmalıdır:\n',
  );
  console.error('  npx tsx scripts/verify-signup.ts --execute');
  console.error(
    '  npx tsx scripts/verify-signup.ts --base https://api.cryptohighway.app --execute',
  );
  console.error('  npm run verify:signup -- --execute\n');
  process.exit(1);
}

async function step<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const started = Date.now();
  try {
    const out = await fn();
    steps.push({ name, ms: Date.now() - started, ok: true });
    return out;
  } catch (error) {
    steps.push({
      name,
      ms: Date.now() - started,
      ok: false,
      detail: (error as Error).message,
    });
    throw error;
  }
}

async function post(path: string, body: unknown, bearer?: string) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`${path} → HTTP ${res.status} · ${text.slice(0, 300)}`);
  }
  return text ? JSON.parse(text) : null;
}

async function main() {
  // Benzersiz kimlik: paralel koşular birbirinin kaydını ezmesin.
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const email = `signup-probe-${stamp}@cryptohighway-test.dev`;
  const username = `probe${stamp}`.slice(0, 20);
  const password = `Probe!${stamp}aA1`;
  let uid: string | null = null;

  console.log(`\nKAYIT KANITI · ${BASE_URL}`);
  console.log(`sonda kimliği: ${email}\n`);

  try {
    if (!redisClient.isOpen) await redisClient.connect();

    await step('1. e-posta müsait mi (check-email)', () =>
      post('/auth/check-email', { email }),
    );

    await step('2. doğrulama kodu gönder (SMTP senkron)', () =>
      post('/auth/verifications', { email }),
    );

    const code = await step('3. kodu Redis’ten oku', async () => {
      const raw = await redisClient.get(expectedVerificationKey(email));
      const value = raw ? String(JSON.parse(raw)) : null;
      if (!value) {
        throw new Error(
          'Kod Redis’te YOK. Anahtar yazımı ile okuma yazımı ayrıştıysa kayıt ' +
            'burada sessizce ölür (bkz. redisKey.ts normalizeEmail).',
        );
      }
      return value;
    });

    await step('4. kodu onayla (type=pre-verify)', () =>
      post('/auth/verifications/confirm', { email, code, type: 'pre-verify' }),
    );

    await step('5. kullanıcı adı müsait mi (check-username)', () =>
      post('/auth/check-username', { username }),
    );

    const idToken = await step('6. Firebase hesabı aç', async () => {
      if (!FIREBASE_WEB_API_KEY) {
        throw new Error(
          'FIREBASE_WEB_API_KEY tanımlı değil — istemcinin kullandığı web ' +
            'anahtarı olmadan Firebase adımı gerçek koşulda sınanamaz.',
        );
      }
      const res = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${FIREBASE_WEB_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, returnSecureToken: true }),
        },
      );
      const json = (await res.json()) as { idToken?: string; localId?: string; error?: unknown };
      if (!res.ok || !json.idToken || !json.localId) {
        throw new Error(`Firebase signUp başarısız: ${JSON.stringify(json.error ?? json)}`);
      }
      uid = json.localId;
      return json.idToken;
    });

    await step('7. backend kaydını oluştur (POST /users)', () =>
      post(
        '/users',
        {
          name: 'Signup Probe',
          username,
          email,
          platform: 'IOS',
          birthDate: '2000-01-01T00:00:00.000Z',
        },
        idToken,
      ),
    );

    await step('8. kayıt gerçekten DB’de mi', async () => {
      const row = await prisma.user.findUnique({ where: { id: uid! } });
      if (!row) throw new Error('POST /users 201 döndü ama DB’de satır YOK.');
      return row;
    });
  } finally {
    // TEMİZLİK — hata olsa da olmasa da. Sonda hesabı asla kalmaz.
    // Her silme AYRI korunur: biri patlarsa diğerleri yine de çalışır.
    // (İlk sürümde hepsi tek try içindeydi ve son satırdaki bir hata,
    // ondan sonraki temizlikleri atlıyordu.)
    const leftovers: string[] = [];
    const attempt = async (label: string, fn: () => Promise<unknown>) => {
      try {
        await fn();
      } catch (error) {
        const message = (error as Error).message;
        // "yok" demek zaten temiz demektir, uyarı üretme.
        if (/not-found|no user record/i.test(message)) return;
        leftovers.push(`${label}: ${message}`);
      }
    };

    if (uid) {
      await attempt('DB satırı', () => prisma.user.deleteMany({ where: { id: uid! } }));
      await attempt('Firebase hesabı', () => admin.auth().deleteUser(uid!));
    }
    await attempt('redis kod', () => redisClient.del(expectedVerificationKey(email)));
    await attempt('redis pre-verified', () => redisClient.del(expectedPreVerifiedKey(email)));
    // Deneme sayacı, kodun anahtarının ALTINDA yaşar ve isteğin geldiği kaynağa
    // göre dallanır (`…:attempts:<kaynak özeti>`) — çünkü yanlış denemenin
    // bedelini kurban değil, denemeyi yapan öder. Burada TEK bir isim varsaymak
    // temizliği sessizce boşa düşürürdü; sözleşme "kod anahtarının altındaki her
    // sayaç" olduğu için önek taranır. `KEYS` yerine `SCAN`: bu script üretimde
    // de koşar, Redis'i tek komutla bloklamak kabul edilemez.
    await attempt('redis deneme sayaçları', async () => {
      const pattern = `${expectedVerificationKey(email)}:attempts*`;
      for await (const batch of redisClient.scanIterator({ MATCH: pattern, COUNT: 100 })) {
        const keys = Array.isArray(batch) ? batch : [batch];
        if (keys.length) await redisClient.del(keys);
      }
    });

    if (leftovers.length) {
      console.error('\n[UYARI] temizlik EKSİK — elle silinmeli:');
      console.error(`  uid: ${uid ?? '(yok)'} · e-posta: ${email}`);
      for (const l of leftovers) console.error(`  · ${l}`);
    }
    await prisma.$disconnect().catch(() => {});
    await redisClient.close().catch(() => {});
  }
}

main()
  .then(() => report(true))
  .catch(error => {
    console.error(`\nHATA: ${(error as Error).message}`);
    report(false);
  });

function report(passed: boolean) {
  console.log('\nadımlar:');
  for (const s of steps) {
    const mark = s.ok ? '✓' : '✗';
    const slow = s.ok && s.ms >= SLOW_STEP_MS ? '  ← YAVAŞ' : '';
    const fatal = s.ms >= CLIENT_TIMEOUT_MS ? '  ← İSTEMCİ TIMEOUT’UNU AŞIYOR' : '';
    console.log(`  ${mark} ${s.name.padEnd(44)} ${String(s.ms).padStart(6)} ms${slow}${fatal}`);
    if (s.detail) console.log(`      ${s.detail}`);
  }

  const slowSteps = steps.filter(s => s.ok && s.ms >= SLOW_STEP_MS);
  if (passed && slowSteps.length) {
    console.log(
      `\nUYARI: ${slowSteps.length} adım ${SLOW_STEP_MS / 1000} sn’yi aştı. İstemci ` +
        `${CLIENT_TIMEOUT_MS / 1000} sn’de vazgeçiyor — bu adımlar yavaş şebekede ` +
        `kullanıcıyı huniden atar.`,
    );
  }

  console.log(passed ? '\nSONUÇ: KAYIT ÇALIŞIYOR\n' : '\nSONUÇ: KAYIT BOZUK\n');
  process.exit(passed ? 0 : 1);
}
