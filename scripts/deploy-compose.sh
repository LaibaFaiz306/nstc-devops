#!/usr/bin/env bash
# Runs the three tiers with Docker Compose on the app server (port 8080), using images from ECR.
# Usage: deploy-compose.sh <ecr-registry> <image-tag>
set -euo pipefail

REGISTRY="${1:?registry missing}"
TAG="${2:?tag missing}"
REGION="${AWS_REGION:-ap-south-1}"
DIR=/opt/nstc/compose

aws ecr get-login-password --region "$REGION" | docker login --username AWS --password-stdin "$REGISTRY"
sed -i "s|^TAG=.*|TAG=$TAG|; s|^REGISTRY=.*|REGISTRY=$REGISTRY|" "$DIR/.env"

cd "$DIR"
docker compose pull
docker compose up -d --no-build --remove-orphans
docker compose ps
