# Built from dist/auth (run `pnpm nx build @exodus/auth` first).
FROM node:22-alpine AS deps
WORKDIR /app
RUN corepack enable
COPY package.json ./
RUN pnpm install --prod --ignore-scripts

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY main.js main.js.map package.json ./
USER node
EXPOSE 3002
# Override the mode per deployment: --mode app | async
ENTRYPOINT ["node", "--enable-source-maps", "main.js"]
CMD ["--mode", "app"]
