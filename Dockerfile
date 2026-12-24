FROM node:24-slim

ENV NODE_ENV=production
ENV CLIENT_DIR=/app/packages/client/dist

RUN corepack enable

WORKDIR /app

# Manifests and patches first: the install layer is reused until a dependency changes.
COPY package.json yarn.lock .yarnrc.yml ./
COPY .yarn/patches .yarn/patches
COPY packages/common/package.json packages/common/
COPY packages/db/package.json packages/db/
COPY packages/ui-common/package.json packages/ui-common/
COPY packages/server/package.json packages/server/
COPY packages/client/package.json packages/client/
COPY packages/android/package.json packages/android/

# Yarn 4 installs devDependencies whatever NODE_ENV is; tsx (runs the server)
# and the build tools (vite, vue-tsc) are devDependencies.
RUN yarn install --immutable

# The speech model (needs internet), before the source: a code change doesn't download it again.
COPY scripts/fetch-model.ts scripts/
COPY packages/client/src/speechModel.ts packages/client/src/
RUN yarn model:fetch

COPY . .
RUN yarn build

# Audio volume mount point, the only path the unprivileged user writes.
RUN mkdir -p /data/audio && chown node:node /data/audio
USER node

EXPOSE 3000

# Runs tsx directly, not through yarn: yarn's Corepack shim would download
# Yarn at container start, as `node`, which has no cache. Migrations run on
# every start; piqued skips ones already applied.
CMD ["sh", "-c", "node_modules/.bin/tsx scripts/db-upgrade.ts && cd packages/server && ../../node_modules/.bin/tsx src/index.ts"]
