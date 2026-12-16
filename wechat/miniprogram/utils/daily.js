const categories = ['事业', '人际关系', '财富', '个人成长'];
const colors = ['珊瑚橙', '薄荷绿', '天蓝', '金黄', '玫瑰粉', '青绿', '丁香紫'];
const swatches = ['#ff8966', '#65ddaf', '#75caff', '#ffcf55', '#ff91b3', '#35c5bc', '#bea6ff'];
const messages = [
  ['今天的突破口藏在一个好问题里，试着向同事请教。', '把最值得做的事放在上午，给它一段不被打扰的时间。', '分享一件刚完成的小成果，可能开启新的合作。', '整理一项旧计划，选出下一步最小的行动。', '今天适合把复杂的想法写成一句清晰的话。'],
  ['给很久没联系的朋友发一条真诚的问候。', '先听完，再回应。今天的默契来自耐心。', '说出一个具体的感谢，让对方知道你注意到了。', '与亲近的人约一次不看手机的散步。', '分享一段共同的回忆，让熟悉的关系有新温度。'],
  ['留意一件已经拥有却很少使用的东西。', '记下一笔真正带来快乐的消费。', '今天适合整理订阅，看看哪些仍然值得保留。', '写下一个储蓄愿望，想想它背后的意义。', '找一种不花钱也能享受的小乐趣。'],
  ['给一个好奇已久的话题留十分钟。', '今天适合放慢脚步，记录一个小进步。', '试试一条不同的路线，让新鲜感带来灵感。', '写下最近学到的一件事，分享给朋友。', '为自己留一段安静的时间，重新排好优先顺序。']
];

function daily(name, focus, date = new Date()) {
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
  let seed = 0;
  for (const character of name.trim()) seed = (seed * 31 + character.codePointAt(0)) % 100003;
  const value = day + seed + focus * 13;
  return {
    date: `${date.getMonth() + 1}月${date.getDate()}日`, category: categories[focus],
    color: colors[value % colors.length], swatch: swatches[value % colors.length],
    number: value % 99 + 1, message: messages[focus][value % messages[focus].length]
  };
}

module.exports = { daily, categories };