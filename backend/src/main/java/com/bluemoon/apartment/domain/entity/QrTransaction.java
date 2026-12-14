package com.bluemoon.apartment.domain.entity;

import com.bluemoon.apartment.domain.vocabulary.QrTransactionStatus;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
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
 * Giao dịch QR (SRS NV04/UC042): hạn 10 phút; thành công về muộn xử lý theo bảng quyết định
 * ba biến (kết quả cổng / thời điểm trả tiền tại cổng / thời điểm callback) — xem QrPaymentService.
 * Gắn với đúng một hoá đơn (mọi khoản còn nợ của hoá đơn) hoặc đúng một khoản đóng góp.
 */
@Entity
@Table(name = "qr_transactions")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class QrTransaction {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @EqualsAndHashCode.Include
    private Integer id;

    @ManyToOne
    @JoinColumn(name = "invoice_id")
    private Invoice invoice;

    @ManyToOne
    @JoinColumn(name = "donation_id")
    private Donation donation;

    @Column(nullable = false)
    private Long amountVnd;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private QrTransactionStatus status = QrTransactionStatus.PENDING;

    @Column(nullable = false)
    private LocalDateTime expiresAt;

    private String gatewayTxCode;
    private LocalDateTime gatewayPaidAt;
    private Boolean gatewaySuccess;

    private String refundTxCode;

    @ManyToOne
    @JoinColumn(name = "payment_record_id")
    private PaymentRecord paymentRecord;

    /** C3 (UC042): các Khoản thu người dùng chọn khi tạo QR hoá đơn (trống = toàn bộ khoản chưa nộp như cũ). */
    @ElementCollection(fetch = jakarta.persistence.FetchType.EAGER)
    @CollectionTable(name = "qr_transaction_fee_collections", joinColumns = @JoinColumn(name = "qr_transaction_id"))
    @Column(name = "fee_collection_id")
    @Builder.Default
    private java.util.List<Integer> feeCollectionIds = new java.util.ArrayList<>();

    @CreationTimestamp
    private LocalDateTime createdAt;
}
