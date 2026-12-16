const api = require('../../utils/api.js');
const history = require('../../utils/history.js');
const { daily, categories } = require('../../utils/daily.js');

const SCOPES = [
  { key: 'today', label: '今日' },
  { key: 'month', label: '本月' },
  { key: 'year', label: '本年' },
  { key: 'long_term', label: '长期运势' }
];

Page({
  data: {
    categories,
    focus: 0,
    nickname: '',
    fortune: null,
    scopes: SCOPES,
    activeScope: 'today',
    imagePath: '',
    loading: false
  },

  onShow() {
    const profile = wx.getStorageSync('ft_profile') || {};
    const focus = categories[profile.focus] ? profile.focus : 0;
    this.setData({ nickname: profile.nickname || '', focus });
    this.refreshDay();
  },

  refreshDay() {
    clearTimeout(this.midnight);
    const now = new Date();
    this.setData({ fortune: daily(this.data.nickname, this.data.focus, now) });
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    this.midnight = setTimeout(() => this.refreshDay(), next - now + 100);
  },

  onHide() { clearTimeout(this.midnight); },
  onUnload() { clearTimeout(this.midnight); },

  saveProfile(nickname, focus) {
    wx.setStorageSync('ft_profile', { nickname, focus });
    this.setData({ nickname, focus });
    this.refreshDay();
  },

  editName() {
    wx.showModal({
      title: '本机昵称', editable: true, content: this.data.nickname, placeholderText: '留空可清除昵称',
      success: answer => {
        if (answer.confirm) this.saveProfile(Array.from((answer.content || '').trim()).slice(0, 20).join(''), this.data.focus);
      }
    });
  },

  chooseFocus(event) {
    this.saveProfile(this.data.nickname, Number(event.currentTarget.dataset.index));
  },

  addReminder(event) {
    if (!wx.addPhoneRepeatCalendar) {
      wx.showToast({ title: '当前设备不支持日历提醒', icon: 'none' });
      return;
    }
    const [hour, minute] = event.detail.value.split(':').map(Number);
    const start = new Date();
    start.setHours(hour, minute, 0, 0);
    if (start.getTime() <= Date.now()) start.setDate(start.getDate() + 1);
    const startTime = Math.floor(start.getTime() / 1000);
    wx.addPhoneRepeatCalendar({
      title: '掌相奇缘 · 今日寄语', startTime, endTime: startTime + 300,
      repeatInterval: 'day', alarm: true, alarmOffset: 0,
      success: () => wx.showToast({ title: '已添加到手机日历', icon: 'none' }),
      fail: () => wx.showToast({ title: '未添加，请检查日历权限', icon: 'none' })
    });
  },

  onScopeTap(e) {
    this.setData({ activeScope: e.currentTarget.dataset.key });
  },

  chooseFromCamera() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['camera'],
      camera: 'back',
      success: (res) => {
        if (res.tempFiles && res.tempFiles[0]) {
          this.setData({ imagePath: res.tempFiles[0].tempFilePath });
        }
      }
    });
  },

  chooseFromAlbum() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album'],
      success: (res) => {
        if (res.tempFiles && res.tempFiles[0]) {
          this.setData({ imagePath: res.tempFiles[0].tempFilePath });
        }
      }
    });
  },

  async analyze() {
    if (!this.data.imagePath) {
      wx.showToast({ title: '请先选择手掌照片', icon: 'none' });
      return;
    }
    if (this.data.loading || !await api.confirmUpload()) return;
    this.setData({ loading: true });
    wx.showLoading({ title: '解读中...', mask: true });
    try {
      const result = await api.analyzePalm({
        filePath: this.data.imagePath,
        scope: this.data.activeScope
      });
      // 写入历史
      history.add({ type: 'palm', scope: this.data.activeScope, data: result });
      // 缓存当前结果传给结果页
      wx.setStorageSync('ft_last_palm', result);
      wx.navigateTo({ url: '/pages/result/index' });
    } catch (e) {
      wx.showModal({ title: '解读失败', content: e.message || '请稍后再试', showCancel: false });
    } finally {
      wx.hideLoading();
      this.setData({ loading: false });
    }
  }
});
