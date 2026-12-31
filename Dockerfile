FROM node:22-bookworm-slim AS base
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
ENV NODE_ENV=production
ENV PORT=8788
EXPOSE 8788
VOLUME ["/app/data"]
CMD ["npm", "start"]
