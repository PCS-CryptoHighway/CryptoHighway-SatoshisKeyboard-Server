//
//  PairSnapshotData.swift
//  CryptoHighway
//
//  Created by Mahmut Özkan on 27.01.2026.
//

import Foundation

struct PairSnapshotData: Decodable {
    let tradePairId: String
    let baseItemName: String
    let quoteAsset: String
    let lastPrice: String?
    let volume24h: String?
    let priceChange24h: String?
    let high24h: String?
    let low24h: String?
    let bestBid: String?
    let bestAsk: String?
    let bids: [PairSnapshotBids]?
    let asks: [PairSnapshotBids]?
    let availableForSale: Int
    let availableForBuy: Int

    enum CodingKeys: String, CodingKey {
        case tradePairId = "techNetworkId"
        case baseItemName
        case quoteAsset
        case lastPrice
        case volume24h
        case priceChange24h
        case high24h
        case low24h
        case bestBid
        case bestAsk
        case bids
        case asks
        case availableForSale
        case availableForBuy
    }
}
struct PairSnapshotBids: Decodable {
    let price: String
    let quantity: Int
    let orderCount: Int
}
