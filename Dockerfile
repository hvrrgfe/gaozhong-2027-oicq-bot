FROM node:20-slim

WORKDIR /app
COPY package.json .
RUN npm config set registry https://registry.npmjs.org && npm install
COPY . .
CMD ["node", "bot.js"]