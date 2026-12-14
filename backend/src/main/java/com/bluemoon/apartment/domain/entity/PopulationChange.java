package com.bluemoon.apartment.domain.entity;

import com.bluemoon.apartment.domain.vocabulary.ChangeType;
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

import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "population_changes")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PopulationChange {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @EqualsAndHashCode.Include
    private Integer id;

    @ManyToOne
    @JoinColumn(name = "resident_id", nullable = false)
    private Resident resident;

    @ManyToOne
    @JoinColumn(name = "household_id", nullable = false)
    private Household household;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ChangeType changeType;

    @Column(nullable = false)
    private LocalDate startDate;

    private LocalDate endDate;
    private String reason;
    private String destinationAddress;
    private String sourceAddress;

    @Column(nullable = false)
    private Boolean isApproved;

    /** Đợt tạm trú mở từ ngoài hộ (SRS BR-NV01-10): kết thúc đợt này đưa cư dân về đã chuyển đi. */
    private Boolean fromOutsideHousehold;

    /** Biến động kết thúc tự sinh bởi hệ thống khi hết thời hạn tạm vắng/tạm trú. */
    private Boolean autoEnded;

    private String createdBy;

    @CreationTimestamp
    private LocalDateTime createdAt;
}
