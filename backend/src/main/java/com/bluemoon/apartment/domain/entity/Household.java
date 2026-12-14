package com.bluemoon.apartment.domain.entity;

import jakarta.persistence.CascadeType;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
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
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "households")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Household {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @EqualsAndHashCode.Include
    private Integer id;

    @Column(nullable = false, unique = true)
    private String householdCode;

    @Column(nullable = false)
    private String apartmentNumber;

    @Column(nullable = false)
    private Double areaM2;

    @Column(nullable = false)
    private String address;

    @Column(nullable = false)
    private String ownerName;

    @Column(nullable = false)
    private String phoneNumber;

    @Column(nullable = false)
    private LocalDateTime registrationDate;

    /** Trạng thái hộ theo SRS NV01: đang sinh sống khi mới lập, đã kết thúc sau UC008 kết thúc hộ. */
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private HouseholdStatus status = HouseholdStatus.ACTIVE;

    private LocalDate endedDate;

    private String endedReason;

    private String contactEmail;

    /** Căn hộ hộ đang gắn vào (SRS UC007); null với dữ liệu cũ được lập trước khi có danh mục căn hộ. */
    @ManyToOne
    @JoinColumn(name = "apartment_id")
    private Apartment apartment;

    @OneToMany(mappedBy = "household", cascade = CascadeType.ALL)
    @Builder.Default
    private List<Resident> residents = new ArrayList<>();

    @OneToMany(mappedBy = "household", cascade = CascadeType.ALL)
    @Builder.Default
    private List<PopulationChange> populationChanges = new ArrayList<>();

    private String createdBy;

    @CreationTimestamp
    private LocalDateTime createdAt;

    /** C2: phiên bản lạc quan — flush sẽ thất bại khi bản ghi đã bị sửa bởi giao dịch khác. */
    @jakarta.persistence.Version
    private Integer version;
}
