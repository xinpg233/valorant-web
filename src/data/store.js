// S16.22：端瓦商店官方礼包数据（原画来自 valorant-api /v1/bundles，工具 tools/fetch-store-bundles.py）
export const FEATURED_BUNDLE = {
  id: 'champions2024', name: '2024全球冠军赛', en: 'CHAMPIONS 2024', tier: '限定',
  price: 6672, tag: '赛事限定',
  desc: '2024 全球冠军赛限定系列，赛事纪念配色与冠军级视觉特效。',
  weapons: ['狂徒', '幻影', '标配', '近战刀'],
  image: 'assets/store/bundles/champions2024.jpg',
};

export const DAILY_BUNDLES = [
  { id: 'arcade', name: '源能者娱乐系统', en: 'ARCADE', tier: '传奇', price: 8700, tag: '每日精选',
    desc: '街机像素风，复古电玩配色与彩蛋音效。', weapons: ['狂徒', '幻影', '判官', '冥驹', '标配'],
    image: 'assets/store/bundles/arcade.jpg' },
  { id: 'singularity', name: '奇点', en: 'SINGULARITY', tier: '传奇', price: 8700, tag: '每日精选',
    desc: '黑紫能量核心，终结特效将敌人吸入奇点。', weapons: ['狂徒', '幻影', '冥驹', '战神', '鬼魅'],
    image: 'assets/store/bundles/singularity.jpg' },
  { id: 'elderflame', name: '偃月苍龙', en: 'ELDERFLAME', tier: '传奇', price: 9900, tag: '每日精选',
    desc: '东方龙纹与燃尽吐息，传奇系列全套。', weapons: ['狂徒', '冥驹', '獠犬', '狂怒', '近战刀'],
    image: 'assets/store/bundles/elderflame.jpg' },
  { id: 'reaver', name: '掠影', en: 'REAVER', tier: '传奇', price: 8700, tag: '每日精选',
    desc: '暗黑哥特与亡魂主题，经典高人气系列。', weapons: ['狂徒', '幻影', '冥驹', '判官', '鬼魅'],
    image: 'assets/store/bundles/reaver.jpg' },
];

export const ALL_BUNDLES = [FEATURED_BUNDLE, ...DAILY_BUNDLES];

export function getBundle(id) {
  return ALL_BUNDLES.find(b => b.id === id) || null;
}
