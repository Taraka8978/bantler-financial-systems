-- Bantler Financial Systems - Initial Relational Schema (PostgreSQL 16 & H2 PostgreSQL-mode compatible)

CREATE TABLE users (
    id UUID PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    role VARCHAR(32) NOT NULL DEFAULT 'USER',
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE accounts (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL UNIQUE REFERENCES users(id),
    account_code VARCHAR(40) NOT NULL UNIQUE,
    currency VARCHAR(10) NOT NULL DEFAULT 'USD',
    cash_balance NUMERIC(19, 4) NOT NULL CHECK (cash_balance >= 0),
    reserved_cash NUMERIC(19, 4) NOT NULL CHECK (reserved_cash >= 0),
    initial_cash NUMERIC(19, 4) NOT NULL CHECK (initial_cash >= 0),
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE instruments (
    id UUID PRIMARY KEY,
    symbol VARCHAR(24) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    asset_class VARCHAR(40) NOT NULL,
    sector VARCHAR(64) NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'USD',
    tick_size NUMERIC(19, 8) NOT NULL CHECK (tick_size > 0),
    lot_size NUMERIC(19, 8) NOT NULL CHECK (lot_size > 0),
    price_scale INTEGER NOT NULL CHECK (price_scale >= 0),
    quantity_scale INTEGER NOT NULL CHECK (quantity_scale >= 0),
    reference_price NUMERIC(19, 8) NOT NULL CHECK (reference_price > 0),
    last_price NUMERIC(19, 8) NOT NULL CHECK (last_price > 0),
    open_price NUMERIC(19, 8) NOT NULL CHECK (open_price > 0),
    high_price NUMERIC(19, 8) NOT NULL CHECK (high_price > 0),
    low_price NUMERIC(19, 8) NOT NULL CHECK (low_price > 0),
    volume_24h NUMERIC(19, 4) NOT NULL DEFAULT 0,
    base_volatility NUMERIC(10, 6) NOT NULL,
    base_spread_bps NUMERIC(10, 4) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    description TEXT NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE watchlists (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id),
    name VARCHAR(100) NOT NULL,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE watchlist_items (
    id UUID PRIMARY KEY,
    watchlist_id UUID NOT NULL REFERENCES watchlists(id) ON DELETE CASCADE,
    symbol VARCHAR(24) NOT NULL REFERENCES instruments(symbol),
    added_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uq_watchlist_symbol UNIQUE (watchlist_id, symbol)
);

CREATE TABLE orders (
    id UUID PRIMARY KEY,
    account_id UUID NOT NULL REFERENCES accounts(id),
    client_order_id VARCHAR(100) NOT NULL,
    symbol VARCHAR(24) NOT NULL REFERENCES instruments(symbol),
    side VARCHAR(10) NOT NULL,
    order_type VARCHAR(16) NOT NULL,
    status VARCHAR(24) NOT NULL,
    quantity NUMERIC(19, 8) NOT NULL CHECK (quantity > 0),
    filled_quantity NUMERIC(19, 8) NOT NULL DEFAULT 0 CHECK (filled_quantity >= 0),
    remaining_quantity NUMERIC(19, 8) NOT NULL CHECK (remaining_quantity >= 0),
    limit_price NUMERIC(19, 8),
    average_fill_price NUMERIC(19, 8),
    reserved_amount NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (reserved_amount >= 0),
    reference_price_at_submit NUMERIC(19, 8),
    rejection_code VARCHAR(64),
    rejection_reason VARCHAR(500),
    sequence_number BIGINT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uq_account_client_order UNIQUE (account_id, client_order_id)
);

CREATE INDEX idx_orders_account_created ON orders (account_id, created_at DESC);
CREATE INDEX idx_orders_symbol_status ON orders (symbol, status);

CREATE TABLE order_events (
    id UUID PRIMARY KEY,
    order_id UUID NOT NULL REFERENCES orders(id),
    event_type VARCHAR(32) NOT NULL,
    previous_status VARCHAR(24),
    new_status VARCHAR(24) NOT NULL,
    filled_quantity NUMERIC(19, 8) NOT NULL,
    remaining_quantity NUMERIC(19, 8) NOT NULL,
    price NUMERIC(19, 8),
    reason VARCHAR(500),
    occurred_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX idx_order_events_order ON order_events (order_id, occurred_at ASC);

CREATE TABLE trades (
    id UUID PRIMARY KEY,
    symbol VARCHAR(24) NOT NULL REFERENCES instruments(symbol),
    buy_order_id UUID NOT NULL REFERENCES orders(id),
    sell_order_id UUID NOT NULL REFERENCES orders(id),
    buyer_account_id UUID NOT NULL REFERENCES accounts(id),
    seller_account_id UUID NOT NULL REFERENCES accounts(id),
    maker_order_id UUID NOT NULL REFERENCES orders(id),
    taker_order_id UUID NOT NULL REFERENCES orders(id),
    taker_side VARCHAR(10) NOT NULL,
    execution_price NUMERIC(19, 8) NOT NULL CHECK (execution_price > 0),
    quantity NUMERIC(19, 8) NOT NULL CHECK (quantity > 0),
    notional NUMERIC(19, 4) NOT NULL CHECK (notional > 0),
    executed_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX idx_trades_symbol_time ON trades (symbol, executed_at DESC);
CREATE INDEX idx_trades_buyer ON trades (buyer_account_id, executed_at DESC);
CREATE INDEX idx_trades_seller ON trades (seller_account_id, executed_at DESC);

CREATE TABLE positions (
    id UUID PRIMARY KEY,
    account_id UUID NOT NULL REFERENCES accounts(id),
    symbol VARCHAR(24) NOT NULL REFERENCES instruments(symbol),
    quantity NUMERIC(19, 8) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    reserved_quantity NUMERIC(19, 8) NOT NULL DEFAULT 0 CHECK (reserved_quantity >= 0),
    average_cost_basis NUMERIC(19, 8) NOT NULL DEFAULT 0 CHECK (average_cost_basis >= 0),
    realized_pnl NUMERIC(19, 4) NOT NULL DEFAULT 0,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uq_position_account_symbol UNIQUE (account_id, symbol)
);

CREATE TABLE account_ledger_entries (
    id UUID PRIMARY KEY,
    account_id UUID NOT NULL REFERENCES accounts(id),
    entry_type VARCHAR(32) NOT NULL,
    cash_delta NUMERIC(19, 4) NOT NULL,
    reserved_delta NUMERIC(19, 4) NOT NULL,
    balance_after NUMERIC(19, 4) NOT NULL,
    reserved_after NUMERIC(19, 4) NOT NULL,
    reference_id VARCHAR(100),
    description VARCHAR(300) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX idx_ledger_account_time ON account_ledger_entries (account_id, created_at DESC);

CREATE TABLE market_candles (
    id UUID PRIMARY KEY,
    symbol VARCHAR(24) NOT NULL REFERENCES instruments(symbol),
    timeframe VARCHAR(10) NOT NULL,
    bucket_time TIMESTAMP WITH TIME ZONE NOT NULL,
    open_price NUMERIC(19, 8) NOT NULL,
    high_price NUMERIC(19, 8) NOT NULL,
    low_price NUMERIC(19, 8) NOT NULL,
    close_price NUMERIC(19, 8) NOT NULL,
    volume NUMERIC(19, 4) NOT NULL DEFAULT 0,
    CONSTRAINT uq_candle_symbol_tf_bucket UNIQUE (symbol, timeframe, bucket_time)
);

CREATE INDEX idx_candles_lookup ON market_candles (symbol, timeframe, bucket_time ASC);

CREATE TABLE portfolio_snapshots (
    id UUID PRIMARY KEY,
    account_id UUID NOT NULL REFERENCES accounts(id),
    cash_balance NUMERIC(19, 4) NOT NULL,
    market_value NUMERIC(19, 4) NOT NULL,
    total_equity NUMERIC(19, 4) NOT NULL,
    realized_pnl NUMERIC(19, 4) NOT NULL,
    unrealized_pnl NUMERIC(19, 4) NOT NULL,
    captured_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX idx_portfolio_snapshots_account ON portfolio_snapshots (account_id, captured_at DESC);

CREATE TABLE audit_events (
    id UUID PRIMARY KEY,
    user_id UUID REFERENCES users(id),
    action VARCHAR(64) NOT NULL,
    resource_type VARCHAR(64) NOT NULL,
    resource_id VARCHAR(100),
    ip_address VARCHAR(64),
    details VARCHAR(1000),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE simulator_state (
    id VARCHAR(32) PRIMARY KEY,
    status VARCHAR(24) NOT NULL,
    seed BIGINT NOT NULL,
    tick_count BIGINT NOT NULL DEFAULT 0,
    tick_interval_ms INTEGER NOT NULL DEFAULT 2500,
    volatility_multiplier NUMERIC(8, 4) NOT NULL DEFAULT 1.0000,
    last_tick_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE app_settings (
    setting_key VARCHAR(100) PRIMARY KEY,
    setting_value VARCHAR(500) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);
