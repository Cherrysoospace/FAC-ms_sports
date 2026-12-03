# Imagen multi-stage de producción para FAC-ms_sports (NestJS + TypeORM).
# Las variables de entorno (DB_*, MS_SECURITY, EPAYCO_*, CORS_ORIGINS, MAIL_*)
# llegan en runtime vía --env-file o docker-compose; nunca se copian a la imagen.
# Las migraciones se ejecutan desde el host con `npm run migration:run`.

FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:24-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:24-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3001

COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./

USER node
EXPOSE 3001

CMD ["node", "dist/main.js"]

