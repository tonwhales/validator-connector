FROM node:26

# Dependencies (gperf etc. match ton-blockchain/ton build expectations)
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && \
    apt-get install -y \
    wget git python3 python3-pip build-essential make cmake clang gperf \
    libgflags-dev zlib1g-dev libssl-dev libreadline-dev libmicrohttpd-dev pkg-config libgsl-dev \
    && rm -rf /var/lib/apt/lists/*

ENV CC=clang
ENV CXX=clang++
ENV CCACHE_DISABLE=1

WORKDIR /usr/src
RUN git clone --recursive https://github.com/ton-blockchain/ton.git

WORKDIR /usr/src/ton
RUN mkdir build && cd build && \
    cmake -DCMAKE_BUILD_TYPE=Release \
          -DCMAKE_C_COMPILER=clang \
          -DCMAKE_CXX_COMPILER=clang++ \
          -DPORTABLE=1 \
          .. && \
    make -j4 validator-engine-console generate-random-id && \
    install -D validator-engine-console/validator-engine-console \
        /usr/src/validator-engine-console/validator-engine-console

# App
WORKDIR /usr/src/app
COPY package.json ./
COPY yarn.lock ./
RUN npm install -g yarn@1.22.22 && yarn install
COPY . .
RUN yarn build
CMD [ "node", "./dist/index.js" ]