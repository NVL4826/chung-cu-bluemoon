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
 * Cấu hình một Loại khoản thu trong một Đợt thu: cách tính + đơn giá của đợt (SRS UC033).
 * Tiền lưu nguyên đồng (Long), không dùng số thực.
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

    /** Đơn giá nguyên đồng: theo m2 (PER_AREA), theo hộ/xe (PER_HOUSEHOLD/PER_VEHICLE). */
    private Long unitPriceVnd;

    /** Tiền thu hộ theo từng hộ (COLLECTION_ON_BEHALF), nguyên đồng. */
    private Long onBehalfAmountVnd;
}
