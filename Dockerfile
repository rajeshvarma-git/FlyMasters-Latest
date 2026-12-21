FROM node:20-slim
WORKDIR /app

COPY package*.json ./
RUN npm ci --include=dev

COPY . .
ARG VITE_SENTRY_DSN_WEB
ARG RAILWAY_GIT_COMMIT_SHA
ARG RAILWAY_ENVIRONMENT_NAME
RUN npm run build

ENV NODE_ENV=production
EXPOSE 8788
CMD ["npm", "run", "start:prod"]
