FROM node:22-alpine AS base
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
ENV FG_AUTOSTART=0
RUN npm run build

EXPOSE 3000
ENV NODE_ENV=production
ENV FG_AUTOSTART=1
CMD ["npm", "run", "start"]
