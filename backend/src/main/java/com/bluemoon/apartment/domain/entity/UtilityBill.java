package com.bluemoon.apartment.domain.entity;

import com.bluemoon.apartment.domain.vocabulary.UtilityType;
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
@Table(name = "utility_bills")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UtilityBill {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @EqualsAndHashCode.Include
    private Integer id;

    @ManyToOne
    @JoinColumn(name = "household_id", nullable = false)
    private Household household;

    @Column(nullable = false, length = 7)
    private String monthYear;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private UtilityType type;

    @Column(nullable = false)
    private Double amount;

    @Column(nullable = false)
    private Boolean isPaid;

    private LocalDate paidDate;
    private String paidBy;
    private String collectedBy;
    private String createdBy;

    private String cancelReason;

    @CreationTimestamp
    private LocalDateTime createdAt;
}
