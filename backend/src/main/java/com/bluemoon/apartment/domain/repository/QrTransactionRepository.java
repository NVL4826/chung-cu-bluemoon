package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.QrTransaction;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface QrTransactionRepository extends JpaRepository<QrTransaction, Integer> {
    List<QrTransaction> findAllByInvoiceIdAndStatusIn(Integer invoiceId, Collection<com.bluemoon.apartment.domain.vocabulary.QrTransactionStatus> statuses);

    List<QrTransaction> findAllByDonationIdAndStatusIn(Integer donationId, Collection<com.bluemoon.apartment.domain.vocabulary.QrTransactionStatus> statuses);

    List<QrTransaction> findAllByDonationId(Integer donationId);
}
