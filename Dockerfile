FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY index.html vite.config.js ./
COPY public ./public
COPY src ./src

ARG VITE_DATA_SOURCE=api
ARG VITE_API_BASE_URL=/api/v1
ARG VITE_AUTH_STRATEGY=hybrid
ARG VITE_REALTIME_TRANSPORT=sse
ENV VITE_DATA_SOURCE=$VITE_DATA_SOURCE \
    VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_AUTH_STRATEGY=$VITE_AUTH_STRATEGY \
    VITE_REALTIME_TRANSPORT=$VITE_REALTIME_TRANSPORT

RUN npm run build

FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
