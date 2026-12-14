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

/**
 * Căn hộ (SRS NV01): đơn vị vật lý độc lập với hộ đang sinh sống.
 * Mã định danh do hệ thống sinh khi tạo (UC012), bất biến; số căn duy nhất toàn danh mục.
 */
@Entity
@Table(name = "apartments")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Apartment {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @EqualsAndHashCode.Include
    private Integer id;

    @Column(nullable = false, unique = true)
    private String code;

    @Column(nullable = false, unique = true)
    private String apartmentNumber;

    private Integer floor;

    private String type;

    @Column(nullable = false)
    private Double areaM2;

    private String createdBy;

    @CreationTimestamp
    private LocalDateTime createdAt;

    /** C2: phiên bản lạc quan — flush sẽ thất bại khi bản ghi đã bị sửa bởi giao dịch khác. */
    @jakarta.persistence.Version
    private Integer version;
}
