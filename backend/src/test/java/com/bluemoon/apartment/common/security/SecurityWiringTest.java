package com.bluemoon.apartment.common.security;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class SecurityWiringTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void protectedPathsRequireAuthentication() throws Exception {
        mockMvc.perform(get("/api/v1/households"))
                .andExpect(status().isForbidden());
    }

    @Test
    void authPathsArePermittedThroughTheFilterChain() throws Exception {
        // No handler for this path: permitted by security, so the
        // request reaches the dispatcher and answers 404 instead of 403.
        mockMvc.perform(get("/api/v1/auth/unknown-endpoint"))
                .andExpect(status().isNotFound());
    }
}
