FROM node:22-slim
RUN apt-get update -qq \
  && apt-get install -y -qq --no-install-recommends ca-certificates curl git procps >/dev/null \
  && rm -rf /var/lib/apt/lists/*
COPY firewall.mjs /firewall.mjs
USER node
WORKDIR /home/node/work
