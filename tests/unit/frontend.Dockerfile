# Runs the frontend's unit tests. Build it with ../../frontend as the context.
# Node is the major version that frontend/Dockerfile uses. Chromium comes from
# the image that also runs the browser suite.
FROM node:18-bookworm-slim@sha256:f9ab18e354e6855ae56ef2b290dd225c1e51a564f87584b9bd21dd651838830e AS node

FROM mcr.microsoft.com/playwright:v1.66.1-noble@sha256:6e51ecafc37cbc4a35e851b5610767561f89e7f0de7d2e91032b74a24f854199
COPY --from=node /usr/local /opt/node
RUN ln -s /ms-playwright/chromium-*/chrome-linux*/chrome /opt/node/bin/chromium
ENV PATH=/opt/node/bin:$PATH CHROME_BIN=/opt/node/bin/chromium NG_CLI_ANALYTICS=false

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
