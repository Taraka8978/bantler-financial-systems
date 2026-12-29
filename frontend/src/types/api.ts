export type OrderSide = 'BUY' | 'SELL';
export type OrderType = 'LIMIT' | 'MARKET';
export type OrderStatus = 'NEW' | 'PARTIALLY_FILLED' | 'FILLED' | 'CANCELLED' | 'REJECTED';
export type SimulatorRunStatus = 'RUNNING' | 'PAUSED' | 'STOPPED';

export interface ApiErrorPayload {
  code: string;
  message: string;
  fieldErrors?: Record<string, string>;
  timestamp?: string;
}

export interface UserAccount {
  userId: string;
  email: string;
  fullName: string;
  role: string;
  accountId: string;
  accountCode: string;
  currency: string;
  cashBalance: number;
  reservedCash: number;
  availableCash: number;
}

export interface Instrument {
  symbol: string;
  name: string;
  assetClass: string;
  sector: string;
  currency: string;
  tickSize: number;
  lotSize: number;
  priceScale: number;
  quantityScale: number;
  lastPrice: number;
  openPrice: number;
  highPrice: number;
  lowPrice: number;
  change: number;
  changePct: number;
  volume24h: number;
  baseSpreadBps: number;
  active: boolean;
  description: string;
  simulated: boolean;
  updatedAt: string;
}

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface OrderBookLevel {
  price: number;
  totalQuantity: number;
  orderCount: number;
}

export interface OrderBookSnapshot {
  symbol: string;
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  bestBid: number | null;
  bestAsk: number | null;
  spread: number | null;
  midpoint: number | null;
  asOf: string;
}

export interface PublicTrade {
  tradeId: string;
  symbol: string;
  takerSide: OrderSide;
  price: number;
  quantity: number;
  notional: number;
  executedAt: string;
}

export type FlowSignal =
  | 'ACCUMULATION'
  | 'DISTRIBUTION'
  | 'BID_PRESSURE'
  | 'ASK_PRESSURE'
  | 'BALANCED';

export interface InstrumentFlowRow {
  symbol: string;
  name: string;
  sector: string;
  assetClass: string;
  priceScale: number;
  quantityScale: number;
  lastPrice: number;
  change: number;
  changePct: number;
  volume24h: number;
  bestBid: number | null;
  bestAsk: number | null;
  spreadBps: number;
  bidDepthQty: number;
  askDepthQty: number;
  bidDepthNotional: number;
  askDepthNotional: number;
  bookImbalancePct: number;
  restingOrderCount: number;
  moneyFlowIndex: number;
  netMoneyFlowNotional: number;
  rvol: number;
  takerBuyNotional: number;
  takerSellNotional: number;
  netTradeFlowNotional: number;
  recentTradeCount: number;
  flowSignal: FlowSignal;
  flowScore: number;
}

export interface SectorFlowSummary {
  sector: string;
  instrumentCount: number;
  avgChangePct: number;
  netMoneyFlowNotional: number;
  avgBookImbalancePct: number;
  totalVolume24h: number;
  leaderSymbol: string;
  dominantSignal: 'INFLOW' | 'OUTFLOW' | 'MIXED';
}

export interface MarketFlowSnapshot {
  generatedAt: string;
  simulatorStatus: SimulatorRunStatus;
  tickCount: number;
  netMarketFlowNotional: number;
  totalBidNotional: number;
  totalAskNotional: number;
  sectors: SectorFlowSummary[];
  instruments: InstrumentFlowRow[];
  recentExecutions: PublicTrade[];
}

export interface OrderEvent {
  id: string;
  eventType: string;
  previousStatus: string | null;
  newStatus: string;
  filledQuantity: number;
  remainingQuantity: number;
  price: number | null;
  reason: string | null;
  occurredAt: string;
}

export interface Order {
  id: string;
  clientOrderId: string;
  symbol: string;
  side: OrderSide;
  orderType: OrderType;
  status: OrderStatus;
  quantity: number;
  filledQuantity: number;
  remainingQuantity: number;
  limitPrice: number | null;
  averageFillPrice: number | null;
  reservedAmount: number;
  referencePriceAtSubmit: number | null;
  rejectionCode: string | null;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
  events: OrderEvent[];
}

export interface UserTrade {
  id: string;
  symbol: string;
  accountSide: OrderSide;
  orderId: string;
  executionPrice: number;
  quantity: number;
  notional: number;
  executedAt: string;
}

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

export interface PositionView {
  symbol: string;
  instrumentName: string;
  sector: string;
  quantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  averageCostBasis: number;
  markPrice: number;
  marketValue: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  realizedPnl: number;
  weightPct: number;
}

export interface PortfolioSnapshot {
  id: string;
  cashBalance: number;
  marketValue: number;
  totalEquity: number;
  realizedPnl: number;
  unrealizedPnl: number;
  capturedAt: string;
}

export interface PortfolioSummary {
  accountCode: string;
  currency: string;
  initialCash: number;
  cashBalance: number;
  reservedCash: number;
  availableCash: number;
  totalMarketValue: number;
  totalPortfolioValue: number;
  totalRealizedPnl: number;
  totalUnrealizedPnl: number;
  netReturnPct: number;
  positions: PositionView[];
  equityHistory: PortfolioSnapshot[];
}

export interface LedgerEntry {
  id: string;
  entryType: string;
  cashDelta: number;
  reservedDelta: number;
  balanceAfter: number;
  reservedAfter: number;
  referenceId: string | null;
  description: string;
  createdAt: string;
}

export interface Watchlist {
  id: string;
  name: string;
  isDefault: boolean;
  items: Instrument[];
}

export interface InsightsReport {
  totalOrders: number;
  filledOrders: number;
  partiallyFilledOrders: number;
  cancelledOrders: number;
  rejectedOrders: number;
  fillRatePct: number;
  totalTrades: number;
  totalTradedNotional: number;
  averageExecutionPrice: number;
  averageSlippageBps: number;
  cashExposurePct: number;
  investedExposurePct: number;
  largestPositionWeightPct: number;
  concentrationRiskLevel: string;
  sectorAllocations: Array<{ sector: string; marketValue: number; weightPct: number }>;
  marketMovers: Array<{
    symbol: string;
    name: string;
    sector: string;
    lastPrice: number;
    openPrice: number;
    periodReturnPct: number;
    volume24h: number;
    spreadBps: number;
  }>;
  methodology: Array<{ name: string; formula: string; description: string }>;
}

export interface SimulatorStatus {
  status: SimulatorRunStatus;
  seed: number;
  tickCount: number;
  tickIntervalMs: number;
  volatilityMultiplier: number;
  lastTickAt: string | null;
  disclaimer: string;
}
