package com.bluemoon.apartment.application.service;

import com.bluemoon.apartment.api.request.DonationRequest;
import com.bluemoon.apartment.api.response.DonationCampaignSummary;
import com.bluemoon.apartment.api.response.DonationMonthlyTotal;
import com.bluemoon.apartment.api.response.DonationResponse;
import com.bluemoon.apartment.api.response.HouseholdDonationBreakdown;
import com.bluemoon.apartment.application.mapping.ResponseMappers;
import com.bluemoon.apartment.common.error.EntityNotFoundException;
import com.bluemoon.apartment.common.error.InvalidRequestException;
import com.bluemoon.apartment.domain.entity.Donation;
import com.bluemoon.apartment.domain.entity.DonationCampaign;
import com.bluemoon.apartment.domain.entity.Household;
import com.bluemoon.apartment.domain.entity.PaymentRecord;
import com.bluemoon.apartment.domain.repository.PaymentRecordRepository;
import com.bluemoon.apartment.domain.vocabulary.PaymentMethod;
import com.bluemoon.apartment.domain.vocabulary.PaymentStatus;
import com.bluemoon.apartment.domain.vocabulary.DonationCampaignStatus;
import com.bluemoon.apartment.domain.vocabulary.DonationRegistrationStatus;
import com.bluemoon.apartment.domain.vocabulary.HouseholdStatus;
import com.bluemoon.apartment.domain.repository.DonationCampaignRepository;
import com.bluemoon.apartment.domain.repository.DonationRepository;
import com.bluemoon.apartment.domain.repository.HouseholdRepository;
import com.bluemoon.apartment.domain.repository.QrTransactionRepository;
import com.bluemoon.apartment.domain.vocabulary.QrTransactionStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@Transactional
public class DonationService {
    private final DonationRepository donations;
    private final HouseholdRepository households;
    private final DonationCampaignRepository campaigns;
    private final QrTransactionRepository qrTransactions;
    private final HistoryRecordService history;
    private final PaymentRecordRepository payments;

    public DonationService(DonationRepository donations, HouseholdRepository households,
                           DonationCampaignRepository campaigns, QrTransactionRepository qrTransactions,
                           HistoryRecordService history) {
        this(donations, households, campaigns, qrTransactions, history, null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public DonationService(DonationRepository donations, HouseholdRepository households,
                           DonationCampaignRepository campaigns, QrTransactionRepository qrTransactions,
                           HistoryRecordService history, PaymentRecordRepository payments) {
        this.donations = donations;
        this.households = households;
        this.campaigns = campaigns;
        this.qrTransactions = qrTransactions;
        this.history = history;
        this.payments = payments;
    }


    /** UC044: kèm mã ghi nhận nộp hiệu lực gần nhất để hủy ghi nhận tiền mặt sai (DG-09). */
    private DonationResponse respond(Donation donation) {
        var response = ResponseMappers.toDonationResponse(donation);
        if (payments == null) return response;
        Integer paymentId = payments.findAllByDonationId(donation.getId()).stream()
                .filter(p -> p.getStatus() == com.bluemoon.apartment.domain.vocabulary.PaymentStatus.EFFECTIVE)
                .max(java.util.Comparator.comparing(
                        com.bluemoon.apartment.domain.entity.PaymentRecord::getRecordedAt,
                        java.util.Comparator.nullsLast(java.time.LocalDateTime::compareTo)))
                .map(p -> p.getId())
                .orElse(null);
        if (paymentId == null) return response;
        return new DonationResponse(response.id(), response.householdId(), response.householdCode(),
                response.apartmentNumber(), response.donationCampaignId(), response.campaignName(),
                response.amount(), response.donationDate(), response.createdBy(), response.createdAt(),
                response.registrationStatus(), response.version(), paymentId);
    }

    public DonationResponse create(DonationRequest request) {
        Household household = households.findById(request.householdId())
                .orElseThrow(() -> new EntityNotFoundException("Household not found with id: " + request.householdId()));
        DonationCampaign campaign = campaigns.findById(request.donationCampaignId())
                .orElseThrow(() -> new EntityNotFoundException("Donation campaign not found with id: " + request.donationCampaignId()));

        if (campaign.getEndDate() != null && campaign.getEndDate().isBefore(LocalDate.now())) {
            throw new InvalidRequestException("Cannot donate to a campaign that has ended");
        }

        Donation saved = donations.save(Donation.builder()
                .household(household)
                .donationCampaign(campaign)
                .amount(request.amount())
                .donationDate(request.donationDate() != null ? request.donationDate() : LocalDate.now())
                .createdBy(CurrentUser.currentUsername())
                .build());
        history.recordAction("Donation", saved.getId(), "CREATE");
        return respond(saved);
    }

    @Transactional(readOnly = true)
    public DonationResponse getById(Integer id) {
        return donations.findById(id)
                .map(this::respond)
                .orElseThrow(() -> new EntityNotFoundException("Donation not found with id: " + id));
    }

    @Transactional(readOnly = true)
    public Page<DonationResponse> listAll(Pageable pageable) {
        return donations.findAll(pageable).map(this::respond);
    }

    @Transactional(readOnly = true)
    public List<DonationResponse> listByHousehold(Integer householdId) {
        if (!households.existsById(householdId)) {
            throw new EntityNotFoundException("Household not found with id: " + householdId);
        }
        return donations.findAllByHouseholdId(householdId).stream()
                .map(this::respond).toList();
    }

    @Transactional(readOnly = true)
    public List<DonationResponse> listByCampaign(Integer campaignId) {
        if (!campaigns.existsById(campaignId)) {
            throw new EntityNotFoundException("Donation campaign not found with id: " + campaignId);
        }
        return donations.findAllByDonationCampaignId(campaignId).stream()
                .map(this::respond).toList();
    }

    /**
     * UC043: hộ đăng ký đóng góp tự nguyện — chỉ khi đợt đang mở và trong thời gian kêu gọi,
     * tối đa một khoản chưa hủy cho mỗi hộ trong đợt, số tiền đăng ký bị ràng buộc trần.
     * Chưa tính vào tổng đã đóng góp cho tới khi nộp (UC044).
     */
    public DonationResponse register(Integer campaignId, Integer householdId, Long amountVnd) {
        DonationCampaign campaign = campaigns.findById(campaignId)
                .orElseThrow(() -> new EntityNotFoundException("Donation campaign not found with id: " + campaignId));
        Household household = households.findById(householdId)
                .orElseThrow(() -> new EntityNotFoundException("Household not found with id: " + householdId));
        requireCampaignOpen(campaign);
        if (household.getStatus() == HouseholdStatus.ENDED) {
            throw new InvalidRequestException("Household has ended");
        }
        if (amountVnd == null || amountVnd <= 0) {
            throw new InvalidRequestException("Registered amount must be positive");
        }
        if (amountVnd > 1_000_000_000_000L) {
            throw new InvalidRequestException("Registered amount exceeds the allowed maximum");
        }
        boolean existing = !donations.findAllByDonationCampaignIdAndHouseholdIdAndRegistrationStatusIn(
                campaignId, householdId,
                List.of(DonationRegistrationStatus.REGISTERED, DonationRegistrationStatus.PAID)).isEmpty();
        if (existing) {
            throw new InvalidRequestException("Household already has a non-cancelled donation in this campaign");
        }
        // C2 (UC043): kiểm lại tối đa một khoản chưa huỷ/hộ/đợt ngay trước khi lưu.
        boolean existingAtSave = !donations.findAllByDonationCampaignIdAndHouseholdIdAndRegistrationStatusIn(
                campaignId, householdId,
                List.of(DonationRegistrationStatus.REGISTERED, DonationRegistrationStatus.PAID)).isEmpty();
        if (existingAtSave) {
            throw new InvalidRequestException("Household already has a non-cancelled donation in this campaign");
        }
        Donation saved = donations.save(Donation.builder()
                .household(household)
                .donationCampaign(campaign)
                .amount((double) amountVnd)
                .donationDate(null)
                .registrationStatus(DonationRegistrationStatus.REGISTERED)
                .createdBy(CurrentUser.currentUsername())
                .build());
        history.recordAction("Donation", saved.getId(), "REGISTER",
                "registrationStatus: -> " + saved.getRegistrationStatus()
                        + "; amount: -> " + saved.getAmount() + "; campaign: -> " + campaignId);
        return respond(saved);
    }

    /**
     * UC044: hộ đã đăng ký chưa nộp trong một Đợt đóng góp để BQT đối chiếu thu tiền mặt/tiền QR,
     * lọc tùy chọn theo số căn và chủ hộ (snapshot hiện tại của hộ).
     */
    @Transactional(readOnly = true)
    public List<DonationResponse> listRegisteredUnpaid(Integer campaignId, String apartmentNumber, String headName) {
        campaigns.findById(campaignId)
                .orElseThrow(() -> new EntityNotFoundException("Donation campaign not found with id: " + campaignId));
        return donations.findAllByDonationCampaignId(campaignId).stream()
                .filter(d -> d.getRegistrationStatus() == DonationRegistrationStatus.REGISTERED)
                .filter(d -> apartmentNumber == null || apartmentNumber.isBlank()
                        || (d.getHousehold() != null && d.getHousehold().getApartmentNumber() != null
                                && d.getHousehold().getApartmentNumber().toLowerCase(java.util.Locale.ROOT)
                                        .contains(apartmentNumber.trim().toLowerCase(java.util.Locale.ROOT))))
                .filter(d -> headName == null || headName.isBlank()
                        || com.bluemoon.apartment.common.validation.TextSearch.containsNormalized(
                                d.getHousehold() == null ? null : d.getHousehold().getOwnerName(), headName))
                .sorted(java.util.Comparator.comparing(
                                (Donation d) -> d.getHousehold() == null || d.getHousehold().getApartmentNumber() == null
                                        ? "" : d.getHousehold().getApartmentNumber(), String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(d -> d.getCreatedAt() == null ? java.time.LocalDateTime.MIN : d.getCreatedAt()))
                .map(this::respond)
                .toList();
    }

    /**
     * UC044: ghi nhận hộ đã nộp khoản đã đăng ký bằng tiền mặt; đợt đã đóng vẫn nộp tiếp được
     * khoản đăng ký trước khi đóng, số tiền không đổi so với đã đăng ký.
     */
    public DonationResponse payRegistered(Integer id) {
        Donation donation = loadDonation(id);
        if (donation.getRegistrationStatus() != DonationRegistrationStatus.REGISTERED) {
            throw new InvalidRequestException("Only a registered donation can be paid");
        }
        if (donation.getDonationCampaign().getStatus() == DonationCampaignStatus.DRAFT_CANCELLED) {
            throw new InvalidRequestException("Donation campaign has been cancelled");
        }
        donation.setRegistrationStatus(DonationRegistrationStatus.PAID);
        donation.setDonationDate(LocalDate.now());
        Donation saved = donations.save(donation);
        // C3 (UC044): tiền mặt cũng tạo PaymentRecord như đường QR (hình thức/người/thời điểm ghi nhận
        // hiện ở UC040; huỷ ghi nhận qua PaymentService.cancelPayment đưa khoản về REGISTERED).
        if (payments != null) {
            PaymentRecord payment = payments.save(PaymentRecord.builder()
                    .donation(saved)
                    .method(PaymentMethod.CASH)
                    .amountVnd(Math.round(saved.getAmount()))
                    .status(PaymentStatus.EFFECTIVE)
                    .recordedBy(CurrentUser.currentUsername())
                    .build());
            history.recordAction("PaymentRecord", payment.getId(), "RECORD_PAYMENT",
                    "method: -> CASH; amountVnd: -> " + payment.getAmountVnd()
                            + "; donationId: -> " + saved.getId());
        }
        history.recordAction("Donation", saved.getId(), "PAY");
        return respond(saved);
    }

    /** UC043: hủy đăng ký chỉ khi đợt còn mở trong thời gian và không có QR chưa kết thúc. */
    public DonationResponse cancelRegistration(Integer id) {
        Donation donation = loadDonation(id);
        requireOpenRegistrationChange(donation, "cancelled");
        donation.setRegistrationStatus(DonationRegistrationStatus.CANCELLED);
        Donation saved = donations.save(donation);
        history.recordAction("Donation", saved.getId(), "CANCEL_REGISTRATION",
                "registrationStatus: REGISTERED -> CANCELLED; amount: " + saved.getAmount());
        return respond(saved);
    }

    /** Cư dân hủy đăng ký của chính hộ mình (UC043). */
    public DonationResponse cancelRegistrationForHousehold(Integer id, Integer householdId) {
        Donation donation = loadDonation(id);
        requireOwned(donation, householdId);
        return cancelRegistration(id);
    }

    /** Cư dân sửa số tiền đăng ký của hộ mình, chỉ khi còn đăng ký chưa nộp (UC043). */
    public DonationResponse updateAmountForHousehold(Integer id, Integer householdId, Long amountVnd) {
        return updateAmountForHousehold(id, householdId, amountVnd, null);
    }

    /** C2 (UC043): sửa số tiền kèm phiên bản mong đợi — lệch phiên bản nghĩa là đã bị sửa/nộp/huỷ bởi thao tác khác. */
    public DonationResponse updateAmountForHousehold(Integer id, Integer householdId, Long amountVnd,
                                                     Integer expectedVersion) {
        Donation donation = loadDonation(id);
        requireOwned(donation, householdId);
        com.bluemoon.apartment.common.error.VersionChecks.requireCurrent(expectedVersion, donation.getVersion(), "Donation registration");
        return updateAmount(donation, amountVnd);
    }

    /** Cư dân đăng ký đóng góp cho hộ mình (UC043). */
    public DonationResponse registerForHousehold(Integer campaignId, Integer householdId, Long amountVnd) {
        return register(campaignId, householdId, amountVnd);
    }

    /** UC043: trạng thái đăng ký hiện tại của hộ trong đợt, đủ bốn nhãn. */
    @Transactional(readOnly = true)
    public com.bluemoon.apartment.api.response.DonationRegistrationView registrationView(
            Integer campaignId, Integer householdId) {
        DonationCampaign campaign = campaigns.findById(campaignId)
                .orElseThrow(() -> new EntityNotFoundException("Donation campaign not found with id: " + campaignId));
        List<Donation> own = donations.findAllByDonationCampaignIdAndHouseholdIdAndRegistrationStatusIn(
                campaignId, householdId, List.of(DonationRegistrationStatus.REGISTERED,
                        DonationRegistrationStatus.PAID, DonationRegistrationStatus.CANCELLED));
        Donation current = own.stream()
                .filter(d -> d.getRegistrationStatus() != DonationRegistrationStatus.CANCELLED)
                .findFirst()
                .orElseGet(() -> own.stream().findFirst().orElse(null));
        if (current == null) {
            return new com.bluemoon.apartment.api.response.DonationRegistrationView(
                    campaignId, campaign.getName(), householdId, "NOT_REGISTERED", null, null);
        }
        String status = current.getRegistrationStatus().name();
        return new com.bluemoon.apartment.api.response.DonationRegistrationView(
                campaignId, campaign.getName(), householdId, status,
                current.getId(), current.getAmount());
    }

    private void requireOwned(Donation donation, Integer householdId) {
        if (donation.getHousehold() == null || !donation.getHousehold().getId().equals(householdId)) {
            throw new InvalidRequestException("Donation does not belong to your household");
        }
    }

    private void requireCampaignOpen(DonationCampaign campaign) {
        if (campaign.getStatus() != DonationCampaignStatus.OPEN) {
            throw new InvalidRequestException("Donation campaign is not open for registration");
        }
        LocalDate today = LocalDate.now();
        if (campaign.getStartDate() != null && today.isBefore(campaign.getStartDate())) {
            throw new InvalidRequestException("Donation campaign has not started yet");
        }
        if (campaign.getEndDate() != null && today.isAfter(campaign.getEndDate())) {
            throw new InvalidRequestException("Donation campaign has ended");
        }
    }

    private void requireOpenRegistrationChange(Donation donation, String verb) {
        if (donation.getRegistrationStatus() != DonationRegistrationStatus.REGISTERED) {
            throw new InvalidRequestException("Only a registered unpaid donation can be " + verb);
        }
        requireCampaignOpen(donation.getDonationCampaign());
        boolean unfinished = !qrTransactions.findAllByDonationIdAndStatusIn(donation.getId(),
                List.of(QrTransactionStatus.PENDING, QrTransactionStatus.NEEDS_PROCESSING)).isEmpty();
        if (unfinished) {
            throw new InvalidRequestException(
                    "A QR transaction is still unfinished; the registration cannot be changed");
        }
    }

    private Donation loadDonation(Integer id) {
        return donations.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Donation not found with id: " + id));
    }

    public DonationResponse update(Integer id, DonationRequest request) {
        Donation donation = loadDonation(id);
        if (donation.getRegistrationStatus() == DonationRegistrationStatus.REGISTERED
                && request.amount() != null) {
            return updateAmount(donation, Math.round(request.amount()));
        }
        if (donation.getRegistrationStatus() == DonationRegistrationStatus.CANCELLED) {
            throw new InvalidRequestException("Cancelled donation cannot be updated");
        }
        Double oldAmount = donation.getAmount();
        LocalDate oldDate = donation.getDonationDate();
        donation.setAmount(request.amount());
        if (request.donationDate() != null) {
            donation.setDonationDate(request.donationDate());
        }
        Donation saved = donations.save(donation);
        history.recordAction("Donation", saved.getId(), "UPDATE",
                "amount: " + oldAmount + " -> " + saved.getAmount()
                        + "; donationDate: " + oldDate + " -> " + saved.getDonationDate());
        return respond(saved);
    }

    private DonationResponse updateAmount(Donation donation, Long amountVnd) {
        requireOpenRegistrationChange(donation, "updated");
        if (amountVnd == null || amountVnd <= 0) {
            throw new InvalidRequestException("Registered amount must be positive");
        }
        if (amountVnd > 1_000_000_000_000L) {
            throw new InvalidRequestException("Registered amount exceeds the allowed maximum");
        }
        Double oldAmount = donation.getAmount();
        donation.setAmount((double) amountVnd);
        Donation saved = donations.save(donation);
        history.recordAction("Donation", saved.getId(), "UPDATE_REGISTRATION",
                "amount: " + oldAmount + " -> " + saved.getAmount());
        return respond(saved);
    }

    public void delete(Integer id) {
        donations.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Donation not found with id: " + id));
        donations.deleteById(id);
        history.recordAction("Donation", id, "DELETE");
    }

    @Transactional(readOnly = true)
    public HouseholdDonationBreakdown householdBreakdownByMonth(Integer month, Integer year) {
        YearMonth ym = monthRange(month, year);
        List<Donation> inMonth = donations.findAllByDonationDateBetween(ym.atDay(1), ym.atEndOfMonth());

        Map<Integer, List<Donation>> byHousehold = inMonth.stream()
                .collect(Collectors.groupingBy(d -> d.getHousehold().getId(), LinkedHashMap::new, Collectors.toList()));

        List<HouseholdDonationBreakdown.HouseholdDonationDetail> details = byHousehold.entrySet().stream()
                .map(entry -> {
                    List<Donation> own = entry.getValue();
                    double total = own.stream().mapToDouble(Donation::getAmount).sum();
                    return new HouseholdDonationBreakdown.HouseholdDonationDetail(
                            entry.getKey(),
                            own.get(0).getHousehold().getHouseholdCode(),
                            own.get(0).getHousehold().getApartmentNumber(),
                            total,
                            own.size());
                })
                .toList();

        double totalAmount = inMonth.stream().mapToDouble(Donation::getAmount).sum();
        return new HouseholdDonationBreakdown(
                month, year, details, totalAmount, inMonth.size(), details.size());
    }

    @Transactional(readOnly = true)
    public DonationMonthlyTotal monthlyTotal(Integer month, Integer year) {
        YearMonth ym = monthRange(month, year);
        List<Donation> inMonth = donations.findAllByDonationDateBetween(ym.atDay(1), ym.atEndOfMonth());

        double totalAmount = inMonth.stream().mapToDouble(Donation::getAmount).sum();
        long uniqueDonors = inMonth.stream().map(d -> d.getHousehold().getId()).distinct().count();
        return new DonationMonthlyTotal(
                month, year, totalAmount, inMonth.size(), (int) uniqueDonors,
                inMonth.isEmpty() ? 0.0 : totalAmount / inMonth.size());
    }

    @Transactional(readOnly = true)
    public List<DonationCampaignSummary> campaignSummaries(String startDate, String endDate) {
        LocalDate start = parseDate(startDate);
        LocalDate end = parseDate(endDate);
        List<Donation> inRange = donations.findAllByDonationDateBetween(start, end);

        Map<Integer, List<Donation>> byCampaign = inRange.stream()
                .collect(Collectors.groupingBy(d -> d.getDonationCampaign().getId(), LinkedHashMap::new, Collectors.toList()));

        return byCampaign.entrySet().stream()
                .map(entry -> {
                    List<Donation> own = entry.getValue();
                    double total = own.stream().mapToDouble(Donation::getAmount).sum();
                    long distinctDonors = own.stream().map(d -> d.getHousehold().getId()).distinct().count();
                    return new DonationCampaignSummary(
                            entry.getKey(),
                            own.get(0).getDonationCampaign().getName(),
                            total,
                            (int) distinctDonors,
                            own.isEmpty() ? 0.0 : total / own.size());
                })
                .toList();
    }

    private YearMonth monthRange(Integer month, Integer year) {
        if (month == null || year == null || month < 1 || month > 12) {
            throw new InvalidRequestException("Month must be between 1 and 12");
        }
        return YearMonth.of(year, month);
    }

    private LocalDate parseDate(String raw) {
        try {
            return LocalDate.parse(raw);
        } catch (DateTimeParseException | NullPointerException ex) {
            throw new InvalidRequestException("Dates must be in yyyy-MM-dd format");
        }
    }
}
