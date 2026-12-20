FROM node:22-alpine3.22 AS build
RUN corepack enable && apk add --no-cache openssl python3 make g++ linux-headers eudev-dev libusb-dev pkgconfig
WORKDIR /src
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY apps/backend/package.json apps/backend/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/types/package.json packages/types/package.json
RUN pnpm install --frozen-lockfile
COPY packages/types packages/types
COPY apps/backend apps/backend
COPY apps/web apps/web
COPY mobile/www/pos/lib/region-currency.js mobile/www/pos/lib/region-currency.js
ENV BACKEND_URL=http://127.0.0.1:4000
RUN pnpm --filter @nodedr-restaurant/types build \
 && pnpm --filter @nodedr-restaurant/backend exec prisma generate \
 && pnpm --filter @nodedr-restaurant/backend build \
 && pnpm --filter web build

FROM node:22-alpine3.22
RUN apk add --no-cache openssl eudev-libs libstdc++ postgresql16-client nginx tini \
 && mkdir -p /data/uploads /data/state /run/nginx && chown -R node:node /data /run/nginx
COPY --from=build /src/node_modules /api/node_modules
COPY --from=build /src/apps/backend/node_modules /api/apps/backend/node_modules
COPY --from=build /src/apps/backend/dist /api/apps/backend/dist
COPY --from=build /src/apps/backend/prisma /api/apps/backend/prisma
COPY --from=build /src/apps/backend/prisma.config.ts /api/apps/backend/prisma.config.ts
COPY --from=build /src/apps/backend/package.json /api/apps/backend/package.json
COPY --from=build /src/packages/types /api/packages/types
COPY --from=build /src/apps/web/.next/standalone /web
COPY --from=build /src/apps/web/.next/static /web/apps/web/.next/static
COPY --from=build /src/apps/web/public /web/apps/web/public
COPY deploy/render/nginx.conf /etc/nginx/after6.conf
COPY deploy/render/entry.sh /usr/local/bin/after6-start
RUN chmod 0755 /usr/local/bin/after6-start
ENV NODE_ENV=production
EXPOSE 10000
USER node
ENTRYPOINT ["tini","--","/usr/local/bin/after6-start"]
