FROM node:24.2

SHELL ["/bin/bash", "-c"]

ARG HOST_UID=1000

RUN set -xeuo pipefail \
    && usermod -u "${HOST_UID}" node \
    && groupmod -g "${HOST_UID}" node  \
    && /usr/bin/install -m 0775 -o node -g node -d /app

WORKDIR /app