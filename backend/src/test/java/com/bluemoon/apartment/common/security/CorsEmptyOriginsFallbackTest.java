package com.bluemoon.apartment.common.security;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * CORS_ALLOWED_ORIGINS để trống (mặc định compose): các request từ trình duyệt — luôn kèm
 * header Origin, kể cả same-origin qua nginx — không được bị CorsFilter chặn 403 trước khi
 * tới controller. Fallback phản chiếu mọi origin qua allowedOriginPatterns("*") (API xác thực
 * bằng Authorization header, không dùng cookie ambient).
 */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.cors.allowed-origins=")
class CorsEmptyOriginsFallbackTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void actualRequestWithOriginReachesControllerWhenOriginsEmpty() throws Exception {
        // Sai mật khẩu phải nhận 401 từ controller, không phải 403 từ CorsFilter.
        mockMvc.perform(post("/api/v1/auth/login")
                        .header("Origin", "http://localhost:18080")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"nobody\",\"password\":\"whatever12345\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void preflightWithOriginIsAllowedWhenOriginsEmpty() throws Exception {
        mockMvc.perform(options("/api/v1/auth/login")
                        .header("Origin", "http://localhost:18080")
                        .header("Access-Control-Request-Method", "POST")
                        .header("Access-Control-Request-Headers", "content-type"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:18080"));
    }
}
