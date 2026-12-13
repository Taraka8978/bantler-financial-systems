package com.bantler.service;

import com.bantler.domain.entity.AuditEventEntity;
import com.bantler.domain.repository.AuditEventRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.UUID;

@Service
public class AuditService {

    private final AuditEventRepository auditEventRepository;

    public AuditService(AuditEventRepository auditEventRepository) {
        this.auditEventRepository = auditEventRepository;
    }

    @Transactional(propagation = Propagation.REQUIRED)
    public void record(UUID userId, String action, String resourceType, String resourceId, String ipAddress, String details) {
        AuditEventEntity event = new AuditEventEntity();
        event.setId(UUID.randomUUID());
        event.setUserId(userId);
        event.setAction(action);
        event.setResourceType(resourceType);
        event.setResourceId(resourceId);
        event.setIpAddress(ipAddress);
        event.setDetails(details != null && details.length() > 990 ? details.substring(0, 990) : details);
        event.setCreatedAt(Instant.now());
        auditEventRepository.save(event);
    }
}
