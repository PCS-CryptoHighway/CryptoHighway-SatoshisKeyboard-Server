//
//  MarketPlaceOrderData.swift
//  CryptoHighway
//
//  Created by Mahmut Özkan on 28.01.2026.
//

import Foundation

struct MarketPlaceOrderData: Decodable, Identifiable {
    let id: String
    let userId: String
    let tradePairId: String
    let side: String
    let type: String
    let status: String
    let price: String
    let quantity: Int
    let filledQuantity: Int
    let remainingQty: Int
    let createdAt: String
    let filledAt: String?
    let cancelledAt: String?

    enum CodingKeys: String, CodingKey {
        case id
        case userId
        case tradePairId = "techNetworkId"
        case side
        case type
        case status
        case price
        case quantity
        case filledQuantity
        case remainingQty
        case createdAt
        case filledAt
        case cancelledAt
    }
}
