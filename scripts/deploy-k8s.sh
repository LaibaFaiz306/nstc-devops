#!/usr/bin/env bash
# Deploys one image version to the Minikube cluster on the app server.
# Usage: deploy-k8s.sh <ecr-registry> <image-tag>
# Called by Jenkins over SSH; also works by hand on the app server.
set -euo pipefail

REGISTRY="${1:?registry missing}"
TAG="${2:?tag missing}"
REGION="${AWS_REGION:-ap-south-1}"
DIR="$(cd "$(dirname "$0")/.." && pwd)"
SECRETS_FILE=/etc/nstc/secrets.env

echo ">> Deploying $TAG from $REGISTRY"
kubectl apply -f "$DIR/k8s/00-namespace.yaml"

# Pull secret for ECR (ECR tokens last 12h, so it is refreshed on every deploy).
kubectl -n nstc create secret docker-registry ecr-pull \
  --docker-server="$REGISTRY" --docker-username=AWS \
  --docker-password="$(aws ecr get-login-password --region "$REGION")" \
  --dry-run=client -o yaml | kubectl apply -f -

# App secrets, written to the server by Ansible (never stored in Git).
kubectl -n nstc create secret generic nstc-secrets --from-env-file="$SECRETS_FILE" \
  --dry-run=client -o yaml | kubectl apply -f -

TMP="$(mktemp -d)"
cp "$DIR"/k8s/*.yaml "$TMP"/
sed -i "s|IMAGE_BACKEND|$REGISTRY/nstc-backend:$TAG|; s|APP_VERSION_VALUE|$TAG|" "$TMP/20-backend.yaml"
sed -i "s|IMAGE_FRONTEND|$REGISTRY/nstc-frontend:$TAG|" "$TMP/30-frontend.yaml"
kubectl apply -f "$TMP"
rm -rf "$TMP"

kubectl -n nstc rollout status deploy/postgres --timeout=180s
kubectl -n nstc rollout status deploy/backend --timeout=180s
kubectl -n nstc rollout status deploy/frontend --timeout=180s
kubectl -n nstc get pods -o wide
echo ">> Deploy of $TAG finished"
