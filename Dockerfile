FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json tsconfig.json ./
RUN npm ci
COPY src ./src
RUN npm run build

FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/dist ./dist
COPY src/db/schema.sql ./dist/db/schema.sql
COPY src/docs/openapi.base.yaml ./dist/docs/openapi.base.yaml
COPY public ./public
# Run as non-root user (CIS Docker Benchmark requirement)
RUN addgroup -S carddemo && adduser -S carddemo -G carddemo
USER carddemo
EXPOSE 3000
CMD ["node", "dist/server.js"]
