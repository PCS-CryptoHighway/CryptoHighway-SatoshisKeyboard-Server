//
//  PairData.swift
//  CryptoHighway
//
//  Created by Mahmut Özkan on 26.01.2026.
//

import Foundation

struct PairData: Decodable, Identifiable, Equatable {
    let id: String
    let baseItemId: String
    let baseItemName: String
    let baseItemImageUrl: String
    let quoteAsset: String
    let quoteItemId: String?
    let quoteItemName: String?
    let quoteItemImageUrl: String?
    let status: String
    let minQuantity: Int
    let lastPrice: String?
    let volume24h: String
    let priceChange24h: String
    let high24h: String?
    let low24h: String?
}
