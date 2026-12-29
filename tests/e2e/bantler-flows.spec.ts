import { expect, test } from '@playwright/test';

test.describe('Bantler Markets End-to-End Journeys', () => {
  test('complete desktop trading journey, order lifecycle, rejection, portfolio reconciliation, and session persistence', async ({ page }) => {
    const pageErrors: string[] = [];
    const unexpectedConsoleErrors: string[] = [];
    let expecting422Rejection = false;

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (expecting422Rejection && text.includes('422')) {
          return;
        }
        unexpectedConsoleErrors.push(text);
      }
    });

    // 1. Public landing page renders branding, disclaimer, and live feed
    await page.goto('/');
    await expect(page.getByText('Bantler Financial Systems').first()).toBeVisible();
    await expect(page.getByText(/Simulated Paper-Trading Environment/i)).toBeVisible();
    await expect(page.getByText('BTLX').first()).toBeVisible();

    // 1b. Direct /login path renders Sign In screen (both hash and path routing)
    await page.goto('/login');
    await expect(page.getByText('Sign in to Bantler Markets')).toBeVisible();
    await page.goto('/');

    // 2. Register a fresh user
    await page.getByRole('button', { name: /Create Paper Account|Start Paper Trading/i }).first().click();
    const uniqueEmail = `e2e-${Date.now()}@bantler.local`;
    await page.getByLabel('Full Name').fill('E2E Verification Trader');
    await page.getByLabel('Email Address').fill(uniqueEmail);
    await page.getByLabel('Password', { exact: true }).fill('BantlerE2E!2026');
    await page.getByRole('button', { name: 'Create Simulated Account' }).click();

    // 3. Dashboard loads with $100,000.00 portfolio & cash and real rendered Superchart canvas
    await expect(page.getByText('$100,000.00').first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByLabel('BTLX candlestick chart')).toBeVisible();
    const canvasCount = await page.locator('[aria-label="BTLX candlestick chart"] canvas').count();
    expect(canvasCount).toBeGreaterThan(0);

    // 3b. Exercise TradingView Superchart style & indicator toggles + Symbol Search modal
    await page.getByRole('button', { name: 'Area', exact: true }).click();
    await page.getByRole('button', { name: 'Candles', exact: true }).click();
    await page.getByRole('button', { name: 'EMA 9', exact: true }).click();
    await expect(page.getByText('EMA(9)')).toBeVisible();
    await page.getByRole('button', { name: 'Open symbol search' }).click();
    await expect(page.getByLabel('Search symbols')).toBeVisible();
    await page.keyboard.press('Escape');

    // 4. Switch to NVRX via Watchlist sidebar
    await page.getByRole('button', { name: /^All \(/ }).click();
    await page.getByRole('button', { name: /NVRX/ }).first().click();
    await expect(page.getByText('NVRX Synthetic Price')).toBeVisible();

    // 5. Submit resting BUY LIMIT order below market
    await page.getByRole('spinbutton', { name: /Quantity/i }).fill('5');
    await page.getByLabel(/Limit Price/i).fill('150.00');
    await page.getByRole('button', { name: /Review BUY NVRX/i }).click();
    await page.getByRole('button', { name: /Submit Simulated BUY/i }).click();
    await expect(page.getByText(/BUY NVRX — NEW/i).first()).toBeVisible({ timeout: 10000 });

    // 6. Submit a MARKET BUY order that matches simulator ask liquidity
    await page.getByRole('button', { name: 'Market Order' }).click();
    await page.getByRole('spinbutton', { name: /Quantity/i }).fill('3');
    await page.getByRole('button', { name: /Review BUY NVRX/i }).click();
    await page.getByRole('button', { name: /Submit Simulated BUY/i }).click();
    await expect(page.getByText(/BUY NVRX — FILLED/i).first()).toBeVisible({ timeout: 10000 });

    // 6b. Check bottom Account Manager Positions & Executed Trades tabs
    await page.getByRole('button', { name: /^Positions \(/ }).click();
    await expect(page.getByRole('button', { name: 'Close', exact: true }).first()).toBeVisible();
    await page.getByRole('button', { name: /^Executed Trades \(/ }).click();
    await expect(page.getByText('NVRX').first()).toBeVisible();

    // 7. Trigger a valid backend rejection (insufficient funds) and verify explanation
    expecting422Rejection = true;
    await page.getByRole('button', { name: 'Limit Order' }).click();
    await page.getByRole('spinbutton', { name: /Quantity/i }).fill('10000');
    await page.getByLabel(/Limit Price/i).fill('150.00');
    await page.getByRole('button', { name: /Review BUY NVRX/i }).click();
    await page.getByRole('button', { name: /Submit Simulated BUY/i }).click();
    await expect(page.getByText(/INSUFFICIENT_FUNDS/i).first()).toBeVisible({ timeout: 10000 });
    expecting422Rejection = false;

    // 8. Navigate to Orders & Trades, inspect event timeline, and cancel resting limit order
    await page.getByRole('button', { name: 'Orders & Trades' }).click();
    await expect(page.getByText('FILLED').first()).toBeVisible();
    await expect(page.getByText('REJECTED').first()).toBeVisible();

    await page.getByRole('button', { name: 'Events' }).first().click();
    await expect(page.getByText('Order Event Audit Trail')).toBeVisible();
    await page.getByRole('button', { name: 'Close', exact: true }).click();

    await page.getByRole('button', { name: 'Cancel' }).first().click();
    await page.getByRole('button', { name: 'Cancel Remaining Quantity' }).click();
    await expect(page.getByText('CANCELLED').first()).toBeVisible({ timeout: 10000 });

    // 9. Navigate to Portfolio, Insights, and Markets Explorer
    await page.getByRole('button', { name: 'Portfolio' }).click();
    await expect(page.getByRole('heading', { name: 'Append-Only Cash Ledger' })).toBeVisible();
    await expect(page.getByText('NVRX').first()).toBeVisible();

    await page.getByRole('button', { name: 'Insights' }).click();
    await expect(page.getByText('Quantity Fill Rate').first()).toBeVisible();
    await expect(page.getByText('Metric Definitions & Formulas')).toBeVisible();

    await page.getByRole('button', { name: 'Markets', exact: true }).click();
    await expect(page.getByText('Bantler Market Screener')).toBeVisible();
    await expect(page.getByText('Sector Capital Flow Heatmap')).toBeVisible();
    await expect(page.getByText('Live Order Matching Feed')).toBeVisible();
    await page.getByRole('button', { name: 'Inspect' }).first().click();
    await expect(page.getByText(/Simulated Instrument/i)).toBeVisible();

    // 10. Refresh browser and confirm HTTP-only cookie session persists
    await page.reload();
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/Simulated Instrument/i)).toBeVisible({ timeout: 10000 });

    expect(pageErrors).toEqual([]);
    expect(unexpectedConsoleErrors).toEqual([]);
  });

  test('responsive layout check across 1280px, 1024px, 768px, 390px, and 320px without horizontal overflow', async ({ page }) => {
    const viewports = [
      { width: 1280, height: 800 },
      { width: 1024, height: 768 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
      { width: 320, height: 700 },
    ];

    // Check landing page across all widths
    for (const vp of viewports) {
      await page.setViewportSize(vp);
      await page.goto('/');
      await expect(page.getByText('Bantler Financial Systems').first()).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(overflow, `Landing page overflow at ${vp.width}px`).toBe(false);
    }

    // Sign in as local demo trader and verify dashboard across mobile & tablet widths
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Sign In', exact: true }).first().click();
    await page.getByRole('button', { name: 'Fill Demo Trader Credentials' }).click();
    await page.getByRole('button', { name: 'Sign In', exact: true }).last().click();
    await expect(page.getByText(/Switch Instrument/i)).toBeVisible({ timeout: 15000 });

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(overflow, `Dashboard overflow at ${vp.width}px`).toBe(false);
    }
  });
});
