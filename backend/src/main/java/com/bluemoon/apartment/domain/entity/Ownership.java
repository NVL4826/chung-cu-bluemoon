package com.bluemoon.apartment.domain.entity;

import com.bluemoon.apartment.domain.vocabulary.OwnerType;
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

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * Thời kỳ sở hữu một căn hộ (SRS NV01/UC011-013). Căn hộ có ít nhất một chủ đang hiệu lực
 * (endDate null); thay thế/kết thúc đồng sở hữu đóng thời kỳ cũ thay vì ghi đè.
 */
@Entity
@Table(name = "ownerships")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Ownership {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @EqualsAndHashCode.Include
    private Integer id;

    @ManyToOne
    @JoinColumn(name = "apartment_id", nullable = false)
    private Apartment apartment;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private OwnerType ownerType;

    @Column(nullable = false)
    private String name;

    private String phoneNumber;

    private String email;

    @Column(nullable = false)
    private LocalDate startDate;

    private LocalDate endDate;

    private String endReason;

    /** Lý do gán chủ sở hữu (tùy chọn, UC013) — hiển thị trong lịch sử UC011. */
    @Column(length = 500)
    private String reason;

    private String createdBy;

    @CreationTimestamp
    private LocalDateTime createdAt;

    /** C2: phiên bản lạc quan — flush sẽ thất bại khi bản ghi đã bị sửa bởi giao dịch khác. */
    @jakarta.persistence.Version
    private Integer version;
}
