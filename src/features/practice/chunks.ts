import type { Example } from '../../data/content';

/** Các ô chữ của một câu, dấu câu cuối để riêng. */
export interface Tiles {
  tokens: string[];
  tail: string;
}

const TAIL = /[。！？!?…]+[」』]?$/;

export function tilesOf(ex: Pick<Example, 'ja' | 'c'>): Tiles {
  const tail = TAIL.exec(ex.ja)?.[0] ?? '';
  const body = tail ? ex.ja.slice(0, -tail.length) : ex.ja;
  if (!ex.c?.length) return { tokens: segment(body), tail };
  const tokens: string[] = [];
  let at = 0;
  for (const n of ex.c) {
    const t = body.slice(at, (at += n));
    if (t) tokens.push(t);
  }
  if (at < body.length) tokens.push(body.slice(at));
  return { tokens, tail };
}

/** Câu chưa cắt sẵn (câu người dùng tự thêm): nhờ Intl.Segmenter của trình duyệt. */
function segment(text: string): string[] {
  const Seg = (Intl as unknown as { Segmenter?: new (l: string, o: object) => { segment: (s: string) => Iterable<{ segment: string }> } }).Segmenter;
  if (!Seg) return text.split(/(?<=[はがをにでとへも、])/).filter(Boolean);
  const out: string[] = [];
  for (const { segment: s } of new Seg('ja', { granularity: 'word' }).segment(text)) {
    if (out.length && /^[ぁ-ん、]+$/.test(s) && !/^[はがをにでとへも]$/.test(s)) out[out.length - 1] += s;
    else out.push(s);
  }
  return out;
}

const PARTICLE = /^(は|が|を|に|へ|で|と|も|から|まで|には|では|にも|でも)、?$/;

/**
 * Ghép đúng chưa. Tiếng Nhật cho đổi chỗ các cụm có trợ từ trước vị ngữ (公園で友達と = 友達と公園で),
 * nên câu một mệnh đề (o) được chấm đúng khi mỗi cụm giữ nguyên bên trong và vị ngữ vẫn đứng cuối.
 */
export function sameOrder(tokens: string[], built: string[], free = false): 'exact' | 'free' | false {
  if (built.join('') === tokens.join('')) return 'exact';
  if (!free || built.length !== tokens.length) return false;
  const phrases = (list: string[]) => {
    const out: string[] = [];
    let cur = '';
    for (const t of list) {
      cur += t;
      if (PARTICLE.test(t)) {
        out.push(cur);
        cur = '';
      }
    }
    return { out, last: cur };
  };
  const a = phrases(tokens);
  const b = phrases(built);
  if (!a.last || a.last !== b.last || a.out.length !== b.out.length) return false;
  return [...a.out].sort().join('|') === [...b.out].sort().join('|') ? 'free' : false;
}
