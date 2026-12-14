package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.PaymentRecord;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PaymentRecordRepository extends JpaRepository<PaymentRecord, Integer> {
    List<PaymentRecord> findAllByInvoiceId(Integer invoiceId);

    List<PaymentRecord> findAllByDonationId(Integer donationId);

    boolean existsByInvoiceIdAndStatus(Integer invoiceId, com.bluemoon.apartment.domain.vocabulary.PaymentStatus status);
}
