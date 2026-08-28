#!/usr/bin/env python3
"""
KAPI ÇAĞRI DAĞILIMI — "bir kural bir yüzeyde çivili, ikizinde değil" avcısı.

    python3 tools/envanter/kapi-cagri-dagilimi.py [--tek-esik N]

═══ NEDEN VAR ═══════════════════════════════════════════════════════════════
Envanterin 471 açık kalemini tek tek ölçmek ölçeklenmiyor ve getirisi düşük:
2026-08-28'de ölçüldü — Tier-1'de kapatılan 9 kalemin **6'sı BAYAT**, 3'ü
gerçekti. Ve gerçek olanların ÜÇÜ DE aynı sınıftandı:

    bir kural bir yüzeyde çivili, İKİZİNDE değil.

Bu araç o sınıfı listeden değil KODDAN arar: export edilmiş kapı/predikat
fonksiyonlarının kaç ayrı dosyadan kullanıldığını sayar. Kullanımı **tek**
olan bir kapı, ikizi olan ama ikizinde sorulmayan bir kural olabilir.

Bu yolla bulunan gerçek kusur (2026-08-28): `getExcludedRewardUserIds` dört
dağıtım noktasında vardı, **Orders'ta yoktu** — bot/misafir Convergence
ödülü alıyor ve kazanan Order'ı değiştirebiliyordu.

═══ 🔴 ÖLÇÜLMÜŞ KÖR NOKTA — ve neden burada YAZILI ══════════════════════════
İlk yazımım `\bAD\s*\(` arıyordu ve `isAllowedEvent`i **KULLANIMSIZ** gösterdi.
Yanlıştı: kapı `.refine(isAllowedEvent, …)` ile **CALLBACK REFERANSI** olarak
geçiyor — parantezsiz. Yani araç, kuralın en yaygın ikinci kullanım biçimini
göremiyordu ve *"kural uygulanmıyor"* diye YALANCI bir bulgu üretecekti
([[feedback_yokluk_iddiasi]]: yokluk iddiası KAPSAM + YÖNTEM kanıtı ister).

⇒ Artık ÇAĞRI değil KULLANIM sayılır (parantezli/parantezsiz), ve `import`
satırları gövdeden AYRILIR: import etmek kullanmak değildir.

═══ 📐 HANGİ TARAMA ŞEKLİ İŞE YARIYOR — ÖLÇÜLDÜ (2026-08-28) ════════════════
Üç tarama şekli denendi ve üçünün de isabeti ölçüldü. Bir sonraki oturum
düşük-isabetli olanları YENİDEN denemesin diye buraya yazılıyor.

✅ **KURAL-BAZLI (bu araç).** Adı konmuş bir güvenlik predikatının
   kullanıcılarını say, sonra predikatın KENDİ belgesinin ilan ettiği
   "aile" ile farkını al. Üç turda üç gerçek bulgu:
     · `getExcludedRewardUserIds` → Orders ödül havuzu açığı
     · `isBlockedEitherWay`       → arkadaşlık isteği engellemeyi deliyordu
     · `transferUserItem`         → v3-exchange §4h rayı (flip engeli)
   Neden işliyor: predikatın belgesi aileyi ADIYLA yazıyor, yani "kim
   sormalıydı" sorusunun cevabı zaten kodda duruyor.

❌ **TABLO-BAZLI.** "Aynı Prisma modelini sorgulayan servislerden kimi
   koruma terimi taşıyor, kimi taşımıyor." 9 aday, **3 yalancı pozitif**:
   koruma bir yardımcıya çıkarılmış olabiliyor · aynı terim farklı amaçla
   kullanılıyor (`active:true` kademe ATAMADA var, sahip olunanı ÇİZERKEN
   yok — ve doğrusu bu) · ayrım başka bir terimle yapılıyor.

❌ **IDOR-BAZLI.** "`update`/`delete` where'inde sahiplik terimi yok."
   18 aday, **4/4 nokta kontrolü yalancı pozitif**. Sebep yapısal: bu depo
   sahipliği ARAMADA doğruluyor (`findUnique({ user_item_unique_user_item })`,
   kullanıcıya kapsamlı `assignment`, `etiketBul` 403) ve yazma sonra o
   satırın id'sini hedefliyor. Yani "where'de userId yok" bir SİNYAL DEĞİL.

⇒ Ders: **şeklin isabeti deponun DEYİMİNE bağlıdır.** Bir tarama şekli
   denenmeden "işe yarar" sayılmaz; isabeti ölçülür ve yazılır.

═══ ⚠ NE SÖYLEMEZ ══════════════════════════════════════════════════════════
**Fonksiyonun kullanılmaması, KURALIN uygulanmadığı anlamına GELMEZ.** Aynı
turda örneği çıktı: `isStorefrontDegraded` hiç kullanılmıyor ama kuralı
`/health` `getStorefrontAudit()` ile DOĞRUDAN uyguluyor.

⇒ Çıktı bir HÜKÜM değil, bir TRİYAJ SIRASIDIR. Kuralın nerede uygulandığı
elle okunur; damga elle vurulur.
"""
import re
import sys
import pathlib
from collections import defaultdict

KOK = pathlib.Path(__file__).resolve().parents[2]

KAPI = re.compile(
    r'export (?:async )?function '
    r'(is[A-Z]\w+|ensure\w+|assert\w+|\w*[Gg]uard\w*|\w*[Bb]ayrak\w*|'
    r'\w*Blocked\w*|can[A-Z]\w+|\w*Cizilebilir\w*|\w*Eligible\w*|get\w*Excluded\w*)\s*\('
)


def kodu_ayikla(src: str) -> str:
    bloksuz = re.sub(r'/\*[\s\S]*?\*/', lambda m: re.sub(r'[^\n]', ' ', m.group()), src)
    out = []
    for satir in bloksuz.split('\n'):
        i = satir.find('//')
        if i < 0:
            out.append(satir)
        else:
            once = satir[:i]
            out.append(satir if once.count("'") % 2 == 1 else once)
    return '\n'.join(out)


def main() -> int:
    esik = 1
    if '--tek-esik' in sys.argv:
        esik = int(sys.argv[sys.argv.index('--tek-esik') + 1])

    src = sorted((KOK / 'src').rglob('*.ts'))
    if not src:
        print('🔴 ÖLÇÜLEMEDİ: src/ altında .ts yok — kök yanlış olabilir')
        return 1

    kapilar: dict[str, str] = {}
    icerik: dict[str, str] = {}
    for p in src:
        k = kodu_ayikla(p.read_text(encoding='utf-8', errors='ignore'))
        icerik[str(p)] = k
        for m in KAPI.finditer(k):
            kapilar[m.group(1)] = str(p)

    if not kapilar:
        print('🔴 ÖLÇÜLEMEDİ: hiç kapı bulunamadı — desen bozulmuş olabilir')
        return 1

    kullanim: dict[str, list[str]] = defaultdict(list)
    for sp, k in icerik.items():
        govde = '\n'.join(l for l in k.split('\n') if not l.lstrip().startswith('import'))
        for ad, tanim in kapilar.items():
            if sp == tanim:
                continue
            if re.search(rf'\b{re.escape(ad)}\b', govde):
                kullanim[ad].append(sp)

    print(f'KAPI ÇAĞRI DAĞILIMI — {len(kapilar)} export edilmiş kapı\n')
    print('⚠ Çıktı bir HÜKÜM değil TRİYAJ SIRASIDIR: fonksiyonun kullanılmaması,')
    print('  KURALIN uygulanmadığı anlamına gelmez (kural satır içi olabilir).\n')

    sifir = sorted(a for a in kapilar if not kullanim[a])
    tek = sorted(a for a in kapilar if 0 < len(kullanim[a]) <= esik)

    print(f'── KULLANIMI SIFIR ({len(sifir)}) — ya ölü ya kuralı başka yerde ──')
    for a in sifir:
        print(f'   {a:34} {kapilar[a]}')
    print(f'\n── KULLANIMI ≤{esik} ({len(tek)}) — İKİZ YÜZEY RİSKİ ──')
    for a in tek:
        yer = ', '.join(x.split('/')[-1] for x in kullanim[a])
        print(f'   {a:34} → {yer}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
