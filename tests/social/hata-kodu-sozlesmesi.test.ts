/**
 * SOSYAL HATA SÖZLEŞMESİ — her hata bir KODLA konuşur (10.7, 2026-09-10)
 *
 * ═══ KUSUR NEYDİ ═══════════════════════════════════════════════════════
 * friend · gift · barter · clash aileleri `HttpError`a HAM İNGİLİZCE DİZE
 * geçiyordu; iOS `ErrorMapper` yalnız `code` alanını eşler, mesajı değil —
 * kodsuz hata telefonda sunucunun İngilizce cümlesi olarak basılır. İndeks
 * "yüzey yok, oyuncuya ulaşmıyor" diyordu; ölçüldü: `pushFriends` rotası 5
 * yerden açılıyor, hediye/takas sheet'leri oradan — hata BUGÜN oyuncuya
 * ulaşıyordu. Ölçüm 2026-09-10: 70 HttpError, 23 kodsuz (12'si friend.service
 * — hepsi oyuncuya dönük; 11'i controller `401 Unauthorized` — durum koduyla
 * eşlenir, kod gerekmez).
 *
 * ═══ YASALAR ═══════════════════════════════════════════════════════════
 *  Y1 SERVİS katmanında (`*.service.ts`) kodsuz `new HttpError(` = 0.
 *  Y2 Controller'daki tek kodsuz biçim `HttpError(401, 'Unauthorized')`dır —
 *     başka kodsuz biçim controller'a da giremez.
 *  Y3 VAKUM: dört ailede toplam HttpError < 40 → tarama yola çıkmamış.
 *  Y4 Kod adı ailesinin önekini taşır (FRIEND_ · GIFT_ · BARTER_ · CLASH_) —
 *     iOS eşlemesi öneke göre bölünür.
 *  ⚠ Tarayıcı virgülle biten çağrıyı (`'KOD',\n)`) ilk yazımda görmüyordu —
 *     `BARTER_BAD_QUANTITY` envanterin dışında kalmıştı (2026-09-10 düzeltildi).
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../../src/features');
const AILELER = ['friend', 'gift', 'barter', 'clash'];
const CALL = /new HttpError\(\s*(\d{3})\s*,\s*(`[^`]*`|'[^']*'|"[^"]*")(?:\s*,\s*([^,)]*?))?(?:\s*,\s*'([A-Z_]{3,})')?\s*,?\s*\)/gs;

function yorumsuz(s: string): string {
  return s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
}

function tsDosyalari(dir: string): string[] {
  const out: string[] = [];
  for (const ad of fs.readdirSync(dir)) {
    const p = path.join(dir, ad);
    if (fs.statSync(p).isDirectory()) out.push(...tsDosyalari(p));
    else if (ad.endsWith('.ts') && !ad.endsWith('.test.ts')) out.push(p);
  }
  return out;
}

type Site = { aile: string; dosya: string; status: number; mesaj: string; kod?: string; controller: boolean };

function envanter(): Site[] {
  const out: Site[] = [];
  for (const aile of AILELER) {
    for (const f of tsDosyalari(path.join(KOK, aile))) {
      const govde = yorumsuz(fs.readFileSync(f, 'utf8'));
      for (const m of govde.matchAll(CALL)) {
        out.push({
          aile, dosya: path.relative(KOK, f), status: Number(m[1]), mesaj: m[2].slice(1, -1),
          kod: m[4], controller: f.endsWith('.controller.ts'),
        });
      }
    }
  }
  return out;
}

describe('SOSYAL HATA SÖZLEŞMESİ', () => {
  const env = envanter();

  test('Y3 VAKUM — dört ailede yeterli HttpError tarandı', () => {
    expect(env.length).toBeGreaterThanOrEqual(40);
  });

  test('Y1 servis katmanında kodsuz HttpError YOK', () => {
    const kodsuz = env.filter(e => !e.controller && !e.kod).map(e => `${e.dosya}: ${e.mesaj}`);
    expect(kodsuz).toEqual([]);
  });

  test('Y2 controller kodsuz biçimi yalnız 401 Unauthorized', () => {
    const disi = env.filter(e => e.controller && !e.kod && !(e.status === 401 && e.mesaj === 'Unauthorized'));
    expect(disi.map(e => `${e.dosya}: ${e.status} ${e.mesaj}`)).toEqual([]);
  });

  test('Y4 kod adı ailesinin önekini taşır', () => {
    const yanlis = env.filter(e => e.kod && !e.kod.startsWith(e.aile.toUpperCase() + '_'));
    expect(yanlis.map(e => `${e.aile}: ${e.kod}`)).toEqual([]);
  });
});
