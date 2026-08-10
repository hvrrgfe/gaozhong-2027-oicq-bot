FROM node:20-slim
WORKDIR /app
RUN npm install ws
COPY . .
CMD ["node", "bot.js"]