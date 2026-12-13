-- Bantler Financial Systems - Synthetic Instruments & Initial Simulator Configuration

INSERT INTO instruments (
    id, symbol, name, asset_class, sector, currency,
    tick_size, lot_size, price_scale, quantity_scale,
    reference_price, last_price, open_price, high_price, low_price,
    volume_24h, base_volatility, base_spread_bps, active, description, updated_at
) VALUES
(
    '11111111-1111-1111-1111-111111111001',
    'BTLX',
    'Bantler Synthetic Composite 50',
    'SYNTHETIC_INDEX',
    'Multi-Sector',
    'USD',
    0.05, 1, 2, 0,
    420.50, 420.50, 418.20, 422.10, 417.40,
    18420.00, 0.002200, 12.0000, TRUE,
    'Synthetic broad-market benchmark index modeled for Bantler paper-trading liquidity and volatility simulation.',
    CURRENT_TIMESTAMP
),
(
    '11111111-1111-1111-1111-111111111002',
    'NVRX',
    'Novarox Semiconductor Systems (Sim)',
    'SYNTHETIC_EQUITY',
    'Semiconductors',
    'USD',
    0.05, 1, 2, 0,
    184.25, 184.25, 181.90, 185.80, 180.75,
    24610.00, 0.004500, 16.0000, TRUE,
    'Simulated silicon compute and accelerator designer exhibiting higher intraday beta.',
    CURRENT_TIMESTAMP
),
(
    '11111111-1111-1111-1111-111111111003',
    'STRD',
    'Stratos Cloud Infrastructure (Sim)',
    'SYNTHETIC_EQUITY',
    'Cloud & Data',
    'USD',
    0.01, 1, 2, 0,
    96.40, 96.40, 95.80, 97.15, 95.10,
    31250.00, 0.003100, 14.0000, TRUE,
    'Simulated distributed cloud compute and enterprise storage equity.',
    CURRENT_TIMESTAMP
),
(
    '11111111-1111-1111-1111-111111111004',
    'HLTH',
    'Helix BioDiagnostics Corp (Sim)',
    'SYNTHETIC_EQUITY',
    'Healthcare',
    'USD',
    0.05, 1, 2, 0,
    132.80, 132.80, 133.40, 134.10, 131.65,
    11890.00, 0.002800, 18.0000, TRUE,
    'Simulated genomic diagnostics and clinical laboratory instrumentation equity.',
    CURRENT_TIMESTAMP
),
(
    '11111111-1111-1111-1111-111111111005',
    'QNTX',
    'Quantex Clearing Holdings (Sim)',
    'SYNTHETIC_EQUITY',
    'Financials',
    'USD',
    0.01, 1, 2, 0,
    74.15, 74.15, 73.85, 74.70, 73.50,
    19740.00, 0.002400, 15.0000, TRUE,
    'Simulated institutional market infrastructure and settlement technology equity.',
    CURRENT_TIMESTAMP
),
(
    '11111111-1111-1111-1111-111111111006',
    'VLTG',
    'Voltagrid Clean Storage (Sim)',
    'SYNTHETIC_EQUITY',
    'Energy',
    'USD',
    0.01, 1, 2, 0,
    58.90, 58.90, 58.10, 59.45, 57.85,
    27400.00, 0.003800, 20.0000, TRUE,
    'Simulated utility-scale battery storage and grid balancing systems equity.',
    CURRENT_TIMESTAMP
),
(
    '11111111-1111-1111-1111-111111111007',
    'AERO',
    'Aerovance Orbital Logistics (Sim)',
    'SYNTHETIC_EQUITY',
    'Industrials',
    'USD',
    0.05, 1, 2, 0,
    218.60, 218.60, 220.00, 221.40, 217.20,
    8920.00, 0.003500, 22.0000, TRUE,
    'Simulated precision aerospace avionics and satellite telemetry equity.',
    CURRENT_TIMESTAMP
),
(
    '11111111-1111-1111-1111-111111111008',
    'CRDT',
    'Bantler Short-Duration Treasury Sim',
    'SYNTHETIC_RATES',
    'Fixed Income',
    'USD',
    0.01, 1, 2, 0,
    100.25, 100.25, 100.22, 100.31, 100.19,
    41200.00, 0.000600, 6.0000, TRUE,
    'Low-volatility synthetic short-duration sovereign yield instrument for portfolio allocation testing.',
    CURRENT_TIMESTAMP
);

INSERT INTO simulator_state (
    id, status, seed, tick_count, tick_interval_ms, volatility_multiplier, last_tick_at, updated_at
) VALUES (
    'PRIMARY', 'RUNNING', 20260401, 0, 2500, 1.0000, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
);

INSERT INTO app_settings (setting_key, setting_value, updated_at) VALUES
('platform.mode', 'SIMULATED_PAPER_TRADING', CURRENT_TIMESTAMP),
('platform.disclaimer', 'All quotes, order books, executions, and balances are synthetic simulations.', CURRENT_TIMESTAMP);
