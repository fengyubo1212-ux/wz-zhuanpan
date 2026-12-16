// 从腾讯官方英雄列表生成静态数据文件，运行：node scripts/gen-heroes.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = 'https://pvp.qq.com/web201605/js/herolist.json';
const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../js/heroes.js');

const res = await fetch(SRC, { headers: { 'User-Agent': 'Mozilla/5.0' } });
if (!res.ok) throw new Error(`下载英雄列表失败: ${res.status}`);
const raw = await res.json();

function toNums(value) {
  if (!value) return [];
  return String(value)
    .split('|')
    .map((v) => Number(v))
    .filter((v) => Number.isFinite(v));
}

const heroes = raw
  .filter((h) => h.cname && h.ename)
  .map((h) => {
    const types = [h.hero_type, h.hero_type2].filter(Boolean).map(Number);
    return {
      ename: Number(h.ename),
      cname: h.cname,
      title: h.title || '',
      types: [...new Set(types)],
      roles: toNums(h.roles),
    };
  })
  .filter((h) => h.roles.length > 0)
  .sort((a, b) => a.ename - b.ename);

const header = `// 自动生成，请勿手改。来源：${SRC}
// 分路 roles：1 对抗路 / 2 中路 / 3 发育路 / 4 游走 / 5 打野
// 职业 types：1 战士 / 2 法师 / 3 坦克 / 4 刺客 / 5 射手 / 6 辅助
(function (root) {
  var HEROES = ${JSON.stringify(heroes, null, 0)};
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { HEROES: HEROES };
  } else {
    root.WZ = root.WZ || {};
    root.WZ.HEROES = HEROES;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
`;

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, header, 'utf8');
console.log(`已写入 ${heroes.length} 位英雄 -> ${OUT}`);