/**
 * APPLE JWS BÜTÜNLÜĞÜ NÖBETİ — "sahte makbuzla ücretsiz grant" sınıfı
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * `anayasa.json` GEREK-1272: *"StoreKit 2 JWS imzası gerçekten doğrulanmalı;
 * base64 decode yeterli değildir."* İhlalin görünüşü: **sahte makbuzla
 * ücretsiz grant alınır.** Ve GEREK-1273: *"Apple webhook ucu origin/imza
 * doğrulaması yapmalı; koşulsuz 200 dönemez"* → *herkes abonelik durumu
 * enjekte edebilir.*
 *
 * Ölçüldü (2026-08-23): **kural KARŞILANMIŞ, ama KAPISIZ.** Kod Apple'ın
 * resmî `@apple/app-store-server-library`'sini ve root CA'larla kurulmuş
 * `SignedDataVerifier`ı kullanıyor. Buna karşılık `tests/` içinde bu
 * doğrulamayı ÇİVİLEYEN tek bir assertion yoktu: biri
 * `verifyAndDecodeTransaction(...)` çağrısını `JSON.parse(Buffer.from(x,
 * 'base64'))` ile değiştirse **hiçbir test kırılmazdı** ve süit yeşil kalırdı.
 *
 * Bu nöbet o boşluğu kapatır. Kapsamı KAYNAK KODUDUR (davranış değil):
 * imza doğrulamasını çalışma zamanında sınamak gerçek bir Apple JWS'i ve
 * özel anahtar ister — onu üretmek mümkün değil, taklidi ise kendi
 * kurulumunu ölçen bir kapı olurdu.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 Doğrulayıcı Apple'ın RESMÎ kütüphanesini kullanır (`SignedDataVerifier`).
 * 2. 🔴 Doğrulayıcı root CA'ları DİSKTEN yükler ve hiçbiri yoksa THROW eder
 *      — sessizce "doğrulamasız" moda düşmez.
 * 3. 🔴 JWS taşıyan hiçbir yol ham base64 decode ile payload OKUMAZ.
 * 4. 🔴 Webhook ve satın alma yolları `verifyAndDecode*` üzerinden geçer.
 * 5. 🔴 Root CA dosyaları (G2 + G3) gerçekten diskte durur.
 *
 * ⚠ KAPSAM NOTU: nöbet `src/features/store-provider/` ve
 * `src/features/subscription/` yollarını tarar. Başka bir yol JWS işlemeye
 * başlarsa bu nöbet onu GÖRMEZ — kapsam notu bir mazeret değil, kapatılacak
 * bir borçtur.
 */
import fs from 'fs';
import path from 'path';

import { sirYolu } from '../../src/core/config/sir-klasoru';

const KOK = path.resolve(__dirname, '..', '..');
const VERIFIER = path.join(KOK, 'src/features/store-provider/apple.jws-verifier.ts');
// Kök sertifikalar `SECRETS_DIR` altında (varsayılan `<repo>/secrets`) — sunucuyla aynı çözüm.
const ROOT_CA_DIR = sirYolu('apple-root-ca');

/** Yorumları düşür — kusuru ANLATAN yorum onu ÇÖZMÜŞ sayılmasın. */
function kodu_ayikla(src: string): string {
  const bloksuz = src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
  return bloksuz
    .split('\n')
    .map(satir => {
      const i = satir.indexOf('//');
      if (i < 0) return satir;
      const once = satir.slice(0, i);
      // Tek tırnak sayısı tekse `//` bir dizenin içindedir, yorum değil.
      return (once.match(/'/g) || []).length % 2 === 1 ? satir : once;
    })
    .join('\n');
}

function tsDosyalari(dir: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...tsDosyalari(p));
    else if (e.name.endsWith('.ts')) out.push(p);
  }
  return out;
}

describe('APPLE JWS BÜTÜNLÜĞÜ — GEREK-1272 / GEREK-1273', () => {
  // 🔴 VAKUM 1: dedektörün kendi körlüğü ÖNCE ölçülür. Ayıklayıcı gövdeyi de
  // yutuyorsa bütün nöbet sessizce yeşil yanardı.
  it('VAKUM: yorum ayıklayıcı kodu yutmuyor, yorumu yutuyor', () => {
    expect(kodu_ayikla("const a = 1; // verifyAndDecodeTransaction(x)")).toContain('const a = 1;');
    expect(kodu_ayikla("const a = 1; // verifyAndDecodeTransaction(x)")).not.toContain('verifyAndDecode');
    // Dize içindeki `//` yorum DEĞİLDİR (URL'ler bu yüzden kesilmemeli).
    expect(kodu_ayikla("const u = 'https://apple.com';")).toContain('apple.com');
  });

  // 🔴 VAKUM 2: dosya yoksa "ihlal yok" demek YALANDIR.
  it('VAKUM: doğrulayıcı dosyası diskte', () => {
    expect(fs.existsSync(VERIFIER)).toBe(true);
  });

  it('1 — Apple RESMÎ kütüphanesini kullanır (kendi imza kodu yazılmamış)', () => {
    const kod = kodu_ayikla(fs.readFileSync(VERIFIER, 'utf8'));
    expect(kod).toMatch(/from\s+['"]@apple\/app-store-server-library['"]/);
    expect(kod).toMatch(/new\s+SignedDataVerifier\s*\(/);
  });

  it('2 — root CA yoksa THROW eder; sessizce doğrulamasız moda düşmez', () => {
    const kod = kodu_ayikla(fs.readFileSync(VERIFIER, 'utf8'));
    // Sertifika listesi boşken bir `throw` bulunmalı. Aranan şey bir SEMBOL
    // (`certs.length === 0` + `throw`), satır numarası DEĞİL — satır kayar.
    expect(kod).toMatch(/certs\.length\s*===\s*0/);
    const sifirDali = kod.slice(kod.indexOf('certs.length === 0'));
    expect(sifirDali.slice(0, 400)).toMatch(/throw\s+new\s+Error/);
  });

  it('3 — JWS taşıyan hiçbir yol ham base64 decode ile payload OKUMUYOR', () => {
    const hedefler = [
      ...tsDosyalari(path.join(KOK, 'src/features/store-provider')),
      ...tsDosyalari(path.join(KOK, 'src/features/subscription')),
    ];
    // 🔴 VAKUM 3: tarama boş küme dönerse `every` KOŞULSUZ true olur
    // (`all([])` sınıfı). Küme dolu olmadan hüküm verilmez.
    expect(hedefler.length).toBeGreaterThan(3);

    const ihlaller: string[] = [];
    for (const f of hedefler) {
      const kod = kodu_ayikla(fs.readFileSync(f, 'utf8'));
      // Ham JWS payload açma deseni: base64 çözüp JSON.parse etmek.
      const desen = /JSON\.parse\s*\(\s*Buffer\.from\s*\([^)]*['"]base64/;
      if (desen.test(kod)) ihlaller.push(path.relative(KOK, f));
      // `signed*` bir değişkeni doğrudan split('.')[1] ile açmak da aynı sınıf.
      if (/\bsigned\w*\s*\.\s*split\s*\(\s*['"]\.['"]\s*\)/.test(kod)) {
        ihlaller.push(path.relative(KOK, f) + ' (split-payload)');
      }
    }
    expect(ihlaller).toEqual([]);
  });

  it('4 — satın alma ve webhook yolları verifyAndDecode* üzerinden geçer', () => {
    const adapter = kodu_ayikla(
      fs.readFileSync(path.join(KOK, 'src/features/store-provider/apple.adapter.ts'), 'utf8'),
    );
    expect(adapter).toMatch(/verifyAndDecodeTransaction\s*\(/);

    const sub = kodu_ayikla(
      fs.readFileSync(path.join(KOK, 'src/features/subscription/subscription.service.ts'), 'utf8'),
    );
    // Webhook girişi imzalı payload'u DOĞRULAYARAK açmalı.
    expect(sub).toMatch(/verifyAndDecodeNotification\s*\(/);
    expect(sub).toMatch(/verifyAndDecodeTransaction\s*\(/);
  });

  it('5 — Apple Root CA sertifikaları (G2 + G3) diskte', () => {
    expect(fs.existsSync(path.join(ROOT_CA_DIR, 'AppleRootCA-G3.cer'))).toBe(true);
    expect(fs.existsSync(path.join(ROOT_CA_DIR, 'AppleRootCA-G2.cer'))).toBe(true);
  });

  it('6 — enableOnlineChecks BİLİNÇLİ bir karardır ve gerekçesi YAZILI', () => {
    // Bu bayrak sertifika İPTAL kontrolünü (OCSP) kapatır. `false` savunulabilir
    // bir karardır (Apple webhook'u kendi ağ penceresinde yanıt bekler; online
    // kontrol her doğrulamaya bir dış çağrı ekler ve o çağrı düşerse ÖDEME
    // işlenemez). Ama savunulabilir olması YAZILI olmasını gerektirir — yoksa
    // bir sonraki denetim onu "unutulmuş" sanıp değiştirir.
    const ham = fs.readFileSync(VERIFIER, 'utf8');
    expect(ham).toMatch(/enableOnlineChecks/);
    const i = ham.indexOf('enableOnlineChecks');
    const cevre = ham.slice(Math.max(0, i - 1400), i + 200);
    expect(cevre).toMatch(/OCSP|iptal|revocation/i);
  });
});
