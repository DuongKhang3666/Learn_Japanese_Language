import { HIRAGANA, KATAKANA } from '../../data/kana';
import type { StudyItem } from '../decks/decks';

export const kanaItems = (): StudyItem[] =>
  [...HIRAGANA, ...KATAKANA].map((kana) => ({ kind: 'kana', cardId: `kana:${kana.id}`, deck: kana.script === 'hiragana' ? 'kana-h' : 'kana-k', kana }));
