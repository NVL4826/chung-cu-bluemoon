package com.bluemoon.apartment.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;

@Entity
@Table(name = "history_records")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class HistoryRecord {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @EqualsAndHashCode.Include
    private Integer id;

    @Column(nullable = false)
    private String entityType;

    @Column(nullable = false)
    private Integer entityId;

    @Column(nullable = false)
    private String actionType;

    /** Người thực hiện thao tác; "system" cho thông báo hệ thống hoặc tác vụ nền. */
    @Column(length = 100)
    private String performedBy;

    /** Mô tả các trường thay đổi dạng "trường: cũ -> mới" (SRS BR-NV01-09, NV05, NV07). */
    @Column(length = 4000)
    private String details;

    @CreationTimestamp
    private LocalDateTime timestamp;
}
