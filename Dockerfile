FROM node:20-slim

WORKDIR /app
COPY package.json .

# 安装依赖（显示详细日志）
RUN npm install --loglevel verbose 2>&1 | tail -20

COPY . .
CMD ["node", "bot.js"]