//
//  LFAEquipment.swift
//  CryptoHighway
//

import Foundation

// MARK: - Equipped Items Response
struct EquippedItemsResponse: Decodable {
    let data: [EquippedGameItem]
}

struct EquippedGameItem: Decodable, Identifiable, Equatable {
    let id: String
    let name: String
    let imageUrl: String
    let itemCode: String
    let equippedSlot: Int?
    let availableQuantity: Int
    let level: Int?

    var displayName: String {
        formatItemName(name, level: level ?? 0)
    }

    var tierInfo: TierDisplayInfo {
        TierDisplayInfo.from(internalLevel: level ?? 0)
    }

    private enum CodingKeys: String, CodingKey {
        case id, name, imageUrl, itemCode, equippedSlot, availableQuantity
        case level, currentLevel, itemLevel
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        name = try c.decode(String.self, forKey: .name)
        imageUrl = try c.decode(String.self, forKey: .imageUrl)
        itemCode = try c.decode(String.self, forKey: .itemCode)
        equippedSlot = try c.decodeIfPresent(Int.self, forKey: .equippedSlot)
        availableQuantity = (try? c.decode(Int.self, forKey: .availableQuantity)) ?? 1

        // Try multiple possible key names for level
        if let l = try? c.decode(Int.self, forKey: .level) {
            level = l
        } else if let l = try? c.decode(Int.self, forKey: .currentLevel) {
            level = l
        } else if let l = try? c.decode(Int.self, forKey: .itemLevel) {
            level = l
        } else if let s = try? c.decode(String.self, forKey: .level), let l = Int(s) {
            level = l
        } else {
            level = nil
        }
    }

    init(id: String, name: String, imageUrl: String, itemCode: String, equippedSlot: Int?, availableQuantity: Int, level: Int?) {
        self.id = id; self.name = name; self.imageUrl = imageUrl; self.itemCode = itemCode
        self.equippedSlot = equippedSlot; self.availableQuantity = availableQuantity; self.level = level
    }
}

// MARK: - Available Game Items Response
struct GameItemsResponse: Decodable {
    let data: [UserGameItem]
}

struct UserGameItem: Decodable, Identifiable {
    let id: String
    let name: String
    let imageUrl: String
    let itemCode: String
    let availableQuantity: Int
    let level: Int?

    var displayName: String {
        formatItemName(name, level: level ?? 0)
    }

    var tierInfo: TierDisplayInfo {
        TierDisplayInfo.from(internalLevel: level ?? 0)
    }

    private enum CodingKeys: String, CodingKey {
        case id, name, imageUrl, itemCode, availableQuantity
        case level, currentLevel, itemLevel
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        name = try c.decode(String.self, forKey: .name)
        imageUrl = try c.decode(String.self, forKey: .imageUrl)
        itemCode = try c.decode(String.self, forKey: .itemCode)
        availableQuantity = (try? c.decode(Int.self, forKey: .availableQuantity)) ?? 1

        // Try multiple possible key names for level
        if let l = try? c.decode(Int.self, forKey: .level) {
            level = l
        } else if let l = try? c.decode(Int.self, forKey: .currentLevel) {
            level = l
        } else if let l = try? c.decode(Int.self, forKey: .itemLevel) {
            level = l
        } else if let s = try? c.decode(String.self, forKey: .level), let l = Int(s) {
            level = l
        } else {
            level = nil
        }
    }

    init(id: String, name: String, imageUrl: String, itemCode: String, availableQuantity: Int, level: Int?) {
        self.id = id; self.name = name; self.imageUrl = imageUrl; self.itemCode = itemCode
        self.availableQuantity = availableQuantity; self.level = level
    }
}

// MARK: - Equip Request / Response
struct EquipItemRequest: Encodable {
    let userItemId: String
    let gameSlug: String
    let slot: Int
}

struct EquipItemResponse: Decodable {
    let data: EquippedGameItem
}

// MARK: - Item Stat Blueprints
enum ItemBlueprint: String, CaseIterable {
    case ultimateMaster = "ULTIMATE_MASTER"
    case apsMaster = "APS_MASTER"
    case omegatsuMaster = "OMEGATSU_MASTER"
    case fireMaster = "FIRE_MASTER"
    case atackMaster = "ATACK_MASTER"

    var statName: String {
        switch self {
        case .ultimateMaster: return "P1X Multiplier"
        case .apsMaster: return "APS Bonus Limit"
        case .omegatsuMaster: return "Omegatsu Multiplier"
        case .fireMaster: return "Fire Stack Limit"
        case .atackMaster: return "Combo Damage Bonus"
        }
    }

    var base: Double {
        switch self {
        case .ultimateMaster: return 20
        case .apsMaster: return 0
        case .omegatsuMaster: return 1
        case .fireMaster: return 0
        case .atackMaster: return 0
        }
    }

    var standardScaling: Double {
        switch self {
        case .ultimateMaster: return 5
        case .apsMaster: return 1
        case .omegatsuMaster: return 1
        case .fireMaster: return 1
        case .atackMaster: return 1
        }
    }

    var paragonScaling: Double {
        switch self {
        case .ultimateMaster: return 1
        case .apsMaster: return 1
        case .omegatsuMaster: return 1
        case .fireMaster: return 1
        case .atackMaster: return 1
        }
    }

    /// Final = Base + (min(level, 10) × standardScaling) + (max(0, level - 10) × paragonScaling)
    func computeStat(level: Int) -> Double {
        let lvl = max(0, level)
        let standard = Double(min(lvl, 10)) * standardScaling
        let paragon = Double(max(0, lvl - 10)) * paragonScaling
        return base + standard + paragon
    }

    static func from(itemCode: String) -> ItemBlueprint? {
        allCases.first { $0.rawValue == itemCode }
    }
}
