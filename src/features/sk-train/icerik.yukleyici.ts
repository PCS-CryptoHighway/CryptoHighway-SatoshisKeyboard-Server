/**
 * TRAIN · İÇERİK YÜKLEYİCİ (TS-0, 2026-10-02) — TRAIN-MIMARI-NOTU §3.5.
 *
 * `src/content/sk/train/index.json` (manifest) + `dersler/<id>.json` okunur,
 * Zod (`train.schema.ts`) ile doğrulanır, çapraz bağlar denetlenir ve
 * SAYAÇLAR TÜRETİLİR (manifestte sayı yazılmaz; M5 G7 dersi: elle yazılmış
 * sayı dosyalarla ayrışır). Bozuk içerik sessizce boş liste olmaz: bütün
 * sorunlar tek `TrainIcerikHatasi`nda toplanıp atılır.
 *
 * İkinci savunma (nöbetin aynası, `tools/nobet/sk_train_icerik_guard.py`):
 * `yayinda` ders ancak telif ölçülmüş ve 0 (`bayrakli`, `adIsabeti`) ve TR
 * onaylıysa sunulur; her sabitin kaynak izi kodu kayıtta vardır.
 *
 * `trainSemaJson()` Zod'dan JSON Schema üretir → `train/sema.json` (Python
 * nöbeti okur; `sk-train-sozlesme` dosyanın bayat olmadığını ölçer). Rol
 * (`rol:<ad>` açıklaması) `x-rol` olarak taşınır.
 *
 * Kök: kaynak ağaçta `src/content/sk/train` (`__dirname`ye göre); derlenmiş
 * `dist/` koşusunda o klasör kopyalanmadığı için çalışma kökündeki
 * `src/content/sk/train` (pm2 `cwd` = depo kökü). İkisi de yoksa hata.
 */
import { existsSync, readdirSync, readFileSync } from 'fs';
import { join, resolve } from 'path';
import { z } from 'zod';

import kayitDosyasi from '../../content/sk/kaynak-izi/kayit.json';
import { DERS_DURUMLARI, DersSemasi, ManifestSemasi, type TrainDersi, type TrainManifesti } from './train.schema';

export class TrainIcerikHatasi extends Error {
  constructor(readonly sorunlar: readonly string[]) {
    super(`train içeriği bozuk (${sorunlar.length}): ${sorunlar.slice(0, 5).join(' · ')}`);
    this.name = 'TrainIcerikHatasi';
  }
}

export interface TrainSayaclari {
  toplamDers: number
  yayindakiDers: number
  durumlar: Record<(typeof DERS_DURUMLARI)[number], number>
  yollar: Record<string, { ders: number; yayindaki: number }>
  ustalik: { ders: number; yayindaki: number }
}

export interface TrainIcerigi {
  kok: string
  manifest: TrainManifesti
  dersler: ReadonlyMap<string, TrainDersi>
  sayaclar: TrainSayaclari
}

const KAYNAK_IZI_KODLARI: ReadonlySet<string> = new Set(
  (kayitDosyasi as { kayitlar: Array<{ kod: string }> }).kayitlar.map((k) => k.kod),
);

/** Kod `kaynak-izi/kayit.json`da var mı (içerik + ödül tablosu aynı kayda bakar). */
export const kaynakIziVarMi = (kod: string): boolean => KAYNAK_IZI_KODLARI.has(kod);

/** İçerik kökü (yukarıdaki sıra). */
export function trainIcerikKoku(): string {
  const adaylar = [resolve(__dirname, '../../content/sk/train'), resolve(process.cwd(), 'src/content/sk/train')];
  const kok = adaylar.find((a) => existsSync(join(a, 'index.json')))
  if (!kok) throw new TrainIcerikHatasi([`içerik kökü yok: ${adaylar.join(' | ')}`]);
  return kok;
}

const zodSorunlari = (on: string, h: z.ZodError) => h.issues.map((i) => `${on}${i.path.length ? '.' + i.path.join('.') : ''}: ${i.message}`);

/** Yayın kapısı (§3.5): telif ölçülmüş ve 0 · TR onaylı. Sorun yoksa boş liste. */
export function yayinKapisi(d: TrainDersi): string[] {
  if (d.durum !== 'yayinda') return [];
  const s: string[] = [];
  if (d.telif.olcumTarihi === null || d.telif.skor === null) s.push(`${d.id}: yayinda ama telif ölçülmedi`);
  if (d.telif.bayrakli !== 0) s.push(`${d.id}: yayinda ama telif.bayrakli = ${String(d.telif.bayrakli)}`);
  if (d.telif.adIsabeti !== 0) s.push(`${d.id}: yayinda ama telif.adIsabeti = ${String(d.telif.adIsabeti)}`);
  if (d.durumTr !== 'onayli') s.push(`${d.id}: yayinda ama TR onaylı değil (${d.durumTr})`);
  return s;
}

/** İçeriği oku, doğrula, sayaçları türet. `kok` verilmezse `trainIcerikKoku()`. */
export function trainIcerigiOku(kok: string = trainIcerikKoku()): TrainIcerigi {
  const sorunlar: string[] = [];
  const json = (yol: string): unknown => {
    try {
      return JSON.parse(readFileSync(yol, 'utf8'));
    } catch (h) {
      sorunlar.push(`${yol.slice(kok.length + 1)}: okunamadı (${(h as Error).message})`);
      return undefined;
    }
  };

  const m = ManifestSemasi.safeParse(json(join(kok, 'index.json')));
  if (!m.success) sorunlar.push(...zodSorunlari('index.json', m.error));
  const manifest: TrainManifesti = m.success ? m.data : { surum: 1, yollar: [], ustalik: { onKosul: null, dersler: [] } };

  const dersler = new Map<string, TrainDersi>();
  const klasor = join(kok, 'dersler');
  const dosyalar = existsSync(klasor) ? readdirSync(klasor).filter((f) => !f.startsWith('.')).sort() : [];
  for (const f of dosyalar) {
    if (!f.endsWith('.json')) {
      sorunlar.push(`dersler/${f}: .json değil`);
      continue;
    }
    const r = DersSemasi.safeParse(json(join(klasor, f)));
    if (!r.success) {
      sorunlar.push(...zodSorunlari(`dersler/${f}`, r.error));
      continue;
    }
    const d = r.data;
    if (f !== `${d.id.toLowerCase()}.json`) sorunlar.push(`dersler/${f}: dosya adı ${d.id.toLowerCase()}.json olmalı`);
    if (dersler.has(d.id)) sorunlar.push(`dersler/${f}: ders kimliği tekrar (${d.id})`);
    for (const [ad, s] of Object.entries(d.sabitler)) {
      if (!KAYNAK_IZI_KODLARI.has(s.kaynakIzi)) sorunlar.push(`${d.id}.sabitler.${ad}: kaynak izi kaydı yok (${s.kaynakIzi})`);
    }
    sorunlar.push(...yayinKapisi(d));
    dersler.set(d.id, d);
  }

  // Çapraz bağlar ------------------------------------------------------------
  const yolIdleri = new Set<string>();
  const siralar = new Set<number>();
  const yolu = new Map<string, string>();
  for (const y of manifest.yollar) {
    if (yolIdleri.has(y.id)) sorunlar.push(`index.json: yol tekrar (${y.id})`);
    if (siralar.has(y.sira)) sorunlar.push(`index.json: yol sırası tekrar (${y.id} · ${y.sira})`);
    yolIdleri.add(y.id);
    siralar.add(y.sira);
    if (!y.dersler.includes(y.kapanis)) sorunlar.push(`index.json: ${y.id}.kapanis yolun derslerinde değil (${y.kapanis})`);
    for (const id of y.dersler) {
      const d = dersler.get(id);
      if (!d) sorunlar.push(`index.json: ${y.id} → ders dosyası yok (${id})`);
      else if (d.yol !== y.id) sorunlar.push(`${id}.yol = ${String(d.yol)} ama ${y.id} yolunda listeli`);
      if (yolu.has(id)) sorunlar.push(`index.json: ${id} iki yolda (${yolu.get(id)} · ${y.id})`);
      yolu.set(id, y.id);
    }
  }
  const { onKosul, dersler: ustalikDersleri } = manifest.ustalik;
  if (onKosul !== null && !yolIdleri.has(onKosul)) sorunlar.push(`index.json: ustalik.onKosul yol değil (${onKosul})`);
  if (ustalikDersleri.length > 0 && onKosul === null) sorunlar.push('index.json: ustalık dersi var ama onKosul yok (KARAR 15: koşul yazılı)');
  for (const id of ustalikDersleri) {
    const d = dersler.get(id);
    if (!d) sorunlar.push(`index.json: ustalik → ders dosyası yok (${id})`);
    else if (d.yol !== null) sorunlar.push(`${id}: ustalık dersinin yolu null olmalı (${d.yol})`);
    if (yolu.has(id)) sorunlar.push(`index.json: ${id} hem yolda hem ustalıkta`);
  }
  for (const d of dersler.values()) {
    if (d.yol !== null && yolu.get(d.id) !== d.yol) sorunlar.push(`${d.id}.yol = ${d.yol} ama o yolun listesinde değil`);
  }

  if (sorunlar.length) throw new TrainIcerikHatasi(sorunlar);

  // Sayaçlar TÜRETİLİR -------------------------------------------------------
  const yayinda = (id: string) => dersler.get(id)?.durum === 'yayinda';
  const durumlar = Object.fromEntries(DERS_DURUMLARI.map((x) => [x, 0])) as TrainSayaclari['durumlar'];
  for (const d of dersler.values()) durumlar[d.durum] += 1;
  const sayaclar: TrainSayaclari = {
    toplamDers: dersler.size,
    yayindakiDers: durumlar.yayinda,
    durumlar,
    yollar: Object.fromEntries(manifest.yollar.map((y) => [y.id, { ders: y.dersler.length, yayindaki: y.dersler.filter(yayinda).length }])),
    ustalik: { ders: ustalikDersleri.length, yayindaki: ustalikDersleri.filter(yayinda).length },
  };
  return { kok, manifest, dersler, sayaclar };
}

let onbellek: TrainIcerigi | null = null;
/** Süreç başına bir kez okunur (içerik dağıtımla değişir). */
export function trainIcerigi(): TrainIcerigi {
  onbellek ??= trainIcerigiOku();
  return onbellek;
}

/** Oyuncuya gösterilebilen dersler (§3.4: yalnız `yayinda`). */
export function yayindakiDersler(icerik: TrainIcerigi): TrainDersi[] {
  return [...icerik.dersler.values()].filter((d) => d.durum === 'yayinda');
}

// ─── Zod → JSON Schema (yalnız bu dosyanın kullandığı alt küme) ─────────────

type Js = Record<string, unknown>;

function rolEkle(s: z.ZodTypeAny, js: Js): Js {
  const a = s.description;
  if (a?.startsWith('rol:')) js['x-rol'] = a.slice(4);
  else if (a) js.description = a;
  return js;
}

export function zodJsonSemasi(s: z.ZodTypeAny): Js {
  const def = s._def as { typeName: string } & Record<string, unknown>;
  switch (def.typeName) {
    case 'ZodString': {
      const js: Js = { type: 'string' };
      for (const c of def.checks as Array<{ kind: string; value?: number; regex?: RegExp }>) {
        if (c.kind === 'min') js.minLength = c.value;
        else if (c.kind === 'max') js.maxLength = c.value;
        else if (c.kind === 'regex') {
          if (js.pattern) throw new Error('zodJsonSemasi: tek regex desteklenir');
          js.pattern = c.regex!.source;
        } else throw new Error(`zodJsonSemasi: desteklenmeyen dize kontrolü ${c.kind}`);
      }
      return rolEkle(s, js);
    }
    case 'ZodNumber': {
      const js: Js = { type: 'number' };
      for (const c of def.checks as Array<{ kind: string; value?: number; inclusive?: boolean }>) {
        if (c.kind === 'int') js.type = 'integer';
        else if (c.kind === 'min' && c.inclusive) js.minimum = c.value;
        else if (c.kind === 'max' && c.inclusive) js.maximum = c.value;
        else throw new Error(`zodJsonSemasi: desteklenmeyen sayı kontrolü ${c.kind}`);
      }
      return rolEkle(s, js);
    }
    case 'ZodBoolean':
      return rolEkle(s, { type: 'boolean' });
    case 'ZodEnum':
      return rolEkle(s, { type: 'string', enum: [...(def.values as string[])] });
    case 'ZodLiteral':
      return rolEkle(s, { const: def.value });
    case 'ZodArray': {
      const js: Js = { type: 'array', items: zodJsonSemasi(def.type as z.ZodTypeAny) };
      if (def.minLength) js.minItems = (def.minLength as { value: number }).value;
      if (def.maxLength) js.maxItems = (def.maxLength as { value: number }).value;
      return rolEkle(s, js);
    }
    case 'ZodRecord':
      return rolEkle(s, {
        type: 'object',
        propertyNames: zodJsonSemasi(def.keyType as z.ZodTypeAny),
        additionalProperties: zodJsonSemasi(def.valueType as z.ZodTypeAny),
      });
    case 'ZodObject': {
      const sekil = (s as z.ZodObject<z.ZodRawShape>).shape;
      const properties: Js = {};
      const required: string[] = [];
      for (const [k, v] of Object.entries(sekil)) {
        properties[k] = zodJsonSemasi(v);
        if (!(v.isOptional())) required.push(k);
      }
      if (def.unknownKeys !== 'strict') throw new Error('zodJsonSemasi: yalnız katı nesne (strict)');
      return rolEkle(s, { type: 'object', properties, required, additionalProperties: false });
    }
    case 'ZodOptional':
      return zodJsonSemasi(def.innerType as z.ZodTypeAny);
    case 'ZodNullable':
      return { anyOf: [zodJsonSemasi(def.innerType as z.ZodTypeAny), { type: 'null' }] };
    case 'ZodUnion':
      return rolEkle(s, { anyOf: (def.options as z.ZodTypeAny[]).map(zodJsonSemasi) });
    case 'ZodDiscriminatedUnion':
      return rolEkle(s, { oneOf: (def.options as z.ZodTypeAny[]).map(zodJsonSemasi) });
    default:
      throw new Error(`zodJsonSemasi: desteklenmeyen tür ${def.typeName}`);
  }
}

/** `src/content/sk/train/sema.json`ın beklenen içeriği. */
export function trainSemaJson(): Js {
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'sk/train/sema.json',
    title: 'SK Train içerik şeması',
    description:
      'ÜRETİLİR — elle yazılmaz: src/features/sk-train/train.schema.ts (Zod) → icerik.yukleyici.ts › trainSemaJson(). ' +
      'x-rol = sığma bütçesi rolü (tools/nobet/sk_train_icerik_guard.py).',
    $defs: { manifest: zodJsonSemasi(ManifestSemasi), ders: zodJsonSemasi(DersSemasi) },
  };
}

/**
 * KARAR 174 · bir yol oyuncuya listelenir mi: kapanış dersi `yayinda` olmalı (yarım yol
 * görünmez). Oyuncuya giden her `yol` alanı ve `?yol=` süzgeci bu tek kuralı kullanır;
 * listelenmeyen yolun dersi oyuncu için yolsuzdur (`null`).
 */
export function yolListelenirMi(icerik: TrainIcerigi, yolId: string): boolean {
  const y = icerik.manifest.yollar.find((x) => x.id === yolId);
  return !!y && icerik.dersler.get(y.kapanis)?.durum === 'yayinda';
}
export function oyuncuYolu(icerik: TrainIcerigi, yolId: string | null): string | null {
  return yolId !== null && yolListelenirMi(icerik, yolId) ? yolId : null;
}
