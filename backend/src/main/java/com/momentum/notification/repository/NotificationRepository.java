package com.momentum.notification.repository;

import com.momentum.notification.domain.Notification;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface NotificationRepository extends JpaRepository<Notification, String> {

    boolean existsByDedupeKey(String dedupeKey);

    Optional<Notification> findByIdAndUserId(String id, String userId);

    /** Visible = not dismissed and not currently snoozed. */
    @Query("""
            select n from Notification n where n.userId = :userId and n.dismissedAt is null
              and (n.snoozedUntil is null or n.snoozedUntil <= :now)
              and (:unreadOnly = false or n.readAt is null)
            order by n.createdAt desc, n.id desc""")
    List<Notification> visible(@Param("userId") String userId, @Param("now") Instant now, @Param("unreadOnly") boolean unreadOnly,
                               Pageable page);

    @Query("""
            select count(n) from Notification n where n.userId = :userId and n.readAt is null and n.dismissedAt is null
              and (n.snoozedUntil is null or n.snoozedUntil <= :now)""")
    long unread(@Param("userId") String userId, @Param("now") Instant now);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Notification n set n.readAt = :now where n.userId = :userId and n.readAt is null")
    int markAllRead(@Param("userId") String userId, @Param("now") Instant now);
}