package com.bluemoon.apartment.domain.repository;

import com.bluemoon.apartment.domain.entity.FeeCollection;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.YearMonth;
import java.util.List;

public interface FeeCollectionRepository extends JpaRepository<FeeCollection, Integer> {
    List<FeeCollection> findAllByHouseholdId(Integer householdId);

    List<FeeCollection> findAllByHouseholdIdAndIsPaid(Integer householdId, Boolean isPaid);

    List<FeeCollection> findAllByYearMonth(YearMonth yearMonth);

    List<FeeCollection> findAllByYearMonthAndIsPaid(YearMonth yearMonth, Boolean isPaid);

    List<FeeCollection> findAllByFeeTypeId(Integer feeTypeId);

    List<FeeCollection> findAllByFeeBatchId(Integer feeBatchId);

    List<FeeCollection> findAllByHouseholdIdAndFeeTypeIdAndYearMonthAndVoidedIsFalse(
            Integer householdId, Integer feeTypeId, java.time.YearMonth yearMonth);

    List<FeeCollection> findAllByHouseholdIdAndYearMonth(Integer householdId, YearMonth yearMonth);

    /** Sum of paid collections for the month; 0.0 when nothing was collected. */
    @Query("""
            SELECT COALESCE(SUM(f.amount), 0.0) FROM FeeCollection f
            WHERE f.yearMonth = :month AND f.isPaid = true
            """)
    Double sumCollectedAmountForMonth(@Param("month") YearMonth month);

    /** Sum over every collection of the month regardless of payment state; 0.0 when empty. */
    @Query("""
            SELECT COALESCE(SUM(f.amount), 0.0) FROM FeeCollection f
            WHERE f.yearMonth = :month
            """)
    Double sumExpectedAmountForMonth(@Param("month") YearMonth month);

    Page<FeeCollection> findAllByYearMonthOrderByHouseholdIdAsc(YearMonth yearMonth, Pageable pageable);

    /**
     * C2 (UC041): nhận quyền nộp một Khoản thu bằng một UPDATE nguyên tử — chỉ đúng một giao dịch
     * đồng thời nhận được 1 dòng; giao dịch còn lại nhận 0 và bị chặn, tránh nộp trùng (race isPaid).
     */
    @org.springframework.data.jpa.repository.Modifying
    @Query("UPDATE FeeCollection c SET c.isPaid = true, c.paidDate = :paidDate, c.paidBy = :paidBy,"
            + " c.collectedBy = :collectedBy WHERE c.id = :id AND c.isPaid = false"
            + " AND (c.voided = false OR c.voided IS NULL)")
    int markPaidIfUnpaid(@Param("id") Integer id, @Param("paidDate") java.time.LocalDate paidDate,
                         @Param("paidBy") String paidBy, @Param("collectedBy") String collectedBy);
}
