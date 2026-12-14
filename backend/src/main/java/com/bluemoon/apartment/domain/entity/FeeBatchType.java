package com.bluemoon.apartment.domain.entity;

import com.bluemoon.apartment.domain.vocabulary.FeeCalculationType;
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

/**
 * Cấu hình một Loại khoản thu trong một Đợt thu (SRS UC033): cách tính lấy theo cách tính dự kiến
 * của loại, kèm đơn giá theo diện tích hoặc đơn giá riêng xe máy/ô tô. Số tiền thu hộ theo từng hộ
 * nằm ở {@link FeeBatchHouseholdAmount}. Tiền lưu nguyên đồng (Long), không dùng số thực.
 */
@Entity
@Table(name = "fee_batch_types")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FeeBatchType {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @EqualsAndHashCode.Include
    private Integer id;

    @ManyToOne
    @JoinColumn(name = "fee_batch_id", nullable = false)
    private FeeBatch feeBatch;

    @ManyToOne
    @JoinColumn(name = "fee_type_id", nullable = false)
    private FeeType feeType;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private FeeCalculationType calculationType;

    /** Đơn giá theo m2 cho cách tính PER_AREA (đồng/m²/kỳ). */
    private Long unitPriceVnd;

    /** Đơn giá mỗi xe máy đang gửi cho cách tính PER_VEHICLE. */
    private Long motorbikePriceVnd;

    /** Đơn giá mỗi ô tô đang gửi cho cách tính PER_VEHICLE. */
    private Long carPriceVnd;
}
