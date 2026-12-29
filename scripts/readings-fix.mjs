// Sửa cách đọc mà kuromoji hay đoán sai trong nội dung tự viết: số + từ đếm (四時=よじ, 三百=さんびゃく, 一人=ひとり)
// và các chữ nhiều âm đọc tuỳ ngữ cảnh (後=あと, 間=あいだ, 角=かど…). Dùng trong build-data.mjs.

const DIGIT = { 〇: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const ONES = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう'];
const UNIT = {
  十: ['', 'じゅう', 'にじゅう', 'さんじゅう', 'よんじゅう', 'ごじゅう', 'ろくじゅう', 'ななじゅう', 'はちじゅう', 'きゅうじゅう'],
  百: ['', 'ひゃく', 'にひゃく', 'さんびゃく', 'よんひゃく', 'ごひゃく', 'ろっぴゃく', 'ななひゃく', 'はっぴゃく', 'きゅうひゃく'],
  千: ['', 'せん', 'にせん', 'さんぜん', 'よんせん', 'ごせん', 'ろくせん', 'ななせん', 'はっせん', 'きゅうせん'],
};

/** Số viết bằng kanji → [cách đọc, chữ số cuối]. Chữ số cuối là 1–9, '十', '百', '千', '万' hoặc '億'. */
export function readNumber(text) {
  const chars = [...text];
  // Viết theo từng chữ số: 一九六四 = 1964
  if (chars.length > 1 && chars.every((c) => c in DIGIT)) {
    const units = ['', '十', '百', '千'];
    const s = chars.map((c, i) => {
      const d = DIGIT[c];
      const u = units[chars.length - 1 - i];
      return d ? (u ? (d === 1 ? '' : '一二三四五六七八九'[d - 1]) + u : c) : '';
    });
    return readNumber(s.join(''));
  }
  let out = '';
  let last = '';
  let digit = 0;
  for (const c of chars) {
    if (c in DIGIT) {
      digit = DIGIT[c];
      last = digit;
    } else if (c in UNIT) {
      out += UNIT[c][digit || 1];
      digit = 0;
      last = c;
    } else {
      out += (digit ? ONES[digit] : '') + (c === '万' ? 'まん' : 'おく');
      digit = 0;
      last = c;
    }
  }
  return [out + (digit ? ONES[digit] : ''), last];
}

// Từ đếm: [cách đọc, nhóm âm]. h: ほん/ぽん/ぼん; f: ふん/ぷん; k, s, t: có âm ngắt; '': không đổi.
const COUNTERS = {
  本: ['ほん', 'h'], 杯: ['はい', 'h'], 匹: ['ひき', 'h'], 分: ['ふん', 'f'], 歩: ['ほ', 'f'], 泊: ['はく', 'f'],
  回: ['かい', 'k'], 個: ['こ', 'k'], 階: ['かい', 'k'], か月: ['かげつ', 'k'], か国: ['かこく', 'k'], 校: ['こう', 'k'],
  軒: ['けん', 'k'], 件: ['けん', 'k'], 項目: ['こうもく', 'k'], 球: ['きゅう', 'k'],
  歳: ['さい', 's'], 冊: ['さつ', 's'], 週間: ['しゅうかん', 's'], 種類: ['しゅるい', 's'], 世紀: ['せいき', 's'], 章: ['しょう', 's'],
  点: ['てん', 's'], 体: ['たい', 's'], 対: ['たい', 's'],
  円: ['えん', ''], 年代: ['ねんだい', ''], 年: ['ねん', 'y'], 時間: ['じかん', 'j'], 時: ['じ', 'j'], 人: ['にん', 'n'], 名: ['めい', ''],
  月: ['がつ', 'g'], 日: ['にち', 'd'], 枚: ['まい', ''], 台: ['だい', ''], 倍: ['ばい', ''], 度: ['ど', ''], 割: ['わり', ''], 代: ['だい', ''],
  秒: ['びょう', ''], 番線: ['ばんせん', ''], 番: ['ばん', ''], 羽: ['わ', ''], 号: ['ごう', ''], 条: ['じょう', ''], 行: ['ぎょう', ''],
  桁: ['けた', 'w'], 晩: ['ばん', 'w'], 品目: ['ひんもく', ''],
};
const WHOLE = {
  一人: 'ひとり', 二人: 'ふたり', 二十歳: 'はたち', 一日: 'いちにち', 二日: 'ふつか', 三日: 'みっか', 四日: 'よっか', 五日: 'いつか', 六日: 'むいか',
  七日: 'なのか', 八日: 'ようか', 九日: 'ここのか', 十日: 'とおか', 二十日: 'はつか', 三〇五: 'さんまるご', 四七二九: 'よんななにきゅう',
};
const HARD = { 1: 'いっ', 6: 'ろっ', 8: 'はっ', 十: 'じゅっ', 百: 'ひゃっ' };
const TAIL = { 1: 'いち', 6: 'ろく', 8: 'はち', 十: 'じゅう', 百: 'ひゃく' };

function readCounted(num, counter) {
  if (WHOLE[num + counter]) return [[num + counter, WHOLE[num + counter]]];
  let [r, last] = num === '何' ? ['なん', '何'] : num === '数' ? ['すう', '数'] : readPrefixed(num);
  let [c, kind] = COUNTERS[counter];
  const harden = () => {
    // 三百, 六百, 八百 kết thúc bằng びゃく/ぴゃく nên cắt đúng 2 ký tự cuối "く" → "っ"
    if (last === '百') r = r.replace(/く$/, 'っ');
    else r = r.slice(0, -TAIL[last].length) + HARD[last];
  };
  const pa = (s) => s.replace(/^[はひふへほ]/, (x) => ({ は: 'ぱ', ひ: 'ぴ', ふ: 'ぷ', へ: 'ぺ', ほ: 'ぽ' })[x]);
  const ba = (s) => s.replace(/^[はひふへほ]/, (x) => ({ は: 'ば', ひ: 'び', ふ: 'ぶ', へ: 'べ', ほ: 'ぼ' })[x]);
  if (kind === 'h' || kind === 'f') {
    if (last in HARD) {
      harden();
      c = pa(c);
    } else if (last === 3 || last === '何') c = kind === 'h' ? ba(c) : pa(c);
    else if (kind === 'h' && (last === '千' || last === '万')) c = ba(c);
    else if (counter === '分' && last === 4) c = pa(c);
  } else if (kind === 'k') {
    if (last in HARD) harden();
    else if ((counter === '階' || counter === '軒') && (last === 3 || last === '何')) c = counter === '階' ? 'がい' : 'げん';
  } else if (kind === 's') {
    if (last in HARD && last !== 6 && last !== '百') harden();
  } else if (kind === 'y' || kind === 'j' || kind === 'n' || kind === 'g' || kind === 'd') {
    if (last === 4) r = r.replace(/よん$/, kind === 'g' ? 'し' : 'よ');
    if (last === 7 && kind !== 'y') r = r.replace(/なな$/, 'しち');
    if (last === 9 && (kind === 'j' || kind === 'g' || kind === 'd')) r = r.replace(/きゅう$/, 'く');
    if (kind === 'd' && last === 4) c = 'っか';
  } else if (kind === 'w' && (num === '一' || num === '二')) r = num === '一' ? 'ひと' : 'ふた';
  return [[num, r], [counter, c]];
}
/** 数百, 何十, 十数… */
function readPrefixed(num) {
  const m = /^([何数])(.+)$/.exec(num);
  if (m) {
    const [r, last] = readNumber(m[2]);
    if (m[1] === '何') return ['なん' + r.replace(/^ひゃく/, 'びゃく').replace(/^せん/, 'ぜん'), last];
    return ['すう' + r, last];
  }
  if (num.endsWith('数')) return [readNumber(num.slice(0, -1))[0] + 'すう', '数'];
  return readNumber(num);
}

const NUM = '〇一二三四五六七八九十百千万億';
const COUNTER_RE = Object.keys(COUNTERS).sort((a, b) => b.length - a.length).join('|');
// Từ có số nhưng không đọc theo quy tắc; đứng trước quy tắc chung.
const SUFFIX = { 間: 'かん', 目: 'め', 後: 'ご', 分: 'ぶん' };
const FIXED = {
  一人ひとり: '{一人|ひとり}ひとり', 一人前: '{一人前|いちにんまえ}', 一人暮らし: '{一人|ひとり}{暮|ぐ}らし', 一本道: '{一本道|いっぽんみち}',
  一番: '{一番|いちばん}', 一回り: '{一回|ひとまわ}り', 一括り: '{一括|ひとくく}り', 三分の: '{三分|さんぶん}の', 五分の: '{五分|ごぶん}の', 二十分の: '{二十分|にじゅうぶん}の',
  何百分の: '{何百分|なんびゃくぶん}の', 数分の差: '{数分|すうふん}の{差|さ}', 二分法: '{二分法|にぶんほう}', 二択: '{二択|にたく}', 毎月一日: '{毎月|まいつき}{一日|ついたち}', 一日中: '{一日中|いちにちじゅう}', 一度: '{一度|いちど}', 二度: '{二度|にど}', 第一日曜日: '{第一|だいいち}{日曜日|にちようび}', 第二土曜日: '{第二|だいに}{土曜日|どようび}',
  第一印象: '{第一|だいいち}{印象|いんしょう}', 一口: '{一口|ひとくち}', 百円市: '{百円|ひゃくえん}{市|いち}',
  語り部: '{語り部|かたりべ}', 一言: '{一言|ひとこと}', 港町: '{港町|みなとまち}', 令和: '{令和|れいわ}', 煮魚: '{煮魚|にざかな}', 吹奏楽: '{吹奏楽|すいそうがく}', 吹奏: '{吹奏|すいそう}',
  生麦生米生卵: '{生麦|なまむぎ}{生米|なまごめ}{生卵|なまたまご}', 些末: '{些末|さまつ}', 陽菜: '{陽菜|ひな}', 出口: '{出口|でぐち}', 北口: '{北口|きたぐち}', 神輿: '{神輿|みこし}',
  日本人: '{日本人|にほんじん}', 日本語: '{日本語|にほんご}', 日本: '{日本|にほん}', 何物: '{何物|なにもの}', 淹れ: '{淹|い}れ', 癒やし: '{癒|い}やし', 嗤う: '{嗤|わら}う',
};
const FIXED_RE = Object.keys(FIXED).sort((a, b) => b.length - a.length).join('|');
const PRE = new RegExp(
  `(\\{[^}]*\\})|(${FIXED_RE})|((?:[何数][十百千万億]+|[${NUM}]+数|[${NUM}]+|何|数))(${COUNTER_RE})(間|目|後|分(?!か|け|析|野))?(?!曜)|([${NUM}]*[十百千万][${NUM}]*|[〇一二三四五六七八九]{2,})(?=[ァ-ヴー]|以|[ぁ-ん、。])`,
  'g',
);
const MINUTES_AFTER = /^(ほど|ぐらい|くらい|以内|間|前|後|おき|で終わ|から始)/;

/** Chèn {chữ|cách đọc} vào chỗ có số. Phần đã có {…} giữ nguyên. */
export function annotateNumbers(text) {
  return text.replace(PRE, (all, ruby, fixed, num, counter, suffix, bare, offset) => {
    const before = text.slice(0, offset);
    const after = text.slice(offset + all.length);
    if (ruby) return all;
    if (fixed) return FIXED[fixed];
    if (bare) {
      if (WHOLE[bare]) return `{${bare}|${WHOLE[bare]}}`;
      return bare.length > 1 || bare === '百' ? `{${bare}|${readPrefixed(bare)[0]}}` : all;
    }
    // 十分: "đủ" (じゅうぶん) hay "10 phút" (じゅっぷん)
    if (all === '十分' && !/(時|歩いて)$/.test(before) && !MINUTES_AFTER.test(after)) return '{十分|じゅうぶん}';
    if (counter === '人' && /^(々|気|生|間|口|格|類|物)/.test(after)) return all;
    if (counter === '日' && /^本/.test(after)) return all;
    if (counter === '本' && /^(当|人|物)/.test(after)) return all;
    if (counter === '体' && num === '一') return all;
    if (counter === '分' && num === '何') return '{何分|なんぷん}';
    if (counter === '時' && num === '一' && /^(的|期)/.test(after)) return all;
    return readCounted(num, counter).map(([s, f]) => `{${s}|${f}}`).join('') + (suffix ? `{${suffix}|${SUFFIX[suffix]}}` : '');
  });
}

// Chữ nhiều âm đọc: [chữ, âm kuromoji đoán, trước, sau, âm đúng]
const FIXES = [
  ['後', 'のち', /[のただて]$/, /^/, 'あと'], ['後', 'ご', /前と$/, /^/, 'あと'], ['後', 'ご', /例は$/, /^を/, 'あと'], ['後', 'ご', /、$/, /^の世代/, 'のち'],
  ['間', 'ま', /(る|の|い|つ)$/, /^/, 'あいだ'], ['間', 'ま', /短く、$/, /^に/, 'あいだ'], ['間', 'かん', /その$/, /^/, 'あいだ'],
  ['方', 'ほう', /^/, /^/, 'かた'], ['土', 'ど', /^/, /^/, 'つち'], ['角', 'かく', /の$/, /^/, 'かど'], ['端', 'はじ', /^/, /^/, 'はし'], ['梁', 'やな', /^/, /^/, 'はり'],
  ['札', 'さつ', /という$|の$/, /^を/, 'ふだ'], ['柄', 'え', /な$/, /^/, 'がら'], ['語', 'かたり', /^/, /^/, 'ご'], ['年', 'とし', /^/, /^に[一数四]/, 'ねん'],
  ['外', 'がい', /毎日$/, /^で/, 'そと'], ['水', 'すい', /^/, /^を/, 'みず'], ['実', 'み', /^/, /^(、|のとこ)/, 'じつ'],
  ['何', 'なに', /^/, /^([との]|です|でしょ|だ)/, 'なん'], ['開き', 'ひらき', /(ドアが|時に)$/, /^ま/, 'あき'], ['開い', 'ひらい', /(時から|遅くても)$/, /^て/, 'あい'], ['何時', 'いつ', /^/, /^/, 'なんじ'], ['入り口', 'いりくち', /^/, /^/, 'いりぐち'], ['汚す', 'けがす', /^/, /^/, 'よごす'],
  ['辛い', 'つらい', /カレーは少し$/, /^/, 'からい'], ['描く', 'えがく', /絵を$/, /^/, 'かく'], ['描い', 'えがい', /絵を$/, /^/, 'かい'], ['市場', 'しじょう', /^/, /^へ/, 'いちば'],
  ['降り', 'おり', /雨が$/, /^/, 'ふり'], ['行っ', 'おこなっ', /(一人で|には)$/, /^/, 'いっ'], ['君', 'きみ', /健$/, /^/, 'くん'], ['空い', 'すい', /^/, /^/, 'あい'],
];
/** Sửa âm đọc của một token khi biết phần câu đứng trước và sau nó. */
export function fixReading(s, f, before, after) {
  for (const [w, wrong, b, a, right] of FIXES) if (s === w && f === wrong && b.test(before) && a.test(after)) return right;
  return f;
}
