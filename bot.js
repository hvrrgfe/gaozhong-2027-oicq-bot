console.log("🤖 高中2027 AI机器人启动中...");
console.log("Node:", process.version);

try {
  var oicq = require("oicq");
  console.log("oicq 加载成功");
} catch(e) {
  console.log("oicq 加载失败:", e.message);
  console.log("堆栈:", e.stack);
  process.exit(1);
}

const https = require("https");
const fs = require("fs");

const QQ_ACCOUNT = parseInt(process.env.QQ_ACCOUNT || "4011522872");
const QQ_PASSWORD = process.env.QQ_PASSWORD || "";
const GROUP_ID = parseInt(process.env.GROUP_ID || "1067936907");
const DEEPSEEK_KEY = process.env.DEEPSEEK_API_KEY || "";

const dataDir = "/data";
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

console.log("QQ:", QQ_ACCOUNT);
console.log("群:", GROUP_ID);
console.log("AI:", DEEPSEEK_KEY ? "已开启" : "未配置");

const bot = oicq.createClient(QQ_ACCOUNT, {
  password: QQ_PASSWORD,
  platform: 5,
  data_dir: dataDir,
});

const SYSTEM_PROMPT = "你是一个叫'小七'的高中生，高中2027群的一员。活泼可爱，喜欢二次元，说话自然像真人，回复简短自然。";

const KEYWORDS = {
  "活动": "📅 周五20:00谁是卷王·周六19:00自习室·周日中午错题投稿",
  "积分": "🏆 刷题+3/+5·错题+1/+2·自习+5/+10·flag-5/+15·笔记+5/+3·内卷+30",
  "群头衔": "🏅 月榜前5名获头衔·🥇 自定义（如「清北种子」）·🎁 实物奖励待开放",
};

function askAI(msg) {
  if (!DEEPSEEK_KEY) return Promise.resolve(null);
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
        "Authorization": "Bearer " + DEEPSEEK_KEY,
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(data),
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

bot.on("system.login.qrcode", function (event) {
  console.log("=== 请扫码登录（新二维码） ===");
  try {
    if (event && event.image) {
      fs.writeFileSync("/data/qrcode.png", event.image);
      console.log("✅ 新二维码已保存，3分钟内扫码");
    }
  } catch(e) {
    console.log("保存二维码失败:", e.message);
  }
});

bot.on("system.login.slider", () => {
  console.log("收到滑块验证");
});
bot.on("system.login.device", () => {
  console.log("收到设备验证");
});
bot.on("system.login.error", (e) => {
  console.log("登录错误:", e.message, "code:", e.code);
});

bot.on("system.login.error", (e) => {
  console.error("登录失败:", e.message);
});

bot.on("system.online", () => {
  console.log("✅ 登录成功! QQ:", bot.nickname);
});

bot.on("message.group", async (msg) => {
  if (msg.group_id !== GROUP_ID) return;
  const text = msg.raw_message || "";
  const isAt = msg.atme;
  for (const [key, reply] of Object.entries(KEYWORDS)) {
    if (text.includes(key)) { msg.reply(reply); return; }
  }
  if (isAt || (text.length > 5 && Math.random() < 0.1)) {
    const reply = await askAI(text);
    if (reply) msg.reply(reply);
  }
});

process.on("uncaughtException", (e) => {
  console.error("异常:", e.message);
});

bot.login();
setInterval(() => {}, 60000);

// 状态页面（显示二维码）
const http = require("http");
http.createServer((req, res) => {
  if (req.url && req.url.startsWith("/qrcode.png")) {
    // 提供二维码图片
    try {
      const img = fs.readFileSync("/data/qrcode.png");
      res.writeHead(200, {"Content-Type": "image/png"});
      res.end(img);
    } catch(e) {
      res.writeHead(404);
      res.end("no qrcode");
    }
    return;
  }
  res.writeHead(200, {"Content-Type": "text/html; charset=utf-8"});
  res.end(`<html><head><meta http-equiv="refresh" content="5"></head>
    <body style="font-family:sans-serif;background:#1a0f0a;color:#fff;padding:30px;text-align:center">
    <h2>🤖 高中2027 AI机器人</h2><p>✅ 运行中</p>
    <p>QQ: ${QQ_ACCOUNT}</p>
    <p>AI: ${DEEPSEEK_KEY ? '已开启' : '未配置'}</p>
    <p style="color:#ffb300">用手机QQ扫下面二维码登录👇</p>
    <img src="/qrcode.png?t=${Date.now()}" style="max-width:300px;background:#fff;padding:10px;border-radius:10px;border:2px solid #ffb300"><br>
    <p style="color:#888">二维码每3分钟失效，自动刷新</p>
    <p style="font-size:12px;color:#666">页面每5秒自动刷新</p>
    </body></html>`);
}).listen(process.env.PORT || 8080);