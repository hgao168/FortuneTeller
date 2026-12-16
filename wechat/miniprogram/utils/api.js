// 封装后端 API 调用（与 iOS APIClient 对齐）
const app = getApp();
let invitation = '';
let needsInvitation = false;

function ask(options) {
  return new Promise(resolve => wx.showModal({
    ...options,
    success: resolve,
    fail: () => resolve({ confirm: false })
  }));
}

async function confirmUpload() {
  const consent = await ask({
    title: '同意上传并分析？',
    content: '手掌照片及配对时填写的出生信息将通过服务器发送给 OpenAI，仅供娱乐。请确认已取得所有参与者的同意。结果保存在本机，可在历史记录中清空。',
    confirmText: '同意上传'
  });
  if (!consent.confirm) return false;
  if ((needsInvitation || app.globalData.invitationRequired) && !invitation) {
    const answer = await ask({ title: '请输入个人邀请码', editable: true, placeholderText: '邀请码' });
    if (!answer.confirm || !answer.content || !answer.content.trim()) return false;
    invitation = answer.content.trim();
  }
  return true;
}

function headers() {
  return invitation ? { 'X-Beta-Code': invitation } : {};
}

function baseURL() {
  return app.globalData.baseURL;
}

function language() {
  return app.globalData.language || 'zh-Hans';
}

/**
 * 上传单张手掌图，调用 /analyze-palm
 * @param {Object} opts
 * @param {string} opts.filePath 本地图片临时路径
 * @param {string} opts.scope today | month | year | long_term
 */
function analyzePalm({ filePath, scope }) {
  return new Promise((resolve, reject) => {
    wx.uploadFile({
      url: baseURL() + '/analyze-palm',
      header: headers(),
      filePath,
      name: 'image',
      formData: {
        scope,
        language: language()
      },
      timeout: 60000,
      success(res) {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          try {
            resolve(JSON.parse(res.data));
          } catch (e) {
            reject(new Error('返回数据解析失败'));
          }
        } else {
          reject(new Error(parseError(res.data, res.statusCode)));
        }
      },
      fail(err) {
        reject(new Error(err.errMsg || '网络请求失败'));
      }
    });
  });
}

/**
 * 配对解读：因 wx.uploadFile 一次只能传一个文件，
 * 使用 wx.request 发送二进制 multipart。
 */
function matchPalm({ filePathA, filePathB, matchType, personABirth, personBBirth }) {
  return new Promise((resolve, reject) => {
    const fs = wx.getFileSystemManager();
    let dataA, dataB;
    try {
      dataA = fs.readFileSync(filePathA);
      dataB = fs.readFileSync(filePathB);
    } catch (e) {
      reject(new Error('读取图片失败'));
      return;
    }

    if ([dataA, dataB].some(data => !data.byteLength || data.byteLength > 8 * 1024 * 1024)) {
      reject(new Error('请选择有效照片，每张不能超过 8 MB'));
      return;
    }
    const boundary = '----WeChatFormBoundary' + Date.now();
    const body = buildMultipart(boundary, [
      { name: 'match_type', value: matchType },
      { name: 'language', value: language() },
      { name: 'person_a_birth', value: personABirth },
      { name: 'person_b_birth', value: personBBirth }
    ], [
      { name: 'image_a', filename: 'palm-a.jpg', contentType: 'image/jpeg', data: dataA },
      { name: 'image_b', filename: 'palm-b.jpg', contentType: 'image/jpeg', data: dataB }
    ]);

    wx.request({
      url: baseURL() + '/match-palm',
      method: 'POST',
      header: {
        ...headers(),
        'content-type': 'multipart/form-data; boundary=' + boundary
      },
      data: body,
      timeout: 60000,
      success(res) {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(res.data);
        } else {
          reject(new Error(parseError(res.data, res.statusCode)));
        }
      },
      fail(err) {
        reject(new Error(err.errMsg || '网络请求失败'));
      }
    });
  });
}

function buildMultipart(boundary, fields, files) {
  // 返回 ArrayBuffer
  const parts = [];
  const enc = (str) => {
    // UTF-8 encode -> Uint8Array
    const utf8 = unescape(encodeURIComponent(str));
    const buf = new Uint8Array(utf8.length);
    for (let i = 0; i < utf8.length; i++) buf[i] = utf8.charCodeAt(i) & 0xff;
    return buf;
  };

  fields.forEach((f) => {
    const head = `--${boundary}\r\nContent-Disposition: form-data; name="${f.name}"\r\n\r\n`;
    parts.push(enc(head));
    parts.push(enc(String(f.value)));
    parts.push(enc('\r\n'));
  });

  files.forEach((f) => {
    const head = `--${boundary}\r\nContent-Disposition: form-data; name="${f.name}"; filename="${f.filename}"\r\nContent-Type: ${f.contentType}\r\n\r\n`;
    parts.push(enc(head));
    parts.push(new Uint8Array(f.data));
    parts.push(enc('\r\n'));
  });

  parts.push(enc(`--${boundary}--\r\n`));

  let total = 0;
  parts.forEach((p) => (total += p.length));
  const out = new Uint8Array(total);
  let offset = 0;
  parts.forEach((p) => {
    out.set(p, offset);
    offset += p.length;
  });
  return out.buffer;
}

function parseError(data, code) {
  if (code === 401) {
    needsInvitation = true;
    invitation = '';
    return '需要有效的个人邀请码，请重试并输入邀请码。';
  }
  if (code === 503) return '分析服务暂不可用，请在 30 秒后重试。';
  if (code === 413) return '每张照片不能超过 8 MB。';
  try {
    const obj = typeof data === 'string' ? JSON.parse(data) : data;
    if (obj && obj.detail) return String(obj.detail);
  } catch (e) {}
  return `服务器返回 ${code}`;
}

module.exports = {
  confirmUpload,
  analyzePalm,
  matchPalm
};
