// #192 조건 7·8: 탐색 검색어 다듬기(src/app/explore/exploreModel.ts). 백엔드처럼 코드 포인트 50자, 맨 앞 #은 빼고 센다.
import { describe, expect, it } from 'vitest';
import { clampQuery, exploreHref, limitTyped, normalizeQuery } from '../../src/app/explore/exploreModel.ts';

describe('탐색 검색어', () => {
    it('50자까지 남기고 이모지를 깨뜨리지 않는다', () => {
        expect(clampQuery('🚀'.repeat(50))).toBe('🚀'.repeat(50));
        expect(clampQuery(`${'가'.repeat(49)}😀끝`)).toBe(`${'가'.repeat(49)}😀`);
    });

    it('맨 앞 # 하나는 세지 않는다', () => {
        expect(clampQuery(`#${'a'.repeat(51)}`)).toBe(`#${'a'.repeat(50)}`);
        expect(clampQuery(`##${'a'.repeat(51)}`)).toBe(`##${'a'.repeat(49)}`);
    });

    it('꽉 찬 칸에는 더 들어가지 않고 뒤의 글과 커서가 그대로다', () => {
        const full = '1234567890'.repeat(5);
        const typed = (text, from, to = from) =>
            limitTyped(full.slice(0, from) + text + full.slice(to), from + text.length);
        expect(typed('가', 10)).toEqual({ value: full, caret: 10 });
        expect(typed('😀', 0)).toEqual({ value: full, caret: 0 });
        // 10자를 골라 12자로 덮어쓰면 10자만 들어간다
        expect(typed('가나다라마바사아자차카타', 10, 20)).toEqual({
            value: `${full.slice(0, 10)}가나다라마바사아자차${full.slice(20)}`,
            caret: 20,
        });
        expect(typed('#', 0)).toEqual({ value: `#${full}`, caret: 1 });
    });

    it('맨 앞 #이 붙거나 빠져 한도가 바뀌어도 50자에 맞춘다', () => {
        const full = '1234567890'.repeat(5);
        // #을 다른 글자로 바꾸면 한도가 51에서 50으로 준다: 넣은 글자가 빠진다
        expect(limitTyped(`가${full}`, 1)).toEqual({ value: full, caret: 0 });
        // 꽉 찬 #태그 앞에 넣은 글이 모두 빠지면 #이 다시 맨 앞이다
        expect(limitTyped(`가나#${full}`, 2)).toEqual({ value: `#${full}`, caret: 0 });
        expect(limitTyped(`#가#${full}`, 2)).toEqual({ value: `#${full}`, caret: 0 });
    });

    // 넘친 글자를 하나씩 빼며 다시 세면(제곱 시간) 제한 시간을 넘는다
    it('20만 자를 붙여넣거나 주소로 받아도 바로 끝난다', () => {
        const huge = '가😀'.repeat(100_000);
        const full = '1234567890'.repeat(5);
        expect(limitTyped(huge, huge.length)).toEqual({ value: '가😀'.repeat(25), caret: 75 });
        expect(limitTyped(full.slice(0, 20) + huge + full.slice(20), 20 + huge.length)).toEqual({
            value: full,
            caret: 20,
        });
        expect(normalizeQuery(`#${huge}`)).toBe(`#${'가😀'.repeat(25)}`);
    });

    it('제어 문자와 앞뒤 공백을 빼고 한글을 완성형으로 맞춘다', () => {
        expect(normalizeQuery(' \u0000 react\u0007 ')).toBe('react');
        expect(normalizeQuery(null)).toBe('');
        expect(normalizeQuery('각'.repeat(50).normalize('NFD'))).toBe('각'.repeat(50));
        expect(normalizeQuery(`${'a'.repeat(49)} b`)).toBe('a'.repeat(49));
    });

    it('주소에 글자 그대로 담는다', () => {
        for (const q of ['100%', 'a&limit=1', 'C#', 'C++', 'a\\b', '🚀 로켓'])
            expect(new URL(exploreHref(q), 'http://x.invalid').searchParams.get('q')).toBe(q);
        expect(exploreHref('')).toBe('/explore');
    });
});
