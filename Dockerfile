FROM node:22-alpine AS build
WORKDIR /app
ARG VITE_TURNSTILE_SITE_KEY=
ARG PUBLIC_SITE_URL=
ENV VITE_TURNSTILE_SITE_KEY=$VITE_TURNSTILE_SITE_KEY
ENV PUBLIC_SITE_URL=$PUBLIC_SITE_URL
COPY package*.json ./
RUN npm ci
COPY index.html vite.config.ts tsconfig.json ./
COPY src ./src
COPY public ./public
RUN npm run build

FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
