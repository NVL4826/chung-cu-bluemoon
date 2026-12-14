package com.bluemoon.apartment.domain.entity;

import com.bluemoon.apartment.domain.vocabulary.InvoiceStatus;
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

import java.time.LocalDateTime;

/**
 * Hoá đơn theo hộ trong một Đợt thu (SRS NV04/UC039): gắn đúng một đợt,
 * tối đa một hoá đơn chưa huỷ cho mỗi hộ trong đợt; lập lại được sau khi huỷ.
 */
@Entity
@Table(name = "invoices")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Invoice {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @EqualsAndHashCode.Include
    private Integer id;

    @Column(nullable = false, unique = true)
    private String code;

    @ManyToOne
    @JoinColumn(name = "fee_batch_id", nullable = false)
    private FeeBatch feeBatch;

    @ManyToOne
    @JoinColumn(name = "household_id", nullable = false)
    private Household household;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private InvoiceStatus status = InvoiceStatus.UNPAID;

    @Column(nullable = false)
    private Double totalAmount;

    private String cancelledReason;
    private String cancelledBy;
    private LocalDateTime cancelledAt;

    private String createdBy;

    @CreationTimestamp
    private LocalDateTime createdAt;

    /** C2/C3: phiên bản lạc quan của hoá đơn (UC040 xem/kiểm ở create-cancel, flush trả 409 khi xung đột). */
    @jakarta.persistence.Version
    private Integer version;
}
