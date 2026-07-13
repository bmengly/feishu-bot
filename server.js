const express = require('express');
const axios = require('axios');

const app = express();
app.use(express.json());

const APP_ID = process.env.APP_ID;
const APP_SECRET = process.env.APP_SECRET;

let cachedToken = null;
let tokenExpiry = 0;

async function getAccessToken() {
  if (cachedToken && Date.now() < tokenExpiry) return cachedToken;
  const resp = await axios.post(
    'https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal',
    { app_id: APP_ID, app_secret: APP_SECRET }
  );
  cachedToken = resp.data.tenant_access_token;
  tokenExpiry = Date.now() + (resp.data.expire - 60) * 1000;
  return cachedToken;
}

async function replyMessage(messageId, text) {
  const token = await getAccessToken();
  await axios.post(
    `https://open.feishu.cn/open-apis/im/v1/messages/${messageId}/reply`,
    {
      content: JSON.stringify({ text }),
      msg_type: 'text',
    },
    { headers: { Authorization: `Bearer ${token}` } }
  );
}

function buildReply(text) {
  // 在这里自定义回复逻辑
  return `收到你的消息：「${text}」`;
}

app.post('/webhook', async (req, res) => {
  const body = req.body;

  // 飞书 URL 验证（首次配置时）
  if (body.challenge) {
    return res.json({ challenge: body.challenge });
  }

  // 处理消息事件
  if (body.header?.event_type === 'im.message.receive_v1') {
    const message = body.event?.message;
    if (!message) return res.json({ code: 0 });

    // 只处理群消息中的文本
    if (message.chat_type === 'group' && message.message_type === 'text') {
      try {
        const content = JSON.parse(message.content);
        const userText = content.text || '';
        const reply = buildReply(userText);
        await replyMessage(message.message_id, reply);
      } catch (err) {
        console.error('回复失败:', err.message);
      }
    }
  }

  res.json({ code: 0 });
});

app.get('/health', (_req, res) => res.json({ status: 'ok' }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`飞书机器人已启动，端口 ${PORT}`));
