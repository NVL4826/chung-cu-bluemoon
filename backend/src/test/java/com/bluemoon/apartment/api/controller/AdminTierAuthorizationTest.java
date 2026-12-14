package com.bluemoon.apartment.api.controller;

import com.bluemoon.apartment.domain.entity.AppUser;
import com.bluemoon.apartment.domain.repository.AppUserRepository;
import com.bluemoon.apartment.domain.vocabulary.UserRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Phân tầng quản trị qua JWT thật: ADMIN thường quản lý tài khoản USER và vận hành BQT,
 * nhưng không tạo/thăng cấp tài khoản admin (ADMIN/SUPER_ADMIN) và không đụng tài khoản
 * SUPER_ADMIN; SUPER_ADMIN root làm được mọi việc quản lý tài khoản.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class AdminTierAuthorizationTest {

    private static final String PASSWORD = "ResidentPass1";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private AppUserRepository users;
    @Autowired
    private PasswordEncoder passwordEncoder;

    @BeforeEach
    void seed() {
        users.save(account("junior.admin", Set.of(UserRole.ADMIN)));
        users.save(account("root.admin", Set.of(UserRole.SUPER_ADMIN)));
        users.save(account("plain.user", Set.of(UserRole.USER)));
    }

    private AppUser account(String username, Set<UserRole> roles) {
        return AppUser.builder()
                .id(UUID.randomUUID().toString())
                .username(username).password(passwordEncoder.encode(PASSWORD))
                .email(username + "@example.com").name(username)
                .roles(roles)
                .build();
    }

    private String loginToken(String username) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + username + "\",\"password\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isOk())
                .andReturn();
        Matcher matcher = Pattern.compile("\"token\"\\s*:\\s*\"([^\"]+)\"")
                .matcher(result.getResponse().getContentAsString());
        if (!matcher.find()) {
            throw new AssertionError("No token in login response for " + username);
        }
        return matcher.group(1);
    }

    private String createUserBody(String username, String rolesJson) {
        return "{\"username\":\"" + username + "\",\"password\":\"Tro59y!Mb2Qp8Ze4Kx\","
                + "\"email\":\"" + username + "@example.com\",\"name\":\"New User\",\"roles\":" + rolesJson + "}";
    }

    @Test
    void juniorAdminCannotCreateOrPromoteAdminsButSuperAdminCan() throws Exception {
        String junior = loginToken("junior.admin");
        String root = loginToken("root.admin");

        // Junior tạo tài khoản USER thuần: được phép.
        mockMvc.perform(post("/api/v1/users")
                        .header("Authorization", "Bearer " + junior)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createUserBody("new.resident", "[\"USER\"]")))
                .andExpect(status().isCreated());

        // Junior tạo tài khoản ADMIN hoặc SUPER_ADMIN: bị chặn 403.
        mockMvc.perform(post("/api/v1/users")
                        .header("Authorization", "Bearer " + junior)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createUserBody("sneaky.admin", "[\"ADMIN\"]")))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/users")
                        .header("Authorization", "Bearer " + junior)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createUserBody("sneaky.root", "[\"SUPER_ADMIN\"]")))
                .andExpect(status().isForbidden());

        // Junior thăng cấp USER lên ADMIN: bị chặn 403.
        mockMvc.perform(put("/api/v1/users/{username}/roles", "plain.user")
                        .header("Authorization", "Bearer " + junior)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("[\"ADMIN\"]"))
                .andExpect(status().isForbidden());

        // Root tạo ADMIN và thăng cấp: được phép.
        mockMvc.perform(post("/api/v1/users")
                        .header("Authorization", "Bearer " + root)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createUserBody("second.admin", "[\"ADMIN\"]")))
                .andExpect(status().isCreated());
        mockMvc.perform(put("/api/v1/users/{username}/roles", "plain.user")
                        .header("Authorization", "Bearer " + root)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("[\"ADMIN\"]"))
                .andExpect(status().isOk());
    }

    @Test
    void juniorAdminCannotTouchSuperAdminAccountButCanResetResidentPassword() throws Exception {
        String junior = loginToken("junior.admin");

        // Đặt lại mật khẩu của SUPER_ADMIN: bị chặn 403.
        mockMvc.perform(post("/api/v1/users/{username}/reset-password", "root.admin")
                        .header("Authorization", "Bearer " + junior)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"directVerified\":true}"))
                .andExpect(status().isForbidden());

        // Sửa thông tin của SUPER_ADMIN: bị chặn 403.
        mockMvc.perform(put("/api/v1/users/{username}", "root.admin")
                        .header("Authorization", "Bearer " + junior)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Root Renamed\",\"email\":\"root2@example.com\"}"))
                .andExpect(status().isForbidden());

        // Đặt lại mật khẩu cư dân USER: được phép (UC025 hằng ngày của BQT).
        mockMvc.perform(post("/api/v1/users/{username}/reset-password", "plain.user")
                        .header("Authorization", "Bearer " + junior)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"directVerified\":true}"))
                .andExpect(status().isOk());
    }
}
