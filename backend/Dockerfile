# syntax=docker/dockerfile:1
# Stage 1: build jar bằng Gradle wrapper (toolchain tự tải Temurin 25)
FROM eclipse-temurin:25-jdk AS build
WORKDIR /app
COPY gradlew settings.gradle build.gradle ./
COPY gradle ./gradle
COPY src ./src
RUN chmod +x gradlew && ./gradlew bootJar -x test --no-daemon

# Stage 2: chạy trên JRE với người dùng không phải root
FROM eclipse-temurin:25-jre
WORKDIR /app
RUN groupadd --system app && useradd --system --gid app app
COPY --from=build /app/build/libs/*.jar backend.jar
USER app
EXPOSE 8081
# Probe HTTP thật (không cần cài curl trong image): backend phải trả lời HTTP,
# không chỉ mở cổng TCP. Endpoint validate nằm trong permitAll nên không cần token thật.
HEALTHCHECK --interval=10s --timeout=5s --start-period=40s --retries=12 \
  CMD bash -c 'exec 3<> /dev/tcp/127.0.0.1/8081 && printf "GET /api/v1/auth/validate?token=health HTTP/1.0\r\nHost: 127.0.0.1\r\n\r\n" >&3 && head -n 1 <&3 | grep -q "HTTP/"'
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar backend.jar"]
