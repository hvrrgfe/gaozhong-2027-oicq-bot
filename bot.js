const WebSocket = require('ws');
const https = require('https');

const APPID = "1905389281";
const TOKEN = process.env.QQAPPSECRET || "";
const DEEPSEEK_KEY = process.env.DEEPSEEK_API_KEY || "";
const GROUP_ID = process.env.GROUP_ID || "1067936907";

console.log("🤖 高中2027 QQ官方机器人启动中...");
console.log("AppID:", APPID);
console.log("AI:", DEEPSEEK_KEY ? "✅已开启" : "❌未配置");

// 关键词回复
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

// 连接QQ官方WebSocket API
const wsUrl = "wss://sandbox.api.sgroup.qq.com/websocket";
// 发送消息也用沙箱
const apiHost = "sandbox.api.sgroup.qq.com";
let ws = null;
let heartbeatInterval = null;
let seq = 0;

function connect() {
  ws = new WebSocket(wsUrl, {
    headers: {
      "Authorization": "Bot " + APPID + "." + TOKEN,
    }
  });

  ws.on("open", () => {
    console.log("✅ WebSocket已连接");
  });

  ws.on("message", async (raw) => {
    try {
      const data = JSON.parse(raw.toString());
      const op = data.op;
      const t = data.t;
      const d = data.d;

      // Hello - 开始心跳
      if (op === 10) {
        console.log("✅ 收到Hello，开始心跳");
        const interval = d.heartbeat_interval;
        heartbeatInterval = setInterval(() => {
          ws.send(JSON.stringify({op: 1, d: seq}));
        }, interval);
        // 发送Identify
        ws.send(JSON.stringify({
          op: 2,
          d: {
            token: "Bot " + APPID + "." + TOKEN,
            intents: 1 << 9 | 1 << 25, // GUILD_MESSAGES + AT_MESSAGES
            shard: [0, 1],
          }
        }));
        return;
      }

      // Ready - 连接就绪
      if (op === 0 && t === "READY") {
        console.log("✅ 机器人已就绪, session:", d.session_id);
        // 更新状态文件
        require('fs').writeFileSync("/data/status", "online");
        return;
      }

      // 心跳回复
      if (op === 11) {
        return;
      }

      // 消息事件
      if (op === 0 && t === "AT_MESSAGE_CREATE") {
        seq = data.s;
        handleMessage(d);
      }

    } catch(e) {
      console.log("消息解析错误:", e.message);
    }
  });

  ws.on("close", (code) => {
    console.log("❌ 连接断开:", code);
    if (heartbeatInterval) clearInterval(heartbeatInterval);
    setTimeout(connect, 5000);
  });

  ws.on("error", (e) => {
    console.log("❌ 连接错误:", e.message);
  });
}

async function handleMessage(d) {
  const content = (d.content || "").replace(/<@!\d+>/g, "").trim();
  const channelId = d.channel_id;
  const guildId = d.guild_id;
  const author = d.author?.username || "用户";

  console.log("收到消息:", content.slice(0,30), "来自:", author, "频道:", channelId);

  // 关键词回复
  for (const [k, v] of Object.entries(KEYWORDS)) {
    if (content.includes(k)) {
      sendMsg(channelId, guildId, v);
      return;
    }
  }

  // AI回复
  if (content.length > 1) {
    const reply = await askAI(content);
    if (reply) {
      sendMsg(channelId, guildId, reply);
    }
  }
}

function sendMsg(channelId, guildId, content) {
  const data = JSON.stringify({
    content: content,
    msg_type: 0,
    // 回复消息
  });
  const req = https.request({
    hostname: apiHost,
    path: `/channels/${channelId}/messages`,
    method: "POST",
    headers: {
      "Authorization": "Bot " + APPID + "." + TOKEN,
      "Content-Type": "application/json",
      "Content-Length": Buffer.byteLength(data),
    },
    timeout: 10000,
  });
  req.on("error", (e) => console.log("发送失败:", e.message));
  req.write(data);
  req.end();
}

// 启动连接
connect();

// 状态服务器
const http = require("http");
http.createServer((req, res) => {
  res.writeHead(200, {"Content-Type": "text/html; charset=utf-8"});
  res.end(`<html><body style="font-family:sans-serif;background:#1a0f0a;color:#fff;padding:30px;text-align:center">
    <h2>🤖 高中2027 QQ官方机器人</h2>
    <p>AppID: ${APPID}</p>
    <p>AI: ${DEEPSEEK_KEY ? '✅已开启' : '❌未配置'}</p>
    <p>状态: ${ws?.readyState === 1 ? '✅已连接' : '⏳连接中...'}</p>
    </body></html>`);
}).listen(process.env.PORT || 8080);

setInterval(() => {}, 60000);