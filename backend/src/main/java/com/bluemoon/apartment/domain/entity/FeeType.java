package com.bluemoon.apartment.domain.entity;

import com.bluemoon.apartment.domain.vocabulary.FeeCalculationType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;

@Entity
@Table(name = "fee_types")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FeeType {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @EqualsAndHashCode.Include
    private Integer id;

    @Column(nullable = false, unique = true)
    private String name;

    @Column(nullable = false)
    private String description;

    @Column(nullable = false)
    private Double pricePerM2;

    @Column(nullable = false)
    private Boolean isPerM2;

    @Column(nullable = false)
    private Boolean isRequired;

    /** Còn áp dụng hay đã ngừng áp dụng (SRS UC028); dữ liệu cũ null coi như còn áp dụng. */
    private Boolean active;

    /** Cách tính mặc định của danh mục khi lập đợt chưa cấu hình riêng (tuỳ chọn). */
    @Enumerated(EnumType.STRING)
    private FeeCalculationType calculationType;

    private String createdBy;

    @CreationTimestamp
    private LocalDateTime createdAt;
}
