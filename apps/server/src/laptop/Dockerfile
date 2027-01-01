FROM node:22-slim

# Python, make and g++ are for npm packages that have to be compiled, such as better-sqlite3.
RUN apt-get update -qq \
  && apt-get install -y -qq --no-install-recommends ca-certificates curl g++ git make procps python3 >/dev/null \
  && rm -rf /var/lib/apt/lists/*

RUN npm install --global --no-audit --no-fund @anthropic-ai/claude-code@2.1.358

COPY firewall.ts server-name.ts /firewall/

# Updates come with a new image, and only Anthropic's API is approved, not its other sites.
ENV DISABLE_AUTOUPDATER=1 CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1

# The only ways out, both through firewall.ts.
ENV HTTPS_PROXY=http://firewall:3128 NO_PROXY=firewall,localhost,127.0.0.1
ENV npm_config_registry=http://firewall:4873/ npm_config_audit=false
# Compiling a package would otherwise download Node's headers, which are already here.
ENV npm_config_nodedir=/usr/local

USER node
WORKDIR /home/node
