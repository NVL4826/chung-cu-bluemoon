package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.PaymentItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PaymentItemRepository extends JpaRepository<PaymentItem, Integer> {
    List<PaymentItem> findAllByPaymentId(Integer paymentId);

    List<PaymentItem> findAllByFeeCollectionId(Integer feeCollectionId);
}
