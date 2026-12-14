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
 * Vị trí gửi xe (SRS NV05/UC049): mã tối đa 20 ký tự không trùng toàn hệ thống sau chuẩn hoá,
 * gắn 1-1 với tối đa một phương tiện đang gửi; ngừng dùng là trạng thái cuối.
 */
@Entity
@Table(name = "parking_slots")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ParkingSlot {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @EqualsAndHashCode.Include
    private Integer id;

    @Column(nullable = false, unique = true)
    private String code;

    private String area;

    private String description;

    @Column(nullable = false)
    @Builder.Default
    private Boolean stopped = false;

    /** Đã từng gắn phương tiện hay chưa (chặn sửa mã sau khi từng gắn, SRS UC049). */
    @Column(nullable = false)
    @Builder.Default
    private Boolean everAssigned = false;

    private String createdBy;

    @CreationTimestamp
    private LocalDateTime createdAt;
}
