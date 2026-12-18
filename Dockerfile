# Debian 13 matches gcr.io/distroless/nodejs26-debian13 (fewer published CVEs than node:*-slim).
FROM debian:trixie-slim AS ton-builder
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
    git ca-certificates \
    build-essential cmake clang gperf \
    autoconf automake libtool \
    libgflags-dev zlib1g-dev libssl-dev libreadline-dev libmicrohttpd-dev pkg-config libgsl-dev \
    && rm -rf /var/lib/apt/lists/*

ENV CC=clang
ENV CXX=clang++
ENV CCACHE_DISABLE=1

WORKDIR /src
RUN git clone --recursive https://github.com/ton-blockchain/ton.git

WORKDIR /src/ton
RUN mkdir build && cd build && \
    cmake -DCMAKE_BUILD_TYPE=Release \
          -DCMAKE_C_COMPILER=clang \
          -DCMAKE_CXX_COMPILER=clang++ \
          -DPORTABLE=1 \
          .. && \
    make -j4 validator-engine-console generate-random-id

# Bundle binaries + ldd libs for distroless (see LD_LIBRARY_PATH in runtime).
RUN set -eux; \
    bundle=/ton-runtime; \
    libdest="$bundle/usr/lib/x86_64-linux-gnu"; \
    mkdir -p "$libdest"; \
    for bin in \
      /src/ton/build/validator-engine-console/validator-engine-console \
      /src/ton/build/utils/generate-random-id; do \
      ldd "$bin" | awk '/=> \// {print $3}'; \
    done | sort -u | while read -r lib; do \
      cp -a "$lib" "$libdest/"; \
      real=$(readlink -f "$lib"); \
      [ "$real" != "$lib" ] && cp -a "$real" "$libdest/$(basename "$real")"; \
    done; \
    install -D -m755 /src/ton/build/validator-engine-console/validator-engine-console \
      "$bundle/usr/src/validator-engine-console/validator-engine-console"; \
    install -D -m755 /src/ton/build/utils/generate-random-id \
      "$bundle/usr/local/bin/generate-random-id"

# --- Node app build (not shipped; only dist/ + node_modules go to runtime) ---
FROM node:26-bookworm-slim AS app-builder
WORKDIR /app
COPY package.json yarn.lock ./
RUN npm install -g yarn@1.22.22 && yarn install
COPY tsconfig.json ./
COPY src ./src
RUN yarn build

FROM gcr.io/distroless/nodejs26-debian13:nonroot AS runtime
COPY --from=ton-builder /ton-runtime /
WORKDIR /app
COPY --from=app-builder --chown=nonroot:nonroot /app/dist ./dist
COPY --from=app-builder --chown=nonroot:nonroot /app/node_modules ./node_modules

ENV NODE_ENV=production
ENV LD_LIBRARY_PATH=/usr/lib/x86_64-linux-gnu
CMD ["dist/index.js"]