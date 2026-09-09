/**
 * DAĞITIM HÜKMÜ — "kapı açık mı" ile "kapıdan girilebiliyor mu" AYRI iki soru.
 * (indeks:11.4, 2026-09-09)
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN AYRI BİR DOSYA
 *
 * Kaynak plan (`10-pazarlama-oyuncu-bulma-plani.md` §1.6) TestFlight halka
 * açık linkini *"planın kaçırdığı EN BÜYÜK hamle"* diye adlandırıyor. Ölçüm
 * (2026-09-09) planı çürüttü: link **zaten açık** (`CryptoTesters`, tavansız)
 * ve 10 geçerli build atanmış. Kaçırılan hamle değil, **DEFTERE YAZILMAMIŞ**
 * bir hamleydi.
 *
 * 🔴 AMA AÇIK LİNK, GİRİLEBİLİR KAPI DEMEK DEĞİLDİR. TestFlight build'leri
 * **90 günde dolar**. Gruba atanmış build'lerin hepsi dolarsa link ayakta
 * kalır ama "şu anda tester kabul edilmiyor" der — ve bu SESSİZDİR: ASC'de
 * hiçbir uyarı çıkmaz, link hâlâ geçerli görünür. O anda siteye link konmuş
 * olsaydı, gelen oyuncu boş bir kapıya gelirdi.
 *
 * Bir alanın VAR olması onun anlamlı olduğu anlamına gelmez
 * ([[feedback_var_olmak_anlamli_degil]]). Bu yüzden hüküm iki terimden okunur:
 * link açık MI **ve** geçerli build var MI.
 *
 * Fonksiyon SAF: ağ yok, tarih yok, IO yok. Böylece mutasyonla sınanabilir —
 * ağa bağlı bir kural, sınanmayan bir kuraldır.
 */

/** Bir beta grubunun hükme giren alanları (ASC `betaGroups` alt kümesi). */
export interface BetaGrubu {
  name: string;
  isInternalGroup: boolean;
  publicLinkEnabled: boolean;
  /** Gruba ATANMIŞ, SÜRESİ DOLMAMIŞ build sayısı. */
  gecerliBuild: number;
}

export type DagitimDurumu =
  | 'ACIK_VE_GIRILEBILIR'
  | 'ACIK_AMA_GIRILEMEZ'
  | 'KAPALI'
  | 'OLCULEMEDI';

export interface DagitimHukmu {
  durum: DagitimDurumu;
  /** Hükmü ANLATIR — kapı yalnız "hayır" demez, NİYE dediğini söyler. */
  neden: string;
  /** Süreç çıkış kodu: 0 sağlıklı, 1 müdahale gerekir. */
  cikis: 0 | 1;
}

/**
 * @param gruplar ASC'den okunan beta grupları. `null` = ÖLÇÜLEMEDİ
 *   (uç 401/403 döndü); boş dizi = ölçüldü ve hiç grup yok. İkisi AYRI
 *   şeydir ve aynı hükmü almazlar.
 */
export function dagitimHukmu(gruplar: BetaGrubu[] | null): DagitimHukmu {
  if (gruplar === null) {
    return {
      durum: 'OLCULEMEDI',
      neden:
        'Beta grupları OKUNAMADI. Bu bir "kapalı" raporu DEĞİLDİR: '
        + 'bakamamak ile kapalı olmak aynı şey değildir.',
      cikis: 1,
    };
  }

  const dis = gruplar.filter(g => !g.isInternalGroup);
  const acik = dis.filter(g => g.publicLinkEnabled);

  if (acik.length === 0) {
    return {
      durum: 'KAPALI',
      neden:
        `${dis.length} dış grubun hiçbirinde halka açık link YOK. Kaynak plan `
        + 'bunu "planın kaçırdığı EN BÜYÜK hamle" diye adlandırıyor: 10.000 '
        + 'kişilik dış test limiti, sitenin vaat ettiği "ilk 10.000 kullanıcı" '
        + 'sayısıyla birebir aynıdır.',
      cikis: 1,
    };
  }

  const olu = acik.filter(g => g.gecerliBuild === 0);
  if (olu.length > 0) {
    return {
      durum: 'ACIK_AMA_GIRILEMEZ',
      neden:
        `Halka açık link duruyor ama ${olu.map(g => g.name).join(' · ')} `
        + 'grubuna süresi dolmamış build ATANMAMIŞ. TestFlight build\'leri 90 '
        + 'günde dolar ve bu düşüş SESSİZDİR: link geçerli görünür, oyuncu '
        + '"şu anda tester kabul edilmiyor" ekranına düşer. Linkin reklamı '
        + 'yapılıyorsa gelen kişi BOŞ KAPIYA gelir.',
      cikis: 1,
    };
  }

  const enAz = Math.min(...acik.map(g => g.gecerliBuild));
  return {
    durum: 'ACIK_VE_GIRILEBILIR',
    neden:
      `${acik.length} dış grupta halka açık link AÇIK ve her birinde en az `
      + `${enAz} geçerli build var — kapı hem açık hem girilebilir.`,
    cikis: 0,
  };
}
