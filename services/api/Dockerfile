FROM node:20-alpine

WORKDIR /app

# Install dependencies
COPY services/api/package*.json ./
RUN npm install

# Copy source and build
COPY services/api/ ./
RUN npx prisma generate && npm run build

EXPOSE 3000

CMD ["node", "dist/index.js"]
