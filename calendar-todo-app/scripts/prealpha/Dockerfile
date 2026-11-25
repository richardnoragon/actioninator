# Match the Debian 12 development build's glibc and WebKit ABI.
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    libwebkit2gtk-4.0-37 libgtk-3-0 libayatana-appindicator3-1 \
    librsvg2-common ca-certificates fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*
COPY actioninator /opt/actioninator/actioninator
COPY LICENSE.md /opt/actioninator/LICENSE.md
COPY runtime-entrypoint.sh /opt/actioninator/entrypoint.sh
ENV ACTIONINATOR_SAMPLE_DATA=1
ENV GDK_BACKEND=x11 LIBGL_ALWAYS_SOFTWARE=1 WEBKIT_DISABLE_DMABUF_RENDERER=1
ENTRYPOINT ["/opt/actioninator/entrypoint.sh"]
