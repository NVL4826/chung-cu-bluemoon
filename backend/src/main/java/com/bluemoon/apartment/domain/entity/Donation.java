package com.bluemoon.apartment.domain.entity;

import com.bluemoon.apartment.domain.vocabulary.DonationRegistrationStatus;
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
@Table(name = "donations")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Donation {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @EqualsAndHashCode.Include
    private Integer id;

    @ManyToOne
    @JoinColumn(name = "household_id", nullable = false)
    private Household household;

    @ManyToOne
    @JoinColumn(name = "donation_campaign_id", nullable = false)
    private DonationCampaign donationCampaign;

    @Column(nullable = false)
    private Double amount;

    private LocalDate donationDate;

    /** Đã đăng ký chưa nộp / đã nộp / đã hủy đăng ký (SRS UC043-044); bản ghi cũ mặc định đã nộp. */
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private DonationRegistrationStatus registrationStatus = DonationRegistrationStatus.PAID;
    private String createdBy;

    @CreationTimestamp
    private LocalDateTime createdAt;

    /** C2: phiên bản lạc quan — flush sẽ thất bại khi bản ghi đã bị sửa bởi giao dịch khác. */
    @jakarta.persistence.Version
    private Integer version;
}
