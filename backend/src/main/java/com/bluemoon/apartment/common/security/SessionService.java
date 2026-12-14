package com.bluemoon.apartment.common.security;

import com.bluemoon.apartment.domain.entity.UserSession;
import com.bluemoon.apartment.domain.repository.UserSessionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Phiên đăng nhập theo thiết bị (SRS NV02/UC017, BR-NV02-09): mở phiên khi đăng nhập, kiểm hiệu lực
 * theo thời gian không thao tác 30 phút và trần 12 giờ, thu hồi một phiên hoặc toàn bộ phiên.
 */
@Service
public class SessionService {
    public static final Duration IDLE_TIMEOUT = Duration.ofMinutes(30);
    public static final Duration MAX_LIFETIME = Duration.ofHours(12);

    private final UserSessionRepository sessions;

    public SessionService(UserSessionRepository sessions) {
        this.sessions = sessions;
    }

    /** Mở phiên cho thiết bị đang đăng nhập; trả mã phiên để gắn vào JWT. */
    @Transactional
    public String open(String username) {
        return open(username, null);
    }

    /** Mở phiên kèm thông tin thiết bị (User-Agent) của thiết bị đang đăng nhập. */
    @Transactional
    public String open(String username, String deviceInfo) {
        LocalDateTime now = LocalDateTime.now();
        String sessionId = UUID.randomUUID().toString();
        sessions.save(UserSession.builder()
                .id(sessionId)
                .username(username)
                .openedAt(now)
                .lastSeenAt(now)
                .deviceInfo(deviceInfo)
                .build());
        return sessionId;
    }

    /** UC017: chỉ thu hồi phiên hiện tại; phiên thiết bị khác giữ nguyên. */
    @Transactional
    public void revoke(String username, String sessionId) {
        if (sessionId == null) {
            return;
        }
        sessions.findByIdAndUsername(sessionId, username).ifPresent(session -> {
            if (session.getRevokedAt() == null) {
                session.setRevokedAt(LocalDateTime.now());
                session.setEndReason("LOGOUT");
                sessions.save(session);
            }
        });
    }

    /** Kết thúc mọi phiên khi đổi mật khẩu/khóa/hủy/đặt lại mật khẩu. */
    @Transactional
    public void revokeAll(String username) {
        LocalDateTime now = LocalDateTime.now();
        for (UserSession session : sessions.findAllByUsernameAndRevokedAtIsNull(username)) {
            session.setRevokedAt(now);
            session.setEndReason("REVOKED");
            sessions.save(session);
        }
    }

    /** Phiên còn hiệu lực khi chưa bị thu hồi, chưa quá 30 phút không thao tác và chưa quá 12 giờ. */
    @Transactional
    public boolean isValid(String sessionId, String username) {
        return isValid(sessionId, username, LocalDateTime.now());
    }

    /**
     * UC017 luồng 2b: phiên hết hạn được đánh dấu kết thúc kèm lý do ngay khi bị phát hiện —
     * EXPIRED_MAX_LIFETIME khi quá trần 12 giờ, EXPIRED_IDLE khi quá 30 phút không thao tác.
     */
    boolean isValid(String sessionId, String username, LocalDateTime now) {
        if (sessionId == null || username == null) {
            return false;
        }
        var found = sessions.findByIdAndUsername(sessionId, username);
        if (found.isEmpty()) {
            return false;
        }
        UserSession session = found.get();
        if (session.getRevokedAt() != null) {
            return false;
        }
        if (!session.getOpenedAt().plus(MAX_LIFETIME).isAfter(now)) {
            session.setRevokedAt(now);
            session.setEndReason("EXPIRED_MAX_LIFETIME");
            sessions.save(session);
            return false;
        }
        if (!session.getLastSeenAt().plus(IDLE_TIMEOUT).isAfter(now)) {
            session.setRevokedAt(now);
            session.setEndReason("EXPIRED_IDLE");
            sessions.save(session);
            return false;
        }
        return true;
    }

    /** Ghi nhận thao tác của người dùng trong phiên; giới hạn tần suất ghi để không bắn DB mỗi request. */
    @Transactional
    public void touch(String sessionId, String username) {
        if (sessionId == null || username == null) {
            return;
        }
        LocalDateTime now = LocalDateTime.now();
        sessions.findByIdAndUsername(sessionId, username)
                .filter(session -> session.getRevokedAt() == null)
                .filter(session -> session.getLastSeenAt().isBefore(now.minusMinutes(1)))
                .ifPresent(session -> {
                    session.setLastSeenAt(now);
                    sessions.save(session);
                });
    }
}
