# SOICHI AI — DEPLOYMENT & OPERATION GUIDE

---

## 1. Local Development Setup

### Prerequisites
- Node.js v20+ or v22+
- npm v10+

### Steps
1. Clone the repository and navigate to root:
   ```bash
   cd d:\code\SoiChi
   ```
2. Copy environment file:
   ```bash
   cp .env.example .env
   ```
3. Install dependencies:
   ```bash
   npm install
   ```
4. Build shared types and generate synthetic PDFs:
   ```bash
   npm run build --workspace=shared
   npx tsx server/src/fixtures/runGenerate.ts
   ```
5. Run development servers (runs Express on 5000 and Vite on 5173 concurrently):
   ```bash
   npm run dev
   ```
6. Open your browser at `http://localhost:5173`.

---

## 2. Running Automated Tests

Run Vitest unit and integration tests across the risk engine and verification state machine:
```bash
npm test
```

---

## 3. Local Production Container (Docker)

1. Build Docker image:
   ```bash
   docker build -t soichi-ai:latest .
   ```
2. Run container:
   ```bash
   docker run -p 8080:8080 -e PORT=8080 -e NODE_ENV=production soichi-ai:latest
   ```
3. Access at `http://localhost:8080`.

---

## 4. Google Cloud Run Deployment

### Option A: Using `gcloud` CLI
```bash
# 1. Authenticate with Google Cloud
gcloud auth login
gcloud config set project YOUR_PROJECT_ID

# 2. Build and Deploy directly to Cloud Run
gcloud run deploy soichi-ai \
  --source . \
  --region asia-southeast1 \
  --platform managed \
  --allow-unauthenticated \
  --set-env-vars NODE_ENV=production,DEFAULT_TIMEZONE=Asia/Ho_Chi_Minh
```

### Option B: Using Google Cloud Build
```bash
gcloud builds submit --config cloudbuild.yaml .
```

---

## 5. Environment Variables Reference

| Variable | Description | Required | Default |
|---|---|---|---|
| `PORT` | HTTP server port | Yes | `5000` (or `8080` on Cloud Run) |
| `NODE_ENV` | Environment mode | Yes | `development` |
| `CLIENT_ORIGIN` | CORS allowed origin for Vite dev | No | `http://localhost:5173` |
| `GEMINI_API_KEY` | Google AI Studio API Key | Optional for Demo | Sample Replay active when empty |
| `GEMINI_MODEL` | Gemini Model identifier | No | `gemini-2.5-flash` |
| `FIREBASE_PROJECT_ID` | Firebase Project ID | Optional | Local store active when empty |
| `GOOGLE_CLIENT_ID` | Google Workspace OAuth ID | Optional | Simulated Mode active when empty |
