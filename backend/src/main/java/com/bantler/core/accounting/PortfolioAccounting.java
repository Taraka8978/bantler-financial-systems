package com.bantler.core.accounting;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Objects;

/**
 * Deterministic, exact-decimal portfolio accounting rules for Bantler Markets.
 *
 * <p>Documented rules:
 * <ul>
 *   <li>All monetary and quantity math uses BigDecimal (no float/double).</li>
 *   <li>Buys update weighted-average cost basis (scale 8, HALF_UP).</li>
 *   <li>Sells realize P&amp;L as (executionPrice - averageCostBasis) * fillQuantity.</li>
 *   <li>Full position closure resets averageCostBasis to zero while retaining cumulative realizedPnl.</li>
 * </ul>
 */
public final class PortfolioAccounting {

    private static final int COST_SCALE = 8;
    private static final int MONEY_SCALE = 4;

    private PortfolioAccounting() {
    }

    public static PositionState applyBuyFill(
            PositionState current,
            BigDecimal fillQuantity,
            BigDecimal executionPrice
    ) {
        Objects.requireNonNull(current);
        validatePositive(fillQuantity, "fillQuantity");
        validatePositive(executionPrice, "executionPrice");

        BigDecimal oldQty = current.quantity();
        BigDecimal newQty = oldQty.add(fillQuantity);
        BigDecimal oldCostTotal = oldQty.multiply(current.averageCostBasis());
        BigDecimal fillCostTotal = fillQuantity.multiply(executionPrice);
        BigDecimal newAvgCost = oldCostTotal.add(fillCostTotal)
                .divide(newQty, COST_SCALE, RoundingMode.HALF_UP);

        return new PositionState(
                newQty,
                current.reservedQuantity(),
                newAvgCost,
                current.realizedPnl()
        );
    }

    public static PositionState applySellFill(
            PositionState current,
            BigDecimal fillQuantity,
            BigDecimal executionPrice,
            boolean releaseFromReserved
    ) {
        Objects.requireNonNull(current);
        validatePositive(fillQuantity, "fillQuantity");
        validatePositive(executionPrice, "executionPrice");

        if (current.quantity().compareTo(fillQuantity) < 0) {
            throw new IllegalStateException("Insufficient held quantity to settle sell fill");
        }
        BigDecimal newReserved = releaseFromReserved
                ? current.reservedQuantity().subtract(fillQuantity)
                : current.reservedQuantity();
        if (newReserved.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalStateException("Reserved quantity underflow during sell settlement");
        }

        BigDecimal newQty = current.quantity().subtract(fillQuantity);
        BigDecimal realizedDelta = executionPrice.subtract(current.averageCostBasis())
                .multiply(fillQuantity)
                .setScale(MONEY_SCALE, RoundingMode.HALF_UP);
        BigDecimal newRealized = current.realizedPnl().add(realizedDelta);
        BigDecimal newAvgCost = newQty.compareTo(BigDecimal.ZERO) == 0
                ? BigDecimal.ZERO
                : current.averageCostBasis();

        return new PositionState(newQty, newReserved, newAvgCost, newRealized);
    }

    public static BigDecimal computeUnrealizedPnl(PositionState state, BigDecimal markPrice) {
        if (state.quantity().compareTo(BigDecimal.ZERO) == 0 || markPrice == null) {
            return BigDecimal.ZERO.setScale(MONEY_SCALE, RoundingMode.HALF_UP);
        }
        return markPrice.subtract(state.averageCostBasis())
                .multiply(state.quantity())
                .setScale(MONEY_SCALE, RoundingMode.HALF_UP);
    }

    public static BigDecimal computeMarketValue(BigDecimal quantity, BigDecimal markPrice) {
        if (quantity == null || markPrice == null) {
            return BigDecimal.ZERO.setScale(MONEY_SCALE, RoundingMode.HALF_UP);
        }
        return quantity.multiply(markPrice).setScale(MONEY_SCALE, RoundingMode.HALF_UP);
    }

    private static void validatePositive(BigDecimal value, String name) {
        if (value == null || value.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException(name + " must be positive");
        }
    }
}
