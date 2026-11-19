//
//  Destek.swift — 1.3 KAYNAĞI DEĞİL.
//
//  Kopyalanan modeller (UserItem, LFAEquipment) hesaplanan özelliklerinde 1.3'ün
//  SwiftUI'ye bağlı `ItemTier.swift` dosyasındaki iki adı kullanır. Çözme (Decodable)
//  bunlara dokunmaz; modeller AYNEN derlensin diye yalnız adlar burada durur.
//

import Foundation

struct TierDisplayInfo {
    let internalLevel: Int
    static func from(internalLevel: Int) -> TierDisplayInfo { TierDisplayInfo(internalLevel: internalLevel) }
}

func formatItemName(_ name: String, level: Int) -> String { name }
