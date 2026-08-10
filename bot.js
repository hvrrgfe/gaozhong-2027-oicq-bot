const { createClient } = require("oicq");
const https = require("https");

const QQ_ACCOUNT = parseInt(process.env.QQ_ACCOUNT || "4011522872");
const QQ_PASSWORD = process.env.QQ_PASSWORD || "";
const GROUP_ID = parseInt(process.env.GROUP_ID || "1067936907");
const DEEPSEEK_KEY = process.env.DEEPSEEK_API_KEY || "";

const bot = createClient(QQ_ACCOUNT, {
  password: QQ_PASSWORD,
  platform: 5, // 安卓手机
  data_dir: "/data",
});

// 人设
const SYSTEM_PROMPT = "你是一个叫'小七'的高中生，高中2027群的一员。活泼可爱，喜欢二次元，说话自然像真人，回复简短自然。";

// 关键词回复
const KEYWORDS = {
  "活动": "📅 周五20:00谁是卷王·周六19:00自习室·周日中午错题投稿",
  "积分": "🏆 刷题+3/+5·错题+1/+2·自习+5/+10·flag-5/+15·笔记+5/+3·内卷+30",
  "群头衔": "🏅 月榜前5名获头衔·🥇 自定义（如「清北种子」）·🎁 实物奖励待开放",
};

// AI对话
async function askAI(msg) {
  if (!DEEPSEEK_KEY) return null;
  return new Promise((resolve) => {
    const data = JSON.stringify({
      model: "deepseek-v4-flash",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: msg },
      ],
      temperature: 0.8,
      max_tokens: 200,
    });
    const req = https.request({
      hostname: "api.deepseek.com",
      path: "/v1/chat/completions",
      method: "POST",
      headers: {
        "Authorization": `Bearer ${DEEPSEEK_KEY}`,
        "Content-Type": "application/json",
        "Content-Length": data.length,
      },
      timeout: 15000,
    }, (res) => {
      let body = "";
      res.on("data", (c) => body += c);
      res.on("end", () => {
        try { resolve(JSON.parse(body).choices?.[0]?.message?.content); }
        catch { resolve(null); }
      });
    });
    req.on("error", () => resolve(null));
    req.write(data);
    req.end();
  });
}

// 登录
bot.on("system.login.qrcode", function (event) {
  console.log("=== 扫码登录 ===");
  process.stdin.once("data", () => {
    this.login();
  });
});

bot.on("system.login.error", (e) => {
  console.error("登录失败:", e.message);
});

bot.on("system.online", () => {
  console.log("✅ 登录成功! QQ号:", bot.nickname);
});

// 群消息处理
bot.on("message.group", async (msg) => {
  if (msg.group_id !== GROUP_ID) return;
  
  const text = msg.raw_message || "";
  const isAt = msg.atme;
  
  // 关键词回复
  for (const [key, reply] of Object.entries(KEYWORDS)) {
    if (text.includes(key)) {
      msg.reply(reply);
      return;
    }
  }
  
  // AI回复（被@时或随机）
  if (isAt || (text.length > 5 && Math.random() < 0.1)) {
    const reply = await askAI(text);
    if (reply) msg.reply(reply);
  }
});

// 启动
bot.login();
console.log("🤖 高中2027 AI机器人启动中...");
console.log("QQ:", QQ_ACCOUNT);
console.log("群:", GROUP_ID);
console.log("AI:", DEEPSEEK_KEY ? "已开启" : "未配置");