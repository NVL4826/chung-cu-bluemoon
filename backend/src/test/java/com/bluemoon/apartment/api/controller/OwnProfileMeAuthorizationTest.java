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

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * UC022 bước 2: GET /auth/me trả hồ sơ của chính tài khoản cho mọi vai trò (kể cả USER)
 * để biểu mẫu Hồ sơ luôn điền sẵn giá trị hiện tại; chưa đăng nhập bị từ chối.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class OwnProfileMeAuthorizationTest {

    private static final String PASSWORD = "ResidentPass1";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private AppUserRepository users;
    @Autowired
    private PasswordEncoder passwordEncoder;

    @BeforeEach
    void seed() {
        users.save(AppUser.builder()
                .id(UUID.randomUUID().toString())
                .username("me.resident").password(passwordEncoder.encode(PASSWORD))
                .email("me.resident@example.com").name("Me Resident")
                .phoneNumber("0901999888")
                .roles(Set.of(UserRole.USER))
                .build());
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

    @Test
    void residentReadsOwnProfileViaMe() throws Exception {
        String token = loginToken("me.resident");

        mockMvc.perform(get("/api/v1/auth/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("me.resident"))
                .andExpect(jsonPath("$.phoneNumber").value("0901999888"))
                .andExpect(jsonPath("$.email").value("me.resident@example.com"));
    }

    @Test
    void anonymousCannotReadMe() throws Exception {
        mockMvc.perform(get("/api/v1/auth/me"))
                .andExpect(status().is4xxClientError());
    }
}
