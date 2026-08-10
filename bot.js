const { createClient } = require("oicq");
const https = require("https");
const fs = require("fs");

const QQ_ACCOUNT = parseInt(process.env.QQ_ACCOUNT || "0");
const QQ_PASSWORD = process.env.QQ_PASSWORD || "";
const GROUP_ID = parseInt(process.env.GROUP_ID || "1067936907");
const DEEPSEEK_KEY = process.env.DEEPSEEK_API_KEY || "";

const dataDir = "/data";
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

console.log("🤖 高中2027 AI机器人启动中...");
console.log("QQ:", QQ_ACCOUNT);
console.log("群:", GROUP_ID);
console.log("AI:", DEEPSEEK_KEY ? "✅已开启" : "❌未配置");
console.log("等待QQ登录二维码...");

let bot = createClient(QQ_ACCOUNT, {
  password: QQ_PASSWORD,
  platform: 5,
  data_dir: dataDir,
});

const SYSTEM_PROMPT = "你是一个叫'小七'的高中生，高中2027群的一员。活泼可爱，喜欢二次元，说话自然像真人，回复简短自然。";
const KEYWORDS = {
  "活动": "📅 周五20:00谁是卷王·周六19:00自习室·周日中午错题投稿",
  "积分": "🏆 刷题+3/+5·错题+1/+2·自习+5/+10·flag-5/+15·笔记+5/+3·内卷+30",
};

function askAI(msg) {
  if (!DEEPSEEK_KEY) return Promise.resolve(null);
  return new Promise((resolve) => {
    const data = JSON.stringify({
      model: "deepseek-v4-flash",
      messages: [{role:"system",content:SYSTEM_PROMPT},{role:"user",content:msg}],
      temperature: 0.8, max_tokens: 200,
    });
    const req = https.request({
      hostname: "api.deepseek.com", path: "/v1/chat/completions", method: "POST",
      headers: {"Authorization":"Bearer "+DEEPSEEK_KEY,"Content-Type":"application/json","Content-Length":Buffer.byteLength(data)},
      timeout: 15000,
    }, (res) => {
      let body = "";
      res.on("data",(c)=>body+=c);
      res.on("end",()=>{ try{resolve(JSON.parse(body).choices?.[0]?.message?.content);}catch{resolve(null);} });
    });
    req.on("error",()=>resolve(null));
    req.write(data); req.end();
  });
}

// 二维码事件：保存到磁盘，供网页显示
bot.on("system.login.qrcode", function (event) {
  console.log("=== 新二维码已生成，请用手机QQ扫码 ===");
  try {
    if (event && event.image) {
      fs.writeFileSync("/data/qrcode.png", event.image);
      console.log("✅ 二维码已保存，3分钟内有效");
    }
  } catch(e) { console.log("保存二维码失败:", e.message); }
});

bot.on("system.online", () => {
  console.log("✅✅ 登录成功! QQ:", bot.nickname);
  fs.writeFileSync("/data/qr_status", "online");
});

bot.on("system.login.error", (e) => {
  console.log("登录状态:", e.message, "code:", e.code);
  // 二维码过期/登录失败，5秒后重试生成新二维码
  setTimeout(() => { try { bot.login(); } catch(err){} }, 5000);
});

bot.on("message.group", async (msg) => {
  if (msg.group_id !== GROUP_ID) return;
  const text = msg.raw_message || "";
  const isAt = msg.atme;
  for (const [k,v] of Object.entries(KEYWORDS)) {
    if (text.includes(k)) { msg.reply(v); return; }
  }
  if (isAt || (text.length > 5 && Math.random() < 0.1)) {
    const r = await askAI(text);
    if (r) msg.reply(r);
  }
});

process.on("uncaughtException", (e) => console.error("异常:", e.message));

bot.login(); // 开始登录（会触发二维码）

// 状态服务器
const http = require("http");
http.createServer((req, res) => {
  const url = (req.url||"").split("?")[0];
  if (url === "/qrcode.png") {
    try {
      const img = fs.readFileSync("/data/qrcode.png");
      res.writeHead(200, {"Content-Type":"image/png"});
      res.end(img);
    } catch { res.writeHead(404); res.end("no qrcode"); }
    return;
  }
  if (url === "/status") {
    res.writeHead(200, {"Content-Type":"application/json"});
    res.end(JSON.stringify({qq:QQ_ACCOUNT, ai:DEEPSEEK_KEY?"on":"off", online: bot.isOnline||false}));
    return;
  }
  res.writeHead(200, {"Content-Type":"text/html; charset=utf-8"});
  res.end(`<html><head><meta charset=utf-8><meta http-equiv=refresh content=5></head>
    <body style="font-family:sans-serif;background:#1a0f0a;color:#fff;padding:30px;text-align:center">
    <h2>🤖 高中2027 AI机器人</h2>
    <p>QQ: ${QQ_ACCOUNT}</p>
    <p>AI: ${DEEPSEEK_KEY ? '✅已开启' : '❌未配置'}</p>
    <p>状态: ${bot.isOnline ? '✅已登录' : '⏳等待登录'}</p>
    <p style="color:#ffb300">用手机QQ扫下方二维码登录👇</p>
    <img src="/qrcode.png?t=${Date.now()}" style="max-width:280px;background:#fff;padding:10px;border-radius:10px">
    <p style="color:#888">二维码有效期约3分钟，自动更新</p></body></html>`);
}).listen(process.env.PORT || 8080);

setInterval(() => {}, 60000);