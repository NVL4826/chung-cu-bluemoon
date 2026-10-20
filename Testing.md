# Testing

## Backend (`backend/`, JUnit 5)

Run: `./gradlew test`

Coverage highlights:

- Error handling: business/validation/auth/missing-resource/wrong-method mapping.
- Persistence: `@DataJpaTest` slice over H2 for derived queries, aggregates
  (paid vs expected per month), active campaigns, lookups by username/reset code.
- Contracts: DTO validation messages, JSON field names and date formats,
  `ApiResponse` envelope shape.
- Security: token issue/parse/expiry/tamper, bearer filter branches, user-details
  authorities, filter-chain wiring (403 protected vs 404 permitted unknown path).
- Services: auth flows (register forces USER role, duplicate handling, login,
  forgot/reset password), household/resident/population rules, fee collection
  generation and statistics, vehicle fee monthly/day/renew, donation stats.
- Controllers: MockMvc end-to-end slice — auth flow over HTTP, household CRUD +
  validation body shape, fee types, fee-collection generation + statistics,
  vehicle-fee-config raw responses, utility-bill mark-paid, GraphQL queries.

## Frontend (`frontend/`)

Run: `npm run build` — TypeScript check (`tsc --noEmit`) plus the Vite
production build. `npm test` — Vitest smoke tests for auth context, login
page, and pagination hook.
