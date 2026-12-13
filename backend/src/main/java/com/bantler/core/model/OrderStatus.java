package com.bantler.core.model;

public enum OrderStatus {
    NEW,
    PARTIALLY_FILLED,
    FILLED,
    CANCELLED,
    REJECTED;

    public boolean isTerminal() {
        return this == FILLED || this == CANCELLED || this == REJECTED;
    }

    public boolean isActiveOnBook() {
        return this == NEW || this == PARTIALLY_FILLED;
    }
}
