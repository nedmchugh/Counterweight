# syntax=docker/dockerfile:1

# Stage 1: type check and build the static site with Vite.
FROM ubuntu:24.04 AS build

# Ubuntu 24.04 packages Node 18, which is too old for this project, so the official release is used.
# To upgrade, change the version and both checksums (https://nodejs.org/dist/vX.Y.Z/SHASUMS256.txt).
ARG NODE_VERSION=24.24.0
ARG NODE_SHA256_AMD64=dde10a3a9dc4b3a942ecd0aef322dd9ed3ad869eebe7988cfba8101efd6ea937
ARG NODE_SHA256_ARM64=b6f6681e3560e4d61ffbcd6686e25640624276f4b6b28015647bbeee0fb9a5a8

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*

RUN set -eu; \
  case "$(dpkg --print-architecture)" in \
    amd64) arch=x64; sum="$NODE_SHA256_AMD64" ;; \
    arm64) arch=arm64; sum="$NODE_SHA256_ARM64" ;; \
    *) echo "Unsupported architecture: $(dpkg --print-architecture)" >&2; exit 1 ;; \
  esac; \
  curl -fsSL -o /tmp/node.tar.gz \
    "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-${arch}.tar.gz"; \
  echo "${sum}  /tmp/node.tar.gz" | sha256sum -c -; \
  tar -xzf /tmp/node.tar.gz -C /usr/local --strip-components=1 --no-same-owner; \
  rm /tmp/node.tar.gz

WORKDIR /app

# Dependencies are a separate layer, so a source change does not install them again.
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run typecheck && npm run build

# Stage 2: only nginx and the built files.
FROM ubuntu:24.04

RUN apt-get update \
  && apt-get install -y --no-install-recommends nginx \
  && rm -rf /var/lib/apt/lists/*

COPY docker/nginx/ /etc/nginx/counterweight/
COPY --from=build /app/dist/ /srv/counterweight/

USER www-data
EXPOSE 8080 8443

# The health port listens inside the container only, and answers in both HTTP and HTTPS mode.
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --start-interval=1s CMD \
  ["bash", "-c", "exec 3<>/dev/tcp/127.0.0.1/8081 && printf 'GET / HTTP/1.0\\r\\n\\r\\n' >&3 && grep -q '200 OK' <&3"]

STOPSIGNAL SIGQUIT
ENTRYPOINT ["nginx", "-e", "stderr", "-g", "daemon off;", "-c"]
# build-and-run passes https.conf instead when it serves HTTPS.
CMD ["/etc/nginx/counterweight/http.conf"]
