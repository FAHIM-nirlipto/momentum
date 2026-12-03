package com.momentum.common.audit;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;

/**
 * Append-only security/moderation audit trail. Joins the caller's transaction so audit rows commit together with
 * the change they describe. Never pass private content (journal text, messages) as details.
 */
@Service
public class AuditService {

    private final AuditLogRepository repo;
    private final Clock clock;

    public AuditService(AuditLogRepository repo, Clock clock) {
        this.repo = repo;
        this.clock = clock;
    }

    @Transactional(propagation = Propagation.REQUIRED)
    public void record(String actorId, String kind, String targetType, String targetId, String details) {
        AuditLog a = new AuditLog();
        a.setActorId(actorId);
        a.setEventKind(kind);
        a.setTargetType(targetType);
        a.setTargetId(targetId);
        a.setDetails(details == null ? null : details.length() > 1000 ? details.substring(0, 1000) : details);
        a.setCreatedAt(clock.instant());
        repo.save(a);
    }
}