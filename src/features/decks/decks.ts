import { HIRAGANA, KATAKANA, type Kana } from '../../data/kana';
import { LEVELS, loadLevel, type GrammarPoint, type KanjiEntry, type Level, type Word } from '../../data/content';
import { db, type CardType, type CustomWordRow } from '../../db';

export type DeckKind = 'kana' | 'vocab' | 'kanji' | 'grammar' | 'pitch';

export interface DeckDef {
  id: string;
  kind: DeckKind;
  level?: Level;
  label: string;
  short: string;
}

const KIND_LABEL: Record<Exclude<DeckKind, 'kana'>, string> = {
  vocab: 'Từ vựng',
  kanji: 'Kanji',
  grammar: 'Ngữ pháp',
  pitch: 'Trọng âm',
};

export const DECKS: DeckDef[] = [
  { id: 'kana-h', kind: 'kana', label: 'Hiragana', short: 'あ' },
  { id: 'kana-k', kind: 'kana', label: 'Katakana', short: 'ア' },
  ...LEVELS.flatMap((lv) =>
    (['vocab', 'kanji', 'grammar', 'pitch'] as const).map((kind) => ({
      id: `${kind}-${lv}`,
      kind,
      level: lv,
      label: `${KIND_LABEL[kind]} ${lv.toUpperCase()}`,
      short: { vocab: '語', kanji: '字', grammar: '文', pitch: '↗' }[kind],
    })),
  ),
];

/** Bộ "Từ của tôi" không nằm trong DECKS (không chọn ở danh sách bộ học) nhưng vẫn có thẻ ôn. */
export const CUSTOM_DECK: DeckDef = { id: 'custom', kind: 'vocab', label: 'Từ của tôi', short: '★' };

export const DECK_BY_ID = new Map([...DECKS, CUSTOM_DECK].map((d) => [d.id, d]));

/** Từ tự thêm, dạng Word để dùng chung câu hỏi và thẻ. Cấp chỉ để điền kiểu, không có nghĩa. */
export function customItem(row: CustomWordRow): StudyItem {
  const word: Word = { id: `c${row.id}`, w: row.w || row.r, r: row.r || row.w, en: '', vi: row.meaning, pos: [], ex: [] };
  return { kind: 'word', cardId: `custom:${row.id}`, deck: 'custom', level: 'n5', word };
}

interface Base {
  cardId: string;
  deck: string;
}
export type StudyItem =
  | (Base & { kind: 'kana'; kana: Kana })
  | (Base & { kind: 'word'; level: Level; word: Word })
  | (Base & { kind: 'kanji'; level: Level; kanji: KanjiEntry })
  | (Base & { kind: 'grammar'; level: Level; grammar: GrammarPoint })
  | (Base & { kind: 'pitch'; level: Level; word: Word });

export const cardTypeOf = (item: StudyItem): CardType => item.kind;

/** Loại giới hạn chữ mới mỗi ngày. */
export type LimitKey = 'kana' | 'word' | 'kanji' | 'grammar' | 'pitch';

/** Các mục của một bộ, theo thứ tự học (thứ tự trong bảng / trong danh sách JLPT). */
export async function deckItems(deckId: string): Promise<StudyItem[]> {
  const def = DECK_BY_ID.get(deckId);
  if (!def) return [];
  if (def.id === 'custom') return (await db.custom.toArray()).map(customItem);
  if (def.kind === 'kana') {
    const list = def.id === 'kana-h' ? HIRAGANA : KATAKANA;
    return list.map((kana) => ({ kind: 'kana', cardId: `kana:${kana.id}`, deck: deckId, kana }));
  }
  const lv = def.level!;
  const data = await loadLevel(lv);
  switch (def.kind) {
    case 'vocab':
      return data.vocab.map((word) => ({ kind: 'word', cardId: `word:${word.id}`, deck: deckId, level: lv, word }));
    case 'kanji':
      return data.kanji.map((kanji) => ({ kind: 'kanji', cardId: `kanji:${kanji.c}`, deck: deckId, level: lv, kanji }));
    case 'grammar':
      return data.grammar.map((grammar) => ({ kind: 'grammar', cardId: `grammar:${grammar.id}`, deck: deckId, level: lv, grammar }));
    case 'pitch':
      return data.vocab
        .filter((w) => w.p?.length && w.r.length > 1)
        .map((word) => ({ kind: 'pitch', cardId: `pitch:${word.id}`, deck: deckId, level: lv, word }));
  }
}

export function deckOfCardId(cardId: string): string | undefined {
  if (cardId.startsWith('kana:')) return cardId.startsWith('kana:k-') ? 'kana-k' : 'kana-h';
  return undefined;
}
