package com.bantler.domain.repository;

import com.bantler.core.model.OrderStatus;
import com.bantler.domain.entity.OrderEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface OrderRepository extends JpaRepository<OrderEntity, UUID>, JpaSpecificationExecutor<OrderEntity> {
    Optional<OrderEntity> findByAccountIdAndClientOrderId(UUID accountId, String clientOrderId);

    Optional<OrderEntity> findByIdAndAccountId(UUID id, UUID accountId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM OrderEntity o WHERE o.id = :id AND o.accountId = :accountId")
    Optional<OrderEntity> findByIdAndAccountIdForUpdate(@Param("id") UUID id, @Param("accountId") UUID accountId);

    List<OrderEntity> findByStatusInOrderBySequenceNumberAsc(Collection<OrderStatus> statuses);

    List<OrderEntity> findByAccountIdAndSymbolAndStatusIn(UUID accountId, String symbol, Collection<OrderStatus> statuses);

    @Query("SELECT COALESCE(MAX(o.sequenceNumber), 0) FROM OrderEntity o")
    long findMaxSequenceNumber();
}
