package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.Notification;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface NotificationRepository extends JpaRepository<Notification, Integer> {
    List<Notification> findAllByOrderBySentAtDesc();
}
