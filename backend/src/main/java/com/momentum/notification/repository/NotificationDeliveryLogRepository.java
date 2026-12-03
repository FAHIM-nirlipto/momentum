package com.momentum.notification.repository;

import com.momentum.notification.domain.NotificationDeliveryLog;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NotificationDeliveryLogRepository extends JpaRepository<NotificationDeliveryLog, String> {
}