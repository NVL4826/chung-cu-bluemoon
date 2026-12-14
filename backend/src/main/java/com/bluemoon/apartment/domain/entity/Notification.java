package com.bluemoon.apartment.domain.entity;

import com.bluemoon.apartment.domain.vocabulary.NotificationAudience;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;

/**
 * Thông báo trong hệ thống (SRS NV06/UC052-053): gửi ngay khi lưu, không hẹn giờ, không sửa nội dung;
 * còn hiệu lực vô thời hạn tới khi thu hồi. Người nhận được chụp tại thời điểm gửi qua
 * {@link NotificationRecipient}; thông báo hệ thống tự phát sinh ghi nguồn sự kiện.
 */
@Entity
@Table(name = "notifications")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Notification {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @EqualsAndHashCode.Include
    private Integer id;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(nullable = false, length = 5000)
    private String content;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private NotificationAudience audience;

    /** Hộ xác định khi audience = HOUSEHOLD. */
    @ManyToOne
    @JoinColumn(name = "household_id")
    private Household household;

    /** Đợt thu dẫn chiếu tùy chọn (thông báo thu tiền), không thay đổi đợt thu. */
    @ManyToOne
    @JoinColumn(name = "fee_batch_id")
    private FeeBatch feeBatch;

    @Column(nullable = false)
    @Builder.Default
    private Boolean active = true;

    private LocalDateTime retractedAt;

    private String retractedBy;

    /** Thông báo do hệ thống tự phát sinh (BR-NV06-07) không qua UC052. */
    @Column(nullable = false)
    @Builder.Default
    private Boolean systemGenerated = false;

    /** Định danh sự kiện phát sinh, ví dụ "vehicle-registration:<id>" cho thông báo tự huỷ xe. */
    private String sourceEvent;

    private String createdBy;

    @CreationTimestamp
    private LocalDateTime sentAt;
}
