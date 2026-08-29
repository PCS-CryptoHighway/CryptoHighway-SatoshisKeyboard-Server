/**
 * LOG REDAKSİYON NÖBETİ — PK-guvenlik-08 (2026-08-22)
 *
 * İKİ AYRI SIZINTI SINIFI vardır ve TEK çözüm ikisini birden kapatmaz:
 *
 *   SINIF-1 META ANAHTARI  →  logger.info('x', { purchaseToken })
 *                             Transport'a takılan anahtar-tabanlı redaksiyon
 *                             yakalar.  (KAPI A · KAPI C)
 *
 *   SINIF-2 STRING İNTERPOLASYONU → logger.warn(`… ${delivery.token}`)
 *                             Sır MESAJIN İÇİNDEDİR; hiçbir anahtar-tabanlı
 *                             redaksiyon onu GÖREMEZ. Yalnız KAYNAK NÖBETİ
 *                             kapatabilir.  (KAPI B)
 *
 * "Redaksiyon ekledim" demek tek başına VAKUM BAŞARISIDIR — bu yüzden her kapı
 * hem POZİTİF (sır gitti) hem NEGATİF (masum alan DURUYOR) iddia taşır, ve her
 * kapı önce KENDİ ölçüm aracının çalıştığını kanıtlar.
 */

import fs from 'fs';
import path from 'path';
import TransportStream from 'winston-transport';

// refund.service.ts gerçek DB'ye bağlanmasın. logger KASITLI OLARAK GERÇEK —
// nöbetin ölçtüğü şey tam olarak logger'ın kendisidir.
jest.mock('../../src/core/config/db', () => ({
  __esModule: true,
  default: {
    purchase: { findFirst: jest.fn() },
  },
}));

import logger, { makeTransportFormat, redactSensitive, maskSecret } from '../../src/core/config/logger';
import prisma from '../../src/core/config/db';
import { processGoogleRefund } from '../../src/features/refund/refund.service';

/** Gerçek Console/File transport'larının KULLANDIĞI formatın aynısıyla besleniyor. */
class MemoryTransport extends TransportStream {
  public lines: string[] = [];
  log(info: any, next: () => void) {
    // printf çıktısı winston tarafından bu sembole yazılır.
    this.lines.push(String(info[Symbol.for('message') as any] ?? info.message));
    next();
  }
}

const memory = new MemoryTransport({ format: makeTransportFormat(false) });

beforeAll(() => {
  logger.add(memory as any);
});
afterAll(() => {
  logger.remove(memory as any);
});
beforeEach(() => {
  memory.lines = [];
});

/** VAKUM KORUMASI: boş bir dizi üzerinde `not.toContain` DAİMA yeşildir. */
const captured = (expectedCount: number): string => {
  expect(memory.lines.length).toBe(expectedCount);
  const joined = memory.lines.join('\n');
  expect(joined.length).toBeGreaterThan(0);
  return joined;
};

// ═══════════════════════════════════════════════════════════════════════════
// KAPI A — transport formatı meta anahtarlarını redakte ediyor mu?
// ═══════════════════════════════════════════════════════════════════════════
describe('KAPI A · transport redaksiyonu', () => {
  it('purchaseToken SİLİNİR (tam-ad kümesinde YOKTU, desen yakalamalı)', () => {
    logger.warn('gate-a', { purchaseToken: 'gpa.3301-SECRET-VALUE' });
    const out = captured(1);
    expect(out).not.toContain('gpa.3301-SECRET-VALUE');
    expect(out).toContain('[REDACTED]');
  });

  /**
   * 🔴 K-9 (2026-08-29) — `receipt` DESENDE YOKTU.
   *
   * `purchase.service.ts` iki yerde ham gövde logluyor:
   *   `logger.debug('purchase.start', { command })`
   *   `logger.info('processPurchase.success', { data })`
   * ve ikisinde de `receipt` alanı var. Desende `token` VARDI ama `receipt`
   * yoktu ⇒ maskelenmiyordu. Google yolunda `receipt` **`purchaseToken`un
   * kendisidir**: canlı bir yetki sırrı düz metin olarak diske yazılıyordu.
   * ⚠ `refund.service` aynı iş için ZATEN `maskSecret` kullanıyordu — doğru
   * desen depoda vardı, satın alma yolu almamıştı.
   */
  it('receipt SİLİNİR — Google yolunda bu purchaseToken\'un kendisidir', () => {
    logger.info('gate-k9', { receipt: 'MIISx-APPLE-RECEIPT-SECRET' });
    const out = captured(1);
    expect(out).not.toContain('MIISx-APPLE-RECEIPT-SECRET');
    expect(out).toContain('[REDACTED]');
  });

  it('receipt İÇ İÇE gövdede de silinir (gerçek çağrı şekli: { command })', () => {
    // Üretimdeki çağrı `{ command }` sarmalıyor; düz alan testi bu yolu ölçmez.
    // ⚠ `info` — `debug` bu ortamda YAZILMIYOR ve nöbetin kendi vakum
    // koruması bunu yakaladı ("0 satır yakalandı"). Üretimdeki çağrı `debug`
    // ama ölçülen şey REDAKSİYON, seviye değil.
    logger.info('gate-k9-nested', {
      command: { userId: 'u1', receipt: 'gpa.TOKEN-SECRET', productId: 'gold_1' },
    });
    const out = captured(1);
    expect(out).not.toContain('gpa.TOKEN-SECRET');
    expect(out).toContain('[REDACTED]');
    expect(out).toContain('gold_1'); // vakum: her şeyi silmiyor
  });

  /* Bu iddia OLMADAN, "her şeyi sil" diyen bozuk bir format da yukarıdaki
   * testte yeşil yanardı. Kapının kendi aşırı-redaksiyonuna karşı ölçüm. */
  it('masum alanlar DURUR — orderId / productId silinmez', () => {
    logger.warn('gate-a2', { orderId: 'ord_9', productId: 'gold_pack_1' });
    const out = captured(1);
    expect(out).toContain('ord_9');
    expect(out).toContain('gold_pack_1');
    expect(out).not.toContain('[REDACTED]');
  });

  it('kimlik ve hash sonekleri DURUR (tokenId · apiKeyId · tokenHash)', () => {
    logger.info('gate-a3', { tokenId: 'dt_42', apiKeyId: 'ak_7', tokenHash: 'deadbeef' });
    const out = captured(1);
    expect(out).toContain('dt_42');
    expect(out).toContain('ak_7');
    expect(out).toContain('deadbeef');
    expect(out).not.toContain('[REDACTED]');
  });

  it('idToken sonek muafiyetinden KAÇAMAZ', () => {
    logger.warn('gate-a4', { idToken: 'eyJhbGciOi-SECRET' });
    const out = captured(1);
    expect(out).not.toContain('eyJhbGciOi-SECRET');
    expect(out).toContain('[REDACTED]');
  });

  /* Muafiyetin muafiyeti: parola hash'i sırrın zararsız izi DEĞİL, çevrimdışı
   * kırılabilir kimlik malzemesidir — `hash$` muafiyetinden yararlanamaz. */
  it('passwordHash `hash$` muafiyetine RAĞMEN silinir', () => {
    logger.warn('gate-a7', { passwordHash: '$2b$10$CRACKABLE', tokenHash: 'deadbeef' });
    const out = captured(1);
    expect(out).not.toContain('$2b$10$CRACKABLE');
    expect(out).toContain('deadbeef'); // masum hash hâlâ DURUYOR
  });

  it('iç içe nesnede de siler, ham gövdeyi bozmaz', () => {
    logger.warn('gate-a5', { body: { password: 'hunter2', email: 'a@b.co' } });
    const out = captured(1);
    expect(out).not.toContain('hunter2');
    expect(out).toContain('a@b.co');
  });

  /* Naif bir derin-kopya redaktörü Error'ı `{}` yapar (message/stack
   * numaralandırılabilir DEĞİL). refund.google.error tam olarak `{ error }`
   * logluyor — sızıntıyı kaparken teşhisi kör etmek ikinci bir kusurdur. */
  it('Error nesnesi HAYATTA KALIR ama yanındaki sır silinir', () => {
    logger.error('gate-a6', { error: new Error('boom-diagnostic'), purchaseToken: 'zzzSECRET' });
    const out = captured(1);
    expect(out).toContain('boom-diagnostic');
    expect(out).not.toContain('zzzSECRET');
  });

  it('redactSensitive çağıranın nesnesini MUTASYONA UĞRATMAZ', () => {
    const original = { purchaseToken: 'keep-me', orderId: 'ord_1' };
    const result = redactSensitive(original) as Record<string, unknown>;
    expect(original.purchaseToken).toBe('keep-me'); // kaynak bozulmadı
    expect(result.purchaseToken).toBe('[REDACTED]');
    expect(result.orderId).toBe('ord_1');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// KAPI B — KAYNAK NÖBETİ: sır MESAJ STRING'İNE interpole edilmiş mi?
// Formatın ASLA göremeyeceği sınıf.
// ═══════════════════════════════════════════════════════════════════════════
const SECRET_WORD = /token|secret|password|passwd|apikey|api_key|jws|authorization|credential/i;

/**
 * Yorumları çıkar. Bu nöbeti YAZARKEN gerekli olduğu ÖLÇÜLDÜ: logger.ts'teki
 * açıklama bloğu ihlalin kendisini ÖRNEK olarak yazıyor ve nöbet ona ateşliyordu.
 * Yorum bir ihlal değildir; ama bir ihlali de saklamamalı — bu yüzden yalnız
 * `/* *​/` blokları ve SATIR BAŞINDAKİ `//` satırları düşer; satır ortasındaki
 * `//` (URL'ler) hiç ellenmez ki o satırdaki gerçek bir ihlal görünmez olmasın.
 */
const stripComments = (source: string): string =>
  source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter(l => !/^\s*(\/\/|\*)/.test(l))
    .join('\n');

/** Nöbetin KÖRLEŞMEDİĞİNİ ölçmek için: taramada görülen logger çağrı sayısı. */
let scannedCallSites = 0;

/** Bir kaynak metnindeki `logger.x(...)` çağrılarında sırlı interpolasyon bul. */
const findInterpolatedSecrets = (rawSource: string): string[] => {
  const source = stripComments(rawSource);
  const hits: string[] = [];
  const callRe = /logger\.(info|warn|error|debug|verbose|silly|log)\s*\(/g;
  let m: RegExpExecArray | null;
  while ((m = callRe.exec(source)) !== null) {
    scannedCallSites++;
    // Çağrının argüman bloğunu dengeli parantezle çıkar (çok satırlı çağrılar dahil).
    let depth = 1;
    let i = m.index + m[0].length;
    const limit = Math.min(source.length, i + 2000);
    while (i < limit && depth > 0) {
      const ch = source[i];
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      i++;
    }
    const snippet = source.slice(m.index, i);
    // Yalnız TEMPLATE LİTERAL içindeki `${...}` ifadeleri ilgilendirir.
    const templates = snippet.match(/`[^`]*`/g) ?? [];
    for (const t of templates) {
      const interps = t.match(/\$\{[^}]*\}/g) ?? [];
      for (const expr of interps) {
        if (SECRET_WORD.test(expr)) hits.push(`${snippet.split('\n')[0].trim()}  ←  ${expr}`);
      }
    }
  }
  return hits;
};

const walkTs = (dir: string): string[] => {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkTs(full));
    else if (entry.name.endsWith('.ts')) out.push(full);
  }
  return out;
};

describe('KAPI B · kaynak nöbeti (string interpolasyonu)', () => {
  /* META-VAKUM: nöbet YEŞİLSE, bunun sebebi ihlal olmaması mıdır yoksa
   * dedektörün BOZUK olması mı? Sentetik ihlal üzerinde ateşlemesi ZORUNLU —
   * aksi hâlde aşağıdaki asıl test hiçbir şey kanıtlamaz. */
  it('dedektör sentetik ihlalde ATEŞLER (kapının kendi kalibrasyonu)', () => {
    const fixture = 'logger.warn(`[PushService] Removing dead token: ${delivery.token}`);';
    expect(findInterpolatedSecrets(fixture)).toHaveLength(1);

    const multiline = 'logger.error(\n  `refund failed for ${purchaseToken}`,\n  { orderId },\n);';
    expect(findInterpolatedSecrets(multiline)).toHaveLength(1);

    // Masum interpolasyon ateşlememeli (aşırı-duyarlı dedektör de işe yaramaz).
    const innocent = 'logger.info(`[PushService] Claimed ${deliveries.length} deliveries.`);';
    expect(findInterpolatedSecrets(innocent)).toHaveLength(0);

    // Yorum içindeki ÖRNEK ihlal ateşlememeli — ama yorum stripleyici gerçek
    // kodu da yutmamalı: aynı dosyada yorum ÜSTTE, ihlal ALTTA.
    const commented = '/* örnek: logger.warn(`x ${token}`) */\nlogger.warn(`y ${secretKey}`);';
    expect(findInterpolatedSecrets(commented)).toHaveLength(1);
  });

  it('src/ altında HİÇBİR logger çağrısı sırrı mesaja interpole etmez', () => {
    const srcRoot = path.join(__dirname, '../../src');
    const files = walkTs(srcRoot);

    // VAKUM KORUMASI-1: 0 dosya tarandıysa boş bulgu listesi bir KANIT DEĞİLDİR.
    // eslint-disable-next-line no-console
    console.log(`[KAPI B] taranan src/ dosya sayısı: ${files.length}`);
    expect(files.length).toBeGreaterThan(100);

    scannedCallSites = 0;
    const violations: string[] = [];
    for (const f of files) {
      for (const hit of findInterpolatedSecrets(fs.readFileSync(f, 'utf8'))) {
        violations.push(`${path.relative(srcRoot, f)}: ${hit}`);
      }
    }

    // VAKUM KORUMASI-2: dosyalar okundu ama yorum stripleyici/regex kaynağı
    // YUTTUYSA çağrı sayısı çöker ve nöbet sessizce kör kalır. Taban ölçüldü:
    //   grep -roE "logger\.(info|warn|error|debug|verbose|silly|log)\s*\(" src → 1127
    // eslint-disable-next-line no-console
    console.log(`[KAPI B] taranan logger çağrı yeri: ${scannedCallSites}`);
    expect(scannedCallSites).toBeGreaterThan(900);

    expect(violations).toEqual([]);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// KAPI C — GERÇEK refund akışı koşulur; kaynak taraması değil, ÜRETİLEN SATIR ölçülür.
// ═══════════════════════════════════════════════════════════════════════════
describe('KAPI C · processGoogleRefund üretilen log satırları', () => {
  const RAW = 'gpa.3313-9999-LIVE-PURCHASE-TOKEN';
  const FP = maskSecret(RAW);

  /**
   * SATIR SATIR ölçmek ZORUNLU. Birleştirilmiş metinde `toContain(FP)` demek,
   * İKİ satırdan YALNIZ BİRİ maskeliyken de yeşil yanardı — ve transport
   * redaksiyonu ikinci savunma olarak ham token'ı zaten `[REDACTED]` yaptığı
   * için sızıntı da görünmezdi. Yani çağrı yeri maskelemeyi KAYBETSE bile kapı
   * fark etmezdi: katmanlı savunmanın kapıyı kör etmesi. Her olay satırı ayrı
   * ayrı hem sırsız hem PARMAK İZLİ olmalı.
   */
  const lineFor = (event: string): string => {
    const found = memory.lines.filter(l => l.includes(event));
    expect(found).toHaveLength(1); // VAKUM: satır hiç üretilmediyse iddia boşa düşer
    return found[0];
  };

  it('purchase bulunamadığında ham purchaseToken GEÇMEZ, orderId GEÇER', async () => {
    (prisma as any).purchase.findFirst.mockResolvedValue(null);

    const result = await processGoogleRefund(RAW, 'gold_pack_1', 'GPA.ORDER-123', 12);
    expect(result).toBeNull();

    captured(2); // refund.google.start + refund.google.purchase_not_found

    const start = lineFor('refund.google.start');
    expect(start).not.toContain(RAW);
    expect(start).toContain(FP); // korelasyon parmak izi DURUYOR
    expect(start).toContain('GPA.ORDER-123'); // mutabakat alanı DURUYOR
    expect(start).toContain('gold_pack_1');

    const notFound = lineFor('refund.google.purchase_not_found');
    expect(notFound).not.toContain(RAW);
    expect(notFound).toContain(FP);
    expect(notFound).toContain('GPA.ORDER-123');
  });

  it('hata yolunda da ham purchaseToken GEÇMEZ, hata mesajı DURUR', async () => {
    (prisma as any).purchase.findFirst.mockRejectedValue(new Error('db-down-diagnostic'));

    await expect(processGoogleRefund(RAW, 'gold_pack_1', 'GPA.ORDER-456', 12)).rejects.toThrow(
      'db-down-diagnostic',
    );

    captured(2); // refund.google.start + refund.google.error

    const start = lineFor('refund.google.start');
    expect(start).not.toContain(RAW);
    expect(start).toContain(FP);

    const errLine = lineFor('refund.google.error');
    expect(errLine).not.toContain(RAW);
    expect(errLine).toContain(FP);
    expect(errLine).toContain('GPA.ORDER-456');
    expect(errLine).toContain('db-down-diagnostic'); // teşhis körleşmedi
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// KAPI D — maskSecret, device.service.ts'teki mevcut mask() emsaliyle AYNI
// formülü kullanmalı; ikinci bir maskeleme lehçesi doğmamalı.
// ═══════════════════════════════════════════════════════════════════════════
describe('KAPI D · maskeleme lehçesi tekliği', () => {
  it('sha256 → hex → ilk 8 (device.service.ts mask() ile birebir)', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { createHash } = require('crypto');
    const emsal = (t: string) => createHash('sha256').update(t).digest('hex').slice(0, 8);
    expect(maskSecret('abc')).toBe(emsal('abc'));
    expect(maskSecret('abc')).toHaveLength(8);
    // Deterministik ve tek yönlü: aynı girdi aynı iz, farklı girdi farklı iz.
    expect(maskSecret('abc')).toBe(maskSecret('abc'));
    expect(maskSecret('abc')).not.toBe(maskSecret('abd'));
  });
});
