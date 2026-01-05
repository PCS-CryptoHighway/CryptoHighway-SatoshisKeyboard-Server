# Marketplace API Documentation

> Base Path: `/marketplace`

---

## Trade Pairs

### List Trade Pairs

```
GET /marketplace/pairs
```

**Response:**

```typescript
{
  data: {
    id: string;
    baseItemId: string;
    baseItemName: string;
    baseItemImageUrl: string;
    quoteAsset: 'USD' | 'ITEM';
    quoteItemId: string | null;
    quoteItemName: string | null;
    status: 'ACTIVE' | 'PAUSED' | 'DEPRECATED';
    minQuantity: number;
    lastPrice: string | null;
    volume24h: string;
    priceChange24h: string;
  }
  [];
}
```

---

### Get Trade Pair

```
GET /marketplace/pairs/:id
```

**Response:** Same as single item from list

---

## Orders

### Create Order (Limit)

```
POST /marketplace/orders
```

**Request Body:**

```typescript
{
  tradePairId: string; // UUID
  side: 'BUY' | 'SELL';
  type: 'LIMIT' | 'MARKET';
  price: string; // Required for LIMIT, e.g. "150.00"
  quantity: number; // Integer, min 1
}
```

**Response:**

```typescript
{
  data: {
    id: string;
    userId: string;
    tradePairId: string;
    side: 'BUY' | 'SELL';
    type: 'LIMIT' | 'MARKET';
    status: 'OPEN' | 'PARTIAL' | 'FILLED' | 'CANCELLED';
    price: string | null;
    quantity: number;
    filledQuantity: number;
    remainingQty: number;
    createdAt: string; // ISO date
    filledAt: string | null;
    cancelledAt: string | null;
  }
}
```

---

### List User Orders

```
GET /marketplace/orders
GET /marketplace/orders?cursor=xxx&limit=20
```

**Response:**

```typescript
{
  data: OrderView[];
  cursor: string | null;
  limit: number;
}
```

---

### Cancel Order

```
DELETE /marketplace/orders/:id
```

**Response:** `204 No Content`

---

## Market Orders (Instant)

### Market Buy

```
POST /marketplace/market/buy
```

**Request Body:**

```typescript
{
  tradePairId: string;
  quantity: number;
  maxPrice?: string;  // Optional, max price willing to pay
}
```

**Response:** Same as Create Order

---

### Market Sell

```
POST /marketplace/market/sell
```

**Request Body:**

```typescript
{
  tradePairId: string;
  quantity: number;
  minPrice?: string;  // Optional, min price to accept
}
```

**Response:** Same as Create Order

---

### Get Quote (Price Estimate)

```
GET /marketplace/market/quote?tradePairId=xxx&side=BUY&quantity=5
```

**Query Params:**
| Param | Type | Required |
|-------|------|----------|
| tradePairId | string (UUID) | ✅ |
| side | 'BUY' \| 'SELL' | ✅ |
| quantity | number | ✅ |

**Response:**

```typescript
{
  data: {
    tradePairId: string;
    side: 'BUY' | 'SELL';
    quantity: number;
    estimatedPrice: string; // Average price per unit
    estimatedTotal: string; // Total cost
    availableQuantity: number; // How many available
    fills: {
      price: string;
      quantity: number;
      total: string;
    }
    [];
  }
}
```

---

## Snapshot (Order Book)

### Get Market Snapshot

```
GET /marketplace/snapshot/:id
```

**Response:**

```typescript
{
  data: {
    tradePairId: string;
    baseItemName: string;
    quoteAsset: 'USD' | 'ITEM';
    lastPrice: string | null;
    volume24h: string;
    priceChange24h: string;
    bestBid: string | null; // Highest buy price
    bestAsk: string | null; // Lowest sell price
    bids: {
      price: string;
      quantity: number;
      orderCount: number;
    }
    [];
    asks: {
      price: string;
      quantity: number;
      orderCount: number;
    }
    [];
    availableForSale: number; // Total items for sale
    availableForBuy: number; // Total buy orders
  }
}
```

---

## Trade History

### List Trades (Public)

```
GET /marketplace/trades
GET /marketplace/trades?tradePairId=xxx&cursor=xxx&limit=20
```

**Response:**

```typescript
{
  data: {
    id: string;
    tradePairId: string;
    buyerId: string;
    sellerId: string;
    price: string;
    quantity: number;
    totalAmount: string;
    executedAt: string;
    baseItemName: string;
    baseItemImageUrl: string;
  }
  [];
  cursor: string | null;
  limit: number;
}
```

---

### List User Trades

```
GET /marketplace/trades/me
```

**Response:** Same as List Trades

---

### Get OHLC Data (Chart)

```
GET /marketplace/trades/ohlc/:id?interval=1h&limit=100
```

**Query Params:**
| Param | Type | Default |
|-------|------|---------|
| interval | '1m' \| '5m' \| '15m' \| '1h' \| '4h' \| '1d' | '1h' |
| limit | number | 100 |

**Response:**

```typescript
{
  data: {
    time: string; // ISO date
    open: string;
    high: string;
    low: string;
    close: string;
    volume: string;
  }
  [];
}
```

---

## Error Responses

**Standard Error:**

```typescript
{
  error: string;
  statusCode: number;
  code?: string;
}
```

**Common Error Codes:**
| Code | Description |
|------|-------------|
| 400 | Bad Request (validation error) |
| 401 | Unauthorized |
| 404 | Not Found (pair, order, etc.) |
| 409 | Conflict (insufficient balance, items, etc.) |
| 500 | Internal Server Error |

**Specific Error Codes:**
| Code | Description |
|------|-------------|
| `INSUFFICIENT_ITEMS` | User doesn't have enough items to sell |
| `INSUFFICIENT_AVAILABLE_ITEMS` | Items are reserved elsewhere |
| `Not enough sell orders in market` | Market buy with no sellers |
