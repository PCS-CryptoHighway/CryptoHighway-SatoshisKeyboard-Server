"""Mutasyon çapalarının içerik dosyasında TAM BİR kez geçtiğini sayar.
Çapası 0 ya da 2+ olan mutasyon yama uygulayamaz → karnede KANIT DEĞİL olur.
Bu betik koşudan ÖNCE çalıştırılır; runner'ın kendisi de assert eder."""
import os
import sys

KOK = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
DOSYA = os.path.join(KOK, 'src', 'content', 'duzen-defteri', 'duzen-defteri.icerik.ts')
s = open(DOSYA, encoding='utf-8').read()

HEDEFLER = {
    'M1': "export const ZINCIR_ESIGI = 25;",
    'M2': "  { sira: 2, kanal: 'RANK_SLICE', kanit: 'SIRALAMA', esik: SIRA_ESIGI, fiyat: null },",
    'M3': "bosDurumTR: 'Henüz düzen yok. İlk sıra yirmi beş kapanmış zincirde açılır.',\n    token: 'notr',",
    'M4': "(e) => e.itemCode === kayit.itemCode && e.seviye === kayit.seviye,",
    'M5': "const kanal = KANAL_DEFTERI.LFA_DROP;",
    'M6': "'You have not written an array yet. Carry something into a session, then ' +",
    'M7': "kareButcesiMs: 220,",
    'M8': "hedefAlaniPt: 44,\n    voiceOver: 'Empty socket. Opens the LFA path. Button.',",
    'M9': "  'preset', 'loadout', 'quick deploy', 'formation slot',",
    'M10': "export const SAYAC_ANAHTARI = 'array.chainCount';",
    'KONTROL': "trMetin: 'YENİDEN KUR',",
}

kusur = 0
for ad, capa in HEDEFLER.items():
    n = s.count(capa)
    print(f'{ad:8} {n}')
    if n != 1:
        kusur += 1
print('KUSUR', kusur)
sys.exit(1 if kusur else 0)
