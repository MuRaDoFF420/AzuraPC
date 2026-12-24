# syntax=docker/dockerfile:1
# Review build only; resolve and pin platform image digests before deployment.
FROM --platform=$BUILDPLATFORM node:26-bookworm-slim AS build
WORKDIR /opt/azurapc
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json next.config.ts postcss.config.mjs ./
COPY src ./src
COPY public ./public
RUN --network=none printf abc > .mvp-release && \
    BETTER_AUTH_SECRET="$(node -p 'require("node:crypto").randomBytes(32).toString("hex")')" \
    DATABASE_URL=postgresql://build@127.0.0.1:1/unreachable AZURAPC_ENV=production \
    BETTER_AUTH_URL=https://azurapc.site GOOGLE_AUTH_ENABLED=false QUOTE_SUBMISSION_ENABLED=false \
    node node_modules/next/dist/bin/next build --webpack && \
    node -e 'const r=require("./.next/required-server-files.json"); if(r.config.env.AZURAPC_MVP_SEALED!=="1")process.exit(1)' && \
    rm -rf .next/cache

# Install only target-platform runtime packages. Never transfer builder binaries.
FROM node:26-bookworm-slim AS runtime-deps
WORKDIR /opt/azurapc
COPY package.json package-lock.json ./
# npm retains devOptional tools via optional peers even with --omit=dev.
# Remove only root development declarations from these throwaway copies.
RUN --network=none node -e 'for (const f of ["package.json","package-lock.json"]) { const json=require("./"+f);delete (json.packages?.[""]??json).devDependencies;require("fs").writeFileSync(f,JSON.stringify(json)); }'
RUN npm ci --omit=dev --omit=peer --ignore-scripts --no-audit --no-fund
RUN --network=none node -e 'require("sharp");require("pg");require("next");for(const p of ["drizzle-kit","vitest","@playwright/test","typescript","eslint"])if(require("fs").existsSync("node_modules/"+p))throw Error(p)'

FROM node:26-bookworm-slim
WORKDIR /opt/azurapc
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=runtime-deps /opt/azurapc/node_modules ./node_modules
COPY --from=build /opt/azurapc/.next ./.next
COPY --from=build /opt/azurapc/public ./public
COPY --from=build /opt/azurapc/.mvp-release ./
COPY --from=runtime-deps /opt/azurapc/package.json ./
COPY container/start.mjs container/health.mjs ./container/
USER node
EXPOSE 3000
CMD ["node","container/start.mjs"]
