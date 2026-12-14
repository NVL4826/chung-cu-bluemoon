package com.bluemoon.apartment.domain.entity;

import com.bluemoon.apartment.domain.vocabulary.AccountSource;
import com.bluemoon.apartment.domain.vocabulary.AccountStatus;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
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
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.Set;

@Entity
@Table(name = "users")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AppUser {
    @Id
    @EqualsAndHashCode.Include
    private String id;

    @Column(nullable = false, unique = true)
    private String username;

    @Column(nullable = false)
    private String password;

    // SRS NV02/UC022: email liên lạc tuỳ chọn, được trùng giữa các tài khoản; chỉ khớp khi nhập.
    private String email;

    @Column(nullable = false)
    private String name;

    private String resetCode;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private AccountStatus status = AccountStatus.ACTIVE;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    private AccountSource source = AccountSource.ADMIN_CREATED;

    /** Hồ sơ cư dân gắn với tài khoản (SRS BR-NV02-03); null với tài khoản BQT/hệ thống. */
    @ManyToOne
    @JoinColumn(name = "resident_id")
    private Resident resident;

    @Column(nullable = false)
    @Builder.Default
    private Boolean mustChangePassword = false;

    private String phoneNumber;

    @Column(nullable = false)
    @Builder.Default
    private Integer failedLoginCount = 0;

    private LocalDateTime lockedUntil;

    @Column(nullable = false)
    @Builder.Default
    private Boolean passwordInvalidated = false;

    private String lockReason;

    /** Phiên bị thu hồi khi tăng số này (đăng xuất/khóa/hủy/đặt lại mật khẩu). */
    @Column(nullable = false)
    @Builder.Default
    private Integer tokenVersion = 0;

    @Column(nullable = false)
    @Builder.Default
    private Integer currentPasswordWrongCount = 0;

    private Integer declaredBirthYear;

    private String declaredApartmentNumber;

    private LocalDateTime registrationRequestedAt;

    /** UC024/C3: thời điểm kích hoạt gần nhất (set khi kích hoạt thành công ở UC019). */
    private LocalDateTime activatedAt;

    /** UC019 luồng 4a: BQT đã xác minh trực tiếp người đăng ký (gặp trực tiếp/gọi điện). */
    private Boolean identityVerified;

    /** UC019: kênh xác minh người — IN_PERSON hoặc PHONE. */
    private String verificationMethod;

    private LocalDateTime resetCodeExpiresAt;

    private Integer resetAttempts;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "user_roles", joinColumns = @JoinColumn(name = "user_id"))
    @Enumerated(EnumType.STRING)
    @Column(name = "role")
    @Builder.Default
    private Set<UserRole> roles = new HashSet<>();

    @CreationTimestamp
    @Column(updatable = false)
    private LocalDateTime createdAt;

    /** C2: phiên bản lạc quan — flush sẽ thất bại khi bản ghi đã bị sửa bởi giao dịch khác. */
    @jakarta.persistence.Version
    private Integer version;

    @UpdateTimestamp
    private LocalDateTime updatedAt;

    private LocalDateTime lastLoginAt;
}
