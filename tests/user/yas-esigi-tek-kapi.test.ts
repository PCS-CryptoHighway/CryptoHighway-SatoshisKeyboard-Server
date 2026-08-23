/**
 * YAŞ EŞİĞİ — TEK KAPI (GEREK-0075, 2026-08-24)
 *
 * ═══ KURAL ════════════════════════════════════════════════════════════════
 *   "17+ eşiği tek bir yerde tanımlı olmalı; yaş bloğu kopyala-yapıştır
 *    edilemez (paylaşılan AgeGateField / assertAdult)."
 *
 * ═══ NİYE ÖNEMLİ ══════════════════════════════════════════════════════════
 * Uygulama App Store'da 17+ derecelendirmesiyle duruyor ve iki ayrı kayıt
 * yolu var: e-postayla kayıt (`toCreateCommand`) ve misafir girişi
 * (`createGuestUserHandler`). İkisi de `assertAdult`ten geçiyor — ama bu
 * BUGÜN doğru; hiçbir şey yarın birinin kendi yaş bloğunu yazmasını
 * engellemiyordu. İki ayrı eşik sessiz bir uyum hatasıdır: kimse hata
 * görmez, yalnız bir yol küçük yaştaki kullanıcıyı içeri alır.
 *
 * ⚠ ÖLÇÜLDÜ (2026-08-24): kod tarafı KAPALIYDI (her iki handler da çağırıyor)
 * ama `MIN_SIGNUP_AGE` ve `assertAdult` `tests/` altında HİÇ geçmiyordu.
 * Kural yazılıydı, bekçisi yoktu.
 *
 * ═══ TAKVİM YAŞI — en ince yer ════════════════════════════════════════════
 * "17 yıl önce doğdu" ile "17 yaşını doldurdu" AYNI ŞEY DEĞİL: doğum günü
 * bu yıl henüz gelmemişse takvim yaşı 16'dır. Basit `yıl farkı` hesabı bu
 * kullanıcıyı içeri alır. Aşağıdaki testler tam o sınırı çiviler.
 */

import { HttpError } from '../../src/core/types/error';
import { assertAdult, MIN_SIGNUP_AGE } from '../../src/features/user/user.mapper';

/** `ref` tarihinden `yil` yıl (ve `gunKaydir` gün) önceki tarih. */
const dogum = (ref: Date, yil: number, gunKaydir = 0): string => {
  const d = new Date(ref);
  d.setUTCFullYear(d.getUTCFullYear() - yil);
  d.setUTCDate(d.getUTCDate() + gunKaydir);
  return d.toISOString().slice(0, 10);
};

const SIMDI = new Date('2026-08-24T12:00:00.000Z');

const kod = (fn: () => unknown): { status: number; code?: string } => {
  try {
    fn();
    return { status: 0 };
  } catch (e) {
    const h = e as HttpError;
    return { status: h.statusCode ?? -1, code: (h as unknown as { code?: string }).code };
  }
};

describe('YAŞ EŞİĞİ — tek kapı (GEREK-0075)', () => {
  it('eşik sabiti 17 — değişirse bu test kırılır (sözleşme App Store 17+ ile)', () => {
    expect(MIN_SIGNUP_AGE).toBe(17);
  });

  it('tam 17 yaşını DOLDURMUŞ kullanıcı GEÇER', () => {
    const r = kod(() => assertAdult(dogum(SIMDI, 17), SIMDI));
    expect(r.status).toBe(0);
  });

  it('🔴 17 yıl önce doğdu AMA doğum günü HENÜZ GELMEDİ → takvim yaşı 16 → REDDEDİLİR', () => {
    // Bu, "yıl farkı" hesabının sessizce içeri aldığı kullanıcıdır.
    const r = kod(() => assertAdult(dogum(SIMDI, 17, 1), SIMDI));
    expect(r.status).toBe(403);
    expect(r.code).toBe('AGE_REQUIREMENT_NOT_MET');
  });

  it('16 yaşındaki kullanıcı 403 + AYIRT EDİCİ kod alır (401/"yetkiniz yok" DEĞİL)', () => {
    const r = kod(() => assertAdult(dogum(SIMDI, 16), SIMDI));
    expect(r.status).toBe(403);
    // Kodun kendi notu: 403'ün varsayılan kodu INVALID_CREDENTIAL idi ve
    // yaşı sebebiyle geri çevrilen kullanıcıya "yetkiniz yok" diyordu.
    expect(r.code).toBe('AGE_REQUIREMENT_NOT_MET');
  });

  it('geçersiz/eksik doğum tarihi 400 döner — yaş kapısı SESSİZCE ATLANMAZ', () => {
    for (const ham of [undefined, null, '', 'yarın', '2026-13-45']) {
      const r = kod(() => assertAdult(ham, SIMDI));
      expect(r.status).toBe(400);
    }
  });

  it('🔴 TEK KAPI: kayıt hunisi ve misafir ucu AYNI fonksiyonu çağırır', () => {
    // Bu, kuralın kendisi: iki yolun da kendi yaş bloğunu yazması YASAK.
    // Kaynağı okuruz — çağrı sayısı değil, ÇAĞIRAN YOLLARIN KİMLİĞİ önemli.
    const fs = require('fs') as typeof import('fs');
    const controller = fs.readFileSync(
      require.resolve('../../src/features/user/user.controller.ts'),
      'utf8',
    );
    // Yorumların bir çağrıyı taklit etmesini engelle.
    const govde = controller
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .replace(/\/\/[^\n]*/g, ' ');

    const handlerGovdesi = (ad: string): string => {
      const i = govde.indexOf(`export async function ${ad}`);
      expect(i).toBeGreaterThanOrEqual(0);
      return govde.slice(i, i + 900);
    };

    // Misafir ucu doğrudan çağırır.
    expect(handlerGovdesi('createGuestUserHandler')).toContain('assertAdult(');

    // Kayıt hunisi `toCreateCommand` üzerinden çağırır — dolaylı ama AYNI kapı.
    const mapper = fs.readFileSync(
      require.resolve('../../src/features/user/user.mapper.ts'),
      'utf8',
    );
    const mapperGovde = mapper.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
    const i = mapperGovde.indexOf('export function toCreateCommand');
    expect(i).toBeGreaterThanOrEqual(0);
    expect(mapperGovde.slice(i, i + 900)).toContain('assertAdult(');
  });

  it('🔴 İKİNCİ EŞİK DOĞMASIN: 17 sabiti kod MANTIĞINDA yeniden yazılmamış', () => {
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const kok = path.resolve(__dirname, '../../src');

    const dosyalar: string[] = [];
    const gez = (d: string) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) gez(p);
        else if (e.name.endsWith('.ts')) dosyalar.push(p);
      }
    };
    gez(kok);
    // VAKUM: tarama boşluğa bakıyorsa iddia da boştur.
    expect(dosyalar.length).toBeGreaterThan(100);

    const kacaklar: string[] = [];
    for (const p of dosyalar) {
      if (p.endsWith('user.mapper.ts')) continue; // eşiğin MEŞRU evi
      if (p.endsWith('legal.route.ts')) continue; // hukuki METİN — aşağıdaki test çiviliyor
      const govde = fs
        .readFileSync(p, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, ' ')
        .replace(/\/\/[^\n]*/g, ' ');
      for (const satir of govde.split('\n')) {
        if (/\b17\b/.test(satir) && /\b(age|Age|birth|Birth|yas|yaş)\w*/.test(satir)) {
          kacaklar.push(`${path.relative(kok, p)} :: ${satir.trim().slice(0, 80)}`);
        }
      }
    }
    expect(kacaklar).toEqual([]);
  });

  it('🔴 HUKUKİ METİN EŞİKLE AYNI SAYIYI SÖYLER — ikiz yalan söyleyemez', () => {
    // Ölçüldü (2026-08-24): `legal.route.ts` Terms/Privacy gövdelerinde
    // "17+" ifadesi EN ve TR olarak yazılı. Bu bir kaçak eşik DEĞİL — ama
    // eşiğin İKİZİ: `MIN_SIGNUP_AGE` 18'e çekilseydi kod 18 uygular,
    // yayımlanmış hukuki metin 17 demeye DEVAM EDERDİ. Kimse hata görmez;
    // yalnız App Store'a sunulan belge kodla çelişir.
    const fs = require('fs') as typeof import('fs');
    const metin = fs.readFileSync(
      require.resolve('../../src/features/app/legal.route.ts'),
      'utf8',
    );

    const yasIfadeleri = metin.match(/\b(\d{1,2})\+/g) ?? [];
    // VAKUM: hiç "N+" bulunmadıysa desen değişmiştir; "tutarlı" DENMEZ.
    expect(yasIfadeleri.length).toBeGreaterThan(0);

    const sayilar = Array.from(new Set(yasIfadeleri.map((x) => Number(x.replace('+', '')))));
    expect(sayilar).toEqual([MIN_SIGNUP_AGE]);
  });
});
