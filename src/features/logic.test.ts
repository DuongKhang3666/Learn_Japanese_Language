import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import Dexie from 'dexie';
import { createEmptyCard } from 'ts-fsrs';
import { ALL_KANA, HIRAGANA, KATAKANA, readingsOf, type Kana } from '../data/kana';
import { LEVELS, loadDialogues, loadExamBank, loadLevel, loadReadingIndex, loadReadings, splitRuby, parseFurigana } from '../data/content';
import { searchDict, searchDictExt, viRank } from './dict/search';
import { misreadings, readingDecoys, sameMeaning } from './quiz/decoys';
import { buildSteps } from './course/lesson';
import { GRAMMAR_GROUPS, SHELVES, TOPICS, TOPIC_HUE, TOPIC_LABEL } from '../data/topics';
import { annotateNumbers } from '../../scripts/readings-fix.mjs';
import { createDb, type NihongoDB } from '../db';
import { loadConfuse, loadKanjiParts, loadMistakes, loadRadicals, loadSpeakTests, stripFurigana } from '../data/content';
import { sameOrder, tilesOf } from './practice/chunks';
import { gapsOf } from '../pages/Listen';
import { turnsOf } from '../pages/RolePlay';
import type { StudyItem } from './decks/decks';
import { addToReview, buildSession, computeStreak, longestStreak, masteryOf, recordAnswer, type Limits } from './review/srs';
import { makeQuestion, pickDistractors } from './quiz/quiz';
import { grammarCores, makeGQ } from './quiz/questions';
import { exportBackup, importBackup } from './backup/backup';
import { generateExam } from './exam/generate';
import { CONJ_LESSONS, conjQuestions } from './conj/lessons';
import { C, NUM_TOPICS, numQuestions, readDate, readNumber, readTime, readYen, wrongReadings } from './numbers/numbers';
import { judgeSpeech, similarity } from './speaking/speaking';
import { badgesOf, levelOfXp, xpForLevel, xpOf } from './achievements/achievements';
import { completeLesson, doneIds, itemHead, itemRow, kanaPath, lessonItems, levelPath, nextItem } from './course/course';
import { leeches, rateItem, retentionAdvice, undoRating } from './review/srs';
import { charMarks, markDictation } from './speaking/speaking';
import { Rating } from 'ts-fsrs';
import { moras, patternOf, pitchLevels } from '../lib/pitch';
import { resample, scoreStroke, type Pt } from './writing/scoring';
import { grammarGroups, kanjiGroups, wordGroups, type Group } from './dict/groups';
import { PASS, nextSet, saveScore, splitSets, wordClass } from './sets/sets';
import { isIdlePath } from '../lib/offline';
import { chooseVoice } from '../lib/speech';
import { resolveTheme } from '../lib/theme';
import { DEFAULT_SETTINGS } from '../store/settings';

// fetch('./data/x.json') trong Node → đọc public/data.
beforeAll(() => {
  vi.stubGlobal('fetch', async (url: string) => {
    const path = new URL(url.replace(/^\.\//, ''), 'file:///' + process.cwd().replace(/\\/g, '/') + '/public/');
    return new Response(readFileSync(path));
  });
});

let db: NihongoDB;
let n = 0;
beforeEach(() => {
  db = createDb(`test-${n++}`);
});

const find = (char: string) => ALL_KANA.find((k) => k.char === char)!;
const kanaItem = (k: Kana): StudyItem => ({ kind: 'kana', cardId: `kana:${k.id}`, deck: k.script === 'hiragana' ? 'kana-h' : 'kana-k', kana: k });
const limits = (kana: number, word = 0): Limits => ({ kana, word, kanji: 0, grammar: 0, pitch: 0 });

describe('ôn tập FSRS', () => {
  it('phiên đầu: 10 chữ mới theo thứ tự bảng', async () => {
    const s = await buildSession(['kana-h'], limits(10), Date.now(), db);
    expect(s.map((i) => (i.item.kind === 'kana' ? i.item.kana.char : '')).join('')).toBe('あいうえおかきくけこ');
    expect(s.every((i) => i.isNew)).toBe(true);
  });

  it('chữ đã giới thiệu hôm nay trừ vào hạn mức', async () => {
    const now = new Date();
    for (const k of HIRAGANA.slice(0, 4)) await recordAnswer(kanaItem(k), true, now, db);
    const s = await buildSession(['kana-h'], limits(10), now.getTime(), db);
    expect(s.filter((i) => i.isNew)).toHaveLength(6);
  });

  it('sai thì đến hạn sớm hơn đúng; thẻ đến hạn hỏi trước', async () => {
    const now = new Date();
    const good = await recordAnswer(kanaItem(find('あ')), true, now, db);
    const again = await recordAnswer(kanaItem(find('い')), false, now, db);
    expect(again.due).toBeLessThan(good.due);
    const past = new Date(Date.now() - 30 * 86_400_000);
    await recordAnswer(kanaItem(find('ア')), true, past, db);
    const s = await buildSession(['kana-k'], limits(3), Date.now(), db);
    expect(s[0].isNew).toBe(false);
  });

  it('bộ từ vựng: giới hạn riêng cho từ và kana', async () => {
    const s = await buildSession(['kana-h', 'vocab-n5'], limits(2, 3), Date.now(), db);
    expect(s.filter((i) => i.item.kind === 'kana')).toHaveLength(2);
    expect(s.filter((i) => i.item.kind === 'word')).toHaveLength(3);
  });

  it('thêm vào ôn tập từ bài đọc', async () => {
    const d = await loadLevel('n5');
    const item: StudyItem = { kind: 'word', cardId: `word:${d.vocab[0].id}`, deck: 'vocab-n5', level: 'n5', word: d.vocab[0] };
    expect(await addToReview(item, Date.now(), db)).toBe(true);
    expect(await addToReview(item, Date.now(), db)).toBe(false);
    expect((await db.cards.get(item.cardId))?.deck).toBe('vocab-n5');
  });

  it('mức thuộc và chuỗi ngày', async () => {
    expect(masteryOf(undefined)).toBe('new');
    expect(masteryOf(await recordAnswer(kanaItem(find('あ')), true, new Date(), db))).toBe('learning');
    const now = new Date('2026-12-18T10:00:00').getTime();
    const day = 86_400_000;
    expect(computeStreak([now, now - day, now - 2 * day], now)).toBe(3);
    expect(computeStreak([now - day, now - 2 * day], now)).toBe(2);
    expect(computeStreak([now - 3 * day], now)).toBe(0);
    expect(longestStreak([now - 10 * day, now - 9 * day, now - 8 * day, now - day, now])).toBe(3);
  });
});

describe('nâng cấp cơ sở dữ liệu từ MVP', () => {
  it('thẻ kana của Dexie v1 được gán bộ học khi mở bằng bản mới', async () => {
    const name = `upgrade-${n++}`;
    const old = new Dexie(name);
    old.version(1).stores({ cards: 'id, due, type, introducedAt', reviews: '++id, cardId, at', edits: 'id' });
    const fsrs = createEmptyCard(new Date());
    await old.table('cards').bulkPut([
      { id: 'kana:h-ka', type: 'kana', due: 1, introducedAt: 1, fsrs },
      { id: 'kana:k-ka', type: 'kana', due: 1, introducedAt: 1, fsrs },
    ]);
    old.close();
    const fresh = createDb(name);
    expect((await fresh.cards.get('kana:h-ka'))?.deck).toBe('kana-h');
    expect((await fresh.cards.get('kana:k-ka'))?.deck).toBe('kana-k');
    expect(await fresh.exams.count()).toBe(0);
    expect(await fresh.achievements.count()).toBe(0);
  });
});

describe('quiz', () => {
  it('phương án nhiễu kana không trùng cách đọc', () => {
    for (let i = 0; i < 10; i++)
      for (const k of ALL_KANA) {
        const all = [k, ...pickDistractors(k, ALL_KANA)];
        expect(all).toHaveLength(4);
        for (const a of all) for (const b of all) if (a !== b) expect(readingsOf(a).some((r) => readingsOf(b).includes(r)), `${a.char}/${b.char}`).toBe(false);
      }
  });

  it('các cặp dễ nhầm không đi chung', () => {
    for (const [a, b] of [['じ', 'ぢ'], ['ず', 'づ'], ['ヲ', 'ウォ'], ['ツ', 'トゥ'], ['チ', 'ティ'], ['チュ', 'テュ'], ['ヅ', 'ドゥ']])
      for (let i = 0; i < 30; i++) expect(pickDistractors(find(a), ALL_KANA).map((k) => k.char)).not.toContain(b);
  });

  it('kiểu câu hỏi kana', () => {
    expect(makeQuestion(find('か'), 'typing', HIRAGANA).type).toBe('kana-typing');
    expect(makeQuestion(find('カ'), 'choice', KATAKANA).options).toHaveLength(4);
  });

  it('câu hỏi từ, kanji, ngữ pháp, trọng âm luôn có đáp án trong lựa chọn', async () => {
    const d = await loadLevel('n5');
    const pools = {
      word: d.vocab.map((word) => ({ kind: 'word', cardId: `word:${word.id}`, deck: 'vocab-n5', level: 'n5', word }) as StudyItem),
      kanji: d.kanji.map((kanji) => ({ kind: 'kanji', cardId: `kanji:${kanji.c}`, deck: 'kanji-n5', level: 'n5', kanji }) as StudyItem),
      grammar: d.grammar.map((grammar) => ({ kind: 'grammar', cardId: `grammar:${grammar.id}`, deck: 'grammar-n5', level: 'n5', grammar }) as StudyItem),
      pitch: d.vocab.filter((w) => w.p && w.r.length > 1).map((word) => ({ kind: 'pitch', cardId: `pitch:${word.id}`, deck: 'pitch-n5', level: 'n5', word }) as StudyItem),
    };
    for (const pool of Object.values(pools))
      for (const item of pool.slice(0, 80)) {
        const q = makeGQ(item, pool, 'mixed', new Map());
        if (q.typing) continue;
        expect(q.options.map((o) => o.id), q.instruction).toContain(q.answerId);
        expect(new Set(q.options.map((o) => o.label)).size).toBe(q.options.length);
      }
  });

  it('gõ cách đọc từ vựng bằng romaji', async () => {
    const d = await loadLevel('n5');
    const w = d.vocab.find((x) => x.w === '食べる')!;
    const item: StudyItem = { kind: 'word', cardId: `word:${w.id}`, deck: 'vocab-n5', level: 'n5', word: w };
    const q = makeGQ(item, [item], 'typing', new Map());
    expect(q.typing!.check('taberu')).toBe(true);
    expect(q.typing!.check('たべる')).toBe(true);
    expect(q.typing!.check('nomu')).toBe(false);
  });

  it('tách mẫu ngữ pháp', () => {
    expect(grammarCores('〜ないでください')).toEqual(['ないでください']);
    expect(grammarCores('〜が（subject）')).toEqual(['が']);
    expect(grammarCores('〜ではありません / 〜じゃない')).toEqual(['ではありません', 'じゃない']);
  });
});

describe('tra cứu theo nhóm', () => {
  it('mọi từ, kanji, mẫu ngữ pháp nằm trong đúng một nhóm', async () => {
    for (const lv of LEVELS) {
      const d = await loadLevel(lv);
      for (const [groups, all] of [[wordGroups(d), d.vocab], [kanjiGroups(d), d.kanji], [grammarGroups(d), d.grammar]] as [Group<unknown>[], unknown[]][]) {
        const items = groups.flatMap((g) => g.items);
        expect(items).toHaveLength(all.length);
        expect(new Set(items).size).toBe(all.length);
        expect(groups.every((g) => g.label && g.char && g.items.length)).toBe(true);
      }
    }
  });

  it('từ điển ghi đúng cấp JLPT, kể cả khi viết khác chữ, và không gán nhầm từ đồng âm', async () => {
    const find = async (q: string) => (await searchDict(q)).find((x) => x.word === q);
    expect((await find('引き分け'))?.jlpt?.word.w).toBe('引分け');
    expect((await find('食べる'))?.jlpt?.level).toBe('n5');
    for (const q of ['かける', 'きる', 'お辞儀', 'taberu']) {
      const res = await searchDict(q);
      expect(new Set(res.map((x) => x.key)).size, q).toBe(res.length);
    }
    expect((await find('箸')) ?? (await searchDict('はし')).find((x) => x.also === '箸')).toBeTruthy();
    expect((await searchDict('かわいい'))[0]).toMatchObject({ word: 'かわいい', also: '可愛い', jlpt: { level: 'n5' } });
    // 掛ける đọc giống かける (N5) mà nghĩa ghi khác nhau: không được nói là ngoài JLPT.
    expect(await find('掛ける')).toMatchObject({ unsure: true });
    expect((await find('荒野'))?.unsure).toBeFalsy();
    // Thán từ あれ (ủa?) không phải あれ (cái kia) ở N5.
    expect((await searchDictExt('あれ')).filter((x) => x.word === 'あれ' && x.jlpt)).toEqual([]);
    expect((await searchDict('CDプレーヤー')).every((x) => x.jlpt || x.lang === 'en')).toBe(true);
  });

  it('nhận loại từ', () => {
    expect(['v1', 'v5r', 'vs-s', 'vk'].map((p) => wordClass([p, 'vt']))).toEqual(['v2', 'v1', 'v3', 'v3']);
    expect(wordClass(['n', 'vs', 'vt'])).toBe('s');
    expect(wordClass(['adj-na', 'n'])).toBe('na');
    expect(wordClass(['adj-i'])).toBe('i');
    expect(wordClass(['n', 'adj-no'])).toBe('n');
    expect(wordClass(['adv'])).toBe('adv');
  });
});

describe('dùng khi không có mạng', () => {
  it('chỉ tự cập nhật ở màn hình không có bài đang làm', () => {
    for (const h of ['', '#/', '#/course', '#/more', '#/lookup?tab=dict&q=a', '#/exam', '#/stats', '#/quiz', '#/listen', '#/confuse', '#/conjugate', '#/numbers']) expect(isIdlePath(h), h).toBe(true);
    for (const h of ['#/lesson/n5-w-1', '#/study', '#/sets/quiz/n5/T/time/1', '#/exam/n5', '#/review', '#/listen/n5-1', '#/speak-test/n5-s1', '#/role/n5-d1/0', '#/mistakes/particle/1', '#/write/a', '#/add', '#/settings', '#/reading/n5-1'])
      expect(isIdlePath(h), h).toBe(false);
  });

  it('ưu tiên giọng nằm sẵn trên máy, mất mạng thì bỏ giọng cần mạng', () => {
    const net = { name: 'Mạng', lang: 'ja-JP', localService: false };
    const own = { name: 'Máy', lang: 'ja_JP', localService: true };
    expect(chooseVoice([net, own], '', true)).toBe(own);
    expect(chooseVoice([net, own], 'Mạng', true)).toBe(net);
    expect(chooseVoice([net, own], 'Mạng', false)).toBe(own);
    expect(chooseVoice([net], '', false)).toBe(net);
    expect(chooseVoice([], '', true)).toBeNull();
  });
});

describe('dữ liệu đã dựng', () => {
  it('đủ số lượng, mọi mục có nghĩa và câu dịch tiếng Việt', async () => {
    const counts = { n5: [724, 84, 135], n4: [675, 169, 152], n3: [1689, 387, 186], n2: [1792, 398, 213], n1: [3078, 1345, 220] } as const;
    const topics = new Set<string>(TOPICS.map(([k]) => k));
    const grammarIds: string[] = [];
    for (const lv of LEVELS) {
      const d = await loadLevel(lv);
      expect([d.vocab.length, d.kanji.length, d.grammar.length]).toEqual(counts[lv]);
      expect(d.vocab.filter((w) => !w.vi || !topics.has(w.t ?? '')).map((w) => w.id)).toEqual([]);
      expect(d.kanji.filter((k) => !k.vi).map((k) => k.c)).toEqual([]);
      expect(d.grammar.filter((g) => !g.vi || !g.noteVi || !g.form || /Verb-|Noun|Adj/.test(g.form)).map((g) => g.id)).toEqual([]);
      expect([...d.vocab, ...d.grammar].flatMap((x) => x.ex).filter((e) => !e.vi || !e.f).map((e) => e.ja)).toEqual([]);
      grammarIds.push(...d.grammar.map((g) => g.id));
    }
    expect(new Set(grammarIds).size).toBe(906);
    const n5 = await loadLevel('n5');
    expect(n5.kanji.find((k) => k.c === '学')?.hv).toBe('HỌC');
    expect(n5.kanji.find((k) => k.c === '北')?.hv).toBe('BẮC');
  });

  it('bài đọc và hội thoại: đủ số lượng, câu hỏi hợp lệ', async () => {
    const index = await loadReadingIndex();
    expect(index).toHaveLength(386);
    const all: { id: string; questions: { options: string[]; answer: number }[] }[] = [];
    for (const lv of LEVELS) {
      const list = await loadReadings(lv);
      expect(list.filter((x) => !x.k)).toHaveLength(72);
      expect(list.filter((x) => x.k === 'info').length).toBeGreaterThanOrEqual(2);
      expect(list.filter((x) => x.k === 'long').length).toBeGreaterThanOrEqual(2);
      for (const x of list) expect(x.tokens.map((t) => t.s).join('')).toBe(x.text);
      all.push(...list);
    }
    expect(all.map((x) => x.id).sort()).toEqual(index.map((x) => x.id).sort());
    const talks = await loadDialogues();
    expect(talks).toHaveLength(80);
    for (const d of talks) for (const l of d.lines) expect(parseFurigana(l.f).map((x) => x.text).join('')).toBe(l.ja);
    all.push(...talks);
    for (const x of all)
      for (const q of x.questions) {
        expect(new Set(q.options).size, x.id).toBe(q.options.length);
        expect(q.options[q.answer], x.id).toBeTruthy();
      }
    // Đáp án đúng rải đều, không dồn vào một vị trí.
    const pos = [0, 0, 0, 0];
    for (const x of all) for (const q of x.questions) pos[q.answer]++;
    expect(Math.max(...pos)).toBeLessThan(2 * Math.min(...pos));
    // Không đoán được đáp án nhờ độ dài: hiếm khi đáp án đúng dài hơn hẳn các lựa chọn khác.
    const qs = all.flatMap((x) => x.questions);
    const longest = qs.filter((q) => q.options[q.answer].length > 1.35 * Math.max(...q.options.filter((_, k) => k !== q.answer).map((o) => o.length)));
    expect(longest.length / qs.length).toBeLessThan(0.1);
  });

  it('đọc số kèm từ đếm', () => {
    const read = (t: string) => annotateNumbers(t).replace(/\{[^|{}]+\|([^{}]+)\}/g, '$1');
    const cases: Record<string, string> = {
      一人: 'ひとり', 四人: 'よにん', 四時: 'よじ', 九時: 'くじ', 七時: 'しちじ', 三百円: 'さんびゃくえん', 八千円: 'はっせんえん', 一本: 'いっぽん', 三本: 'さんぼん',
      三階: 'さんがい', 十分ほど: 'じゅっぷんほど', 十分に: 'じゅうぶんに', 二十歳: 'はたち', 三日間: 'みっかかん', 二十五日: 'にじゅうごにち', 四月: 'しがつ',
      一九六四年: 'せんきゅうひゃくろくじゅうよねん', 毎月一日: 'まいつきついたち', 三分の一: 'さんぶんの一', 一週間: 'いっしゅうかん', 何本: 'なんぼん', 六百円: 'ろっぴゃくえん',
    };
    for (const [k, v] of Object.entries(cases)) expect(read(k), k).toBe(v);
  });

  it('furigana', () => {
    expect(parseFurigana('{私|わたし}は')).toEqual([{ text: '私', ruby: 'わたし' }, { text: 'は' }]);
    expect(splitRuby('起き', 'おき')).toEqual([{ text: '起', ruby: 'お' }, { text: 'き' }]);
    expect(splitRuby('お祭り', 'おまつり')).toEqual([{ text: 'お' }, { text: '祭', ruby: 'まつ' }, { text: 'り' }]);
  });
});

describe('trọng âm', () => {
  it('tách mora và kiểu trọng âm', () => {
    expect(moras('きょう')).toEqual(['きょ', 'う']);
    expect(patternOf(0, 2)).toBe('heiban');
    expect(patternOf(1, 2)).toBe('atamadaka');
    expect(patternOf(2, 2)).toBe('odaka');
    expect(patternOf(2, 3)).toBe('nakadaka');
    // はし: 箸 [1] cao-thấp-thấp, 橋 [2] thấp-cao-thấp
    expect(pitchLevels(1, 2)).toEqual([true, false, false]);
    expect(pitchLevels(2, 2)).toEqual([false, true, false]);
    expect(pitchLevels(0, 2)).toEqual([false, true, true]);
  });
});

describe('thi thử', () => {
  it('sinh đề mọi cấp, đáp án hợp lệ; đề đầy đủ dài hơn đề ngắn', async () => {
    const [talks, bank] = [await loadDialogues(), await loadExamBank()];
    for (const lv of LEVELS) {
      const [data, readings] = [await loadLevel(lv), await loadReadings(lv)];
      const sizes = (['short', 'full'] as const).map((size) => {
        const exam = generateExam(lv, data, readings, talks, bank[lv], size);
        for (const q of exam.questions) {
          expect(q.options[q.answer]).toBeTruthy();
          expect(new Set(q.options).size).toBe(q.options.length);
          expect(q.section).toBeLessThan(exam.sections.length);
        }
        return exam.questions.length;
      });
      expect(sizes[0]).toBeGreaterThan(20);
      expect(sizes[1]).toBeGreaterThan(sizes[0]);
    }
  });
});

describe('chia từ và số đếm', () => {
  it('mỗi bài đủ 10 câu, đáp án đúng và không trùng lựa chọn', async () => {
    const vocab = [...(await loadLevel('n5')).vocab, ...(await loadLevel('n4')).vocab];
    for (let k = 0; k < 20; k++) {
      const all = [...CONJ_LESSONS.map((l) => [l.id, conjQuestions(l, vocab)] as const), ...NUM_TOPICS.map((t) => [t.id, numQuestions(t)] as const)];
      for (const [id, qs] of all) {
        expect(qs.length, id).toBe(10);
        for (const q of qs) {
          expect(q.options.length, `${id} ${q.right}`).toBe(id === 'nhom' ? 3 : 4);
          expect(new Set(q.options).size, `${id} ${q.options}`).toBe(q.options.length);
          expect(q.options[q.answer]).toBeTruthy();
        }
      }
    }
  });
  it('đọc số, giờ, ngày', () => {
    expect([300, 1600, 3800, 10000, 25000, 12000000].map(readNumber)).toEqual(['さんびゃく', 'せんろっぴゃく', 'さんぜんはっぴゃく', 'いちまん', 'にまんごせん', 'せんにひゃくまん']);
    expect(readYen(1004)).toBe('せんよえん');
    expect([readTime(4, 0), readTime(9, 30), readTime(7, 14)]).toEqual(['よじ', 'くじさんじゅっぷん', 'しちじじゅうよんぷん']);
    expect([readDate(4, 20), readDate(9, 14), readDate(12, 19)]).toEqual(['しがつはつか', 'くがつじゅうよっか', 'じゅうにがつじゅうくにち']);
  });
  it('không đưa cách đọc đúng làm lựa chọn sai', () => {
    expect(wrongReadings(C['本'], 2)).toEqual(expect.arrayContaining(['さんほん', 'さんぽん']));
    expect(wrongReadings(C['時'], 3)).toEqual(expect.arrayContaining(['よんじ', 'しじ']));
    for (const [c, i, x] of [['階', 2, 'さんかい'], ['階', 7, 'はちかい'], ['人', 6, 'ななにん'], ['時間', 6, 'ななじかん'], ['年', 6, 'しちねん']] as const) expect(wrongReadings(C[c], i)).not.toContain(x);
  });
});

describe('luyện nói', () => {
  it('chấm từ và câu', () => {
    expect(judgeSpeech(['食べる'], { text: '食べる', reading: 'たべる' }, 'word')).toBe(true);
    expect(judgeSpeech(['タベル'], { text: '食べる', reading: 'たべる' }, 'word')).toBe(true);
    expect(judgeSpeech(['飲む'], { text: '食べる', reading: 'たべる' }, 'word')).toBe(false);
    expect(similarity('私は学生です。', '私は学生です')).toBe(1);
    expect(judgeSpeech(['私は学生です'], { text: '私は学生です。' }, 'sentence')).toBe(true);
    expect(judgeSpeech(['今日は雨'], { text: '私は学生です。' }, 'sentence')).toBe(false);
  });
});

describe('chấm nét viết', () => {
  const line = (x1: number, y1: number, x2: number, y2: number): Pt[] => resample([[x1, y1], [x2, y2]]);
  it('đúng, lệch điểm đầu, sai hướng', () => {
    const target = line(20, 50, 90, 50);
    expect(scoreStroke(line(22, 52, 88, 49), target).ok).toBe(true);
    expect(scoreStroke(line(50, 50, 90, 50), target).reason).toBe('Điểm bắt đầu lệch');
    expect(scoreStroke(line(90, 50, 20, 50), target).ok).toBe(false);
  });
});

describe('huy hiệu và XP', () => {
  it('tính từ lịch sử có sẵn', () => {
    const day = 86_400_000;
    const times = Array.from({ length: 8 }, (_, i) => Date.now() - i * day);
    const b = badgesOf({ cards: [], reviewTimes: times, exams: [{ level: 'n5', at: 1, durationSec: 1, sections: [{ name: 'a', correct: 7, total: 10 }] }, { level: 'n4', at: 1, durationSec: 1, sections: [{ name: 'a', correct: 5, total: 10 }] }], flags: [{ id: 'g:n5:x', at: 1 }] });
    const got = (id: string) => b.find((x) => x.id === id)!;
    expect(new Set(b.map((x) => x.id)).size).toBe(b.length);
    expect(got('streak-7').value).toBeGreaterThanOrEqual(7);
    expect(got('exam-n5').value).toBe(1);
    expect(got('exam-n4').value).toBe(0); // 50% < 60%
    expect(got('grammar-10').value).toBe(1);
  });
  it('cấp độ XP', () => {
    expect([xpForLevel(1), xpForLevel(2), xpForLevel(3), xpForLevel(4)]).toEqual([0, 100, 300, 600]);
    expect(levelOfXp(99)).toBe(1);
    expect(levelOfXp(100)).toBe(2);
    const x = xpOf([1, 2, 3], [{ id: 'n5-v1', completedAt: 1, bestScore: 100 }], [{ id: 'r:n5-1', at: 1 }]);
    expect(x.total).toBe(3 * 2 + 20 + 25);
  });
});

describe('lộ trình', () => {
  it('bảng chữ trước, mỗi bài ≤ 10 chữ, đủ 233 chữ', () => {
    const k = kanaPath();
    expect(k[0].id).toBe('kana-h-basic-1');
    const all = k.flatMap((p) => (p.kind === 'kana' ? p.items : []));
    expect(all).toHaveLength(233);
    expect(k.every((p) => p.kind === 'kana' && p.items.length <= 10)).toBe(true);
  });

  it('cấp N5: đủ từ, kanji, ngữ pháp, bài đọc; bài từ vựng đứng đầu', async () => {
    const p = await levelPath('n5');
    const words = p.flatMap((x) => (x.kind === 'vocab' ? x.words : []));
    expect(words).toHaveLength(724);
    expect(p.filter((x) => x.kind === 'kanji').flatMap((x) => (x.kind === 'kanji' ? x.kanji : []))).toHaveLength(84);
    expect(p.filter((x) => x.kind === 'grammar')).toHaveLength(135);
    expect(p.filter((x) => x.kind === 'reading').length).toBeGreaterThan(20);
    expect(p[0].kind).toBe('vocab');
    expect(new Set(p.map((x) => x.id)).size).toBe(p.length);
  });

  it('mọi cấp: id không trùng, không bài nào rỗng', async () => {
    for (const lv of LEVELS) {
      const p = await levelPath(lv);
      expect(new Set(p.map((x) => x.id)).size).toBe(p.length);
      expect(p.filter((x) => (x.kind === 'vocab' && !x.words.length) || (x.kind === 'kanji' && !x.kanji.length))).toEqual([]);
    }
  });

  it('các bước của bài: học theo nhóm nhỏ, cuối bài hỏi lại đủ', () => {
    const steps = buildSteps(10);
    for (const k of ['learn', 'quiz', 'final'] as const) expect(steps.filter((s) => s.k === k).map((s) => s.i).sort((a, b) => a - b)).toEqual([...Array(10).keys()]);
    expect(steps.findIndex((s) => s.k === 'quiz')).toBe(5);
    expect(buildSteps(4, true).every((s) => s.k === 'final')).toBe(true);
  });

  it('học tiếp: bắt đầu từ bảng chữ, sau bài xong thì sang bài kế', async () => {
    expect((await nextItem(new Set()))?.id).toBe('kana-h-basic-1');
    const first = kanaPath()[0];
    const results = new Map(lessonItems(first).map((item, i) => [item.cardId, { item, correct: i > 0 }]));
    await completeLesson(first.id, results, 90, new Date(), db);
    const done = await doneIds(db);
    expect(done.has(first.id)).toBe(true);
    expect((await nextItem(done))?.id).toBe(kanaPath()[1].id);
    // Mục sai lần đầu là Quên → đến hạn sớm hơn mục đúng.
    const ids = [...results.keys()];
    expect((await db.cards.get(ids[0]))!.due).toBeLessThan((await db.cards.get(ids[1]))!.due);
    // Đã sang N5 thì học tiếp ở N5.
    expect((await nextItem(new Set(['n5-v1'])))?.id).not.toBe('n5-v1');
  });
});

describe('ôn tập 4 mức', () => {
  it('Dễ > Được > Khó; hoàn tác trả thẻ về như cũ', async () => {
    const it = kanaItem(find('か'));
    const now = new Date();
    await recordAnswer(it, true, now, db);
    const before = await db.cards.get(it.cardId);
    const later = new Date(now.getTime() + 3 * 86_400_000);
    const { after } = await rateItem(it, Rating.Easy, later, db);
    expect(after.due).toBeGreaterThan(before!.due);
    expect(await db.reviews.count()).toBe(2);
    await undoRating(it.cardId, before, db);
    expect((await db.cards.get(it.cardId))!.due).toBe(before!.due);
    expect(await db.reviews.count()).toBe(1);
    // Hoàn tác thẻ mới: xoá hẳn thẻ.
    const it2 = kanaItem(find('き'));
    const r = await rateItem(it2, Rating.Good, now, db);
    await undoRating(it2.cardId, r.before, db);
    expect(await db.cards.get(it2.cardId)).toBeUndefined();
  });

  it('từ hay quên và lời khuyên tỉ lệ nhớ', async () => {
    const it = kanaItem(find('さ'));
    let t = Date.now() - 40 * 86_400_000;
    await rateItem(it, Rating.Good, new Date(t), db);
    for (let i = 0; i < 3; i++) {
      t += 5 * 86_400_000;
      await rateItem(it, Rating.Good, new Date(t), db);
      t += 5 * 86_400_000;
      await rateItem(it, Rating.Again, new Date(t), db);
    }
    expect((await leeches(db)).map((c) => c.id)).toContain(it.cardId);
    expect(retentionAdvice(10, 9, 90)).toContain('ít nhất 30');
    expect(retentionAdvice(100, 70, 90)).toContain('giảm');
    expect(retentionAdvice(100, 99, 90)).toContain('tăng');
  });
});

describe('chấm nói từng chữ', () => {
  it('đánh dấu chữ nghe ra', () => {
    expect(charMarks('たべる', ['たべる']).every((m) => m.ok)).toBe(true);
    const m = charMarks('わたしはがくせいです', ['わたしはがっこうです']);
    // わたしは…です khớp, がくせい chỉ khớp một phần.
    expect(m.slice(0, 4).every((x) => x.ok)).toBe(true);
    expect(m.slice(-2).every((x) => x.ok)).toBe(true);
    expect(m.filter((x) => !x.ok).length).toBeGreaterThan(0);
    expect(m[0].ok && m[m.length - 1].ok).toBe(true);
  });
});

describe('sao lưu', () => {
  it('xuất rồi nhập cho kết quả giống hệt', async () => {
    const now = new Date();
    for (const k of HIRAGANA.slice(0, 5)) await recordAnswer(kanaItem(k), true, now, db);
    await db.edits.put({ id: 'mn:あ', value: 'thử', at: 1 });
    await db.exams.add({ level: 'n5', at: 1, durationSec: 60, sections: [{ name: 'a', correct: 1, total: 2 }] });
    await db.lessons.put({ id: 'n5-v1', completedAt: 1, bestScore: 80 });
    await db.flags.put({ id: 'g:n5:x', at: 1 });
    await db.custom.add({ w: '寿司', r: 'すし', meaning: 'sushi', note: '', at: 1 });
    await saveScore('quiz:n5-Ttime-1', 80, db);
    const backup = await exportBackup(db, DEFAULT_SETTINGS);
    const other = createDb(`test-restore-${n++}`);
    await recordAnswer(kanaItem(KATAKANA[0]), true, now, other);
    const res = await importBackup(JSON.stringify(backup), other);
    expect(res).toMatchObject({ cards: 5, reviews: 5 });
    const again = await exportBackup(other, DEFAULT_SETTINGS);
    expect(again.cards).toEqual(backup.cards);
    expect(again.edits).toEqual(backup.edits);
    expect(again.exams).toEqual(backup.exams);
    expect(again.lessons).toEqual(backup.lessons);
    expect(again.flags).toEqual(backup.flags);
    expect(again.custom).toEqual(backup.custom);
    expect(again.scores).toEqual(backup.scores);
    expect(again.scores!.length).toBeGreaterThan(0);
    expect((await other.cards.get('kana:h-a'))!.fsrs.due).toBeInstanceOf(Date);
  });

  it('đọc được file định dạng 1 của MVP (chưa có deck)', async () => {
    const fsrs = createEmptyCard(new Date());
    const v1 = { app: 'nihongo', format: 1, exportedAt: '', settings: {}, cards: [{ id: 'kana:k-a', type: 'kana', due: 1, introducedAt: 1, fsrs }], reviews: [], edits: [] };
    await importBackup(JSON.stringify(v1), db);
    expect((await db.cards.get('kana:k-a'))?.deck).toBe('kana-k');
  });

  it('từ chối file lạ và file của bản mới hơn', async () => {
    await expect(importBackup('{"foo":1}', db)).rejects.toThrow('không phải bản sao lưu');
    await expect(importBackup(JSON.stringify({ app: 'nihongo', format: 99, cards: [] }), db)).rejects.toThrow('mới hơn');
  });
});

describe('phương án nhiễu', () => {
  it('cách đọc: đủ 3, không trùng cách đọc đúng', async () => {
    for (const lv of LEVELS) {
      const { vocab } = await loadLevel(lv);
      const pool = vocab.filter((w) => /[一-鿿]/.test(w.w) && w.w !== w.r);
      for (const w of pool.filter((_, i) => i % 11 === 0)) {
        const d = readingDecoys(w, pool, Math.random);
        expect(d.length, w.w).toBe(3);
        expect(d).not.toContain(w.r);
      }
    }
  });
  it('行く: nhiễu giữ đuôi く', async () => {
    const pool = (await loadLevel('n5')).vocab.filter((w) => /[一-鿿]/.test(w.w));
    expect(readingDecoys(pool.find((w) => w.w === '行く')!, pool, Math.random).every((x) => x.endsWith('く'))).toBe(true);
  });
  it('biến thể đọc sai và từ đồng nghĩa', () => {
    expect(misreadings('がっこう')).toEqual(expect.arrayContaining(['がっこ', 'がこう', 'かっこう']));
    expect(sameMeaning('đẹp; sạch', 'sạch, tinh khiết')).toBe(true);
    expect(sameMeaning('đẹp', 'xấu')).toBe(false);
  });
});

describe('tra cứu', () => {
  it('gõ có dấu không lẫn nghĩa khác, khớp đúng đứng trước', async () => {
    const rank = viRank('ăn');
    expect(rank('ăn')).toBe(0);
    expect(rank('đồ ăn')).toBeLessThan(9);
    expect(rank('an ninh')).toBe(9);
    expect(viRank('an')('ăn')).toBeLessThan(9);
    expect((await searchDict('ăn'))[0].word).toBe('食べる');
    expect((await searchDict('taberu'))[0].word).toBe('食べる');
    expect((await searchDict('trường học'))[0].word).toBe('学校');
  });
});

describe('giao diện', () => {
  it('theo máy thì đổi theo máy, còn lại giữ đúng lựa chọn', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('light', true)).toBe('light');
  });
});

describe('khung trang chủ và lộ trình', () => {
  it('thẻ học tiếp đếm đúng từ mới và lấy chữ của từ chưa học', async () => {
    const p = (await levelPath('n5')).find((x) => x.kind === 'vocab')!;
    const items = lessonItems(p);
    expect(itemHead(p).sub).toBe(`${items.length} từ mới, có kiểm tra cuối bài`);
    const known = new Set(items.slice(0, -1).map((i) => i.cardId));
    const h = itemHead(p, known);
    expect(h.sub).toContain(`1 từ mới, ${items.length - 1} từ đã biết`);
    const last = items[items.length - 1];
    expect(last.kind === 'word' && last.word.w).toContain(h.char);
    expect(itemHead(p, new Set(items.map((i) => i.cardId))).sub).toMatch(/^\d+ từ đã biết/);
  });
  it('mọi mục trên lộ trình có tên, mô tả và một chữ đại diện', async () => {
    for (const p of [...kanaPath(), ...(await Promise.all(LEVELS.map(levelPath))).flat()]) {
      const h = itemHead(p);
      const r = itemRow(p);
      expect([...h.char].length, p.id).toBe(p.kind === 'kana' ? [...p.items[0].char].length : 1); // âm ghép như きゃ chiếm hai ô
      for (const text of [h.where, h.title, h.sub, r.title, r.sub]) expect(text?.trim(), p.id).toBeTruthy();
    }
  });
});

describe('bài luyện cố định', () => {
  it('giữ điểm cao nhất và ngày đạt lần đầu', async () => {
    await saveScore('x', 40, db, 1);
    await saveScore('x', 90, db, 2);
    await saveScore('x', 50, db, 3);
    expect(await db.scores.get('x')).toEqual({ id: 'x', best: 90, at: 2, n: 3 });
  });

  it('chia bài đều và gợi ý bài nên làm tiếp', () => {
    const sets = splitSets(Array.from({ length: 47 }, (_, i) => i));
    expect(sets.map((x) => x.length)).toEqual([9, 9, 10, 9, 10]);
    expect(sets.flat()).toHaveLength(47);
    expect(nextSet([PASS, 30, -1])).toBe(2);
    expect(nextSet([90, 75, 100])).toBe(2);
  });

  it('bài đạt được cộng XP một lần', () => {
    const row = (best: number, at: number) => ({ id: `${best}${at}`, best, at, n: 5 });
    expect(xpOf([], [], [], [row(80, 1), row(69, 2)]).total).toBe(10);
  });

  it('ghép câu: đổi chỗ cụm có trợ từ vẫn đúng, đổi trợ từ thì sai', () => {
    const t = ['公園', 'で', '友達', 'と', '遊びました'];
    expect(sameOrder(t, t)).toBe('exact');
    const swapped = ['友達', 'と', '公園', 'で', '遊びました'];
    expect(sameOrder(t, swapped, true)).toBe('free');
    expect(sameOrder(t, swapped, false)).toBe(false);
    expect(sameOrder(t, ['友達', 'で', '公園', 'と', '遊びました'], true)).toBe(false);
    expect(sameOrder(t, ['遊びました', '公園', 'で', '友達', 'と'], true)).toBe(false);
  });

  it('nghe chép chấm cả khi viết toàn kana', () => {
    const target = { ja: '学生です。', kana: 'がくせいです。' };
    expect(markDictation(target, '学生です').percent).toBe(100);
    expect(markDictation(target, 'がくせいです').percent).toBe(100);
    expect(markDictation(target, 'がくせです').percent).toBeLessThan(100);
  });
});

describe('nội dung luyện thêm', () => {
  it('các ô chữ ghép lại đúng câu gốc', async () => {
    for (const lv of LEVELS) for (const g of (await loadLevel(lv)).grammar) for (const e of g.ex) {
      const { tokens, tail } = tilesOf(e);
      expect(tokens.join('') + tail).toBe(e.ja);
    }
  });

  it('từ dễ nhầm: câu có một chỗ trống, đáp án khác các phương án sai', async () => {
    const all = await loadConfuse();
    expect(new Set(all.map((g) => g.id)).size).toBe(all.length);
    for (const lv of LEVELS) expect(all.filter((g) => g.level === lv).length, lv).toBeGreaterThan(5);
    for (const g of all) {
      expect(g.items.length, g.id).toBeGreaterThan(1);
      for (const q of g.qs) {
        expect(q.q.split('___'), g.id).toHaveLength(2);
        expect(q.no, g.id).not.toContain(q.a);
        expect(stripFurigana(q.f), g.id).toBe(q.q.replace('___', q.a));
        expect(q.no.length, g.id).toBeGreaterThan(0);
        expect(JSON.stringify(q)).not.toMatch(/\{\{|\}\}\}/);
      }
      for (const link of g.g ?? []) {
        const [lv, id] = link.split('/') as ['n5', string];
        expect((await loadLevel(lv)).grammar.some((x) => x.id === id), link).toBe(true);
      }
    }
  });

  it('tìm chỗ sai: thay ô sai bằng phần sửa thì ra câu đúng', async () => {
    for (const t of await loadMistakes())
      for (const m of t.items) {
        expect(m.t[m.i], m.ja).toBeTruthy();
        expect(m.fix).not.toBe(m.t[m.i]);
        expect(m.t.map((x, i) => (i === m.i ? m.fix : x)).join('') + m.tail).toBe(m.ja);
        expect(stripFurigana(m.f)).toBe(m.ja);
        expect(m.why.length).toBeGreaterThan(10);
      }
  });

  it('bộ thủ: đủ 214 bộ, mọi kanji trỏ tới bộ có thật', async () => {
    const [rads, parts] = await Promise.all([loadRadicals(), loadKanjiParts()]);
    expect(rads.map((r) => r.n)).toEqual(Array.from({ length: 214 }, (_, i) => i + 1));
    for (const r of rads) expect(r.hv && r.vi && r.ja.length, r.c).toBeTruthy();
    for (const lv of LEVELS) for (const k of (await loadLevel(lv)).kanji) expect(parts.k[k.c]?.[0], k.c).toBeGreaterThan(0);
  });

  it('nghe đoạn: từ bỏ trống nằm đúng chỗ, có 4 lựa chọn khác nhau', async () => {
    let made = 0;
    for (const lv of LEVELS)
      for (const r of await loadReadings(lv)) {
        for (const q of gapsOf(r)) {
          if (q.kind !== 'gap') continue;
          made++;
          expect(q.sentence.slice(q.at, q.at + q.word.length), r.id).toBe(q.word);
          expect(q.options[q.answer]).toBe(q.word);
          expect(new Set(q.options).size).toBe(4);
          expect(stripFurigana(q.f), r.id).toBe(q.sentence);
        }
      }
    expect(made).toBeGreaterThan(1000);
  });

  it('nhập vai: mỗi vai có lượt nói, đủ bối cảnh', async () => {
    for (const d of await loadDialogues()) {
      expect(d.scene.a && d.scene.b && d.scene.place, d.id).toBeTruthy();
      expect(d.scene.say.length, d.id).toBeGreaterThan(1);
      const [a, b] = [turnsOf(d, 0), turnsOf(d, 1)];
      expect(a.length + b.length, d.id).toBe(d.lines.length);
      expect(Math.min(a.length, b.length), d.id).toBeGreaterThan(1);
    }
  });

  it('thi nói: mỗi cấp hai đề đủ bốn phần', async () => {
    const all = await loadSpeakTests();
    for (const lv of LEVELS) expect(all.filter((t) => t.level === lv)).toHaveLength(2);
    for (const t of all) expect(Math.min(t.repeat.length, t.pictures.length, t.answers.length, t.retell.ja.length), t.id).toBeGreaterThan(1);
  });

  it('màu chủ đề: chủ đề nào cũng có màu, hai chương liền nhau không trùng màu', async () => {
    const css = readFileSync('src/index.css', 'utf8');
    for (const [code] of TOPICS) expect(css, code).toContain(`[data-hue='${TOPIC_HUE[code]}']`);
    for (const lv of LEVELS) {
      const order = (await loadLevel(lv)).vocab.map((w) => w.t ?? 'z').filter((t, i, a) => t !== a[i - 1]);
      order.forEach((t, i) => i && expect(TOPIC_HUE[t], `${lv}: ${order[i - 1]} → ${t}`).not.toBe(TOPIC_HUE[order[i - 1]]));
    }
  });

  it('trọng âm chính của mọi từ nằm trong số mora của cách đọc', async () => {
    for (const lv of LEVELS) for (const w of (await loadLevel(lv)).vocab) if (w.p) expect(w.p[0], `${lv} ${w.w} ${w.r}`).toBeLessThanOrEqual(moras(w.r).length);
  });

  it('bài đọc nào cũng có thể loại', async () => {
    expect((await loadReadingIndex()).every((r) => !!r.g)).toBe(true);
  });

  it('Tra cứu: mỗi nhóm nằm trong đúng một mục lớn', () => {
    const ids = (k: 'vocab' | 'grammar') => SHELVES[k].map(([, x]) => x).join('').split('').sort();
    expect(ids('vocab')).toEqual([...TOPIC_LABEL.keys()].sort());
    expect(ids('grammar')).toEqual(GRAMMAR_GROUPS.map(([id]) => id as string).sort());
  });
});
