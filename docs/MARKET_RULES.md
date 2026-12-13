# Bantler Markets — Market Rules, Matching Engine & Accounting Specification

> **Important Disclaimer:** Bantler Markets is a **simulated paper-trading and educational market-simulation platform**. All instruments, quotes, order books, executions, balances, and analytics are synthetic. Bantler Financial Systems is not a licensed broker, exchange, clearinghouse, or investment adviser.

---

## 1. Synthetic Instruments & Constraints

Each instrument in Bantler Markets defines explicit deterministic rules enforced by **Bantler Core**:

- **Tick Size (`tickSize`)**: Every `LIMIT` order price must be strictly positive (`> 0`) and an exact integer multiple of `tickSize` (`price % tickSize == 0`).
- **Lot Size (`lotSize`)**: Every order quantity must be strictly positive (`> 0`) and an exact integer multiple of `lotSize` (`quantity % lotSize == 0`).
- **Precision**: All prices, quantities, notionals, balances, and P&L values are computed in Java `BigDecimal` (no `float` or `double`).

---

## 2. Order Types & Lifecycle

### Supported Order Types

1. **`LIMIT` Order (`BUY` or `SELL`)**
   - Requires a valid `limitPrice` obeying `tickSize`.
   - Matches immediately against eligible contra orders on the book at or better than `limitPrice`.
   - Any unfilled remainder rests on the order book at `limitPrice` with `PARTIALLY_FILLED` (if partially executed) or `NEW` (if unexecuted).
2. **`MARKET` Order (`BUY` or `SELL`)**
   - Must not specify a `limitPrice` (`null`).
   - Sweeps contra liquidity immediately across best available price levels without inventing liquidity.
   - **MVP Remainder Policy:** A `MARKET` order never rests on the book. Any unfilled remainder (whether partially filled or completely unfilled on an empty book) is immediately `CANCELLED` while preserving all completed `TradeExecution` records.

### Order States

- `NEW`: Accepted and resting on the book with zero fills.
- `PARTIALLY_FILLED`: Partially executed with remaining quantity still resting on the book.
- `FILLED`: Terminal state; full quantity executed.
- `CANCELLED`: Terminal state; cancelled by owner or unfilled market remainder cancelled. Prior partial fills remain valid and immutable.
- `REJECTED`: Terminal state; rejected at validation, balance/position check, or matching engine check (zero fills).

---

## 3. Matching Rules (Bantler Core)

1. **Price-Time (FIFO) Priority:**
   - Buy orders match against the **lowest eligible ask** first (`askPrice <= buyLimitPrice`).
   - Sell orders match against the **highest eligible bid** first (`bidPrice >= sellLimitPrice`).
   - Orders at the same price level execute strictly in **FIFO arrival order** (`sequenceNumber`).
2. **Resting-Order Price Rule:**
   - Every trade executes at the **resting (maker) order's limit price**. If an incoming `BUY` limit at `102.00` matches a resting `SELL` at `101.00`, execution occurs at `101.00`.
3. **Self-Trade Prevention:**
   - An incoming order that would match against a resting order belonging to the same `accountId` is rejected with `SELF_TRADE_PREVENTED` before mutating the book, preventing wash trades and distorted realized P&L.
4. **Idempotency:**
   - Every order submission carries a `clientOrderId` unique per account. Duplicate `clientOrderId` or `orderId` submissions are rejected without double-matching.
5. **Immutable Execution History:**
   - Cancelling a partially filled order removes only its remaining open quantity from the book and never reverses prior executions.

---

## 4. Portfolio & Ledger Accounting Rules

1. **Long-Only Paper Accounts:**
   - MVP accounts start with simulated paper cash (default `100,000.00` USD-equivalent virtual units). Short selling and margin borrowing are disabled in MVP.
2. **Cash & Asset Reservations:**
   - Active `BUY LIMIT` orders reserve `limitPrice * remainingQuantity` from `availableCash` (`availableCash = cashBalance - reservedCash`).
   - On fill at `execPrice <= limitPrice`, `limitPrice * fillQty` is released from `reservedCash` and `execPrice * fillQty` is debited from `cashBalance` (price improvement automatically returns to `availableCash`).
   - `SELL` orders require `availableQuantity = heldQuantity - reservedQuantity >= orderQuantity` and reserve `orderQuantity` until filled or cancelled.
3. **Weighted-Average Cost Basis & P&L:**
   - **Buy Fill:** `newAvgCost = (oldQty * oldAvgCost + fillQty * execPrice) / (oldQty + fillQty)` (rounded to 8 decimal places, `HALF_UP`).
   - **Sell Fill:** `realizedPnlDelta = (execPrice - averageCostBasis) * fillQty`. Full closure (`newQty == 0`) resets `averageCostBasis` to `0` while preserving cumulative `realizedPnl`.
   - **Unrealized P&L:** `(markPrice - averageCostBasis) * heldQuantity`, where `markPrice` is the latest simulated reference price.
   - **Total Portfolio Value:** `cashBalance + sum(heldQuantity * markPrice)`.
4. **Append-Only Ledger:**
   - All cash movements (`INITIAL_FUNDING`, `ORDER_RESERVE`, `ORDER_RELEASE`, `TRADE_DEBIT`, `TRADE_CREDIT`, `SIMULATION_RESET`) are recorded as immutable rows in `account_ledger_entries`.

---

## 5. Market Simulator Separation

- Synthetic market ticks and OHLCV candles are generated deterministically from a seeded PRNG (`SplittableRandom`) when the simulator state is `RUNNING`.
- Simulator liquidity quotes are placed using a dedicated system liquidity account (`SIMULATOR_LP`) and match through the exact same **Bantler Core** order book—never via fabricated trade records.
- When the simulator is `PAUSED` or `STOPPED`, synthetic price ticks and liquidity refreshes halt and the UI clearly displays the stopped/paused state.
