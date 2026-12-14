package com.bluemoon.apartment.domain.entity;

import com.bluemoon.apartment.common.persistence.YearMonthTextConverter;
import com.bluemoon.apartment.domain.vocabulary.FeeBatchStatus;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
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
import java.util.ArrayList;
import java.util.List;

/**
 * Đợt thu (SRS NV03/UC033-034): một kỳ (MM/YYYY) có nhiều đợt.
 * Phát hành chốt danh sách Khoản thu kèm snapshot; sửa sai sau phát hành đi qua đợt thay thế.
 */
@Entity
@Table(name = "fee_batches")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FeeBatch {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @EqualsAndHashCode.Include
    private Integer id;

    private String name;

    @Column(length = 500)
    private String description;

    @Column(name = "period", nullable = false, length = 7)
    @Convert(converter = YearMonthTextConverter.class)
    private YearMonth period;

    private LocalDate dueDate;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private FeeBatchStatus status = FeeBatchStatus.DRAFT;

    /** Đợt gốc bị đợt này thay thế (null nếu không phải đợt thay thế). */
    private Integer replacesBatchId;

    /** Đợt thay thế đợt này sau khi nó được đóng để lập đợt mới. */
    private Integer replacedByBatchId;

    private LocalDateTime issuedAt;

    private LocalDateTime closedAt;

    @OneToMany(mappedBy = "feeBatch", cascade = CascadeType.ALL)
    @Builder.Default
    private List<FeeBatchType> types = new ArrayList<>();

    private String createdBy;

    @CreationTimestamp
    private LocalDateTime createdAt;

    /** C2: phiên bản lạc quan — flush sẽ thất bại khi bản ghi đã bị sửa bởi giao dịch khác. */
    @jakarta.persistence.Version
    private Integer version;
}
