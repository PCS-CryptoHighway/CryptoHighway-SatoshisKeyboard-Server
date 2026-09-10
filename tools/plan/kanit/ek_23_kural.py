# -*- coding: utf-8 -*-
"""PK-surec-16: eski 23 sahipsiz yüzeye kural — her kural, kapsamı ÖLÇÜLMÜŞ bir nöbete bağlı.

Kapsam ölçümleri (2026-09-10):
  three_senses.py     → SES çağrısı olan her .swift (ölçülen SES siteleri parantezde)
  uc_duyu_guard       → kanıt rengi çizen *Host.swift (17 host · 4 kapsamda; DoctrineInvestitureHost İÇİNDE)
  altin_yasasi_guard  → brandGold/tier çizen her .swift; allow satırı yoksa KIRMIZI
  rdl_benimseme_guard → ham .easeInOut/.spring + Color(hex:) cırcırı, tüm .swift
  rdl_alert_guard     → sistem .alert( mandalı (View/Components/NewComponents)
  karar_yuku_guard    → yuzeyler.json sinif==dialog adet
  muhur_envanter_guard→ her yüzey ya ÇAĞRILIR ya tarihli MÜHÜR taşır
  cover_cikis_guard   → fullScreenCover görünür çıkış
  sim_cercevesi_guard → rota gövdeleri + EMSAL TpSlSheet (`trade.tpsl.simNote`)
  strings_doctor --strict → her .swift'in metni (C8/C9/C12/C14)
  bos_durum_altin_standart_guard → yalnız EmptyListView/emptyState kullananlar (23'ün HİÇBİRİ değil — iddia edilmedi)
"""
import io
import json
import os

P = os.path.expanduser("~/.claude/plans/piksel/anayasa-ek.json")
d = json.loads(io.open(P, encoding="utf-8").read())
AN = "piksel/yuzeyler.json `an` alanı (yüzey turu 2026-09-07)"
STR = "tools/i18n/strings_doctor.py --strict"
RDL = "rdl_benimseme_guard"
MUH = "muhur_envanter_guard"
FEEL = "tools/feel/three_senses.py"

K = []


def k(id_, sinif, ad, dosya, kural, gerekce, ihlal, kapi, kaynak_ek=()):
    K.append({
        "id": id_, "sinif": sinif, "kural": f"{ad}: {kural}", "gerekce": gerekce,
        "kapsam": f"CryptoHighway/{dosya}",
        "ihlalNasilGorunur": ihlal, "denetlenebilir": True, "mevcutKapi": kapi, "tekrar": 1,
        "kaynaklar": [AN, *kaynak_ek], "kaynakSayisi": 1 + len(kaynak_ek),
    })


k("GEREK-EK-0011", "gorsel", "AcceptOrRejectSheet", "Components/Trade/AcceptOrRejectSheet.swift",
  "gelen isteği KABUL ve RET diye iki net butonla karara bağlar; gizli üçüncü sonuç yoktur. Ses ve dokunuş "
  "aynı koşuldan verilir; metin sözlükten; süre/renk icat edilmez.",
  "Karar yüzeyi belirsizlik taşımaz. SES siteleri ölçüldü: 2.",
  "Oyuncu 'ne olacak' bilmeden dokunur; ya da ses var dokunuş yok.",
  f"{FEEL} · {STR} · {RDL}")
k("GEREK-EK-0012", "gorsel", "BarbellToggleCard#alert", "Components/Signal/BarbellToggleCard.swift",
  "Barbell'i kapatmanın bedeli (açık pozisyonlar kapanır) tam o anda yazılıdır ve iptal mümkündür. Bu sistem "
  "`.alert` mandaldaki sayıya dâhildir: yeni bir sistem alert'i doğamaz; RDL'e dönüştüğü gün taban düşer.",
  "PK-gorsel-05 alert mandalı; bedel gizlenemez.",
  "Oyuncu pozisyonlarının kapanacağını sonradan öğrenir; ya da markasız bir iOS kutusu daha doğar.",
  f"rdl_alert_guard · {STR}")
k("GEREK-EK-0013", "gorsel", "CoinSelectSheet", "View/Main/Pro/ProView.swift",
  "PRO halkasında izlenecek coin tek dokunuşla seçilir; liste yormaz (3 coin kapsamı sabit: BTC/ETH/SOL). "
  "Metin sözlükten; süre/renk icat edilmez.",
  "Live Price Scope: BTC/ETH/SOL sabit; 3-coin kapsam nöbeti (0.14).",
  "Listeye dördüncü coin ya da ham İngilizce satır girer.",
  f"{STR} · {RDL}")
k("GEREK-EK-0014", "surec", "CryptoMarketEquipSection#dialog", "Components/LFAGame/CryptoMarketEquipSection.swift",
  "ULAŞILAMAZDIR (187 satırlık struct yalnız kendi dosyasında bildiriliyor) ve mühürlüdür. Canlanırsa dialog "
  "sözleşmesi (sebep + ilerleten aksiyon + tek dokunuş çıkış) ve karar yükü nöbeti aynı commit'te uygulanır.",
  "Mühür envanteri: her yüzey ya çağrılır ya mühürlenir; karar yükü dialog adedini sayar.",
  "Ölü ekran sessizce canlanır ve kimse kural aramaz.",
  f"{MUH} · karar_yuku_guard")
k("GEREK-EK-0015", "doktrin", "DoctrineInvestitureHost", "Components/Identity/DoctrineInvestitureHost.swift",
  "doktrin hattı KUŞANILDIĞI saniyede duruş, renk, ses ve felsefe tek anda giyilir; kuşanma KAZANILIR "
  "(etkinlik/rank), kanıt rengi yalnız bu yüzden vardır; göz + kulak + dokunuş aynı koşuldan.",
  "altin_yasasi_allow KAZANILDI satırı (0,1,0); uc_duyu kapsamında (kanıt rengi çizen host).",
  "Kuşanma sessiz ya da dokunuşsuz olur; ya da satın alınan bir hat kanıt rengiyle basılır.",
  f"uc_duyu_guard · altin_yasasi_guard · {FEEL}",
  ("tools/numbers/altin_yasasi_allow.txt:59",))
k("GEREK-EK-0016", "gorsel", "DojoGateView#cover", "View/Main/Games/FightArena/DojoGateView.swift",
  "kata merdivenindeki bout tam ekran açılır; ödül tablosu ÖNCEDEN görülmüştür, sürpriz ve zamanlayıcı "
  "baskısı yoktur; 'S' bandı dövüşle KAZANILIR; tam ekran kapak görünür çıkış taşır; ses + dokunuş aynı koşuldan.",
  "altin_yasasi_allow KAZANILDI (2,1,3); cover çıkış nöbeti; SES siteleri 2. Sahte kıtlık yok.",
  "Bout'a geri sayım ya da 'son şans' dili girer; kapaktan çıkış yolu yok.",
  f"cover_cikis_guard · altin_yasasi_guard · {FEEL}",
  ("tools/numbers/altin_yasasi_allow.txt:85",))
k("GEREK-EK-0017", "doktrin", "IdentityClaimCeremonyHost", "Components/Identity/IdentityClaimCeremonyHost.swift",
  "Omegatsu tanığından sonra isim hakkının KAZANILDIĞI törenle bildirilir; hak SUNUCUDA durur, cihaz karar "
  "vermez; tören kanıt rengi çizmez (ölçüldü: 0), metin sözlükten; yüzey çağrılır ya da mühürlenir.",
  "Hak sunucuda; uc_duyu kapsam dışı (altın çizmiyor) — ölçüm 2026-09-10.",
  "Cihaz kendi başına hak verir; ya da tören ham İngilizce konuşur.",
  f"{STR} · {RDL} · {MUH}")
k("GEREK-EK-0018", "doktrin", "IdentityRevealHost", "Components/Identity/IdentityRevealHost.swift",
  "zirvenin ardından sahip olunmayan doktrin hattıyla BASKISIZ tanışma: geri sayım yok, kıtlık dili yok, "
  "satın alma düğmesi yok; ses + dokunuş aynı koşuldan.",
  "Sahte kıtlık yok · whale-avı yok. SES siteleri 3.",
  "Tanışma ekranına 'sınırlı süre' ya da fiyat girer.",
  f"{FEEL} · {STR} · {RDL}")
k("GEREK-EK-0019", "dil", "Image_TextSheet", "Components/Common/Image+TextSheet.swift",
  "sonuç tek görsel + tek cümleyle söylenir; başarı ile hata AYNI dilden konuşur (ton değişmez, suçlamaz); "
  "metin sözlükten.",
  "Dil tonu — integrity; sonuç yüzeyi ikinci bir dil açmaz.",
  "Hata cümlesi başarı cümlesinden farklı bir sesle (suçlayıcı/İngilizce) gelir.",
  f"{STR} · {RDL}")
k("GEREK-EK-0020", "dil", "InfoCloseSheet", "Components/Common/InfoCloseSheet.swift",
  "toplanacak bir şey olmadığı sakin bir bilgi kartıyla söylenir; boş sonuç sessizlikle geçiştirilmez; "
  "metin sözlükten.",
  "ZERO LAW: boş durum konuşur. (EmptyListView primitifi kullanmıyor — bos_durum nöbeti bu dosyayı GÖRMEZ, iddia edilmedi.)",
  "Oyuncu boş bir kartla baş başa kalır.",
  f"{STR} · {RDL}")
k("GEREK-EK-0021", "gorsel", "IntervalsSheet", "Components/CryptoMarket/IntervalsSheet.swift",
  "grafik zaman aralıkları oyuncu tarafından seçilir; seçim ÇOKLU ve geri alınabilirdir; metin sözlükten; "
  "süre/renk icat edilmez.",
  "Kontrol oyuncuda; geri alınamayan ayar yoktur.",
  "Bir aralık seçildikten sonra çıkarılamaz.",
  f"{STR} · {RDL}")
k("GEREK-EK-0022", "gorsel", "LFAItemEquipSection#dialog", "Components/LFAGame/LFAItemEquipSection.swift",
  "dokunulan slot için 'değiştir / çıkar' sorulur, slot numarası BAŞLIKTA durur; dialog bir onaydır, menü "
  "değil; LFA mekaniğine (combo/drop/tier) dokunmaz.",
  "karar_yuku dialog sözleşmesi; LFA DONUK.",
  "Yanlış slota basılır; ya da dialog üçüncü bir seçenek büyütür.",
  f"karar_yuku_guard · {STR}")
k("GEREK-EK-0023", "gorsel", "MarketAttackOverlay", "Components/Animations/MarketAttackOverlay.swift",
  "emrin geçtiği an yön (Long/Short) ve kaldıraçla bir SALDIRI olarak çizilir; overlay dokunuş almaz, karar "
  "vermez; hareket RDL token'ından gelir, `repeatForever` yok; ses/dokunuş bu dosyada DEĞİL çağıranda "
  "(ölçüldü: 0 SES sitesi).",
  "Overlay bilgi katmanıdır; süre icat edilmez (rdl_benimseme cırcırı).",
  "Overlay ham `.easeInOut(duration:)` ile kendi süresini yazar; ya da dokunuş yakalar.",
  f"{RDL} · {MUH}")
k("GEREK-EK-0024", "gorsel", "OrderContributionToastHost", "Components/Animations/OrderContributionToastHost.swift",
  "emeğin Order'ı beslediği 'ORDER +N' birikimi momentumla gösterilir, her vuruşta değil; kanıt rengi çizmez "
  "(ölçüldü 0); metin sözlükten; çağrılır ya da mühürlenir.",
  "Ryu etkisi/Order aidiyeti; toast gürültü değildir.",
  "Her vuruşta toast; ya da toast altın kanıt rengine bürünür.",
  f"{STR} · {RDL} · {MUH}")
k("GEREK-EK-0025", "compliance", "PriceInfoSheet", "NewComponents/Sheets/PriceInfoSheet.swift",
  "takasın gerçek maliyeti üç ayrı satırla yazılır: kur · fiyat etkisi · en az alınacak miktar; iki etiketi "
  "kodun hesabını doğru tarif eder (3.9 dersi); para dili kanon (PK-dil-11); metin sözlükten.",
  "3.9: etiketler kodun hesabını YANLIŞ tarif ediyordu. SIMULATED çerçevesi bu sheet'te NÖBETSİZ (sim_cercevesi yalnız rota gövdesi) — açık borç, iddia edilmedi.",
  "Etiket hesabı yalan söyler; ya da ham İngilizce girer.",
  f"{STR} · {RDL}")
k("GEREK-EK-0026", "compliance", "PriceSheet", "NewComponents/Sheets/PriceSheet.swift",
  "emrin fiyatı ve vadesi görünür; 'Use Market' ile piyasaya teslim olmak açık bir seçenektir; metin "
  "sözlükten; süre/renk icat edilmez. SIMULATED çerçevesi PK-compliance-31'de AÇIK borçtur (nöbeti yok).",
  "Emir yüzeyi gizli varsayılan taşımaz.",
  "Vade varsayılanı sessizce değişir; ya da 'Use Market' gizlenir.",
  f"{STR} · {RDL}")
k("GEREK-EK-0027", "doktrin", "PurchaseAscensionHost", "Components/Animations/PurchaseAscensionHost.swift",
  "ödenen paranın güce döndüğü an fiziksel olarak yaşatılır (ışık sütunu taahhüt boyutuyla ölçeklenir) ama "
  "SATIN ALINAN ≠ KAZANILAN: kanıt rengi (brandGold/tier) ÇİZİLMEZ (ölçüldü: gerçek kullanım 0, allow "
  "satırı yok — eklenirse nöbet kırmızı); ses + dokunuş aynı koşuldan.",
  "Kazanılan ≠ satın alınan görsel dili; SES sitesi 1.",
  "Satın alma törenine altın kanıt rengi girer.",
  f"altin_yasasi_guard · {FEEL}")
k("GEREK-EK-0028", "gorsel", "PurchaseAscensionOverlay", "Components/Animations/PurchaseAscensionHost.swift",
  "taç giyme töreninin ışık sütunu, ışın burst'ü ve tacı bu katmanda çizilir; dokunuş almaz; kanıt rengi "
  "çizmez; tören keserse katman kalmaz (yaşam döngüsü); süre RDL token'ından.",
  "Overlay yaşam döngüsü (repeatForever'a onDisappear); satın alınan altın alamaz.",
  "Katman ekranda asılı kalır; ya da altın ışık.",
  f"altin_yasasi_guard · {RDL}")
k("GEREK-EK-0029", "gorsel", "SearchAndFavoritesSheet", "Components/CryptoMarket/SearchAndFavoritesSheet/SearchAndFavoritesSheet.swift",
  "sembol aranır ve favoriler oyuncu tarafından kurulur; favori yokken boşluk ne yapılacağını söyler; metin "
  "sözlükten. (Boş durum primitifi `EmptyListView` kullanılmıyor — bos_durum nöbeti görmez; açık.)",
  "ZERO LAW; kontrol oyuncuda.",
  "Favori yokken sessiz beyaz alan.",
  f"{STR} · {RDL}")
k("GEREK-EK-0030", "gorsel", "SelectPairSheet", "NewComponents/Sheets/SelectPairSheet.swift",
  "işlem çifti görseli ve 24s değişimiyle seçilir; hata hâlinde 'Try Again' elinin altındadır; metin sözlükten; "
  "3-coin kapsamı dışına çift girmez.",
  "Hata yolu görünür; kapsam sabit.",
  "Hata hâlinde boş liste; ya da kapsam dışı çift.",
  f"{STR} · {RDL}")
k("GEREK-EK-0031", "doktrin", "SignalLeaderboardSheet", "Components/Signal/SignalLeaderboardSheet.swift",
  "streak tahtasında YALNIZ oyuncunun kendi satırı kuşandığı doktrinin renginde yanar ('bu benim'); başka "
  "satır o rengi almaz; kanıt rengi (brandGold) çizilmez (ölçüldü 0); ses + dokunuş aynı koşuldan; FACT sayılar kısaltılmaz.",
  "Kendi satırın sabit (1.4); SES sitesi 1.",
  "Başkasının satırı senin renginde; ya da sıra numarası kısaltılır.",
  f"{FEEL} · {STR} · {RDL}")
k("GEREK-EK-0032", "surec", "StoreItemMarketBuyModal", "NewComponents/Sheets/StoreItemMarketBuyModal.swift",
  "ULAŞILAMAZDIR (gövde `EmptyView()`, dış referans 0) ve mühürlüdür (Apple anti-fraud gerekçesi); canlanırsa "
  "önce mühür kalkar, sonra para yüzeyi kuralları (SIMULATED çerçevesi · para dili kanonu) aynı commit'te.",
  "Mühür envanteri; ölü para yüzeyi sessiz canlanamaz.",
  "Modal bir gün sessizce içerik kazanır ve kimse uyum kuralı aramaz.",
  MUH)
k("GEREK-EK-0033", "compliance", "TpSlSheet", "Components/CryptoMarket/TpSlSheet.swift",
  "bekleyen emir için TP/SL formu SIMULATED beyanı taşır (`trade.tpsl.simNote` — sim_cercevesi nöbetinin "
  "EMSALİ; bu anahtar sökülürse dedektör körlük ilan eder); alanların KAPALI olması backend gövdeyi okumadığı "
  "sürece sürer (18.7 / PK-compliance-10 açık) ve oyuncuya SÖYLENİR; metin sözlükten.",
  "sim_cercevesi EMSAL_ANAHTARLI = TpSlSheet.swift; Kod Canlıda ≠ Canlıda Çalıştı (TP/SL 0/673).",
  "Beyan sökülür; ya da kapalı alan çalışıyormuş gibi durur.",
  f"sim_cercevesi_guard · {STR}")

assert len(K) == 23, len(K)
mevcut = {x["id"] for x in d["kurallar"]}
yeni = [x for x in K if x["id"] not in mevcut]
d["kurallar"] += yeni
d["hamKalem"] = len(d["kurallar"])
d["tekil"] = len(d["kurallar"])
d["neden"] += " · 2026-09-10 (2): eski 23 sahipsiz yüzeye de kural — her biri kapsamı ÖLÇÜLMÜŞ bir nöbete bağlı (ölçümler bu betiğin başlığında: ek_23_kural.py)."
io.open(P, "w", encoding="utf-8").write(json.dumps(d, ensure_ascii=False, indent=2) + "\n")
print("eklendi:", len(yeni), "→ toplam ek kural:", len(d["kurallar"]))
