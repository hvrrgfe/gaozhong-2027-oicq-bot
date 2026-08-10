FROM node:20-slim

WORKDIR /app
# 复制oicq本地包（避免联网下载失败）
COPY oicq-2.3.1.tgz package.json ./
RUN npm install ./oicq-2.3.1.tgz

COPY . .
CMD ["node", "bot.js"]