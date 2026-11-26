/**
 * Blok 113 — Packs / Quantum Reforge TR metinleri + KARAR 79 F-1/F-2 (2026-10-08)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Ölçülen (DURUM.md Blok 113):
 *  (1) `paket:blurb.cosmetic` TR "Klavye görünümleri…" — EN "Keycaps…" takılan
 *      kozmetik NESNEdir (KARAR 77 b: tuş kapağı). Onaylı ⓘ
 *      `inventory.cosmetics.nedir` EN "Keyboard looks…" TÜR ADIdır → TR
 *      "Klavye görünümleri" kalır (KARAR 77 b: tür etiketi Klavye görünümü).
 *
 *  K1 — EN "keycaps" diyen kozmetik listesinin TR'si "tuş kapakları" der; TR
 *       "klavye görünüm…" yalnız EN "keyboard look…" (tür adı) diyen satırda.
 *  K2 — paket tanıtımı ile ⓘ aynı dört öğeyi aynı sözlerle sayar (tek sözlük).
 *  (2) `GET /sk/packs` oran `label`ı ("Common cosmetic") yalnız EN; istemci onu
 *      `Text(verbatim:)` çiziyor (iOS `SKOranTablosu`, web `Packs.tsx`).
 *  O1 — her oran satırı i18n `paket:oran.<paket>.<oran>`: EN = katalog `label`
 *       bayt bayt; TR dolu, bekleyen değil; yazıldığında onaysız defterindeydi
 *       (KARAR 81), Blok 124 okudu ve onayladı, Blok 127 listeden çıkardı.
 *  O2 — TR aynı sözlükten: kozmetik = `nadirlik.<r>` TR + " kozmetik"; scroll =
 *       "<n> Copy Scroll" / "<n> Boost Scroll" (TR'de Scroll çoğul eki almaz,
 *       `copyScrolls` TR ile aynı).
 *  (3) `pack.name` ("Scroll Pack", "Cosmetic Pack") yalnız EN. Onaylı ⓘ ve
 *      i18n TR cümleleri adı çeviriyor ("Scroll paketi", "kozmetik paketi") →
 *      ad bir ürün adı değil, tanım; TR başlık "Scroll Paketi" / "Kozmetik Paketi".
 *  A1 — her paket i18n `paket:ad.<id>`: EN = katalog `name`; TR = başlık hâli.
 *  A2 — EN "Scroll Pack"/"Cosmetic Pack" diyen her TR satır "Scroll paket…" /
 *       "kozmetik paket…" der; TR'de EN ad ("… Pack") 0 (aynı rol, tek söz).
 *  (4) Quantum Reforge ret cümlesi (`NO_*`) üç yerde üç biçimdeydi: Server
 *      `engelMetni` ("No Copy Scroll left."), Server i18n `ors:engel.*` (iOS
 *      kataloğu; "— switch Boost off"), web `forge:strike.refused.*` ("… Open a
 *      Scroll Pack."). Tek kaynak Server `engelMetni` (önizleme `blockerText`,
 *      vuruş hatası `details.en/tr`); katalog satırı ona bayt bayt eşit.
 *  F1 — `NO_COPY_SCROLL` / `NO_BOOST_SCROLL` EN+TR = `ors:engel.copyyok/boostyok`.
 *  F2 — Scroll yokluğu cümlesi kaynağı söyler (KARAR 55 e kalıbı: eksik · kaynak):
 *       EN "Open a Scroll Pack", TR "bir Scroll paketi aç" (KARAR 82 adı).
 *  F3 — bakiye engelleri bedeli iki dilde aynı sayıyla söyler; `NO_KEYS` bedel ·
 *       bakiye · kaynak satırı (KARAR 55 e–f, 79 a).
 *  (5) KARAR 79 F-1: efsane devir gerekçesi (`claim.reason`, devir 409) yalnız EN.
 *  E1 — `sebepMetni` her engel için EN + TR döndürür (tek fonksiyon); EN bugünkü
 *       cümleyle bayt bayt; TR'de KEYS `keysMetni(…, 'tr')` ve key adedi TR
 *       ayracıyla; hesap satırı i18n `paket:hata.hesap` ile aynı.
 *      KARAR 79 F-2: ajan kesim özeti gold'u `goldPaid` (verilen), geçmiş
 *      `summary`si `goldQty` (kuralın ondalıklı sonucu) ile yazıyordu.
 *  G1 — oyuncuya giden her kesim özeti VERİLEN gold'u söyler: `kesimDto`
 *       (`summary` iki dilde) ve saklı `summary` (`buildCutoffRecord`) gold'u
 *       `goldTamSayi` ile; `goldQty` kayıtta ve DTO'da veri olarak kalır.
 *
 * Taranan TR: ⓘ (`info-tr`), i18n (`i18n/tr`), kaynak izi balonu.
 * EN ve kod adları değişmez. Saf test: veritabanı ve Redis yok.
 */
import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { PACKS } from '../../src/features/sk-klavye/packs.rules';
import { engelMetni, keysKaynakSatiri, keysMetni } from '../../src/features/sk-forge/engel.rules';
import { sebepMetni } from '../../src/features/sk-efsane/efsane.service';
import type { EfsaneKaynaklari } from '../../src/features/sk-efsane/efsane.kaynaklar';
import { LEGEND_PRICE_KEY } from '../../src/features/sk-topluluk/legend.rules';
import { kesimDto } from '../../src/features/sk-kesim/kesim.service';
import { buildCutoffRecord, goldTamSayi, type CutoffInput } from '../../src/features/sk-kesim/kesim.rules';

const SK = join(__dirname, '../../src/content/sk');
const oku = (p: string) => JSON.parse(readFileSync(p, 'utf-8'));

type Cift = { yer: string; en: string; tr: string };

function duz(o: unknown, on = '', cik: Record<string, string> = {}): Record<string, string> {
  if (typeof o === 'string') cik[on] = o;
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) duz(v, on ? `${on}.${k}` : k, cik);
  return cik;
}

function ciftler(): Cift[] {
  const cik: Cift[] = [];
  for (const f of readdirSync(join(SK, 'info-tr')).filter((f) => f.endsWith('.tr.json'))) {
    const enYol = join(SK, 'info', f.replace(/\.tr\.json$/, '.json'));
    if (!existsSync(enYol)) continue;
    const tr = duz(oku(join(SK, 'info-tr', f)));
    const en = duz(oku(enYol));
    for (const [k, v] of Object.entries(tr)) if (typeof en[k] === 'string') cik.push({ yer: `ⓘ ${f} ${k}`, en: en[k], tr: v });
  }
  for (const f of readdirSync(join(SK, 'i18n', 'tr')).filter((f) => f.endsWith('.json'))) {
    const tr = duz(oku(join(SK, 'i18n', 'tr', f)));
    const en = duz(oku(join(SK, 'i18n', 'en', f)));
    for (const [k, v] of Object.entries(tr)) if (typeof en[k] === 'string') cik.push({ yer: `i18n ${f} ${k}`, en: en[k], tr: v });
  }
  const balon = (o: unknown, yol: string): void => {
    if (Array.isArray(o)) o.forEach((v, i) => balon(v, `${yol}/${i}`));
    else if (o && typeof o === 'object') {
      const r = o as Record<string, unknown>;
      if (typeof r.en === 'string' && typeof r.tr === 'string' && yol.includes('/balon/')) cik.push({ yer: `kaynak-izi ${yol}`, en: r.en, tr: r.tr });
      for (const [k, v] of Object.entries(r)) balon(v, `${yol}/${k}`);
    }
  };
  balon(oku(join(SK, 'kaynak-izi', 'kayit.json')), '');
  return cik;
}

const kucuk = (s: string) => s.toLocaleLowerCase('tr');

/** Kozmetik tür listesi: EN "keycaps" + aynı cümlede animations/badges/frames. */
export const kozmetikListesi = (en: string) => /\bkeycaps\b/i.test(en) && /\b(animations|badges|frames)\b/i.test(en);
/** KARAR 77 (b): kozmetik keycaps TR = tuş kapağı (çoğul tuş kapakları). */
export const tusKapagiDer = (tr: string) => /tuş kapa[kğ]/.test(kucuk(tr));
/** KARAR 77 (b): "Klavye görünümü" yalnız tür etiketidir; cümlede kozmetik keycaps için kullanılmaz. */
export const klavyeGorunumu = (tr: string) => /klavye görünüm/.test(kucuk(tr));

describe('(1) Kozmetik tuş kapağı TR (KARAR 77 b)', () => {
  const tum = ciftler();

  it('K1: EN keycaps listesi TR\'de "tuş kapakları"; "klavye görünüm…" yalnız EN tür adı satırında', () => {
    const liste = tum.filter((c) => kozmetikListesi(c.en));
    expect(liste.length).toBeGreaterThanOrEqual(1); // i18n paket blurb
    expect(liste.filter((c) => !tusKapagiDer(c.tr) || klavyeGorunumu(c.tr)).map((c) => `${c.yer}: ${c.tr}`)).toEqual([]);
    const gorunum = tum.filter((c) => klavyeGorunumu(c.tr));
    expect(gorunum.length).toBeGreaterThanOrEqual(1); // ⓘ inventory.cosmetics (tür adı)
    expect(gorunum.filter((c) => !/\bkeyboard looks?\b/i.test(c.en)).map((c) => `${c.yer}: ${c.en} → ${c.tr}`)).toEqual([]);
  });

  it('K2: paket tanıtımı ile ⓘ inventory.cosmetics aynı dört öğeyi aynı sözlerle sayar', () => {
    const tr = oku(join(SK, 'i18n', 'tr', 'paket.json')) as Record<string, string>;
    const envanter = oku(join(SK, 'info-tr', 'inventory.icerik.tr.json'));
    const kuyruk = (x: string) => x.slice(x.indexOf(','));
    expect(kuyruk(tr['blurb.cosmetic'])).toBe(kuyruk(envanter.sayfalar['inventory.cosmetics'].nedir));
    expect(tr['blurb.cosmetic'].startsWith('Tuş kapakları,')).toBe(true);
  });
});

const paketEn = () => oku(join(SK, 'i18n', 'en', 'paket.json')) as Record<string, string>;
const paketTr = () => oku(join(SK, 'i18n', 'tr', 'paket.json')) as Record<string, string>;
const manifest = () => oku(join(SK, 'index.json')).i18n as { bekleyen: { tr: string[] }; onaysiz: { tr: string[] } };

/** O2: oran satırının TR'si — paket kataloğunun kendi sözlüğünden (nadirlik · Scroll adı). */
export function oranTr(row: (typeof PACKS)[number]['odds'][number], tr: Record<string, string>): string {
  if (row.reward.type === 'cosmetic') return `${tr[`nadirlik.${row.reward.rarity}`]} kozmetik`;
  const { copy, boost } = row.reward;
  return copy > 0 ? `${copy} ${tr.copyScroll}` : `${boost} ${tr.boostScroll}`;
}
/** A1: paket adının TR başlık hâli. */
export const AD_TR: Record<(typeof PACKS)[number]['id'], string> = { scroll: 'Scroll Paketi', cosmetic: 'Kozmetik Paketi' };
/** A2: TR cümlede paket adı tanımdır (çevrilir). */
export const paketAdiTr = (tr: string) => /scroll paket|kozmetik paket/.test(kucuk(tr));
export const enPaketAdi = (s: string) => /\b(Scroll|Cosmetic) Packs?\b/.test(s);

describe('(2) Paket oran etiketi TR (istemcinin okuyacağı anahtar)', () => {
  it('O1: her oran satırı paket:oran.<paket>.<oran> — EN = katalog label; TR dolu, bekleyen değil, onaylı (Blok 124 → 127)', () => {
    const en = paketEn();
    const tr = paketTr();
    const m = manifest();
    const satirlar = PACKS.flatMap((p) => p.odds.map((r) => ({ k: `oran.${p.id}.${r.id}`, r })));
    expect(satirlar.length).toBe(9);
    for (const { k, r } of satirlar) {
      expect([k, en[k]]).toEqual([k, r.label]);
      expect([k, typeof tr[k] === 'string' && tr[k].trim().length > 0]).toEqual([k, true]);
      expect(m.bekleyen.tr).not.toContain(`paket:${k}`);
      expect(m.onaysiz.tr).not.toContain(`paket:${k}`); // yazıldığında onaysız (KARAR 81); Blok 124 okudu, 127 çıkardı
    }
  });
  it('O2: TR aynı sözlükten — kozmetik = nadirlik TR + kozmetik · scroll = <n> Copy/Boost Scroll', () => {
    const tr = paketTr();
    for (const p of PACKS) for (const r of p.odds) expect([r.id, tr[`oran.${p.id}.${r.id}`]]).toEqual([r.id, oranTr(r, tr)]);
  });
});

describe('(3) Paket adı TR (tanım, çevrilir)', () => {
  it('A1: her paket paket:ad.<id> — EN = katalog name; TR = başlık hâli; onaylı (Blok 124 → 127)', () => {
    const en = paketEn();
    const tr = paketTr();
    const m = manifest();
    for (const p of PACKS) {
      expect([p.id, en[`ad.${p.id}`]]).toEqual([p.id, p.name]);
      expect([p.id, tr[`ad.${p.id}`]]).toEqual([p.id, AD_TR[p.id]]);
      expect(m.onaysiz.tr).not.toContain(`paket:ad.${p.id}`); // Blok 124 okudu, 127 çıkardı
    }
  });
  it('A2: EN paket adı diyen her TR satır adı çevirir; TR\'de "… Pack" 0', () => {
    const tum = ciftler();
    const adli = tum.filter((c) => enPaketAdi(c.en));
    expect(adli.length).toBeGreaterThanOrEqual(6); // ⓘ packs ×4 + wallet + bar + i18n ad ×2
    expect(adli.filter((c) => !paketAdiTr(c.tr)).map((c) => `${c.yer}: ${c.tr}`)).toEqual([]);
    expect(tum.filter((c) => enPaketAdi(c.tr)).map((c) => `${c.yer}: ${c.tr}`)).toEqual([]);
  });
});

describe('(4) Quantum Reforge ret cümlesi — tek kaynak Server', () => {
  const orsEn = oku(join(SK, 'i18n', 'en', 'ors.json')) as Record<string, string>;
  const orsTr = oku(join(SK, 'i18n', 'tr', 'ors.json')) as Record<string, string>;

  it('F1: NO_COPY_SCROLL / NO_BOOST_SCROLL EN+TR = i18n ors:engel.copyyok / boostyok (bayt bayt)', () => {
    expect(engelMetni({ kod: 'NO_COPY_SCROLL' })).toEqual({ en: orsEn['engel.copyyok'], tr: orsTr['engel.copyyok'] });
    expect(engelMetni({ kod: 'NO_BOOST_SCROLL' })).toEqual({ en: orsEn['engel.boostyok'], tr: orsTr['engel.boostyok'] });
  });
  it('F2: Scroll yokluğu cümlesi kaynağı söyler — EN "Open a Scroll Pack" / TR "bir Scroll paketi aç"', () => {
    for (const kod of ['NO_COPY_SCROLL', 'NO_BOOST_SCROLL'] as const) {
      const m = engelMetni({ kod });
      expect([kod, /open a Scroll Pack\.$/i.test(m.en)]).toEqual([kod, true]);
      expect([kod, /[Bb]ir Scroll paketi aç\.$/.test(m.tr)]).toEqual([kod, true]);
    }
    expect(engelMetni({ kod: 'NO_BOOST_SCROLL' }).tr).toMatch(/^Boost Scroll kalmadı\. Onsuz vur/);
  });
  it('F3: bakiye engelleri bedeli iki dilde söyler; NO_KEYS bedel · bakiye · kaynak', () => {
    const g = engelMetni({ kod: 'NO_GOLD', gold: 1500 });
    expect(g).toEqual({ en: 'This step needs 1,500 gold.', tr: 'Bu adım 1.500 gold ister.' });
    const f = engelMetni({ kod: 'NO_FUNDS', usd: 12.5 });
    expect(f.en).toContain('$12.50');
    expect(f.tr).toContain('$12,50');
    for (const acik of [true, false]) {
      const k = engelMetni({ kod: 'NO_KEYS', keys: 150_000_000, haveKeys: 2_500_000, keysEarnable: acik });
      expect(k.en).toBe(`This step needs ${keysMetni(150_000_000, 'en')}. You have ${keysMetni(2_500_000, 'en')}. ${keysKaynakSatiri(acik).en}`);
      expect(k.tr).toBe(`Bu adım ${keysMetni(150_000_000, 'tr')} ister. Sende ${keysMetni(2_500_000, 'tr')} var. ${keysKaynakSatiri(acik).tr}`);
    }
  });
});

describe('(5) KARAR 79 F-1 — efsane devir gerekçesi EN + TR tek fonksiyondan', () => {
  /** EN + TR çifti (dönüş tipi bu dilimden önce `string`ti; nöbet tipe değil değere bakar). */
  const sebep = (...a: Parameters<typeof sebepMetni>) => sebepMetni(...a) as unknown as { en: string; tr: string } | null;
  const tam = { keys: {}, klavye: {}, sampiyon: null } as unknown as EfsaneKaynaklari;
  const bos = { keys: null, klavye: null, sampiyon: null } as unknown as EfsaneKaynaklari;
  const EN = {
    ALREADY_KEEPER: 'You already hold it.',
    NO_KEYS: 'Not enough KEYS: the handoff costs 21,000,000 key (0.2100 KEYS).',
    WALLET_REQUIRED: 'Connect your account with Apple or Google first.',
    KEEPER_PROTECTED: 'The keeper is shielded until the next cutoff.',
    NOT_PAL_OWNER: 'A Primal Ancient Legendary keyboard is needed.',
  } as const;

  it('E1: her engel EN + TR; EN bugünkü cümle; TR dolu ve EN\'den farklı; engel yoksa null', () => {
    expect(sebep(null, tam)).toBeNull();
    for (const [b, en] of Object.entries(EN)) {
      const m = sebep(b as keyof typeof EN, tam)!;
      expect([b, m.en]).toEqual([b, en]);
      expect([b, typeof m.tr === 'string' && m.tr.length > 0 && m.tr !== m.en]).toEqual([b, true]);
    }
  });
  it('E2: NO_KEYS TR — KEYS tek biçimleyiciden (4 hane, TR ayracı), key adedi TR ayracıyla', () => {
    const m = sebep('NO_KEYS', tam)!;
    expect(m.tr).toContain(keysMetni(LEGEND_PRICE_KEY, 'tr')); // 0,2100 KEYS
    expect(m.tr).toContain('21.000.000 key');
    expect(m.en).toContain(keysMetni(LEGEND_PRICE_KEY, 'en'));
  });
  it('E3: kaynaksız yol (KEYS / klavye kurulu değil) da iki dilde; hesap satırı = i18n paket:hata.hesap', () => {
    for (const b of ['NO_KEYS', 'NOT_PAL_OWNER'] as const) {
      const m = sebep(b, bos)!;
      // #531 (KARAR 167): closed state = iOS kabuk.kapi.ipucu bytes, no «yet» promise.
      expect([b, m]).toEqual([b, { en: 'Closed right now', tr: 'Şu an kapalı' }]);
    }
    const tr = paketTr();
    expect(sebep('WALLET_REQUIRED', tam)).toEqual({ en: paketEn()['hata.hesap'], tr: tr['hata.hesap'] });
  });
});

describe('(5) KARAR 79 F-2 — kesim özeti verilen gold\'u söyler', () => {
  const satir = (goldQty: number, goldPaid: number) =>
    ({
      windowStart: new Date(Date.UTC(2026, 9, 1)), cutoffAt: new Date(Date.UTC(2026, 9, 2)), scheduled: true, lines: [],
      grossKey: 0n, rentKey: 0n, shieldKey: 0n, totalKey: 0n, h2oCenti: 1250,
      goldQty: { toNumber: () => goldQty }, goldPaid, solUsd: null, craftTrades: 0, summary: 'x',
      digest: 'd', signature: null, signatureKeyId: null, signatureVersion: null, mutationId: null, paidAt: null,
    }) as unknown as Parameters<typeof kesimDto>[0];

  it('G1a: DTO summary iki dilde goldPaid; goldQty veri olarak kalır', () => {
    const en = kesimDto(satir(12.5, 13), 'en');
    const tr = kesimDto(satir(12.5, 13), 'tr');
    expect(en.summary).toBe('+12.5 H2O · +13 gold');
    expect(tr.summary).toBe('+12,5 H2O · +13 gold');
    expect([en.goldQty, en.goldPaid]).toEqual([12.5, 13]);
  });
  it('G1b: saklı summary (buildCutoffRecord) gold\'u verilecek tam sayıyla yazar', () => {
    let kesirli = 0;
    for (let rank = 1; rank <= 120; rank++) {
      const ws = Date.UTC(2026, 9, 1);
      const a: CutoffInput = {
        id: `cutoff-${ws}`, cutoffAt: ws + 86_400_000, windowStart: ws, scheduled: true,
        craft: null, play: { rank, value: null }, arcade: { rank: null }, manip: { rank: null }, lfa: { rank: null }, mergeFall: { rank: null }, arena: { rank: null },
        weekly: null, monthly: null, firstKeysPaid: true, solUsd: 0, craftTrades: 0,
      };
      const k = buildCutoffRecord(a);
      if (k.gold <= 0) continue;
      if (!Number.isInteger(k.gold)) kesirli++;
      expect([rank, k.summary.match(/\+([\d.,]+) gold/)?.[1]]).toEqual([rank, String(goldTamSayi(k.gold))]);
    }
    expect(kesirli).toBeGreaterThan(0); // vakum: kesirli gold gerçekten var
  });
});

describe('Ö — öz-sınav', () => {
  it('kurallar bozuk örneği yakalar, doğruyu geçirir', () => {
    expect(kozmetikListesi('Keycaps, animations, badges, frames and profile pictures.')).toBe(true);
    expect(kozmetikListesi('Press the lit keycaps before the laser fades.')).toBe(false);
    expect(tusKapagiDer('Tuş kapakları, animasyonlar')).toBe(true);
    expect(tusKapagiDer('Klavye görünümleri, animasyonlar')).toBe(false);
    expect(klavyeGorunumu('KLAVYE GÖRÜNÜMLERİ')).toBe(true);
    expect(paketAdiTr('Scroll paketi 120 gold')).toBe(true);
    expect(paketAdiTr('KOZMETİK PAKETİ')).toBe(true);
    expect(paketAdiTr('Hediye paketi yalnız Cosmetic Pack olabilir.')).toBe(false);
    expect(enPaketAdi('Hediye paketi yalnız Cosmetic Pack olabilir.')).toBe(true);
    expect(enPaketAdi('Open a Scroll Pack.')).toBe(true);
    const tr = { 'nadirlik.rare': 'Nadir', copyScroll: 'Copy Scroll', boostScroll: 'Boost Scroll' };
    expect(oranTr({ id: 'rare', label: '', weightBps: 0, rarity: 'rare', reward: { type: 'cosmetic', rarity: 'rare' } }, tr)).toBe('Nadir kozmetik');
    expect(oranTr({ id: 'b', label: '', weightBps: 0, rarity: 'epic', reward: { type: 'scrolls', copy: 0, boost: 2 } }, tr)).toBe('2 Boost Scroll');
  });
});
