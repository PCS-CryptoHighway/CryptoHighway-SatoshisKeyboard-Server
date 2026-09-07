import { metaTemizle } from '../../src/features/ui-log/ui-log.service';

/**
 * 🔴 20.14 (2026-09-07) — `/logs` SINIRINDA REDAKSİYON.
 *
 * ═══ ÖLÇÜLEN KUSUR ═══════════════════════════════════════════════════════
 * `UiErrorLog.meta` DB'ye HAM yazılıyordu; şemanın kendi yorumu da bunu
 * söylüyordu (*"anahtar deseni yok, değer denetimi yok"*). Winston'ın
 * `redactSensitive`i yalnız LOG SATIRINA uygulanıyor — DB satırı ondan
 * geçmiyordu. İstemci ne gönderirse kalıcı olarak saklanıyordu.
 *
 * PROD ÖLÇÜMÜ (salt-okur, yalnız ANAHTAR ADLARI): son 6.000 satırda 73 ayrı
 * anahtar yolu, **PII YOK**; loglanan URL'lerin **0'ında** sorgu dizesi var.
 * ⇒ Bugün sızıntı OLMAMIŞ. Kapatılan bir kaza değil, KANALIN KENDİSİ.
 *
 * ⚠ Bu dosya ÜÇÜNCÜ bir redaksiyon kuralı yazmaz: anahtar kümesi kanonik
 * `logger.redactSensitive`ten gelir. Burada çivilenen, o kuralın SINIRDA
 * uygulanması ve URL sorgu dizesinin düşmesidir.
 */
describe('20.14 — /logs sınırında meta temizliği', () => {
  it('🔴 VAKUM: masum alanlar AYNEN durur (temizlik teşhisi körleştirmez)', () => {
    const meta = { event: 'app_launch', build: '306', install_id: 'ab12cd34', mem_free: 3200 };
    expect(metaTemizle(meta)).toEqual(meta);
  });

  it('🔴 HASSAS ANAHTAR redaklanır (kanonik kümeden)', () => {
    const out = metaTemizle({ event: 'x', token: 'gizli-deger' }) as Record<string, unknown>;
    expect(out.event).toBe('x');
    expect(out.token).toBe('[REDACTED]');
    expect(JSON.stringify(out)).not.toContain('gizli-deger');
  });

  it('🔴 İÇ İÇE gövdede de redaklanır (gerçek çağrı şekli)', () => {
    const out = metaTemizle({
      args: ['[ApiClient] failed', { url: 'https://api.x/y', headers: { authorization: 'Bearer AAA' } }],
    });
    expect(JSON.stringify(out)).not.toContain('AAA');
  });

  it('🔴 URL SORGU DİZESİ düşer — YOL ve durum KALIR', () => {
    const out = metaTemizle({
      args: ['[ApiClient] Request failed', { url: 'https://api.cryptohighway.app/x?token=SIR&a=1', status: 400 }],
    }) as { args: [string, { url: string; status: number }] };
    // Sır gitti…
    expect(out.args[1].url).not.toContain('SIR');
    // …ama teşhis DURUYOR: yol ve durum kodu okunabilir.
    expect(out.args[1].url).toContain('/x');
    expect(out.args[1].status).toBe(400);
  });

  it('sorgusuz URL DEĞİŞMEZ (gereksiz gürültü üretilmez)', () => {
    const url = 'https://api.cryptohighway.app/users';
    const out = metaTemizle({ u: url }) as { u: string };
    expect(out.u).toBe(url);
  });

  it('🔴 GİRDİ MUTASYONA UĞRAMAZ — çağıranın nesnesi bozulmaz', () => {
    const meta = { token: 'x', args: [{ url: 'https://a/b?c=1' }] };
    const kopya = JSON.parse(JSON.stringify(meta));
    metaTemizle(meta);
    expect(meta).toEqual(kopya);
  });

  it('🔴 SIRA ÇİVİLİ: ÖNCE redaksiyon (kopya), SONRA URL — koruma KONUMSALDIR', () => {
    // ⚠ Bu çivi bir MUTASYONUN ÖĞRETTİĞİ ŞEYDİR. "Girdi mutasyona uğramaz"
    // iddiasını kıran bir mutasyon yazdım (URL temizleyici yerinde yazsın) ve
    // YEŞİL kaldı: çünkü o aşamaya gelen nesne ZATEN `redactSensitive`in
    // ürettiği TAZE kopyadır. Yani mutasyonsuzluk, URL katmanının kendi
    // erdemi değil, SIRANIN sonucu. Sıra bir gün ters çevrilirse iddia
    // sessizce yalan olur — o yüzden sıranın kendisi çivilenir.
    const kaynak = require('fs')
      .readFileSync(
        require('path').resolve(__dirname, '../../src/features/ui-log/ui-log.service.ts'),
        'utf8',
      )
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .filter((l: string) => !l.trim().startsWith('//'))
      .join('\n');
    expect(kaynak).toContain('sorguyuAt(redactSensitive(meta))');
    // Ters sıra (`redactSensitive(sorguyuAt(...))`) kopyayı GEÇ üretir.
    expect(kaynak).not.toContain('redactSensitive(sorguyuAt(');
  });

  it('🔴 YAZMA YOLU temizlikten GEÇER (yapısal — kural atlanamaz)', () => {
    const kaynak = require('fs')
      .readFileSync(require('path').resolve(__dirname, '../../src/features/ui-log/ui-log.service.ts'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .filter((l: string) => !l.trim().startsWith('//'))
      .join('\n');
    expect(kaynak).toContain('kaynakEtiketle(metaTemizle(meta), ip)');
    // Ham `meta` doğrudan yazılamaz.
    expect(kaynak).not.toContain('meta: kaynakEtiketle(meta, ip)');
  });
});
