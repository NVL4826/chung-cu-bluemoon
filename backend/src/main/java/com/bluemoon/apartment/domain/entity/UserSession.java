package com.bluemoon.apartment.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/** Phiên đăng nhập theo thiết bị cho UC017/BR-NV02-09. */
@Entity
@Table(name = "user_sessions")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UserSession {
    @Id
    private String id;

    @Column(nullable = false)
    private String username;

    @Column(nullable = false)
    private LocalDateTime openedAt;

    @Column(nullable = false)
    private LocalDateTime lastSeenAt;

    private LocalDateTime revokedAt;

    /** UC017: lý do kết thúc phiên — LOGOUT (đăng xuất), EXPIRED_IDLE (30 phút không thao tác),
     * EXPIRED_MAX_LIFETIME (trần 12 giờ), REVOKED (thu hồi toàn bộ khi đổi mật khẩu/khoá/huỷ). */
    private String endReason;

    /** UC017: thông tin thiết bị/trình duyệt ghi nhận lúc mở phiên (User-Agent), nếu có. */
    private String deviceInfo;
}
