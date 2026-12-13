package com.bantler.core.model;

public enum SelfTradePolicy {
    /** Reject incoming taker order if top-of-book match would cross an order from the same account. */
    REJECT_INCOMING,
    /** Allow same-account orders to cross (useful only in isolated synthetic testing). */
    ALLOW
}
