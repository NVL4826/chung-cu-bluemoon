# Blue Moon Apartment Manager

Spring Boot backend + React/TypeScript frontend for managing an apartment building:
households, residents, population changes, fee types/collections, utility bills,
vehicles and vehicle fees, donation campaigns and donations, users and audit history.
Also exposes a GraphQL endpoint (`/graphql`) for household/donation queries and stats.

## Requirements

- Java 25+ (Gradle toolchain tự tải JDK 25 qua foojay nếu máy chưa có)
- Node.js 26+
- MySQL 8.4 (or Docker Compose)

> VS Code: install the **TypeScript 7** extension (`TypeScriptTeam.native-preview`)
> so the editor's language server matches the `tsc` 7.0.2 used in CI.

## Run with Docker Compose (backend + MySQL)

```bash
export JWT_SECRET='<at least 64 characters>'
docker compose up --build
```

Backend listens on `http://localhost:8081`. Mail is optional: set `MAIL_HOST`,
`MAIL_USERNAME`, `MAIL_PASSWORD` to enable outbound mail.

## Chạy local không cần MySQL

```bash
cd backend
./gradlew bootRun --args='--spring.profiles.active=local'
```

H2 in-memory, schema tự tạo. Truy cập `/h2-console` để xem DB.

## Run locally

Backend:

```bash
cd backend
export JWT_SECRET='<at least 64 characters>'
./gradlew bootRun
```

Frontend:

```bash
cd frontend
npm install
npm run dev    # http://localhost:3000
```

Configuration is entirely through environment variables (see
`backend/src/main/resources/application.yml`); no credentials are stored in the repo.

## Tests

- Backend: `cd backend && ./gradlew test`
- Frontend: `cd frontend && npm run build` (type-check + production build)

See `Testing.md` for a summary of the test coverage.
