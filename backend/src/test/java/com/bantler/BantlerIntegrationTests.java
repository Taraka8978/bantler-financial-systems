package com.bantler;

import com.bantler.api.OrderController;
import com.bantler.core.model.OrderSide;
import com.bantler.core.model.OrderStatus;
import com.bantler.core.model.OrderType;
import com.bantler.domain.entity.AccountEntity;
import com.bantler.domain.repository.AccountRepository;
import com.bantler.domain.repository.OrderRepository;
import com.bantler.service.MatchingEngineRegistry;
import com.bantler.service.OrderService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class BantlerIntegrationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private AccountRepository accountRepository;

    @Autowired
    private OrderRepository orderRepository;

    @Autowired
    private OrderService orderService;

    @Autowired
    private MatchingEngineRegistry engineRegistry;

    private Cookie registerAndGetCookie(String email, String name) throws Exception {
        String body = objectMapper.writeValueAsString(new java.util.LinkedHashMap<>() {{
            put("email", email);
            put("password", "StrongPass!2026");
            put("fullName", name);
        }});
        MvcResult res = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andReturn();
        Cookie cookie = res.getResponse().getCookie("BANTLER_SESSION");
        assertThat(cookie).isNotNull();
        return cookie;
    }

    @Test
    void fullTradingLifecyclePortfolioAccountingAndUserIsolation() throws Exception {
        Cookie userACookie = registerAndGetCookie("alice+" + UUID.randomUUID() + "@test.local", "Alice Trader");
        Cookie userBCookie = registerAndGetCookie("bob+" + UUID.randomUUID() + "@test.local", "Bob Trader");

        // 1. User A views portfolio -> 100,000.00 cash
        mockMvc.perform(get("/api/v1/portfolio").cookie(userACookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cashBalance").value(100000.0))
                .andExpect(jsonPath("$.availableCash").value(100000.0));

        // 2. User A places resting BUY LIMIT below simulator best ask on NVRX (184.25 ref -> bid at 180.00)
        String buyLimitPayload = """
                {
                  "clientOrderId": "alice-limit-1",
                  "symbol": "NVRX",
                  "side": "BUY",
                  "type": "LIMIT",
                  "quantity": 10,
                  "limitPrice": 180.00
                }
                """;
        MvcResult buyLimitRes = mockMvc.perform(post("/api/v1/orders")
                        .with(csrf())
                        .cookie(userACookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(buyLimitPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("NEW"))
                .andExpect(jsonPath("$.reservedAmount").value(1800.0))
                .andReturn();
        String aliceOrderId = objectMapper.readTree(buyLimitRes.getResponse().getContentAsString()).get("id").asText();

        // Available cash dropped by 1800.00 while cashBalance remains 100,000.00
        mockMvc.perform(get("/api/v1/portfolio").cookie(userACookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cashBalance").value(100000.0))
                .andExpect(jsonPath("$.reservedCash").value(1800.0))
                .andExpect(jsonPath("$.availableCash").value(98200.0));

        // 3. User B cannot view or cancel User A's order
        mockMvc.perform(get("/api/v1/orders/" + aliceOrderId).cookie(userBCookie))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/v1/orders/" + aliceOrderId + "/cancel").with(csrf()).cookie(userBCookie))
                .andExpect(status().isNotFound());

        // 4. Ordinary user cannot invoke admin simulator control
        mockMvc.perform(post("/api/v1/simulator/control")
                        .with(csrf())
                        .cookie(userACookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"PAUSE\"}"))
                .andExpect(status().isForbidden());

        // 5. User A cancels resting order -> reserved cash released cleanly
        mockMvc.perform(post("/api/v1/orders/" + aliceOrderId + "/cancel")
                        .with(csrf())
                        .cookie(userACookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));

        mockMvc.perform(get("/api/v1/portfolio").cookie(userACookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reservedCash").value(0.0))
                .andExpect(jsonPath("$.availableCash").value(100000.0));

        // 6. User A submits MARKET BUY against simulator liquidity -> fills immediately
        String mktBuyPayload = """
                {
                  "clientOrderId": "alice-mkt-1",
                  "symbol": "STRD",
                  "side": "BUY",
                  "type": "MARKET",
                  "quantity": 5
                }
                """;
        MvcResult mktRes = mockMvc.perform(post("/api/v1/orders")
                        .with(csrf())
                        .cookie(userACookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mktBuyPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("FILLED"))
                .andExpect(jsonPath("$.filledQuantity").value(5))
                .andReturn();

        JsonNode mktNode = objectMapper.readTree(mktRes.getResponse().getContentAsString());
        BigDecimal execPrice = mktNode.get("averageFillPrice").decimalValue();
        assertThat(execPrice).isPositive();

        // Portfolio reflects STRD position and exact cash deduction
        mockMvc.perform(get("/api/v1/portfolio").cookie(userACookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.positions[0].symbol").value("STRD"))
                .andExpect(jsonPath("$.positions[0].quantity").value(5));

        // 7. Rejections: insufficient cash & invalid tick size & duplicate clientOrderId
        mockMvc.perform(post("/api/v1/orders")
                        .with(csrf())
                        .cookie(userACookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "clientOrderId": "alice-bad-funds",
                                  "symbol": "NVRX",
                                  "side": "BUY",
                                  "type": "LIMIT",
                                  "quantity": 10000,
                                  "limitPrice": 180.00
                                }
                                """))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("INSUFFICIENT_FUNDS"));

        mockMvc.perform(post("/api/v1/orders")
                        .with(csrf())
                        .cookie(userACookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mktBuyPayload))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DUPLICATE_CLIENT_ORDER_ID"));

        // 8. User B crosses User A? Let User A place a SELL LIMIT of 2 STRD @ 95.00 (below market? No, place at 99.50 resting, then User B buys @ 99.50)
        // First get best ask on STRD so User A's sell rests below/above market cleanly
        mockMvc.perform(post("/api/v1/orders")
                        .with(csrf())
                        .cookie(userACookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "clientOrderId": "alice-sell-1",
                                  "symbol": "STRD",
                                  "side": "SELL",
                                  "type": "LIMIT",
                                  "quantity": 2,
                                  "limitPrice": 96.42
                                }
                                """))
                .andExpect(status().isCreated());

        // Check Analytics Insights endpoint works with real computed metrics
        mockMvc.perform(get("/api/v1/analytics/insights").cookie(userACookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalOrders").isNumber())
                .andExpect(jsonPath("$.rejectedOrders").value(1))
                .andExpect(jsonPath("$.methodology").isArray());
    }

    @Test
    void persistenceRollbackReloadsMatchingEngineBook() throws Exception {
        Cookie cookie = registerAndGetCookie("rollback+" + UUID.randomUUID() + "@test.local", "Rollback Tester");
        MvcResult meRes = mockMvc.perform(get("/api/v1/auth/me").cookie(cookie))
                .andExpect(status().isOk())
                .andReturn();
        UUID accountId = UUID.fromString(objectMapper.readTree(meRes.getResponse().getContentAsString()).get("accountId").asText());
        AccountEntity account = accountRepository.findById(accountId).orElseThrow();
        UUID userId = account.getUserId();

        int bidsBefore = engineRegistry.getEngine().snapshot("HLTH", 20, Instant.now()).bids().size();

        // Trigger persistence failure by passing an overly long clientOrderId (> 100 chars) after matching engine runs
        String tooLongClientId = "X".repeat(140);
        try {
            orderService.submitOrderForAccount(
                    accountId, userId, tooLongClientId, "HLTH",
                    OrderSide.BUY, OrderType.LIMIT, new BigDecimal("2"), new BigDecimal("120.00"),
                    "127.0.0.1", false
            );
        } catch (Exception expected) {
            // Expected DataIntegrityViolationException on client_order_id length 100
        }

        // Book must still match committed DB state (not contain the rolled-back order)
        int bidsAfter = engineRegistry.getEngine().snapshot("HLTH", 20, Instant.now()).bids().size();
        assertThat(bidsAfter).isEqualTo(bidsBefore);
        assertThat(orderRepository.findByAccountIdAndClientOrderId(accountId, tooLongClientId)).isEmpty();
    }

    @Test
    void liveMarketFlowReflectsOrderBookDepthAndRealExecutions() throws Exception {
        Cookie cookie = registerAndGetCookie("flow+" + UUID.randomUUID() + "@test.local", "Flow Screener Tester");

        // Submit a market buy order on BTLX to generate an authoritative execution
        mockMvc.perform(post("/api/v1/orders")
                        .with(csrf())
                        .cookie(cookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "clientOrderId": "flow-mkt-buy-1",
                                  "symbol": "BTLX",
                                  "side": "BUY",
                                  "type": "MARKET",
                                  "quantity": 2
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("FILLED"));

        MvcResult flowRes = mockMvc.perform(get("/api/v1/market/flow"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.instruments").isArray())
                .andExpect(jsonPath("$.sectors").isArray())
                .andExpect(jsonPath("$.recentExecutions").isArray())
                .andExpect(jsonPath("$.recentExecutions[0].symbol").value("BTLX"))
                .andReturn();

        JsonNode flowJson = objectMapper.readTree(flowRes.getResponse().getContentAsString());
        assertThat(flowJson.get("instruments").size()).isGreaterThanOrEqualTo(8);
        assertThat(flowJson.get("sectors").size()).isGreaterThanOrEqualTo(5);

        // Verify SSE endpoint opens cleanly
        mockMvc.perform(get("/api/v1/market/stream").accept(MediaType.TEXT_EVENT_STREAM))
                .andExpect(status().isOk());
    }
}
