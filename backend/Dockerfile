FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY prisma ./prisma
COPY prisma.config.ts tsconfig.json ./
COPY src ./src

ENV DATABASE_URL=postgresql://placeholder:placeholder@localhost:5432/intelli_leave
RUN npx prisma generate && npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/prisma.config.ts ./

RUN mkdir -p /data/uploads && chown -R node:node /app /data/uploads
USER node

EXPOSE 8080
CMD ["sh", "-c", "([ \"$DB_PROVIDER\" = \"mongodb\" ] || npx prisma migrate deploy) && node dist/server.js"]
