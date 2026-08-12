/**
 * APP REVIEW DEMO HESABI — UÇTAN UCA PROVİZYON (2026-08-13).
 *
 * NEDEN VAR: `review-notes.md` bu hesabı ZORUNLU kılıyor ve alanları boştu
 * (`[DEMO_EMAIL]` / `[DEMO_PASSWORD]`). Boş kalırsa reviewer giriş yapamaz →
 * **Guideline 2.1 otomatik ret.** Belgedeki eski reçete üç elle adım
 * istiyordu (uygulamadan signup → Firebase UID'yi bul → reviewer:setup).
 * Bu script üçünü tek komuta indirir ve her adımı idempotent yapar.
 *
 * NE YAPAR
 *   1. Firebase Auth kullanıcısını yaratır (varsa yeniden kullanır),
 *      e-posta DOĞRULANMIŞ işaretlenir (reviewer kod bekleyemez).
 *   2. Backend `User` kaydını yaratır (varsa dokunmaz) — 17+ yaş kapısını
 *      geçen sabit bir doğum tarihiyle, `isVerified: true`.
 *   3. Demo envanterini `reviewer:setup` ile yükler (ayrı komut; bu script
 *      onu ÇAĞIRMAZ, çıktının sonunda tam komutu basar).
 *
 * PAROLA: script üretir (32 hex karakter, `crypto.randomBytes`). Kullanıcının
 * hiçbir parolası okunmaz, sorulmaz, saklanmaz. Üretilen parola YALNIZ
 * çıktıya basılır — App Review'a verilecek olan odur.
 *
 * GÜVENLİK: `ALLOW_WRITE=1` olmadan hiçbir şey yazmaz (DRY RUN varsayılan).
 * Var olan bir hesabı ASLA değiştirmez; parolayı yalnız hesap YENİ ise üretir
 * (mevcut hesabın parolası bilinmiyorsa `--reset-password` gerekir).
 *
 * KULLANIM:
 *   npx tsx scripts/provision-reviewer-account.ts                    # DRY RUN
 *   ALLOW_WRITE=1 npx tsx scripts/provision-reviewer-account.ts
 *   ALLOW_WRITE=1 npx tsx scripts/provision-reviewer-account.ts --reset-password
 */

import './../src/scripts/_bootstrap';

import crypto from 'crypto';
import admin from 'firebase-admin';
import path from 'path';
import prisma from '../src/core/config/db';

const EMAIL = process.env.REVIEWER_EMAIL ?? 'appreview@cryptohighway.app';
const USERNAME = 'AppReview';
const DISPLAY_NAME = 'App Review';
// 17+ kapısını rahatça geçen sabit tarih — reviewer yaş kapısına takılmaz.
const BIRTH_DATE = new Date('1990-01-01T00:00:00.000Z');

function newPassword(): string {
  // 32 hex + sabit bir simge/büyük harf: her parola politikasını geçer.
  return 'Rv' + crypto.randomBytes(16).toString('hex') + '!9';
}

async function main() {
  const write = process.env.ALLOW_WRITE === '1';
  const resetPassword = process.argv.includes('--reset-password');

  if (!admin.apps.length) {
    // Yol ÇALIŞMA DİZİNİNDEN çözülür, `__dirname`den değil: script prod'a
    // tek dosya olarak bundle edilip repo kökünden koşuluyor ve orada
    // `__dirname` bundle'ın yerini gösteriyor (ilk denemede tam bu yüzden
    // `/home/ubuntu/secrets/...` aradı ve patladı).
    const sa = require(path.resolve(process.cwd(), 'secrets/firebase-admin-key.json'));
    admin.initializeApp({ credential: admin.credential.cert(sa) });
  }

  console.log(`E-POSTA : ${EMAIL}`);
  console.log(`MOD     : ${write ? 'YAZMA' : 'DRY RUN'}${resetPassword ? ' + parola sıfırlama' : ''}`);

  // ── 1. Firebase Auth ──────────────────────────────────────────────────
  let fbUser: admin.auth.UserRecord | null = null;
  try {
    fbUser = await admin.auth().getUserByEmail(EMAIL);
    console.log(`\n[1] Firebase: MEVCUT (uid ${fbUser.uid}, verified=${fbUser.emailVerified})`);
  } catch {
    console.log('\n[1] Firebase: YOK — yaratılacak');
  }

  let password: string | null = null;

  if (!fbUser) {
    password = newPassword();
    if (!write) {
      console.log('    DRY RUN → yaratılmadı.');
    } else {
      fbUser = await admin.auth().createUser({
        email: EMAIL,
        password,
        emailVerified: true, // reviewer doğrulama kodu bekleyemez
        displayName: DISPLAY_NAME,
      });
      console.log(`    YARATILDI: uid ${fbUser.uid}`);
    }
  } else if (resetPassword) {
    password = newPassword();
    if (!write) {
      console.log('    DRY RUN → parola sıfırlanmadı.');
    } else {
      await admin.auth().updateUser(fbUser.uid, { password, emailVerified: true });
      console.log('    PAROLA SIFIRLANDI.');
    }
  } else {
    console.log('    Parola DEĞİŞTİRİLMEDİ (bilinmiyorsa --reset-password kullan).');
  }

  if (!fbUser) {
    console.log('\nDRY RUN bitti. Yazmak için: ALLOW_WRITE=1 npx tsx scripts/provision-reviewer-account.ts');
    return;
  }

  // ── 2. Backend User ───────────────────────────────────────────────────
  const existing = await prisma.user.findUnique({ where: { id: fbUser.uid } });
  if (existing) {
    console.log(`\n[2] Backend User: MEVCUT (username ${existing.username})`);
  } else if (!write) {
    console.log('\n[2] Backend User: YOK — DRY RUN, yaratılmadı');
  } else {
    // Kullanıcı adı çakışırsa sonuna sayı eklenir (idempotent-güvenli).
    let username = USERNAME;
    for (let i = 2; await prisma.user.findFirst({ where: { username } }); i++) {
      username = `${USERNAME}${i}`;
    }
    const { createUser } = await import('../src/features/user/user.service');
    await createUser({
      id: fbUser.uid,
      email: EMAIL,
      provider: 'password',
      identities: { email: [EMAIL] },
      platform: 'IOS',
      username,
      status: 'ACTIVE',
      isVerified: true,
      name: DISPLAY_NAME,
      birthDate: BIRTH_DATE,
    } as Parameters<typeof createUser>[0]);
    console.log(`\n[2] Backend User: YARATILDI (username ${username})`);
  }

  // ── 3. Sonraki adım ───────────────────────────────────────────────────
  console.log('\n──────────────────────────────────────────────────────────');
  console.log('SONRAKİ ADIM — demo envanteri (ayrı komut, idempotent):');
  console.log(`  npm run reviewer:setup -- ${fbUser.uid}`);
  console.log('──────────────────────────────────────────────────────────');
  console.log('APP STORE CONNECT → App Review Information → Sign-In Information:');
  console.log(`  Username (email): ${EMAIL}`);
  console.log(`  Password:         ${password ?? '(değişmedi — bilinmiyorsa --reset-password ile yeniden üret)'}`);
  console.log('──────────────────────────────────────────────────────────');
  if (password) {
    console.log('⚠ Bu parola BİR KEZ basılır ve hiçbir yere kaydedilmez.');
    console.log('  review-notes.md içine ELLE yazılır (repo public değilse) ya da');
    console.log('  doğrudan ASC alanına girilir.');
  }
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
