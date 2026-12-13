package com.bantler.core;

import com.bantler.core.accounting.PortfolioAccounting;
import com.bantler.core.accounting.PositionState;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

class PortfolioAccountingTest {

    @Test
    void computesWeightedAverageCostBasisRealizedAndUnrealizedPnl() {
        PositionState s0 = PositionState.empty();

        // Buy 10 @ 100.00 -> avgCost = 100.00
        PositionState s1 = PortfolioAccounting.applyBuyFill(s0, new BigDecimal("10"), new BigDecimal("100.00"));
        assertThat(s1.quantity()).isEqualByComparingTo("10");
        assertThat(s1.averageCostBasis()).isEqualByComparingTo("100.00");

        // Buy 10 @ 110.00 -> avgCost = 105.00
        PositionState s2 = PortfolioAccounting.applyBuyFill(s1, new BigDecimal("10"), new BigDecimal("110.00"));
        assertThat(s2.quantity()).isEqualByComparingTo("20");
        assertThat(s2.averageCostBasis()).isEqualByComparingTo("105.00");

        // Reserve 8 for sell and fill 8 @ 115.00 -> realized = (115 - 105) * 8 = +80.00
        PositionState s2Reserved = new PositionState(s2.quantity(), new BigDecimal("8"), s2.averageCostBasis(), s2.realizedPnl());
        PositionState s3 = PortfolioAccounting.applySellFill(s2Reserved, new BigDecimal("8"), new BigDecimal("115.00"), true);
        assertThat(s3.quantity()).isEqualByComparingTo("12");
        assertThat(s3.reservedQuantity()).isEqualByComparingTo("0");
        assertThat(s3.averageCostBasis()).isEqualByComparingTo("105.00");
        assertThat(s3.realizedPnl()).isEqualByComparingTo("80.00");

        // Unrealized P&L at mark 102.50 -> (102.50 - 105.00) * 12 = -30.00
        assertThat(PortfolioAccounting.computeUnrealizedPnl(s3, new BigDecimal("102.50")))
                .isEqualByComparingTo("-30.00");

        // Close remaining 12 @ 100.00 -> realized delta = (100 - 105) * 12 = -60.00 -> net realized = +20.00, avgCost reset to 0
        PositionState s3Reserved = new PositionState(s3.quantity(), new BigDecimal("12"), s3.averageCostBasis(), s3.realizedPnl());
        PositionState s4 = PortfolioAccounting.applySellFill(s3Reserved, new BigDecimal("12"), new BigDecimal("100.00"), true);
        assertThat(s4.quantity()).isEqualByComparingTo("0");
        assertThat(s4.averageCostBasis()).isEqualByComparingTo("0");
        assertThat(s4.realizedPnl()).isEqualByComparingTo("20.00");
    }
}
