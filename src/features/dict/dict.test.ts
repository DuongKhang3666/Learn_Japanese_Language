import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { conjugate, deinflect, fits } from './conjugate';
import { loadMain, searchDict, searchDictExt, splitSentence } from './search';

beforeAll(() => {
  vi.stubGlobal('fetch', async (url: string) => new Response(readFileSync('public/' + url.replace(/^\.?\//, ''))));
});

describe('chia từ', () => {
  it('chia đúng các mẫu tiêu biểu', () => {
    const f = (w: string, pos: string, label: string) => conjugate(w, pos.split(' ')).find((x) => x.label === label)?.form;
    expect(f('食べる', 'v1', 'Quá khứ')).toBe('食べた');
    expect(f('書く', 'v5k', 'Thể て')).toBe('書いて');
    expect(f('行く', 'v5k-s', 'Quá khứ')).toBe('行った');
    expect(f('話す', 'v5s', 'Bị động')).toBe('話される');
    expect(f('買う', 'v5u', 'Phủ định')).toBe('買わない');
    expect(f('する', 'vs-i', 'Khả năng')).toBe('できる');
    expect(f('来る', 'vk', 'Phủ định')).toBe('来ない');
    expect(f('くる', 'vk', 'Phủ định')).toBe('こない');
    expect(f('ある', 'v5r-i', 'Phủ định')).toBe('ない');
    expect(f('勉強', 'n vs', 'Lịch sự')).toBe('勉強します');
    expect(f('いい', 'adj-ix', 'Quá khứ')).toBe('よかった');
    expect(f('高い', 'adj-i', 'Phủ định quá khứ')).toBe('高くなかった');
    expect(conjugate('猫', ['n'])).toEqual([]);
  });

  it('mọi dạng trong bảng chia của mọi từ thông dụng đều dò ngược được về từ gốc', async () => {
    const { items } = await loadMain();
    const bad: string[] = [];
    let n = 0;
    for (const x of items) {
      const word = x.kanji[0] ?? x.kana[0];
      for (const { label, form } of conjugate(word, x.pos)) {
        n++;
        if (!deinflect(form).some((o) => o.base === word && fits(o.type, x.pos))) bad.push(`${word} ${label} ${form}`);
      }
    }
    expect(n).toBeGreaterThan(40000);
    expect(bad.slice(0, 20)).toEqual([]);
  }, 30000);
});

describe('từ điển', () => {
  const top = async (q: string) => (await searchDict(q))[0];

  it('tra được từ đã chia và nói đó là dạng gì', async () => {
    for (const [q, base] of [['食べました', '食べる'], ['食べたくなかった', '食べる'], ['美味しくない', '美味しい'], ['読んでいる', '読む'], ['行って', '行く'], ['tabemashita', '食べる'], ['来なかった', '来る'], ['勉強しています', '勉強'], ['飲まれた', '飲む'], ['静かな', '静か'], ['高すぎる', '高い'], ['しんぶn', '新聞']]) {
      const r = await top(q);
      expect([r?.word, r?.item.kanji[0], r?.jlpt?.word.w], q).toContain(base);
    }
    expect((await top('食べたくなかった')).via).toBe('muốn, phủ định, quá khứ');
    expect((await top('食べる')).via).toBeUndefined();
  });

  it('kết quả khớp nhất đứng đầu', async () => {
    for (const [q, w] of [['cat', '猫'], ['to eat', '食べる'], ['dog', '犬'], ['con mèo', '猫'], ['ăn', '食べる'], ['thoi tiet', '天気'], ['山', '山'], ['shinbun', '新聞'], ['bác sĩ', '医者'], ['nước', '水']]) expect((await top(q))?.word, q).toBe(w);
    expect((await searchDict('大*')).every((r) => r.word.startsWith('大') || r.reading.startsWith('大'))).toBe(true);
    expect((await searchDict('学')).some((r) => r.word === '大学')).toBe(true);
  });

  it('mọi từ thông dụng đều có nghĩa tiếng Việt; tra tiếng Việt ra từ dễ trước', async () => {
    const { items } = await loadMain();
    expect(items.filter((x) => !x.vi).map((x) => x.kanji[0] ?? x.kana[0])).toEqual([]);
    for (const [q, w] of [['lớn', '大きい'], ['tháng Tư', '４月'], ['khuôn mặt', '顔'], ['sân bay', '空港'], ['xe buýt', 'バス'], ['ngày mai', '明日'], ['giấc mơ', '夢'], ['khách sạn', 'ホテル']])
      expect((await searchDict(q)).slice(0, 2).map((r) => r.word), q).toContain(w);
    for (const [q, level] of [['父', 'n5'], ['母', 'n5'], ['顔', 'n5'], ['四月', 'n5']]) expect((await top(q)).jlpt?.level, q).toBe(level);
  });

  it('tách câu thành từng từ', async () => {
    const words = async (q: string) => (await splitSentence(q)).map((r) => r.item.jlpt?.word.w ?? r.word);
    expect(await words('日本語を勉強する')).toEqual(['日本語', '勉強']);
    expect(await words('昨日友達と映画を見ました')).toEqual(['昨日', '友達', '映画', '見る']);
    expect(await words('今日は何を食べましたか')).toEqual(['今日', '何', '食べる']);
    expect((await splitSentence('私は学生です'))[0].reading).toBe('わたし');
    expect(await words('猫')).toEqual([]);
  });

  it('không có mục trùng, không gán nhầm cấp', async () => {
    for (const q of ['かける', 'はし', 'あれ', '憂鬱', 'taberu']) {
      const all = [...(await searchDict(q)), ...(await searchDictExt(q))];
      const ids = (await searchDict(q)).map((r) => r.key);
      expect(new Set(ids).size, q).toBe(ids.length);
      expect(all.length, q).toBeGreaterThan(0);
    }
    expect((await searchDictExt('あれ')).filter((r) => r.word === 'あれ' && r.jlpt)).toEqual([]);
  }, 30000);
});
