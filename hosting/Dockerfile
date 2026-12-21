FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --omit=dev --no-audit --no-fund
COPY src ./src
RUN mkdir -p /app/certs
USER node
CMD ["node","src/server.js"]
