package com.bluemoon.apartment.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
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
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;

@Entity
@Table(name = "fee_collections")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FeeCollection {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @EqualsAndHashCode.Include
    private Integer id;

    @ManyToOne
    @JoinColumn(name = "household_id", nullable = false)
    private Household household;

    @ManyToOne
    @JoinColumn(name = "fee_type_id", nullable = false)
    private FeeType feeType;

    @Column(name = "month_year", nullable = false, length = 7)
    @Convert(converter = com.bluemoon.apartment.common.persistence.YearMonthTextConverter.class)
    private YearMonth yearMonth;

    @Column(nullable = false)
    private Double amount;

    @Column(nullable = false)
    private Boolean isPaid;

    private LocalDate paidDate;
    private String paidBy;
    private String collectedBy;

    /** Đợt thu khoản này thuộc về (null với khoản lập lẻ theo tháng kiểu cũ). */
    @ManyToOne
    @JoinColumn(name = "fee_batch_id")
    private FeeBatch feeBatch;

    private LocalDate dueDate;

    /** Khoản chưa nộp bị vô hiệu khi đợt bị thay thế (SRS UC034); khoản đã nộp không vô hiệu. */
    @Column(nullable = false)
    @Builder.Default
    private Boolean voided = false;

    private String voidReason;

    /** Snapshot hộ tại thời điểm phát hành (SRS UC033): số căn, chủ hộ và diện tích chụp lúc phát hành. */
    private String snapshotApartmentNumber;

    private String snapshotHeadName;

    private Double snapshotAreaM2;

    /** Căn cứ tính đã lưu kèm khoản (SRS UC033/UC035). */
    private String basisDescription;

    @Column(nullable = false)
    private String createdBy;

    @CreationTimestamp
    private LocalDateTime createdAt;

    /** C2: phiên bản lạc quan — flush sẽ thất bại khi bản ghi đã bị sửa bởi giao dịch khác. */
    @jakarta.persistence.Version
    private Integer version;
}
