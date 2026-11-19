//
//  MarketQuoteData.swift
//  CryptoHighway
//
//  Created by Mahmut Özkan on 27.01.2026.
//

import Foundation

struct MarketQuoteData: Decodable {
    let tradePairId: String
    let side: String
    let quantity: Int
    let estimatedPrice: String
    let estimatedTotal: String
    let availableQuantity: Int
    let fills: [FillMarketQuote]?

    enum CodingKeys: String, CodingKey {
        case tradePairId = "techNetworkId"
        case side
        case quantity
        case estimatedPrice
        case estimatedTotal
        case availableQuantity
        case fills
    }
}

struct FillMarketQuote: Decodable {
    let price: String
    let quantity: Int
    let total: String
}

struct PriceInfoDisplayData {
    let rate: String
    let impact: String
    let minReceived: String
}
