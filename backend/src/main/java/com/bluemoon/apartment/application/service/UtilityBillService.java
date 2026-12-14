package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.UtilityBillRequest;
import com.bluemoon.apartment.api.response.UtilityBillResponse;
import com.bluemoon.apartment.application.mapping.ResponseMappers;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.UtilityBill;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.UtilityBillRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;

@Service
@Transactional
public class UtilityBillService {
    private final UtilityBillRepository bills;
    private final HouseholdRepository households;
    private final AccountScope accountScope;

    public UtilityBillService(UtilityBillRepository bills, HouseholdRepository households) {
        this(bills, households, null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public UtilityBillService(UtilityBillRepository bills, HouseholdRepository households, AccountScope accountScope) {
        this.bills = bills;
        this.households = households;
        this.accountScope = accountScope;
    }

    private boolean residentScoped() {
        return accountScope != null && !accountScope.isAdmin();
    }

    private void requireValidAmount(Double amount) {
        if (amount == null || amount <= 0 || amount != Math.rint(amount)) {
            throw new InvalidRequestException("Amount must be a positive whole number");
        }
    }

    @Transactional(readOnly = true)
    public Page<UtilityBillResponse> listAll(Pageable pageable) {
        if (residentScoped()) {
            Integer householdId = accountScope.requireHousehold().getId();
            return bills.findAllByHouseholdId(householdId, pageable).map(ResponseMappers::toUtilityBillResponse);
        }
        return bills.findAll(pageable).map(ResponseMappers::toUtilityBillResponse);
    }

    @Transactional(readOnly = true)
    public Page<UtilityBillResponse> listByHousehold(Integer householdId, Pageable pageable) {
        if (accountScope != null) accountScope.requireHouseholdAccess(householdId);
        return bills.findAllByHouseholdId(householdId, pageable).map(ResponseMappers::toUtilityBillResponse);
    }

    @Transactional(readOnly = true)
    public Page<UtilityBillResponse> listByHouseholdAndMonth(Integer householdId, String monthYear, Pageable pageable) {
        return bills.findAllByHouseholdIdAndMonthYear(householdId, monthYear, pageable)
                .map(ResponseMappers::toUtilityBillResponse);
    }

    @Transactional(readOnly = true)
    public UtilityBillResponse getById(Integer id) {
        return bills.findById(id)
                .map(ResponseMappers::toUtilityBillResponse)
                .orElseThrow(() -> new EntityNotFoundException("Utility bill not found with id: " + id));
    }

    public UtilityBillResponse create(UtilityBillRequest request) {
        requireValidAmount(request.amount());
        Household household = households.findById(request.householdId())
                .orElseThrow(() -> new EntityNotFoundException("Household not found with id: " + request.householdId()));
        UtilityBill saved = bills.save(UtilityBill.builder()
                .household(household)
                .monthYear(request.monthYear())
                .type(request.type())
                .amount(request.amount())
                .isPaid(false)
                .build());
        return ResponseMappers.toUtilityBillResponse(saved);
    }

    public UtilityBillResponse update(Integer id, UtilityBillRequest request) {
        requireValidAmount(request.amount());
        UtilityBill bill = bills.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Utility bill not found with id: " + id));
        Household household = households.findById(request.householdId())
                .orElseThrow(() -> new EntityNotFoundException("Household not found with id: " + request.householdId()));

        if (Boolean.TRUE.equals(bill.getIsPaid())) {
            throw new InvalidRequestException("A paid utility bill cannot be edited; cancel the payment recording first");
        }
        bill.setHousehold(household);
        bill.setMonthYear(request.monthYear());
        bill.setType(request.type());
        bill.setAmount(request.amount());
        return ResponseMappers.toUtilityBillResponse(bills.save(bill));
    }

    public void delete(Integer id) {
        if (!bills.existsById(id)) {
            throw new EntityNotFoundException("Utility bill not found with id: " + id);
        }
        bills.deleteById(id);
    }

    public UtilityBillResponse unmarkPaid(Integer id, String reason) {
        UtilityBill bill = bills.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Utility bill not found with id: " + id));
        if (!Boolean.TRUE.equals(bill.getIsPaid())) {
            throw new InvalidRequestException("Utility bill is not paid");
        }
        if (reason == null || reason.isBlank() || reason.trim().length() > 500) {
            throw new InvalidRequestException("Cancel reason is required (max 500 characters)");
        }
        bill.setIsPaid(false);
        bill.setPaidDate(null);
        bill.setCancelReason(reason.trim());
        return ResponseMappers.toUtilityBillResponse(bills.save(bill));
    }

    public UtilityBillResponse markPaid(Integer id) {
        UtilityBill bill = bills.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Utility bill not found with id: " + id));
        bill.setIsPaid(true);
        bill.setPaidDate(LocalDate.now());
        return ResponseMappers.toUtilityBillResponse(bills.save(bill));
    }
}
