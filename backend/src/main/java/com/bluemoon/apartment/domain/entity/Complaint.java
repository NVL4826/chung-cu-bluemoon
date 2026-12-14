package com.bluemoon.apartment.domain.entity;

import com.bluemoon.apartment.domain.vocabulary.ComplaintStatus;
import com.bluemoon.apartment.domain.vocabulary.ComplaintType;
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

import java.time.LocalDateTime;

/**
 * Khiếu nại/đề xuất của một hộ (SRS NV06/UC054-056): ba trạng thái chưa tiếp nhận → đã tiếp nhận
 * → đã xử lý kèm phản hồi bắt buộc; nội dung/phản hồi đã lưu không sửa.
 */
@Entity
@Table(name = "complaints")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Complaint {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @EqualsAndHashCode.Include
    private Integer id;

    @ManyToOne(optional = false)
    @JoinColumn(name = "household_id", nullable = false)
    private Household household;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ComplaintType type;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(nullable = false, length = 5000)
    private String content;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private ComplaintStatus status = ComplaintStatus.NOT_RECEIVED;

    private LocalDateTime submittedAt;

    private String submittedBy;

    private LocalDateTime receivedAt;

    private String receivedBy;

    private LocalDateTime processedAt;

    private String processedBy;

    @Column(length = 5000)
    private String response;
}
