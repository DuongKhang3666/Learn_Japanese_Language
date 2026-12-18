import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import Dexie from 'dexie';
import { createEmptyCard } from 'ts-fsrs';
import { ALL_KANA, HIRAGANA, KATAKANA, readingsOf, type Kana } from '../data/kana';
import { loadLevel, splitRuby, parseFurigana } from '../data/content';
import { createDb, type NihongoDB } from '../db';
import type { StudyItem } from './decks/decks';
import { addToReview, buildSession, computeStreak, longestStreak, masteryOf, recordAnswer, type Limits } from './review/srs';
import { makeQuestion, pickDistractors } from './quiz/quiz';
import { grammarCores, makeGQ } from './quiz/questions';
import { exportBackup, importBackup } from './backup/backup';
import { generateExam } from './exam/generate';
import { judgeSpeech, similarity } from './speaking/speaking';
import { badgesOf, levelOfXp, xpForLevel, xpOf } from './achievements/achievements';
import { completeLesson, doneIds, kanaPath, lessonItems, levelPath, nextItem } from './course/course';
import { leeches, rateItem, retentionAdvice, undoRating } from './review/srs';
import { charMarks } from './speaking/speaking';
import { Rating } from 'ts-fsrs';
import { moras, patternOf, pitchLevels } from '../lib/pitch';
import { resample, scoreStroke, type Pt } from './writing/scoring';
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

describe('dữ liệu đã dựng', () => {
  it('đủ số lượng theo OpenJLPT 0.3.0 và có nghĩa tiếng Việt N5–N4', async () => {
    const counts = { n5: [674, 84, 81], n4: [630, 169, 98], n3: [1659, 387, 101], n2: [1778, 398, 123], n1: [3070, 1345, 123] } as const;
    for (const [lv, [v, k, g]] of Object.entries(counts)) {
      const d = await loadLevel(lv as 'n5');
      expect([d.vocab.length, d.kanji.length, d.grammar.length]).toEqual([v, k, g]);
    }
    for (const lv of ['n5', 'n4'] as const) {
      const d = await loadLevel(lv);
      expect(d.vocab.every((w) => w.vi)).toBe(true);
      expect(d.grammar.every((g) => g.vi)).toBe(true);
    }
    const n5 = await loadLevel('n5');
    expect(n5.kanji.find((k) => k.c === '学')?.hv).toBe('HỌC');
    expect(n5.kanji.find((k) => k.c === '北')?.hv).toBe('BẮC');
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
  it('sinh đề mọi cấp, đáp án hợp lệ', async () => {
    const readings = JSON.parse(readFileSync('public/data/readings.json', 'utf8'));
    for (const lv of ['n5', 'n4', 'n3', 'n2', 'n1'] as const) {
      const exam = generateExam(lv, await loadLevel(lv), readings);
      expect(exam.questions.length).toBeGreaterThan(20);
      for (const q of exam.questions) {
        expect(q.answer).toBeGreaterThanOrEqual(0);
        expect(q.options[q.answer]).toBeTruthy();
        expect(q.section).toBeLessThan(exam.sections.length);
      }
    }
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
    expect(b).toHaveLength(30);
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
    expect(words).toHaveLength(674);
    expect(p.filter((x) => x.kind === 'kanji').flatMap((x) => (x.kind === 'kanji' ? x.kanji : []))).toHaveLength(84);
    expect(p.filter((x) => x.kind === 'grammar')).toHaveLength(81);
    expect(p.filter((x) => x.kind === 'reading')).toHaveLength(3);
    expect(p[0].kind).toBe('vocab');
    expect(new Set(p.map((x) => x.id)).size).toBe(p.length);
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
