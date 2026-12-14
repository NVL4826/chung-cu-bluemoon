# syntax=docker/dockerfile:1
# Stage 1: build bản tĩnh bằng Node (khớp engines >= 26 trong package.json).
# API_BASE_URL để mặc định tương đối /api/v1: nginx proxy sang backend cùng origin,
# nên không cần biết trước địa chỉ backend ở máy chủ khi build.
FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_API_BASE_URL=/api/v1
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
RUN npm run build

# Stage 2: phục vụ bằng nginx.
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=6 \
  CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
