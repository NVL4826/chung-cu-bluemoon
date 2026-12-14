package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.Invoice;
import com.bluemoon.apartment.domain.vocabulary.InvoiceStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface InvoiceRepository extends JpaRepository<Invoice, Integer> {
    List<Invoice> findAllByHouseholdId(Integer householdId);

    List<Invoice> findAllByFeeBatchId(Integer feeBatchId);

    boolean existsByFeeBatchIdAndHouseholdIdAndStatusNot(Integer feeBatchId, Integer householdId, InvoiceStatus status);

    Optional<Invoice> findByCode(String code);
}
