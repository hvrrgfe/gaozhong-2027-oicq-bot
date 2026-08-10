let receivedEvents = [];
const https = require("https");
const http = require("http");
const fs = require("fs");

const APPID = process.env.QQAPPID || "1905389281";
const SECRET = process.env.QQAPPSECRET || "";
const GROUP_ID = process.env.GROUP_ID || "1067936907";
const DEEPSEEK_KEY = process.env.DEEPSEEK_API_KEY || "";

let accessToken = "";
let ws = null;
let seq = 0;
let heartbeatTimer = null;

// 获取Access Token
function getAccessToken() {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ appId: APPID, clientSecret: SECRET });
    const req = https.request({
      hostname: "api.bot.qq.com",
      path: "/app/getAppAccessToken",
      method: "POST",
      headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) }
    }, (res) => {
      let data = "";
      res.on("data", c => data += c);
      res.on("end", () => {
        try {
          const j = JSON.parse(data);
          if (j.access_token) { accessToken = j.access_token; resolve(j); }
          else reject(new Error("获取token失败: " + data));
        } catch(e) { reject(e); }
      });
    });
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

// 连接WebSocket
function connect() {
  const WebSocket = require("ws");
  ws = new WebSocket("wss://api.bot.qq.com/websocket/");
  ws.on("open", () => {
    console.log("✅ WebSocket已连接，发送Identify...");
    ws.send(JSON.stringify({ op: 2, d: { token: "QQBot " + accessToken, intents: 1 << 25, shard: [0,1] } }));
  });
  ws.on("message", (data) => {
    try {
      const msg = JSON.parse(data.toString());
      if (msg.op === 10) {
        const heartbeat = msg.d.heartbeat_interval || 41250;
        heartbeatTimer = setInterval(() => ws.send(JSON.stringify({ op: 1, d: seq })), heartbeat);
        console.log("✅ 已连接，开始接收消息");
      } else if (msg.op === 0) {
        seq = msg.s || seq;
        handleEvent(msg);
      }
    } catch(e) { console.log("解析消息失败:", e.message); }
  });
  ws.on("close", (code, reason) => { console.log("连接断开:", code, "原因:", reason?.toString()||""); clearInterval(heartbeatTimer); setTimeout(connect, 5000); });
  ws.on("error", (e) => { console.log("WebSocket错误:", e.message, e.stack?.slice(0,200)); });
  ws.on("unexpected-response", (req, res) => { console.log("意外响应:", res.statusCode); res.on("data",d=>console.log("body:",d.toString())); });
}

// 处理事件
function handleEvent(msg) {
  const t = msg.t;
  const d = msg.d || {};
  receivedEvents.push({ time: new Date().toISOString(), t: t, content: (d.content||"").slice(0,50), id: d.author?.id || d.group_openid || "" });
  const content = (d.content||"").replace(/<@![0-9]+>/g,"").trim();
  console.log("收到事件:", t, "内容:", content.slice(0,30));
  
  // 群@消息
  if (t === "GROUP_AT_MESSAGE_CREATE") {
    doReply(content, d, "group");
  }
  // 私聊消息
  if (t === "C2C_MESSAGE_CREATE") {
    doReply(content, d, "c2c");
  }
}

// 回复消息
function doReply(content, d, type) {
  const send = (text) => {
    const body = type === "group" ?
      JSON.stringify({ msg_type: 0, content: text, msg_seq: Math.floor(Math.random()*100000), msg_id: d.id }) :
      JSON.stringify({ msg_type: 0, content: text, msg_seq: Math.floor(Math.random()*100000), msg_id: d.id });
    const path = type === "group" ? `/v2/groups/${d.group_openid}/messages` : `/v2/users/${d.author.id}/messages`;
    const req = https.request({
      hostname: "api.sgroup.qq.com", path: path, method: "POST",
      headers: { "Authorization": "QQBot " + accessToken, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) }
    }, (res) => { let rd=""; res.on("data",c=>rd+=c); res.on("end",()=>console.log("发送结果:",rd.slice(0,50))); });
    req.on("error", e => console.log("发送失败:", e.message));
    req.write(body); req.end();
  };
  // 关键词+AI回复
  if (content.includes("活动")) send("🎯 本周活动：\n⚡谁是卷王(周六晚)\n🩺错题ICU(周日)\n📚云端自习室\n🏅积分头衔奖励");
  else if (content.includes("积分")) send("📊 积分体系：刷题+5/答疑+2/自习室+10/笔记+5，群头衔奖励，腾讯文档公示");
  else if (content.includes("群号")) send("🏫 高中2027，群号：1067936907");
  else if (content.length > 2) {
    if (DEEPSEEK_KEY) {
      askAI(content).then(r => { if (r) send(r); });
    } else {
      send("小七在～有什么事吗？(´▽`ʃƪ)");
    }
  }
}

// DeepSeek AI
function askAI(text) {
  return new Promise((resolve) => {
    const body = JSON.stringify({ model: "deepseek-chat", messages: [{ role: "user", content: "你是高中2027群的AI助手小七，一个活泼的高中生，说话幽默温暖。问题：" + text }], max_tokens: 200 });
    const req = https.request({
      hostname: "api.deepseek.com", path: "/chat/completions", method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + DEEPSEEK_KEY, "Content-Length": Buffer.byteLength(body) }
    }, (res) => { let d=""; res.on("data",c=>d+=c); res.on("end",()=>{ try{ resolve(JSON.parse(d).choices[0].message.content); }catch(e){ resolve(null);} }); });
    req.on("error", () => resolve(null));
    req.write(body); req.end();
  });
}

// 状态页
http.createServer((req, res) => {
  const url = (req.url||"").split("?")[0];
  if (url === "/debug") {
    const events = JSON.stringify(receivedEvents.slice(-50));
    res.writeHead(200, {"Content-Type":"application/json"}); res.end(events);
    return;
  }
  res.writeHead(200, {"Content-Type":"text/html; charset=utf-8"});
  res.end(`<html><body style="font-family:sans-serif;background:#1a0f0a;color:#fff;padding:30px;text-align:center">
    <h2>🤖 高中2027 QQ机器人</h2>
    <p>AppID: ${APPID}</p>
    <p>AI: ${DEEPSEEK_KEY ? '✅已开启' : '❌未配置'}</p>
    <p>状态: ${ws && ws.readyState===1 ? '✅已连接' : '⏳连接中...'}</p>
    <p>收到事件: ${receivedEvents.length}个</p>
    <p><a href="/debug" style="color:#4fc3f7">查看调试信息</a></p>
    </body></html>`);
}).listen(process.env.PORT || 8080);



// 启动
(async () => {
  console.log("启动QQ机器人...");
  try {
    await getAccessToken();
    console.log("✅ 获取AccessToken成功");
    connect();
  } catch(e) {
    console.log("❌ 获取AccessToken失败:", e.message);
    setTimeout(() => process.exit(1), 5000);
  }
})();
