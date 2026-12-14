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
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;

/** Loại đóng góp (SRS NV03/UC029-031), tách bạch với Đợt đóng góp; ngừng áp dụng thay vì xoá. */
@Entity
@Table(name = "donation_types")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DonationType {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @EqualsAndHashCode.Include
    private Integer id;

    @Column(nullable = false, unique = true)
    private String name;

    private String description;

    @Column(nullable = false)
    @Builder.Default
    private Boolean active = true;

    private String createdBy;

    @CreationTimestamp
    private LocalDateTime createdAt;

    /** C2: phiên bản lạc quan — flush sẽ thất bại khi bản ghi đã bị sửa bởi giao dịch khác. */
    @jakarta.persistence.Version
    private Integer version;

    @UpdateTimestamp
    private LocalDateTime updatedAt;
}
