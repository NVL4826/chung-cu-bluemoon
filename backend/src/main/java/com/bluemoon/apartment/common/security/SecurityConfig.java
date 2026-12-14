package com.bluemoon.apartment.common.security;

import jakarta.servlet.DispatcherType;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    BearerTokenFilter bearerTokenFilter(TokenProvider tokens, UserDetailsService userDetailsService,
                                        SessionService sessions) {
        return new BearerTokenFilter(tokens, userDetailsService, sessions);
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    AuthenticationProvider authenticationProvider(UserDetailsService userDetailsService,
                                                  PasswordEncoder passwordEncoder) {
        DaoAuthenticationProvider provider = new DaoAuthenticationProvider(userDetailsService);
        provider.setPasswordEncoder(passwordEncoder);
        return provider;
    }

    @Bean
    AuthenticationManager authenticationManager(AuthenticationConfiguration configuration) throws Exception {
        return configuration.getAuthenticationManager();
    }

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http,
                                            AuthenticationProvider authenticationProvider,
                                            BearerTokenFilter bearerTokenFilter) throws Exception {
        http
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(csrf -> csrf.disable())
                .headers(headers -> headers.frameOptions(frame -> frame.sameOrigin()))
                .authorizeHttpRequests(auth -> auth
                        .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                        .requestMatchers(org.springframework.http.HttpMethod.POST,
                                "/api/v1/auth/change-password", "/api/v1/auth/profile", "/api/v1/auth/logout").authenticated()
                        // UC022: đọc hồ sơ của chính mình — vẫn cần đăng nhập (tránh permitAll của /auth/** bên dưới).
                        .requestMatchers(org.springframework.http.HttpMethod.GET, "/api/v1/auth/me").authenticated()
                        // UC042: callback cổng QR xác thực bằng token chia sẻ ở controller/service, không cần JWT.
                        .requestMatchers(org.springframework.http.HttpMethod.POST, "/api/v1/qr/*/confirm").permitAll()
                        .requestMatchers("/api/v1/auth/**").permitAll()
                        .requestMatchers("/h2-console/**").permitAll()
                        .anyRequest().authenticated())
                .sessionManagement(session -> session
                        .sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authenticationProvider(authenticationProvider)
                .addFilterBefore(bearerTokenFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    /** Danh sách origin cross-origin được phép (app.cors.allowed-origins / CORS_ALLOWED_ORIGINS). */
    @org.springframework.beans.factory.annotation.Value(
            "${app.cors.allowed-origins:http://localhost:3000,http://localhost:3001}")
    private String allowedOrigins;

    private CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        java.util.List<String> origins = java.util.Arrays.stream(allowedOrigins.split(","))
                .map(String::trim)
                .filter(origin -> !origin.isEmpty())
                .toList();
        if (origins.isEmpty()) {
            // QUAN TRỌNG: danh sách origin rỗng khiến Spring từ chối 403 MỌI request có header
            // Origin từ trình duyệt (kể cả same-origin qua nginx proxy) ngay tại CorsFilter,
            // trước khi tới controller — đăng nhập cũng dính. Deploy mặc định để trống env này
            // nên fallback phản chiếu mọi origin; API xác thực bằng Authorization header (không
            // cookie ambient) nên rủi ro CSRF không tăng. Khai báo CORS_ALLOWED_ORIGINS tường
            // minh để thu hẹp lại khi cần.
            org.slf4j.LoggerFactory.getLogger(SecurityConfig.class).warn(
                    "CORS_ALLOWED_ORIGINS is empty; allowing all origins via allowedOriginPatterns(\"*\")");
            configuration.setAllowedOriginPatterns(java.util.List.of("*"));
        } else {
            configuration.setAllowedOrigins(origins);
        }
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("*"));
        configuration.setAllowCredentials(true);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }
}
