/**
 * VERİ TAŞINABİLİRLİĞİ — GDPR m.20 / KVKK m.11 (KUŞAK 0.3, 2026-08-29)
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Gizlilik Politikası §10 bugün şunu VAAT EDİYOR:
 *   *"Request portability of the data you provided to us"* /
 *   *"bize sağladığınız verilerin taşınabilirliğini talep etme"*
 * ...ve karşılığında sunucuda **hiçbir mekanizma yoktu** (rapor 06 §D25
 * yanındaki regülasyon notu: `export`/`data-portability`/`download-my-data`
 * taramaları → 0 eşleşme). Talep gelseydi cevap elle yazılmış SQL olurdu.
 *
 * Bu, KATMAN 0.5.A'nın **2. ağırlığıdır**: bir iddianın doğru olup olmadığı.
 * Politika doğru; karşılığı yoktu.
 *
 * ═══ KAPSAM ELLE YAZILMAZ — ŞEMADAN TÜRER ════════════════════════════════
 * 🔴 Bu deponun kayıtlı dersi: **elle yazılan bir tablo listesi sessizce
 * küçülür.** `FKLESS_USER_TABLES` tam olarak öyle eksildi (23 modelden 22'si
 * listedeydi; `PurchaseIncident` unutulmuştu ve hesap silindikten sonra
 * oyuncunun kimliğiyle duruyordu).
 *
 * ⇒ Burada liste YOK. Kapsam her çağrıda **Prisma DMMF'den** türetilir:
 * kullanıcıya işaret eden bir sütun taşıyan HER model dışa aktarılır.
 * Yarın eklenen bir tablo, kimse dokunmadan kapsama girer.
 *
 * ═══ ÜÇ SINIR (yazılı, çünkü gizlenirse sessiz kayıp olur) ═══════════════
 * 1. **BAŞKASININ VERİSİ AKTARILMAZ.** Kapsam kullanıcının KENDİ kimlik
 *    sütunuyla eşleşen satırlardır. Bir DM'de karşı tarafın yazdığı gövde
 *    o kişinin verisidir; `senderId` filtresi onu doğal olarak dışarıda
 *    bırakır.
 * 2. **SIR AKTARILMAZ.** Jeton/parola/anahtar taşıyan alanlar maskelenir —
 *    dışa aktarma bir veri hakkıdır, kimlik bilgisi teslimi değil.
 * 3. **KESME GÖRÜNÜR OLUR.** Model başına satır tavanı var; tavana
 *    değilirse cevap bunu AÇIKÇA söyler. Sessiz kesme, "hepsi bu" ile
 *    "gerisi kesildi"yi aynı şekle sokardı ([[feedback_vakum_basari]]).
 */
import { Prisma } from '@prisma/client';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';

/**
 * Model başına satır tavanı.
 *
 * ⚠ SAYI UYDURULMADI: en kalabalık kullanıcı-başı tablo `AnalyticsEvent`;
 * tavan, tek bir oyuncunun bugüne kadarki toplam olay sayısının çok
 * üstünde tutuldu ki pratikte hiç değilmesin. Değilirse cevap söyler.
 */
export const EXPORT_SATIR_TAVANI = 50_000;

/**
 * MASKELENEN ALANLAR — desen, elle liste değil.
 *
 * Bir alan adı bunlardan birini içeriyorsa değeri `'[redacted]'` yazılır.
 * Desen olması önemli: yarın eklenen `pushToken` alanı kimse dokunmadan
 * maskelenir.
 */
export const SIR_DESENI = /(password|secret|token|apiKey|api_key|salt|hash|credential)/i;

/** Kimlik sütunu → bu satır kullanıcıya AİT demektir. */
interface KimlikSutunu {
  model: string;
  /** Prisma client üzerindeki delegate adı (`user` → `prisma.user`). */
  delege: string;
  sutunlar: string[];
}

/**
 * ŞEMADAN TÜRETİLEN KAPSAM.
 *
 * Bir sütun kullanıcıya işaret ediyor sayılır ki:
 *  (a) adı `userId`ise, YA DA
 *  (b) `User` tipinde bir ilişkinin dayanak sütunuysa (`relationFromFields`).
 *
 * (b) şarttır: `FriendRequest.requesterId` ya da `ChatMessage.senderId` gibi
 * sütunlar `userId` ADINI taşımaz ama aynı kişiyi gösterir. Adı kovalayan
 * bir kapsam onları kaçırırdı — ve bu deponun kaçırdığı tam olarak buydu
 * (`BarterItem.ownerId`, [[feedback_hatirlamak_mekanizma_degil]]).
 */
export function kapsamiCikar(): KimlikSutunu[] {
  const cikan: KimlikSutunu[] = [];
  for (const model of Prisma.dmmf.datamodel.models) {
    if (model.name === 'User') continue; // kullanıcının kendi satırı ayrı yazılır
    const sutunlar = new Set<string>();

    for (const f of model.fields) {
      if (f.kind === 'scalar' && f.name === 'userId') sutunlar.add(f.name);
      if (f.kind === 'object' && f.type === 'User') {
        for (const s of f.relationFromFields ?? []) sutunlar.add(s);
      }
    }
    if (sutunlar.size === 0) continue;

    cikan.push({
      model: model.name,
      delege: model.name.charAt(0).toLowerCase() + model.name.slice(1),
      sutunlar: [...sutunlar].sort(),
    });
  }
  return cikan.sort((a, b) => a.model.localeCompare(b.model));
}

/**
 * Sır taşıyan alanları maskeler; şekli KORUR (alan kaybolmaz, değeri gider).
 *
 * BigInt → ondalık dize (2026-09-29): `EconomyMutation.deltaKeyUnits` (M3) gibi
 * BigInt sütunlar `JSON.stringify`ı düşürüyordu. Uçtan giden gövde bunu
 * `core/config/json` yamasıyla zaten dizeye çeviriyor; çıktı artık o yamaya
 * bağlı değil — makine-okunur kopya (m.20) servisin kendi sözleşmesidir.
 */
function sirlariMaskele(satir: Record<string, unknown>): Record<string, unknown> {
  const cikti: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(satir)) {
    cikti[k] = SIR_DESENI.test(k) && v != null ? '[redacted]' : typeof v === 'bigint' ? v.toString() : v;
  }
  return cikti;
}

export interface DataExport {
  /** Sözleşme sürümü — istemci/denetçi neyin şeklini beklediğini bilir. */
  sema: 1;
  uretildi: string;
  userId: string;
  /** Kapsanan model sayısı — kapsam DARALIRSA burada görünür. */
  kapsananModel: number;
  /** Tavana değen modeller; boş değilse dışa aktarma TAM DEĞİLDİR. */
  kesilen: string[];
  hesap: Record<string, unknown> | null;
  tablolar: Record<string, Record<string, unknown>[]>;
}

/**
 * Bir kullanıcının tüm verisini toplar.
 *
 * ⚠ SALT-OKUR. Hiçbir satır yazmaz/silmez.
 */
export async function exportUserData(userId: string): Promise<DataExport> {
  const kapsam = kapsamiCikar();
  const tablolar: Record<string, Record<string, unknown>[]> = {};
  const kesilen: string[] = [];

  const hamHesap = await prisma.user.findUnique({ where: { id: userId } });
  const hesap = hamHesap
    ? sirlariMaskele(hamHesap as unknown as Record<string, unknown>)
    : null;

  for (const k of kapsam) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const delege = (prisma as any)[k.delege];
    if (!delege?.findMany) continue; // DMMF'de var, client'ta yok → atla

    const where =
      k.sutunlar.length === 1
        ? { [k.sutunlar[0]]: userId }
        : { OR: k.sutunlar.map(s => ({ [s]: userId })) };

    // Tavan + 1 çekilir: "tam tavan kadar" ile "tavanı aştı" ayırt edilsin.
    const satirlar: Record<string, unknown>[] = await delege.findMany({
      where,
      take: EXPORT_SATIR_TAVANI + 1,
    });

    if (satirlar.length === 0) continue; // boş tablo cevabı şişirmez
    if (satirlar.length > EXPORT_SATIR_TAVANI) {
      kesilen.push(k.model);
      satirlar.length = EXPORT_SATIR_TAVANI;
    }
    tablolar[k.model] = satirlar.map(sirlariMaskele);
  }

  logger.info('user.export.done', {
    userId,
    kapsananModel: kapsam.length,
    doluTablo: Object.keys(tablolar).length,
    kesilen: kesilen.length,
  });

  return {
    sema: 1,
    // Zaman damgası ISO — hangi ana ait olduğu okunabilsin.
    uretildi: new Date().toISOString(),
    userId,
    kapsananModel: kapsam.length,
    kesilen,
    hesap,
    tablolar,
  };
}
