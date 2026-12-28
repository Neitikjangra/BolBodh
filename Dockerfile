# syntax=docker/dockerfile:1
FROM node:22-slim

ENV NODE_ENV=production \
    PORT=3000 \
    BACKEND_HOST=0.0.0.0

WORKDIR /app

# Install dependencies first for layer caching.
COPY package.json ./
RUN npm install --no-audit --no-fund

# Copy the application source and build the Vite frontend bundle.
COPY . .
RUN npm run build

# Run as a non-root user.
RUN chown -R node:node /app
USER node

EXPOSE 3000

# Honour the platform-injected $PORT (defaulting to 3000).
CMD ["node", "server.ts"]
