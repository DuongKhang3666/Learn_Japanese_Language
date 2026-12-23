import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { Level, LevelData } from '../../data/content';
import type { StudyItem } from '../decks/decks';
import { makeGQ } from './questions';

/**
 * Mọi mẫu ngữ pháp và 1/9 số từ của một cấp đều tạo được câu hỏi có đáp án, không trùng phương án.
 * Bài kiểm tra này nặng nên mỗi nhóm cấp nằm ở một tệp riêng để vitest chạy song song.
 */
export function checkLevel(lv: Level) {
  it(`câu hỏi ngữ pháp và từ vựng hợp lệ: ${lv}`, { timeout: 30_000 }, () => {
    const d = JSON.parse(readFileSync(`public/data/${lv}.json`, 'utf8')) as LevelData;
    const grammar = d.grammar.map((g) => ({ kind: 'grammar', cardId: `grammar:${g.id}`, deck: `grammar-${lv}`, level: lv, grammar: g }) as StudyItem);
    const words = d.vocab.map((word) => ({ kind: 'word', cardId: `word:${word.id}`, deck: `vocab-${lv}`, level: lv, word }) as StudyItem);
    expect(grammar.length * words.length).toBeGreaterThan(0);
    for (const [pool, items] of [[grammar, grammar], [words, words.filter((_, i) => i % 9 === 0)]])
      for (const item of items) {
        const q = makeGQ(item, pool, 'mixed', new Map());
        if (q.typing) continue;
        expect(q.options.map((o) => o.id), item.cardId).toContain(q.answerId);
        expect(new Set(q.options.map((o) => o.label)).size, item.cardId).toBe(q.options.length);
      }
  });
}
