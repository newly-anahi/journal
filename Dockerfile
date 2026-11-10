FROM node:24-slim

ENV NODE_ENV=production
ENV CLIENT_DIR=/app/packages/client/dist

RUN corepack enable

WORKDIR /app
COPY . .

# The build needs devDependencies (vite, vue-tsc), and tsx runs the server.
RUN NODE_ENV=development yarn install --immutable && yarn build

# Audio volume mount point, owned by the unprivileged user.
RUN mkdir -p /data/audio && chown -R node:node /data /app
USER node

EXPOSE 3000

# Migrations run on every start. piqued skips ones already applied.
CMD ["sh", "-c", "yarn db:upgrade && yarn workspace @journal/server start"]
