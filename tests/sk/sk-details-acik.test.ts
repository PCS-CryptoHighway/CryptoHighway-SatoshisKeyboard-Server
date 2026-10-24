/**
 * Blok 125 — hata gövdesi `details` "istemciye açık" sözleşmesi (DERSLER KARAR 85, 2026-10-09)
 * ══════════════════════════════════════════════════════════════════════════════════════════
 *
 * Ölçülen (Server-tr-tek-cumle/DURUM.md Blok 118 (3)):
 *  - Merkez `core/middlewares/error.ts` gövdesi `{status, message, code}`; `details` yalnız log.
 *  - Arena (11 kod) · LFK (10) · Terminal (6) kendi `sar`ında `ACIK_AYRINTILI` izin listesiyle,
 *    Train `TrainHatasi` ile `tur.controller`da `details`ı gövdeye yazıyor: aynı iş dört kopya.
 *  - Oyuncu cümlesi (EN+TR) taşıyan üç `details` ölü: forge `engelHatasi`, paket `keysKapali`,
 *    eşya aktarımı (iç içe `text`). Efsane devir 409'a TR hiç konmadı (KARAR 84 b).
 *  - Kör açmanın riski: `permission.service` 403 `allowRolesTried`, düello `details.userId`
 *    (rakibin kimliği), kesim tohumu `cozum` (sunucu komutu).
 *
 * Sözleşme:
 *  D1 — merkez katman: işaretsiz `HttpError`in gövdesinde `details` YOK; işaretlide
 *       `{status, message, code, details}` (bu sırayla); işaretli ama ayrıntısızda `details` yok.
 *  D2 — sızıntı örnekleri gövdede 0: izin 403/401, düelloda ödeyemeyen rakibin `userId`si
 *       (işaretli girdi bile yeniden sarılınca kapanır), Error → 500.
 *  D3 — beyan: işaretli her çağrı yeri aşağıdaki envanterde (dosya → kod); dört modülün eski
 *       izin listesindeki kod, kendi dosyasında ayrıntıyla atılıyorsa işaretli; `ACIK_AYRINTILI`
 *       ve gövdeye `details` yazan ikinci bir yer yok. `TrainHatasi` = işaretli `HttpError`,
 *       gövdesi `tur.controller`ın eski gövdesiyle aynı.
 *  D4 — oyuncu cümlesi: `details` düz `{<bağlam>, en, tr}`, `message === details.en`,
 *       `tr` dolu ve EN'den farklı (forge `NO_*` + `MATERIAL_IN_USE`, paket `PACK_CURRENCY_CLOSED`,
 *       efsane devir 409 `reason`, eşya aktarımı `itemCode` — iç içe `text` yok).
 *
 * Kod adları, uçlar, HTTP durumları değişmez; göç yok. Saf test: veritabanı ve Redis yok.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import type { Request, Response } from 'express';

import logger from '../../src/core/config/logger';
import { setSecureContext } from '../../src/core/config/context';
import errorMiddleware from '../../src/core/middlewares/error';
import { ensurePermission } from '../../src/core/services/permission.service';
import { HttpError, istemciHatasi } from '../../src/core/types/error';
import { odeyemeyenHatasi } from '../../src/features/sk-arena/duel';
import { devirReddi } from '../../src/features/sk-efsane/efsane.service';
import type { ClaimBlock } from '../../src/features/sk-efsane/efsane.rules';
import type { EfsaneKaynaklari } from '../../src/features/sk-efsane/efsane.kaynaklar';
import type { Engel, EngelKodu } from '../../src/features/sk-forge/engel.rules';
import { engelHatasi } from '../../src/features/sk-forge/forge.service';
import { SK_AKTARILAMAZ_KODLAR } from '../../src/features/sk-klavye/aktarim.rules';
import { keysKapali } from '../../src/features/sk-paket/paket.service';
import { TrainHatasi } from '../../src/features/sk-train/kalip.arayuz';
import { skAktarimKapisi } from '../../src/features/user/item/user.item.service';

const KOK = join(__dirname, '../..');
const SRC = join(KOK, 'src');

type Govde = Record<string, unknown>;
function govde(err: unknown): { status: number; body: Govde } {
  let status = 0;
  let body: Govde = {};
  const res = {
    status(c: number) {
      status = c;
      return this;
    },
    json(b: Govde) {
      body = b;
      return this;
    },
  } as unknown as Response;
  const req = { method: 'POST', originalUrl: '/sk/test', ip: '127.0.0.1', body: {}, query: {}, params: {} } as unknown as Request;
  errorMiddleware(err as Error, req, res, () => undefined);
  return { status, body };
}
const yakala = (f: () => unknown): unknown => {
  try {
    f();
  } catch (e) {
    return e;
  }
  throw new Error('hata fırlatılmadı');
};

beforeAll(() => {
  jest.spyOn(logger, 'warn').mockImplementation(() => logger);
  jest.spyOn(logger, 'error').mockImplementation(() => logger);
});
afterAll(() => jest.restoreAllMocks());

// ── D1 ──────────────────────────────────────────────────────────────────────
describe('D1 — merkez katman yalnız işaretli hatada details yazar', () => {
  it('işaretsiz HttpError: gövde {status, message, code}; details yok', () => {
    const { status, body } = govde(new HttpError(409, 'iç', { gizli: 'x' }, 'SOME_CODE'));
    expect(status).toBe(409);
    expect(Object.keys(body)).toEqual(['status', 'message', 'code']);
  });

  it('işaretli: gövde {status, message, code, details} bu sırayla, details aynen', () => {
    const e = istemciHatasi(422, 'Trigger tp is not valid', { field: 'tp' }, 'TRIGGER_INVALID');
    expect(e).toBeInstanceOf(HttpError);
    expect(e.istemciyeAcik).toBe(true);
    const { status, body } = govde(e);
    expect(status).toBe(422);
    expect(Object.keys(body)).toEqual(['status', 'message', 'code', 'details']);
    expect(body).toEqual({ status: 'error', message: 'Trigger tp is not valid', code: 'TRIGGER_INVALID', details: { field: 'tp' } });
  });

  it('işaretli ama ayrıntısız: details anahtarı yok', () => {
    expect(Object.keys(govde(istemciHatasi(409, 'm', undefined, 'C')).body)).toEqual(['status', 'message', 'code']);
  });

  it('düz HttpError işaretsiz doğar', () => {
    expect(new HttpError(400, 'x', { a: 1 }).istemciyeAcik).toBe(false);
  });
});

// ── D2 ──────────────────────────────────────────────────────────────────────
describe('D2 — iç bilgi gövdede 0 (izin rolleri, rakip kimliği, 500)', () => {
  it('izin 403: allowRolesTried / roller / reason gövdede yok', async () => {
    const e = await setSecureContext({ userId: 'u-izin', roles: ['PLAYER'], permissions: [] }, async () =>
      yakala(() => ensurePermission('ADMIN_ONLY_THING', { allowRoles: ['SUPER_ADMIN', 'ADMIN'] })),
    );
    expect((e as HttpError).details?.allowRolesTried).toEqual(['SUPER_ADMIN', 'ADMIN']); // log'da var
    const { status, body } = govde(e);
    expect(status).toBe(403);
    expect(body).not.toHaveProperty('details');
    expect(JSON.stringify(body)).not.toMatch(/SUPER_ADMIN|allowRolesTried|PLAYER|u-izin/);
  });

  it('izin 401 (bağlam yok): details yok', () => {
    const { body } = govde(yakala(() => ensurePermission('X')));
    expect(body).not.toHaveProperty('details');
  });

  it('düello kuruluşu: işaretli NO_BATTERY rakibin userId’siyle yeniden sarılınca KAPANIR', () => {
    const ic = istemciHatasi(409, 'Not enough gold to load the battery (5)', { gold: 5 }, 'NO_BATTERY');
    const e = odeyemeyenHatasi(ic, 'rakip-uid-123');
    expect(e.details).toEqual({ gold: 5, userId: 'rakip-uid-123' }); // eşleştirme döngüsü bunu okur
    expect(e.istemciyeAcik).toBe(false);
    const { body } = govde(e);
    expect(body).not.toHaveProperty('details');
    expect(JSON.stringify(body)).not.toContain('rakip-uid-123');
  });

  it('Error → 500 INTERNAL_ERROR, details yok', () => {
    const { status, body } = govde(new Error('boom'));
    expect([status, body.code]).toEqual([500, 'INTERNAL_ERROR']);
    expect(body).not.toHaveProperty('details');
  });
});

// ── D3 · beyan ─────────────────────────────────────────────────────────────
/** Çağrının üst düzey argümanları (dize, şablon ve parantez farkında). */
function argumanlar(src: string, ac: number): string[] {
  const out: string[] = [];
  let derinlik = 0;
  let bas = ac + 1;
  let i = ac;
  let tirnak: string | null = null;
  const sablon: number[] = [];
  for (; i < src.length; i++) {
    const c = src[i];
    if (tirnak) {
      if (c === '\\') i++;
      else if (tirnak === '`' && c === '$' && src[i + 1] === '{') {
        sablon.push(derinlik);
        tirnak = null;
        derinlik++;
        i++;
      } else if (c === tirnak) tirnak = null;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') tirnak = c;
    else if (c === '(' || c === '{' || c === '[') derinlik++;
    else if (c === ')' || c === '}' || c === ']') {
      derinlik--;
      if (c === '}' && sablon.length && sablon[sablon.length - 1] === derinlik) {
        sablon.pop();
        tirnak = '`';
        continue;
      }
      if (derinlik === 0) {
        out.push(src.slice(bas, i).trim());
        return out;
      }
    } else if (c === ',' && derinlik === 1) {
      out.push(src.slice(bas, i).trim());
      bas = i + 1;
    }
  }
  throw new Error('kapanmayan çağrı');
}
const yorumsuz = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
const dizgeKodu = (a: string | undefined) => (a && /^'[A-Z][A-Z0-9_]*'$/.test(a) ? a.slice(1, -1) : a ?? '');

function tsDosyalari(d: string): string[] {
  return readdirSync(d).flatMap((n) => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? tsDosyalari(p) : p.endsWith('.ts') ? [p] : [];
  });
}

type Cagri = { dosya: string; tur: 'istemciHatasi' | 'oyuncuHatasi' | 'new HttpError' | 'super'; args: string[] };
function cagrilar(): Cagri[] {
  const out: Cagri[] = [];
  for (const p of tsDosyalari(SRC)) {
    const dosya = relative(SRC, p);
    if (dosya === 'core/types/error.ts') continue; // işaretin tanımı (fabrikaların kendisi)
    const src = yorumsuz(readFileSync(p, 'utf-8'));
    for (const m of src.matchAll(/\b(istemciHatasi|oyuncuHatasi|new HttpError|super)\s*\(/g)) {
      const tur = m[1] as Cagri['tur'];
      // tanım satırları (`export function istemciHatasi(`) çağrı değildir
      if (/function\s+$/.test(src.slice(Math.max(0, m.index! - 20), m.index!))) continue;
      out.push({ dosya, tur, args: argumanlar(src, m.index! + m[0].length - 1) });
    }
  }
  return out;
}

/** İşaretli çağrı yerleri (dosya → kod; dinamik kodda ifadenin kendisi). Bugünkü gövde kümesi + KARAR 85 (d). */
const ENVANTER: Record<string, string[]> = {
  // Arena — eski `arena.controller › ACIK_AYRINTILI` (11 kod)
  'features/sk-arena/duel.ts': ['DUEL_OVER'],
  'features/sk-arena/mac.service.ts': ['ARENA_BUSY', 'MARKET_OFFLINE', 'NO_BATTERY', 'NO_FUNDS'],
  'features/sk-arena/queue.ts': ['DUEL_LIVE', 'DURATION_INVALID', 'MARKET_INVALID', 'NO_BATTERY', 'NO_FUNDS'],
  'features/sk-arena/royale.ts': ['ALREADY_SEATED', 'ROYALE_FULL', 'ROYALE_STARTED', 'ROYALE_STARTED'],
  // LFK — eski `lfk.controller › ACIK_AYRINTILI` (10 kod)
  'features/sk-lfk/lfk.service.ts': [
    'ATTEMPT_ID_REUSED', 'FOCUS_OPEN', 'LASER_REPLAY_MISMATCH', 'LOADOUT_FULL', 'MARKET_OFFLINE', 'MARKET_OFFLINE',
    'MAX_PLUS', 'NO_BATTERY', 'NO_FUNDS', 'NO_GOLD', 'RUN_EXPIRED',
  ],
  // Terminal — eski `terminal.controller › ACIK_AYRINTILI` (6 kod) + Blok 136 `MATCH_MARKET {marketId}` (YENI_ACILAN)
  'features/sk-terminal/terminal.service.ts': [
    'MARGIN_TOO_SMALL', 'MATCH_MARKET', 'NO_BATTERY', 'POSITION_OPEN', 'POSITION_OPEN', 'POSITION_STATE_CHANGED', 'POSITION_STATE_CHANGED',
    'PRICE_OFFLINE', 'TRIGGER_INVALID',
  ],
  // Train — eski `tur.controller › TrainHatasi` dalı (sınıfın kendisi işaretli)
  'features/sk-train/kalip.arayuz.ts': ['kod'],
  // KARAR 85 (d) — ilk açılan oyuncu cümleleri
  'features/sk-efsane/efsane.service.ts': ['block'],
  'features/sk-forge/forge.service.ts': ['e.kod'],
  'features/sk-paket/paket.service.ts': ['PACK_CURRENCY_CLOSED'],
  'features/user/item/user.item.service.ts': ['SK_AKTARIM_HATA_KODU'],
  // KARAR 130 (a) · Blok 425a — pazar yalnız +0: açılan yalnız seçilen satırın seviyesi (iç bilgi değil)
  'features/store/item/store.item.service.ts': ['SEVIYELI_ILAN_KODU'],
  // KARAR 130 (a) · onay 101 D-1 — aynı söz doğrudan ilan yolunda (deployments · market/sell); açılan yine yalnız seviye
  'features/marketplace/deployment/market.deployment.service.ts': ['SEVIYELI_ILAN_KODU'],
  // KARAR 130 (b) · Blok 425b — ilandaki kopya pazarda kalır: açılan yalnız oyuncunun kendi satırı (adet · rezerv · istenen)
  'features/user/item/rezerv.kapisi.ts': ['PAZAR_REZERV_KODU'],
};
const ESKI_LISTE: Record<string, string[]> = {
  arena: ['ARENA_BUSY', 'MARKET_OFFLINE', 'NO_BATTERY', 'NO_FUNDS', 'ROYALE_FULL', 'ROYALE_STARTED', 'ALREADY_SEATED', 'DUEL_OVER', 'DURATION_INVALID', 'MARKET_INVALID', 'DUEL_LIVE'],
  lfk: ['LASER_REPLAY_MISMATCH', 'RUN_EXPIRED', 'LOADOUT_FULL', 'NO_BATTERY', 'NO_FUNDS', 'MARKET_OFFLINE', 'FOCUS_OPEN', 'NO_GOLD', 'MAX_PLUS', 'ATTEMPT_ID_REUSED'],
  terminal: ['TRIGGER_INVALID', 'MARGIN_TOO_SMALL', 'POSITION_OPEN', 'POSITION_STATE_CHANGED', 'NO_BATTERY', 'PRICE_OFFLINE'],
};
/**
 * Eski listenin dışında sonradan açılan kodlar (KARAR 85 sözleşmesiyle, envanter satırı + gerekçe).
 * Blok 136: `MATCH_MARKET` — web `OrderPanel` "Bu maç {{market}} üzerinde oynanıyor." için `details.marketId`
 * okuyordu, gövdede yoktu → oyuncu "—" görüyordu. Açılan yalnız maçın piyasa adı (BTC/ETH/SOL/JUP); iç bilgi değil.
 */
const YENI_ACILAN: Record<string, string[]> = { terminal: ['MATCH_MARKET'] };
/** Eski `sar`ın HTTP yolundan erişilen atış dosyaları (erişim ölçüldü: DURUM Blok 125). */
const MODUL_DOSYALARI: Record<string, string[]> = {
  arena: ['features/sk-arena/duel.ts', 'features/sk-arena/mac.service.ts', 'features/sk-arena/queue.ts', 'features/sk-arena/royale.ts'],
  lfk: ['features/sk-lfk/lfk.service.ts'],
  terminal: ['features/sk-terminal/terminal.service.ts'],
};

describe('D3 — beyan: işaret tek yerde, envanter aynen', () => {
  const hepsi = cagrilar();

  it('işaretli çağrı yerleri = envanter (yeni açılan ya da düşen yer kırmızı)', () => {
    const bulunan: Record<string, string[]> = {};
    for (const c of hepsi) {
      let kod: string | null = null;
      if (c.tur === 'istemciHatasi') kod = dizgeKodu(c.args[3]);
      else if (c.tur === 'oyuncuHatasi') kod = dizgeKodu(c.args[1]);
      else if (c.args.some((a) => /istemciyeAcik\s*:\s*true/.test(a))) kod = dizgeKodu(c.args[3]);
      if (kod === null) continue;
      (bulunan[c.dosya] ??= []).push(kod);
    }
    for (const k of Object.keys(bulunan)) bulunan[k].sort();
    expect(bulunan).toEqual(ENVANTER);
  });

  it('dört modülün eski kod kümesi aynen açık (kod başına en az bir işaretli yer); sonradan açılan yalnız YENI_ACILAN', () => {
    for (const [modul, kodlar] of Object.entries(ESKI_LISTE)) {
      const acik = new Set(MODUL_DOSYALARI[modul].flatMap((d) => ENVANTER[d]));
      expect([modul, [...kodlar, ...(YENI_ACILAN[modul] ?? [])].sort()]).toEqual([modul, [...acik].sort()]);
    }
  });

  it('modül dosyasında eski listedeki kod ayrıntıyla işaretsiz atılmıyor', () => {
    const kacak: string[] = [];
    for (const [modul, dosyalar] of Object.entries(MODUL_DOSYALARI)) {
      for (const c of hepsi.filter((x) => x.tur === 'new HttpError' && dosyalar.includes(x.dosya))) {
        const kod = dizgeKodu(c.args[3]);
        const ayrinti = c.args[2];
        if (ESKI_LISTE[modul].includes(kod) && ayrinti && ayrinti !== 'undefined') kacak.push(`${c.dosya} ${kod}`);
      }
    }
    expect(kacak).toEqual([]);
  });

  it('ACIK_AYRINTILI kalmadı; gövdeye details yazan tek yer merkez katman', () => {
    const yazan: string[] = [];
    for (const p of tsDosyalari(SRC)) {
      const s = yorumsuz(readFileSync(p, 'utf-8'));
      expect([relative(SRC, p), /ACIK_AYRINTILI/.test(s)]).toEqual([relative(SRC, p), false]);
      if (/status:\s*'error'[^;]*\bdetails\b/.test(s)) yazan.push(relative(SRC, p));
    }
    expect(yazan).toEqual(['core/middlewares/error.ts']);
  });

  it('TrainHatasi işaretli HttpError; gövde eski tur.controller gövdesiyle aynı', () => {
    const e = new TrainHatasi('MARKET_OFFLINE', 'Live price is stale', { yasMs: 5 });
    expect(e).toBeInstanceOf(HttpError);
    expect([e.istemciyeAcik, e.statusCode, e.code, e.kod, e.http]).toEqual([true, 409, 'MARKET_OFFLINE', 'MARKET_OFFLINE', 409]);
    expect(govde(e)).toEqual({ status: 409, body: { status: 'error', message: 'Live price is stale', code: 'MARKET_OFFLINE', details: { yasMs: 5 } } });
    const d = govde(new TrainHatasi('INVALID_DECISION', 'Invalid decision body'));
    expect(d).toEqual({ status: 400, body: { status: 'error', message: 'Invalid decision body', code: 'INVALID_DECISION' } });
  });
});

// ── D4 · oyuncu cümlesi ──────────────────────────────────────────────────────
function oyuncuCumlesi(e: unknown, baglam: Record<string, unknown>) {
  const h = e as HttpError;
  expect(h).toBeInstanceOf(HttpError);
  expect(h.istemciyeAcik).toBe(true);
  const { body } = govde(h);
  const d = body.details as Record<string, unknown>;
  expect(d).toEqual({ ...baglam, en: body.message, tr: expect.any(String) });
  expect(typeof d.tr === 'string' && d.tr.length > 0 && d.tr !== d.en).toBe(true);
  expect(d).not.toHaveProperty('text');
  return d;
}

describe('D4 — oyuncu cümlesi: details {<bağlam>, en, tr} düz, message = en', () => {
  const ENGELLER: Engel[] = [
    { kod: 'LEGEND_LOST' }, { kod: 'TRIAL' }, { kod: 'MAX' }, { kod: 'MASTER_MISSING' },
    { kod: 'MASTER_LEVEL', seviye: 3 }, { kod: 'MASTER_TIER', kademe: 'ancient' },
    { kod: 'MATERIAL_REQUIRED' }, { kod: 'MATERIAL_NOT_IDENTICAL' }, { kod: 'MATERIAL_IN_USE' },
    { kod: 'NO_COPY_SCROLL' }, { kod: 'NO_BOOST_SCROLL' }, { kod: 'NO_GOLD', gold: 120 }, { kod: 'NO_FUNDS', usd: 25 },
    { kod: 'NO_KEYS', keys: 2_100_000, haveKeys: 10_000, keysEarnable: true },
  ];

  it.each(ENGELLER.map((e) => [e.kod, e] as [EngelKodu, Engel]))('forge %s', (kod, e) => {
    const h = engelHatasi(e);
    expect(h.code).toBe(kod);
    expect(h.statusCode).toBe(kod === 'NO_GOLD' || kod === 'NO_FUNDS' ? 402 : 409);
    oyuncuCumlesi(h, { blocker: kod });
  });

  it('paket PACK_CURRENCY_CLOSED {currency, en, tr}', () => {
    const h = keysKapali();
    expect([h.statusCode, h.code]).toEqual([409, 'PACK_CURRENCY_CLOSED']);
    oyuncuCumlesi(h, { currency: 'keys' });
  });

  const TAM = { keys: {}, klavye: {}, sampiyon: null } as unknown as EfsaneKaynaklari;
  const BOS = { keys: null, klavye: null, sampiyon: null } as unknown as EfsaneKaynaklari;
  const ek = { requirements: { pal: false, keys: true, shieldDown: true, wallet: true }, protectedUntil: null };
  const BLOKLAR: ClaimBlock[] = ['ALREADY_KEEPER', 'WALLET_REQUIRED', 'KEEPER_PROTECTED', 'NOT_PAL_OWNER', 'NO_KEYS'];
  it.each(BLOKLAR.flatMap((b) => [[b, 'kaynaklı', TAM], [b, 'kaynaksız', BOS]] as [ClaimBlock, string, EfsaneKaynaklari][]))(
    'efsane devir 409 %s (%s) {reason, requirements, protectedUntil, en, tr}',
    (b, _ad, k) => {
      const h = devirReddi(b, k, ek);
      expect([h.statusCode, h.code]).toEqual([409, b]);
      oyuncuCumlesi(h, { reason: b, ...ek });
    },
  );

  it.each([...SK_AKTARILAMAZ_KODLAR])('eşya aktarımı %s {itemCode, en, tr} (iç içe text yok)', (itemCode) => {
    const h = yakala(() => skAktarimKapisi(itemCode)) as HttpError;
    expect([h.statusCode, h.code]).toEqual([409, 'SK_ITEM_NOT_TRANSFERABLE']);
    oyuncuCumlesi(h, { itemCode });
  });
});
