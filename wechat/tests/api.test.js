const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

test('native startup and explicit consent before a retry', async () => {
  let app;
  let url;
  global.wx = { request(options) {
    url = options.url;
    options.success({ data: { invitation_required: true } });
  } };
  vm.runInNewContext(fs.readFileSync(require.resolve('../miniprogram/app'), 'utf8'), {
    App(value) { app = value; }, wx
  });
  app.onLaunch();
  assert.match(url, /^https:.*\/health$/);
  global.getApp = () => app;
  const api = require('../miniprogram/utils/api');
  wx.showModal = options => options.success({ confirm: false });
  assert.equal(await api.confirmUpload(), false);
  wx.showModal = options => options.success({ confirm: true, content: 'expired' });
  assert.equal(await api.confirmUpload(), true);
  wx.uploadFile = options => {
    assert.equal(options.header['X-Beta-Code'], 'expired');
    options.success({ statusCode: 401 });
  };
  await assert.rejects(api.analyzePalm({ scope: 'today' }), /邀请码/);
  wx.showModal = options => options.success({ confirm: true, content: 'example' });
  assert.equal(await api.confirmUpload(), true);
  wx.uploadFile = options => {
    assert.equal(options.header['X-Beta-Code'], 'example');
    options.success({ statusCode: 200, data: '{}' });
  };
  await api.analyzePalm({ scope: 'today' });
  wx.getFileSystemManager = () => ({ readFileSync: () => new ArrayBuffer(8) });
  wx.request = options => {
    assert.equal(options.header['X-Beta-Code'], 'example');
    assert.match(Buffer.from(options.data).toString(), /image_a[\s\S]*image_b/);
    options.success({ statusCode: 200, data: {} });
  };
  await api.matchPalm({ matchType: 'friend' });
});

test('clear history also deletes both result caches', () => {
  const removed = [];
  global.getApp = () => ({ globalData: { historyKey: 'history' } });
  global.wx = { removeStorageSync: key => removed.push(key) };
  require('../miniprogram/utils/history').clear();
  assert.deepEqual(removed.sort(), ['ft_last_match', 'ft_last_palm', 'history']);
});