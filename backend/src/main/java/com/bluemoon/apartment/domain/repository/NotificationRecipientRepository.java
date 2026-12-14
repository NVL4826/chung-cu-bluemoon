package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.NotificationRecipient;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface NotificationRecipientRepository extends JpaRepository<NotificationRecipient, Integer> {
    List<NotificationRecipient> findAllByUsernameAndNotificationActiveTrueOrderByNotificationSentAtDesc(String username);

    boolean existsByNotificationIdAndUsername(Integer notificationId, String username);
}
