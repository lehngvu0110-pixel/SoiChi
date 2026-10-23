# ==========================================
# SOICHI AI — GOOGLE CLOUD RUN DOCKERFILE
# ==========================================

# Stage 1: Build Frontend and Backend
FROM node:22-alpine AS builder

WORKDIR /app

# Copy root and workspace manifests
COPY package*.json ./
COPY shared/package*.json ./shared/
COPY server/package*.json ./server/
COPY client/package*.json ./client/

# Install all dependencies including devDependencies for building
RUN npm install

# Copy source trees
COPY shared/ ./shared/
COPY server/ ./server/
COPY client/ ./client/

# Build shared, client, and server
RUN npm run build

# Generate synthetic PDFs
RUN node -e "import('./server/dist/fixtures/generateSyntheticPdfs.js').then(m => m.generateSyntheticPdfs('./server/fixtures'))" || true

# Stage 2: Production Runtime
FROM node:22-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080

COPY package*.json ./
COPY shared/package*.json ./shared/
COPY server/package*.json ./server/
COPY client/package*.json ./client/

# Install only production dependencies
RUN npm install --omit=dev

# Copy compiled artifacts from builder
COPY --from=builder /app/shared/dist ./shared/dist
COPY --from=builder /app/client/dist ./client/dist
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/server/fixtures ./server/fixtures

# Create uploads directory
RUN mkdir -p /app/uploads

EXPOSE 8080

CMD ["node", "server/dist/index.js"]
