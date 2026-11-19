//
//  Positions.swift
//  CryptoHighway
//
//  Created by Mahmut Özkan on 31.10.2025.
//

import Foundation

struct Position: Decodable, Identifiable {
    let id: String
    let orderId: String?
    let userId: String
    let symbol: String
    let side: String
    let leverage: Int?
    /// 2026-05-11 — Keyboard snapshot at position-creation time. Cap'lenmemiş
    /// gerçek internal level; UI tier/level'i bundan derive eder. Legacy
    /// pozisyonlarda null → caller fallback "Nx Long/Short".
    let keyboardLevel: Int?
    let fee: Int
    let entryPrice: String
    let sizeUsd: String
    let marginUsd: String
    var pnlUsd: String
    let status: String
    let liquidationPrice: String?
    let stopLossPrice: String?
    let takeProfitPrice: String?
    let closePrice: String?
    let closeReason: String?
    let openedAt: String
    let closedAt: String?
    let mode: String
    let source: String
    let signalLocked: Bool?
    let actioned: Bool
}
