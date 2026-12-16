// 分路英雄名单 —— 唯一数据源，按人工校对结果维护，不依赖官方 roles 字段。
// 修改英雄分路只需要改这里；app.js 会按名字去 heroes.js 取头像和称号。
(function (root) {
  var LANES = [
    {
      key: 'lane-top',
      label: '对抗路',
      color: '#c8794a',
      names: [
      '亚连', '亚瑟', '白起', '曹操', '达摩', '关羽',
      '花木兰', '狂铁', '廉颇', '李信', '吕布', '老夫子',
      '马超', '蒙恬', '梦奇', '哪吒', '盘古', '芈月',
      '苏烈', '孙策', '夏侯惇', '项羽', '杨戬', '钟无艳',
      '猪八戒', '元歌', '姬小满', '夏洛特', '司空震', '影',
      '蚩奼', '赵怀真', '元流之子(坦克)', '心魔六耳', '程咬金', '绯泪',
      '铠', '刘邦',
      ],
    },
    {
      key: 'lane-jungle',
      label: '打野',
      color: '#4f9b73',
      names: [
      '阿轲', '阿古朵', '百里玄策', '典韦', '宫本武藏', '韩信',
      '兰陵王', '李白', '刘备', '露娜', '娜可露露', '裴擒虎',
      '孙悟空', '雅典娜', '云中君', '赵云', '橘右京', '暃',
      '澜', '镜', '云缨', '曜', '大司命', '司马懿',
      '元流之子(刺客)', '刀锋宝贝', '心魔六耳', '星葵', '铠',
      ],
    },
    {
      key: 'lane-mid',
      label: '中路',
      color: '#7d6bd0',
      names: [
      '安琪拉', '扁鹊', '不知火舞', '嫦娥', '妲己', '貂蝉',
      '干将莫邪', '高渐离', '海月', '海诺', '姜子牙', '金蝉',
      '米莱狄', '墨子', '女娲', '沈梦溪', '上官婉儿', '小乔',
      '王昭君', '武则天', '弈星', '嬴政', '杨玉环', '张良',
      '甄姬', '周瑜', '诸葛亮', '西施', '王维', '元流之子(法师)',
      '莉莉安',
      ],
    },
    {
      key: 'lane-adc',
      label: '发育路',
      color: '#c9a13f',
      names: [
      '艾琳', '百里守约', '苍', '狄仁杰', '伽罗', '戈娅',
      '公孙离', '黄忠', '后羿', '莱西奥', '李元芳', '鲁班七号',
      '马可波罗', '蒙犽', '孙尚香', '虞姬', '敖隐', '元流之子(射手)',
      '孙权', '卢雅那', '卡芬妮', '索文',
      ],
    },
    {
      key: 'lane-roam',
      label: '游走',
      color: '#4a8fb5',
      names: [
      '大乔', '大禹', '东皇太一', '鬼谷子', '刘禅', '鲁班大师',
      '牛魔', '明世隐', '朵莉亚', '桑启', '少司缘', '孙膑',
      '太乙真人', '瑶', '张飞', '钟馗', '庄周', '盾山',
      '蔡文姬', '元流之子(辅助)', '空空儿', '皮皮', '刘邦',
      ],
    },
  ];

  // 按分路取出英雄对象（保持 names 的顺序），找不到的会被跳过并在控制台告警
  function heroesForLane(laneKey, heroes) {
    var lane = null;
    for (var i = 0; i < LANES.length; i++) {
      if (LANES[i].key === laneKey) { lane = LANES[i]; break; }
    }
    if (!lane) return [];
    var byName = {};
    for (var j = 0; j < heroes.length; j++) byName[heroes[j].cname] = heroes[j];
    var out = [];
    for (var k = 0; k < lane.names.length; k++) {
      var hero = byName[lane.names[k]];
      if (hero) out.push(hero);
    }
    return out;
  }

  function laneByKey(laneKey) {
    for (var i = 0; i < LANES.length; i++) {
      if (LANES[i].key === laneKey) return LANES[i];
    }
    return null;
  }

  var api = { LANES: LANES, heroesForLane: heroesForLane, laneByKey: laneByKey };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.WZ = root.WZ || {};
    root.WZ.lanes = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
