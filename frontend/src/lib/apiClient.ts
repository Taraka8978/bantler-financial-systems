import type {
  ApiErrorPayload,
  Candle,
  InsightsReport,
  Instrument,
  LedgerEntry,
  MarketFlowSnapshot,
  Order,
  OrderBookSnapshot,
  OrderSide,
  OrderStatus,
  OrderType,
  PageResponse,
  PortfolioSummary,
  PublicTrade,
  SimulatorStatus,
  UserAccount,
  UserTrade,
  Watchlist,
} from '@/types/api';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fieldErrors: Record<string, string>;

  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.message || `Request failed (${status})`);
    this.status = status;
    this.code = payload.code || 'API_ERROR';
    this.fieldErrors = payload.fieldErrors ?? {};
  }
}

function getCookie(name: string): string | null {
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split('=')[1] ?? '') : null;
}

const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '').replace(/\/$/, '');

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

const CSRF_EXEMPT_PATHS = new Set(['/api/v1/auth/login', '/api/v1/auth/register']);

async function ensureCsrfToken(): Promise<string | null> {
  const existing = getCookie('XSRF-TOKEN');
  if (existing) return existing;
  try {
    await fetch(apiUrl('/api/v1/auth/csrf'), { credentials: 'include' });
  } catch {
    return null;
  }
  return getCookie('XSRF-TOKEN');
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS' && !CSRF_EXEMPT_PATHS.has(path)) {
    const csrf = await ensureCsrfToken();
    if (csrf) {
      headers.set('X-XSRF-TOKEN', csrf);
    }
  }

  const response = await fetch(apiUrl(path), {
    ...init,
    method,
    headers,
    credentials: 'include',
  });

  if (!response.ok) {
    let payload: ApiErrorPayload = {
      code: `HTTP_${response.status}`,
      message: response.statusText || 'Request failed',
    };
    try {
      payload = (await response.json()) as ApiErrorPayload;
    } catch {
      // Ignore non-JSON error body
    }
    throw new ApiClientError(response.status, payload);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export const api = {
  getHealth: () =>
    request<{ status: string; service: string; profile: string; demoAccountsEnabled?: boolean }>(
      '/api/v1/health',
    ),

  // Auth
  session: () => request<{ authenticated: boolean; user?: UserAccount }>('/api/v1/auth/session'),
  me: () => request<UserAccount>('/api/v1/auth/me'),
  register: (body: { email: string; password: string; fullName: string }) =>
    request<UserAccount>('/api/v1/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body: { email: string; password: string }) =>
    request<UserAccount>('/api/v1/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  logout: () => request<{ status: string }>('/api/v1/auth/logout', { method: 'POST' }),
  updateProfile: (body: { fullName: string }) =>
    request<UserAccount>('/api/v1/auth/profile', { method: 'PATCH', body: JSON.stringify(body) }),

  // Instruments & Market Data
  listInstruments: (params?: { q?: string; sector?: string; assetClass?: string }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.sector) qs.set('sector', params.sector);
    if (params?.assetClass) qs.set('assetClass', params.assetClass);
    const query = qs.toString();
    return request<Instrument[]>(`/api/v1/instruments${query ? `?${query}` : ''}`);
  },
  getInstrument: (symbol: string) => request<Instrument>(`/api/v1/instruments/${encodeURIComponent(symbol)}`),
  getCandles: (symbol: string, timeframe: string) =>
    request<Candle[]>(`/api/v1/market/${encodeURIComponent(symbol)}/candles?timeframe=${encodeURIComponent(timeframe)}`),
  getOrderBook: (symbol: string, depth = 10) =>
    request<OrderBookSnapshot>(`/api/v1/market/${encodeURIComponent(symbol)}/orderbook?depth=${depth}`),
  getRecentMarketTrades: (symbol: string) =>
    request<PublicTrade[]>(`/api/v1/market/${encodeURIComponent(symbol)}/trades`),
  getMarketFlow: () => request<MarketFlowSnapshot>('/api/v1/market/flow'),

  // Watchlists
  listWatchlists: () => request<Watchlist[]>('/api/v1/watchlists'),
  addWatchlistSymbol: (watchlistId: string, symbol: string) =>
    request<Watchlist>(`/api/v1/watchlists/${watchlistId}/items`, {
      method: 'POST',
      body: JSON.stringify({ symbol }),
    }),
  removeWatchlistSymbol: (watchlistId: string, symbol: string) =>
    request<Watchlist>(`/api/v1/watchlists/${watchlistId}/items/${encodeURIComponent(symbol)}`, {
      method: 'DELETE',
    }),

  // Orders & Trades
  submitOrder: (body: {
    clientOrderId: string;
    symbol: string;
    side: OrderSide;
    type: OrderType;
    quantity: number;
    limitPrice?: number | null;
  }) =>
    request<Order>('/api/v1/orders', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  listOrders: (params?: { symbol?: string; status?: OrderStatus | ''; page?: number; size?: number }) => {
    const qs = new URLSearchParams();
    if (params?.symbol) qs.set('symbol', params.symbol);
    if (params?.status) qs.set('status', params.status);
    qs.set('page', String(params?.page ?? 0));
    qs.set('size', String(params?.size ?? 25));
    return request<PageResponse<Order>>(`/api/v1/orders?${qs.toString()}`);
  },
  getOrder: (orderId: string) => request<Order>(`/api/v1/orders/${orderId}`),
  cancelOrder: (orderId: string) =>
    request<Order>(`/api/v1/orders/${orderId}/cancel`, { method: 'POST' }),
  listTrades: (params?: { symbol?: string; page?: number; size?: number }) => {
    const qs = new URLSearchParams();
    if (params?.symbol) qs.set('symbol', params.symbol);
    qs.set('page', String(params?.page ?? 0));
    qs.set('size', String(params?.size ?? 25));
    return request<PageResponse<UserTrade>>(`/api/v1/trades?${qs.toString()}`);
  },

  // Portfolio & Ledger
  getPortfolio: () => request<PortfolioSummary>('/api/v1/portfolio'),
  getLedger: (page = 0, size = 30) =>
    request<PageResponse<LedgerEntry>>(`/api/v1/portfolio/ledger?page=${page}&size=${size}`),

  // Analytics (Bantler Insights)
  getInsights: () => request<InsightsReport>('/api/v1/analytics/insights'),

  // Simulator
  getSimulatorStatus: () => request<SimulatorStatus>('/api/v1/simulator/status'),
  controlSimulator: (body: { action: string; seed?: number; volatilityMultiplier?: number }) =>
    request<SimulatorStatus>('/api/v1/simulator/control', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
};
