const test = require('node:test');
const assert = require('node:assert/strict');
const { daily, categories } = require('../miniprogram/utils/daily');

test('history compares two distinct readings and supports deselection', () => {
  let page;
  global.getApp = () => ({ globalData: { historyKey: 'history' } });
  global.Page = definition => { page = definition; };
  global.wx = { getStorageSync: () => ['1','2','3'].map(id => ({ id, date: Date.now(), type: 'palm', scope: 'today', data: { summary: id } })) };
  require('../miniprogram/pages/history/index');
  page.setData = changes => Object.assign(page.data, changes);
  page.onShow();
  page.toggleComparison();
  const tap = id => page.openItem({ currentTarget: { dataset: { id } } });
  ['1','2','3'].forEach(tap);
  assert.deepEqual(page.data.selected.map(item => item.subtitle), ['2','3']);
  tap('2');
  assert.equal(page.data.selected.length, 1);
});

test('profile persists locally and reminder uses the selected time', () => {
  let page, saved, calendar;
  global.getApp = () => ({ globalData: {} });
  global.Page = definition => { page = definition; };
  global.wx = {
    setStorageSync(key, value) { saved = value; }, getStorageSync() { return saved; },
    addPhoneRepeatCalendar(options) { calendar = options; }
  };
  require('../miniprogram/pages/read/index');
  page.setData = changes => Object.assign(page.data, changes);
  page.saveProfile('林', 3);
  page.onShow();
  page.onHide();
  assert.equal(page.data.fortune.category, categories[3]);
  assert.equal(saved.nickname, '林');
  page.addReminder({ detail: { value: '10:25' } });
  assert.equal(calendar.repeatInterval, 'day');
  assert.equal(new Date(calendar.startTime * 1000).getMinutes(), 25);
  assert.ok(calendar.startTime * 1000 > Date.now());
});

test('daily fortune follows local calendar and profile', () => {
  const morning = new Date(2026, 11, 16, 0, 1);
  const today = daily('林', 0, morning);
  assert.deepEqual(today, daily(' 林 ', 0, new Date(2026, 11, 16, 23, 59)));
  assert.notEqual(today.number, daily('林', 0, new Date(2026, 11, 17)).number);
  assert.notEqual(today.number, daily('', 0, morning).number);
  categories.forEach((category, index) => {
    const result = daily('林', index, morning);
    assert.equal(result.category, category);
    assert.ok(result.message && result.swatch && result.number >= 1 && result.number <= 99);
  });
});