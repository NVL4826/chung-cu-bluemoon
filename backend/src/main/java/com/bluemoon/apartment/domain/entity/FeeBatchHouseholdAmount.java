package com.bluemoon.apartment.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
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
 * Số tiền thu hộ nhập theo từng hộ cho một Loại khoản thu trong Đợt thu (SRS UC033).
 * Không có bản ghi = ô trống, không áp khoản này cho hộ trong đợt.
 */
@Entity
@Table(name = "fee_batch_household_amounts")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FeeBatchHouseholdAmount {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @EqualsAndHashCode.Include
    private Integer id;

    @ManyToOne
    @JoinColumn(name = "fee_batch_type_id", nullable = false)
    private FeeBatchType feeBatchType;

    @ManyToOne
    @JoinColumn(name = "household_id", nullable = false)
    private Household household;

    @Column(nullable = false)
    private Long amountVnd;
}
