FROM node:20-slim

WORKDIR /app
COPY package.json .

# 安装依赖（不吞错误）
RUN npm install --registry=https://registry.npmjs.org

COPY . .
CMD ["node", "bot.js"]