#!/usr/bin/env bash
set -euo pipefail

PROJECT_ID="${GCP_PROJECT_ID:?Set GCP_PROJECT_ID}"
REGION="${GCP_REGION:-us-central1}"
SERVICE_NAME="repairops"
IMAGE="gcr.io/${PROJECT_ID}/${SERVICE_NAME}:latest"

echo "==> Building Docker image..."
docker build -t "${IMAGE}" .

echo "==> Pushing to GCR..."
docker push "${IMAGE}"

echo "==> Deploying to Cloud Run..."
gcloud run deploy "${SERVICE_NAME}" \
  --image "${IMAGE}" \
  --region "${REGION}" \
  --platform managed \
  --allow-unauthenticated \
  --port 8080 \
  --memory 1Gi \
  --cpu 1 \
  --min-instances 0 \
  --max-instances 10 \
  --add-cloudsql-instances "${CLOUD_SQL_CONNECTION:?Set CLOUD_SQL_CONNECTION}" \
  --set-secrets "DATABASE_URL=repairops-database-url:latest,GEMINI_API_KEY=repairops-gemini-api-key:latest,AUTH_SECRET=repairops-auth-secret:latest" \
  --set-env-vars "GCP_PROJECT_ID=${PROJECT_ID},GCS_BUCKET_NAME=${GCS_BUCKET_NAME:-repairops-attachments},APP_BASE_URL=${APP_BASE_URL}"

echo "==> Deployment complete!"
gcloud run services describe "${SERVICE_NAME}" --region "${REGION}" --format="value(status.url)"
