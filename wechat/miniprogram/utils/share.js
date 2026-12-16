function previewCard() {
  const { result, scopeLabel, typeLabel } = this.data;
  const title = typeLabel ? `${typeLabel} · ${result.score} 分` : `${scopeLabel}解读`;
  const context = wx.createCanvasContext('resultCard', this);
  const background = context.createLinearGradient(0, 0, 320, 400);
  background.addColorStop(0, '#251838');
  background.addColorStop(1, '#164c54');
  context.setFillStyle(background);
  context.fillRect(0, 0, 320, 400);
  context.setFillStyle('#92eed3');
  context.setFontSize(15);
  context.fillText('掌相奇缘', 24, 40);
  context.setFillStyle('#ffb891');
  context.setFontSize(26);
  context.fillText(title, 24, 92);
  context.setFillStyle('#ffffff');
  context.setFontSize(17);
  const characters = Array.from(result.summary.trim().replace(/\s+/g, ' '));
  for (let line = 0; line < 8 && characters.length; line++) {
    const text = characters.splice(0, 15).join('');
    context.fillText(text + (line === 7 && characters.length ? '…' : ''), 24, 138 + line * 27, 272);
  }
  context.setFontSize(13);
  context.setFillStyle('#92eed3');
  context.fillText('AI 解读 · 仅供娱乐', 24, 373);
  context.draw(false, () => wx.canvasToTempFilePath({
    canvasId: 'resultCard', destWidth: 960, destHeight: 1200,
    success: ({ tempFilePath }) => wx.previewImage({ urls: [tempFilePath] }),
    fail: () => wx.showToast({ title: '生成卡片失败', icon: 'none' })
  }, this));
}

module.exports = { previewCard };