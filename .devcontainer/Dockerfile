FROM localhost/devtools-image:trixie-amd64

SHELL ["/bin/bash", "-o", "pipefail", "-c"]

USER root
ARG PNPM_VERSION=10.30.0
ARG PLAYWRIGHT_VERSION=1.58.2
RUN npm install --global --prefix /usr/local "pnpm@${PNPM_VERSION}" \
    && npx --yes --package "playwright@${PLAYWRIGHT_VERSION}" playwright install-deps chromium \
    && rm -rf /var/lib/apt/lists/*


USER atlas
