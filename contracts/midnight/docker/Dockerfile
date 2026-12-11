# Compact compiler in a Linux container (Compact has no native Windows build).
# Build: docker build -t jobsafe/compactc:0.37.0 contracts/midnight/docker
FROM debian:bookworm-slim
ARG COMPACTC_VERSION=0.37.0
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl unzip \
 && rm -rf /var/lib/apt/lists/*
RUN curl -fsSL -o /tmp/compactc.zip \
      "https://github.com/midnightntwrk/compact/releases/download/compactc-v${COMPACTC_VERSION}/compactc_v${COMPACTC_VERSION}_x86_64-unknown-linux-musl.zip" \
 && mkdir -p /opt/compactc && unzip -q /tmp/compactc.zip -d /opt/compactc && rm /tmp/compactc.zip \
 && ls -la /opt/compactc
ENV PATH="/opt/compactc:${PATH}"
WORKDIR /work
ENTRYPOINT ["compactc"]
