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
console.log("AI:", DEEPSEEK_KEY ? "✅已开启" : "❌未配置");

let bot = createClient(QQ_ACCOUNT, {
  password: QQ_PASSWORD,
  platform: 5,
  data_dir: dataDir,
});

let sliderUrl = "";   // 滑块验证URL
let smsCode = "";     // 用户输入的短信验证码

// 登录事件
bot.on("system.login.qrcode", (e) => {
  console.log("尝试密码登录...");
  bot.login(); // 重试密码登录
});

bot.on("system.login.slider", (e) => {
  sliderUrl = e.url;
  console.log("需要滑块验证，请在浏览器打开:", e.url);
  // 尝试5秒后自动重试
  setTimeout(() => { sliderUrl = ""; bot.login(); }, 10000);
});

bot.on("system.login.device", (e) => {
  console.log("需要设备锁验证，5秒后重试密码登录...");
  setTimeout(() => bot.login(), 5000);
});

bot.on("system.login.plain", (e) => {
  console.log("需要短信验证码, 请在页面输入");
  // 等待用户输入短信码
});

bot.on("system.online", () => {
  console.log("✅✅ 登录成功! QQ:", bot.nickname);
});

bot.on("system.login.error", (e) => {
  console.log("登录状态:", e.message, "code:", e.code);
  setTimeout(() => { try { bot.login(); } catch{} }, 8000);
});

// AI功能
const KEYWORDS = {
  "活动": "📅 周五20:00卷王·周六19:00自习·周日中午错题",
  "积分": "🏆 刷题+3/+5·错题+1/+2·自习+5/+10·flag-5/+15·笔记+5/+3",
};
const PERSONA = "你是一个叫'小七'的高中生，高中2027群的一员。活泼可爱，喜欢二次元，聊天自然简短。";

function askAI(msg) {
  if (!DEEPSEEK_KEY) return Promise.resolve(null);
  return new Promise((r) => {
    const d = JSON.stringify({model:"deepseek-v4-flash",
      messages:[{role:"system",content:PERSONA},{role:"user",content:msg}],
      temperature:0.8,max_tokens:200});
    const req = https.request({hostname:"api.deepseek.com",path:"/v1/chat/completions",
      method:"POST",headers:{"Authorization":"Bearer "+DEEPSEEK_KEY,"Content-Type":"application/json","Content-Length":Buffer.byteLength(d)},
      timeout:15000}, (res) => {
      let b="";res.on("data",(c)=>b+=c);res.on("end",()=>{try{r(JSON.parse(b).choices?.[0]?.message?.content)}catch{r(null)}});
    });
    req.on("error",()=>r(null));req.write(d);req.end();
  });
}

// 群消息 - 响应所有群
bot.on("message.group", async (msg) => {
  const t = msg.raw_message||"";
  const at = msg.atme;
  console.log("收到群消息:", msg.group_id, "来自:", msg.sender?.nickname, "内容:", t.slice(0,30));
  for (const [k,v] of Object.entries(KEYWORDS)) { if (t.includes(k)) { msg.reply(v); return; } }
  if (at || (t.length>5&&Math.random()<0.1)) { 
    const r = await askAI(t); 
    if (r) msg.reply(r); 
    else if (at) msg.reply("嗯？我在呢(´▽`ʃƪ)");
  }
});

// 私聊消息
bot.on("message.private", async (msg) => {
  const t = msg.raw_message||"";
  console.log("收到私聊:", msg.sender?.nickname, ":", t.slice(0,30));
  for (const [k,v] of Object.entries(KEYWORDS)) { if (t.includes(k)) { msg.reply(v); return; } }
  if (t.length>2) {
    const r = await askAI(t);
    if (r) msg.reply(r);
    else msg.reply("小七在呢～有什么可以帮你的？");
  }
});

process.on("uncaughtException", (e) => console.error("异常:", e.message));

// 尝试密码登录
bot.login();

// 状态服务器
const http = require("http");
http.createServer((req, res) => {
  const url = (req.url||"").split("?")[0];
  
  if (url === "/submit") {
    // 提交验证码
    let body = "";
    req.on("data",c=>body+=c);
    req.on("end",()=>{
      try {
        const data = JSON.parse(body);
        if (data.ticket) {
          console.log("提交滑块ticket...");
          bot.submitSlider(data.ticket);
        }
        if (data.sms) {
          console.log("提交短信验证码:", data.sms);
          bot.login(data.sms);
        }
        res.writeHead(200); res.end("ok");
      } catch { res.writeHead(400); res.end("bad"); }
    });
    return;
  }
  
  res.writeHead(200, {"Content-Type":"text/html; charset=utf-8"});
  res.end(`<html><head><meta charset=utf-8><meta http-equiv=refresh content=3></head>
    <body style="font-family:sans-serif;background:#1a0f0a;color:#fff;padding:30px;text-align:center">
    <h2>🤖 高中2027 AI机器人</h2>
    <p>QQ: ${QQ_ACCOUNT}</p>
    <p>AI: ${DEEPSEEK_KEY ? '✅已开启' : '❌未配置'}</p>
    <p>状态: ${bot.isOnline?'✅已登录':'⏳登录中'}</p>
    ${!bot.isOnline ? `
    <p style="color:#ffb300">自动使用密码登录中...</p>
    ${sliderUrl ? `<p>需要滑块验证👇</p>
      <a href="${sliderUrl}" target="_blank" style="color:#4fc3f7;font-size:18px">点此打开验证页面</a>
      <p style="color:#888">验证后机器人会自动继续</p>` : ''}
    <p>如果一直登录失败，请重启服务生成新尝试</p>
    ` : '<p style="color:#4caf50;font-size:20px">🎉 机器人已在线!</p>'}
    </body></html>`);
}).listen(process.env.PORT || 8080);

setInterval(() => {}, 60000);