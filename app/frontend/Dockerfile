# Presentation tier: static site served by an unprivileged Nginx (runs as non-root on port 8080)
FROM nginxinc/nginx-unprivileged:mainline-alpine

LABEL org.opencontainers.image.title="nstc-frontend" \
      org.opencontainers.image.description="NSTC exam registration - web frontend"

# BACKEND_URL is filled into the Nginx config when the container starts.
#   docker compose : http://backend:3000
#   kubernetes     : http://backend.nstc.svc.cluster.local:3000
#   aws ecs        : http://127.0.0.1:3000
ENV BACKEND_URL=http://backend:3000 \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1

# Apply OS security fixes released after the base image was built
# (Trivy blocks the build on fixable CRITICAL CVEs), then drop back to the non-root user.
USER root
RUN apk upgrade --no-cache
USER 101

COPY --chown=nginx:nginx nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --chown=nginx:nginx public/ /usr/share/nginx/html/

EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --retries=3 CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
