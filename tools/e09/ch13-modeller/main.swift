//
//  main.swift — E09 çözücü. 1.3 istemcisinin (ch-repos/CryptoHighwayIOS 36f8aff3)
//  modelleriyle sunucu yanıt örneklerini çözer; çözülemeyen her dosya bir hatadır.
//
//  Zarf yapıları 1.3'ten AYNEN: Service/BackendService/MarketPlace/MarketPlaceService.swift:11-43,
//  Service/BackendService/PositionsService.swift:11-16. Çözücü ayarı 1.3 `APIClient.decoder`
//  ile aynı sonuç verir: modellerde `Date` alanı yok, anahtar stratejisi varsayılan.
//
//  Kullanım:  coz <klasör>            her dosya ÇÖZÜLMELİ ve `pairs*` listelerinde coin çifti OLMAMALI
//             coz --kirik <klasör>    her dosya DÜŞMELİ     (çözülen dosya = hata; çözücü boş değil kanıtı)
//
//  Coin çifti sayımı niye ayrı: 1.3 `PairData` coin çiftini ÇÖZER (`minQuantity` tamsayı gelir),
//  yani çözme hatası süzgecin yokluğunu göstermez. Kırık bir adım sonradır: oyuncu çifte dokunur,
//  defter METİN adetle gelir ve düşer. Listedeki her coin çifti o düşüşün kapısıdır ⇒ sayılır.
//
//  Dosya adı → model:  pairs* · snapshot* · quote* · emir-limit* · emir-market* · pozisyon*
//                      · envanter* ([UserItem]) · kusanilan* (EquippedItemsResponse)
//

import Foundation

struct GetPairsResponse: Decodable {
    let data: [PairData]
}

struct GetPairSnapshotResponse: Decodable {
    let data: PairSnapshotData
}

struct GetMarketQuoteResponse: Decodable {
    let data: MarketQuoteData
}

struct BuyAnItemResponse: Decodable {
    let data: BuyAnItemData
}

struct MarketPlaceCreateOrderResponse: Decodable {
    let data: MarketPlaceOrderData
}

struct PositionsResponse: Decodable {
    let data: [Position]
    let limit: Int?
    let cursor: String?
    let count: Int
}

struct UserItemsResponse: Decodable {
    let data: [UserItem]
}

/// 1.3 KAYNAĞI DEĞİL — ölçüm sondası: çift listesindeki coin çiftlerini sayar.
struct CoinSondasi: Decodable {
    struct Cift: Decodable {
        let id: String
        let coinSymbol: String?
        let minQuantityCoin: String?
    }
    let data: [Cift]
}

func coinCiftleri(_ veri: Data) -> [String] {
    guard let s = try? JSONDecoder().decode(CoinSondasi.self, from: veri) else { return [] }
    return s.data.filter { $0.coinSymbol != nil || $0.minQuantityCoin != nil }.map { $0.coinSymbol ?? $0.id }
}

func coz(_ ad: String, _ veri: Data) throws {
    let d = JSONDecoder()
    if ad.hasPrefix("pairs") { _ = try d.decode(GetPairsResponse.self, from: veri) }
    else if ad.hasPrefix("snapshot") { _ = try d.decode(GetPairSnapshotResponse.self, from: veri) }
    else if ad.hasPrefix("quote") { _ = try d.decode(GetMarketQuoteResponse.self, from: veri) }
    else if ad.hasPrefix("emir-limit") { _ = try d.decode(MarketPlaceCreateOrderResponse.self, from: veri) }
    else if ad.hasPrefix("emir-market") { _ = try d.decode(BuyAnItemResponse.self, from: veri) }
    else if ad.hasPrefix("pozisyon") { _ = try d.decode(PositionsResponse.self, from: veri) }
    else if ad.hasPrefix("envanter") { _ = try d.decode(UserItemsResponse.self, from: veri) }
    else if ad.hasPrefix("kusanilan") { _ = try d.decode(EquippedItemsResponse.self, from: veri) }
    else { throw NSError(domain: "e09", code: 1, userInfo: [NSLocalizedDescriptionKey: "model eşlemesi yok"]) }
}

var argumanlar = Array(CommandLine.arguments.dropFirst())
let kirikBekle = argumanlar.first == "--kirik"
if kirikBekle { argumanlar.removeFirst() }
guard let klasor = argumanlar.first else {
    print("kullanım: coz [--kirik] <klasör>")
    exit(64)
}

let adlar = ((try? FileManager.default.contentsOfDirectory(atPath: klasor)) ?? [])
    .filter { $0.hasSuffix(".json") }
    .sorted()
var hata = 0
var coinCifti = 0
var ciftListesi = 0
for ad in adlar {
    do {
        let veri = try Data(contentsOf: URL(fileURLWithPath: klasor).appendingPathComponent(ad))
        try coz(ad, veri)
        if kirikBekle {
            hata += 1
            print("HATA  \(ad): çözüldü ama düşmesi bekleniyordu")
        } else {
            print("ÇÖZÜLDÜ  \(ad)")
            if ad.hasPrefix("pairs") {
                ciftListesi += 1
                let coinler = coinCiftleri(veri)
                coinCifti += coinler.count
                if !coinler.isEmpty { print("COIN ÇİFTİ  \(ad): \(coinler.joined(separator: " "))") }
            }
        }
    } catch let e as DecodingError {
        if kirikBekle {
            print("DÜŞTÜ  \(ad): \(e)".prefix(220))
        } else {
            hata += 1
            print("HATA  \(ad): \(e)".prefix(400))
        }
    } catch {
        hata += 1
        print("HATA  \(ad): \(error.localizedDescription)")
    }
}
if kirikBekle {
    print("kirik (coin ağı şekilleri, 1.3 çözememeli): dosya = \(adlar.count) · düşen = \(adlar.count - hata) · hata = \(hata)")
    exit(hata == 0 ? 0 : 1)
}
print("ornekler (1.3'e giden yanıtlar): dosya = \(adlar.count) · hata = \(hata)")
print("1.3 çift listesinde coin çifti: liste = \(ciftListesi) · coin çifti = \(coinCifti)")
if ciftListesi == 0 {
    print("ÖLÇÜLMEDİ: `pairs*` örneği yok — süzgeç ölçülemez")
    exit(2)
}
exit(hata == 0 && coinCifti == 0 ? 0 : 1)
