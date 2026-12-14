package com.bluemoon.apartment.domain.entity;

import com.bluemoon.apartment.domain.vocabulary.FeeCalculationType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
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

/**
 * Danh mục Loại khoản thu (SRS UC027/UC028): chỉ gồm tên, mô tả và cách tính dự kiến.
 * Đơn giá/cấu hình tiền được nhập theo từng Đợt thu (UC033), không lưu ở danh mục (BR-NV03-02).
 */
@Entity
@Table(name = "fee_types")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FeeType {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @EqualsAndHashCode.Include
    private Integer id;

    /** Tối đa 100 ký tự sau cắt khoảng trắng đầu/cuối; không trùng tên loại đang còn áp dụng. */
    @Column(nullable = false, length = 100)
    private String name;

    /** Tùy chọn, tối đa 500 ký tự. */
    @Column(length = 500)
    private String description;

    /** Cách tính dự kiến, quyết định cấu hình bắt buộc khi lập đợt thu (BR-NV03-03). */
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private FeeCalculationType calculationType;

    /** Còn áp dụng hay đã ngừng áp dụng (SRS UC028); dữ liệu cũ null coi như còn áp dụng. */
    private Boolean active;

    private String createdBy;

    @CreationTimestamp
    private LocalDateTime createdAt;

    /** C2: phiên bản lạc quan — flush sẽ thất bại khi bản ghi đã bị sửa bởi giao dịch khác. */
    @jakarta.persistence.Version
    private Integer version;

    @UpdateTimestamp
    private LocalDateTime updatedAt;
}
