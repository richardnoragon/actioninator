FROM rust:1-bookworm@sha256:e6f2cff35d0f309acf8433b4f05878ed77092602c5065cc81801177da0bb3a9c
RUN apt-get update && apt-get install -y --no-install-recommends \
    pkg-config libgtk-3-dev libwebkit2gtk-4.1-dev libayatana-appindicator3-dev \
    librsvg2-dev patchelf nodejs npm xvfb xauth dbus-x11 ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY . .
RUN cd ui && npm ci --no-audit --no-fund
RUN cargo test --manifest-path core/Cargo.toml --locked
RUN cd ui && npm run build
RUN cargo build --manifest-path src-tauri/Cargo.toml --locked --features custom-protocol
RUN bash docker/verify.sh
CMD ["bash"]
