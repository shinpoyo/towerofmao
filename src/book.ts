import { FAMILIARS, FOES, PAL_ORDER, RANKS, RELICS, SLIME_VARIANTS, UNITS, fmt, relicRank, relicStatText, shopOrder } from './rules.ts'
import type { Progress } from './rules.ts'

// One line about everybody, in the order of UNITS, SLIME_VARIANTS and FOES.
const ALLY_LINES = [
  '転生したら、こうなっていた。', '夜になると、急に元気が出る。', 'こん棒は自分でけずった。', 'カルシウムは足りている。',
  '帽子の下の顔は、誰も知らない。', '動くまで、ただの岩だと思われていた。', 'まだ子ども。でも炎は一人前。', '生きがいは、人をおどろかせること。',
  '満月の夜は、ついほえてしまう。', '宝箱のふりなら、誰にも負けない。', '迷路育ち。道には迷わない。', '大きなかまは、毎晩みがいている。',
  'しっぽの手入れに、毎朝一時間。', '三つの頭で、ごはんを取り合う。', 'この塔が建つ前から生きている。', 'スライムの下で働くのは、初めて。',
  'かさの水玉がじまん。', '羽音だけで、人が逃げていく。', '秋がいちばん忙しい。', '角のつやには、うるさい。',
  '寒い日は、みんなが集まってくる。', '足音はしない。でも、たまに鳴く。', '包帯は毎日巻き直している。', '日なたと水があれば、それでいい。',
  'しっぽには、さわらないほうがいい。', 'まばたきを見た者はいない。', '夏はずっと寝ている。', '豆だけは、どうしても苦手。',
  '泳げない仲間を、背中に乗せてくれる。', '好物はトマトジュース。', '骨になっても、炎は吹ける。', 'よろいの中は、魔王も見たことがない。',
  'ウインクは、まだ練習中。', '好物は、かき氷の大盛り。', '背中に乗せるのは、一日に一人だけ。', '迷ったら、五つの頭で多数決。',
  'たいこの練習は、昼間だけにした。', 'さびるので、雨の日は留守番。', '雲のベッドで、半日は寝ている。', '天使長とは、昔からの知り合い。',
  '遅刻したことは、一度もない。', '充電は、雷神にお願いしている。', '夕方になると、背がのびる。', 'うろこの星を、数えた者はいない。',
  'こわすのは得意。片づけは苦手。',
]
const SLIME_LINES = [
  '', 'せっかち。休まずぶつかっていく。', 'のんびり屋。なかなか帰らない。', 'ぶつかるたびに、金貨がこぼれる。', '急所は決して外さない。', '王冠は生まれつき。',
]
const FOE_LINES = [
  'よろいが、まだ少し大きい。', '休みの日は、鳥を見て過ごす。', 'けんかはきらい。でも塔は守る。', '朝はまず、盾をみがく。',
  '赤盾の騎士とは、昔からのライバル。', '三百年、毎日練習している。', 'つえの星は、自分で取ってきたらしい。', '休みの日も、かぶとを脱がない。',
  '塔で最初に待ち受ける王。', '部屋はいつも氷点下。', '考えるより先に、オノが動く。', '天使の中で、怒ると一番こわい。',
  '炎の剣で、料理もする。', '一度ねらった的は、忘れない。', '困ると、長いひげをなでる。', 'まぶしすぎて、顔がよく見えない。',
  '仮面をつけてから、負け知らずだった。', '角には、たまに鳥がとまる。', 'とけないように、日かげを歩く。', '右手も左手も、利き手。',
  '明日の天気なら、必ず当てる。', '月のない夜は、機嫌が悪い。', '雲より下は、久しぶり。', 'この塔で、いちばんえらい。',
]

export interface Page {
  key: string
  name: string
  line: string
  // How often the player has met them, or the level of a relic.
  note: string
  // Which picture to show: a character, a coloured slime or an item.
  unit?: number
  stage?: number
  slime?: number
  art?: number
  known: boolean
}

const times = (label: string, n: number, unit: string) => n ? `${label} ${fmt(n)}${unit}` : ''

const slimePage = (s: Progress, i: number): Page => ({
  key: 'slime' + i, slime: i, name: SLIME_VARIANTS[i].name, line: SLIME_LINES[i], note: times('召喚', s.called[i], '体'), known: s.called[i] > 0,
})

const palPage = (s: Progress, i: number): Page => ({
  key: 'pal' + i, unit: FAMILIARS[i].sprite, name: FAMILIARS[i].name, line: FAMILIARS[i].effect, note: i === s.familiar ? '同行中' : '', known: s.pals[i] > 0,
})

const allyPage = (s: Progress, i: number): Page => ({
  key: 'ally' + i, unit: UNITS[i].sprite, stage: s.evolved[i], name: UNITS[i].name, line: ALLY_LINES[i],
  note: i ? times('出撃', s.sent[i], '回') : times('召喚', s.summons, '体'), known: s.met[i] > 0,
})

// The slime and its colours come first, then the allies in the order in which they can be hired.
function allies(s: Progress) {
  const [slime, ...rest] = shopOrder().map(i => allyPage(s, i))
  return [slime, ...SLIME_VARIANTS.slice(1).map(v => slimePage(s, v.id)), ...rest]
}

// The familiars show all of their silhouettes, as they do where they can be unlocked.
export const CHAPTERS: { name: string, pages: (s: Progress) => Page[], whole?: boolean }[] = [
  { name: '仲間', pages: allies },
  { name: '敵', pages: s => FOES.map((foe, i) => ({
    key: 'foe' + i, unit: foe.sprite, name: foe.name, line: FOE_LINES[i], note: times('倒した数', s.slain[i], '体'), known: s.slain[i] > 0,
  })) },
  { name: '秘宝', pages: s => RELICS.map((relic, i) => ({
    key: 'relic' + i, art: relic.art, name: relic.name, line: relicStatText(i, s.relics[i], s.glow),
    note: `${RANKS[relicRank(i)].name}　Lv.${s.relics[i]}`, known: s.relics[i] > 0,
  })) },
  { name: '相棒', whole: true, pages: s => PAL_ORDER.map(i => palPage(s, i)) },
]

// The pages that a chapter shows. Whatever is still missing elsewhere stays a single silhouette, without a number that gives it away.
export function readable(s: Progress, chapter: number) {
  const pages = CHAPTERS[chapter].pages(s)
  if (CHAPTERS[chapter].whole) return pages
  const missing = pages.filter(page => !page.known)
  const next = missing.find(page => page.slime === undefined) ?? missing[0]
  return next ? [...pages.filter(page => page.known), next] : pages
}

// The number of pages found so far.
export function found(s: Progress) {
  const many = (list: number[]) => list.reduce((n, value) => n + Number(value > 0), 0)
  return many(s.met) + many(s.called) + many(s.slain) + many(s.relics) + many(s.pals)
}
