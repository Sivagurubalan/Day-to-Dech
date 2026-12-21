FROM node:20-alpine

WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/
COPY apps/mobile/package.json ./apps/mobile/

RUN npm ci

COPY packages ./packages
COPY apps/api ./apps/api
COPY releases ./releases

RUN npm run db:generate

ENV NODE_ENV=production
EXPOSE 4000

CMD ["npm", "run", "start", "-w", "@routine/api"]
