package com.bluemoon.apartment.domain.entity;

import com.bluemoon.apartment.domain.vocabulary.Gender;
import com.bluemoon.apartment.domain.vocabulary.RelationshipType;
import jakarta.persistence.CascadeType;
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
@Table(name = "residents")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Resident {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @EqualsAndHashCode.Include
    private Integer id;

    @ManyToOne
    @JoinColumn(name = "household_id", nullable = false)
    private Household household;

    @Column(nullable = false)
    private String fullName;

    @Column(nullable = false)
    private LocalDate dateOfBirth;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Gender gender;

    /** CCCD không bắt buộc (SRS UC007/UC009 chỉ yêu cầu họ tên, năm sinh, giới tính). */
    @Column(unique = true)
    private String idCardNumber;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private RelationshipType relationshipWithOwner;

    @Column(nullable = false)
    private Boolean isOwner;

    /** Số điện thoại cá nhân (SRS UC003): tuỳ chọn, 9-11 chữ số khi nhập. */
    private String phoneNumber;

    /** Email cá nhân (SRS UC003): tuỳ chọn, tối đa 254 ký tự, lưu chữ thường. */
    private String email;

    @OneToMany(mappedBy = "resident", cascade = CascadeType.ALL)
    @Builder.Default
    private List<PopulationChange> populationChanges = new ArrayList<>();

    private String createdBy;

    @CreationTimestamp
    private LocalDateTime createdAt;

    /** C2: phiên bản lạc quan — flush sẽ thất bại khi bản ghi đã bị sửa bởi giao dịch khác. */
    @jakarta.persistence.Version
    private Integer version;
}
