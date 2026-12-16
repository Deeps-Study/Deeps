// #192 조건 7·8: 탐색 검색어 다듬기(src/app/explore/exploreModel.ts). 백엔드처럼 코드 포인트 50자, 맨 앞 #은 빼고 센다.
import { describe, expect, it } from 'vitest';
import { clampQuery, exploreHref, normalizeQuery } from '../../src/app/explore/exploreModel.ts';

describe('탐색 검색어', () => {
    it('50자까지 남기고 이모지를 깨뜨리지 않는다', () => {
        expect(clampQuery('🚀'.repeat(50))).toBe('🚀'.repeat(50));
        expect(clampQuery(`${'가'.repeat(49)}😀끝`)).toBe(`${'가'.repeat(49)}😀`);
    });

    it('맨 앞 # 하나는 세지 않는다', () => {
        expect(clampQuery(`#${'a'.repeat(51)}`)).toBe(`#${'a'.repeat(50)}`);
        expect(clampQuery(`##${'a'.repeat(51)}`)).toBe(`##${'a'.repeat(49)}`);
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
