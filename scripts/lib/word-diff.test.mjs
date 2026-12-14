// #178 조건 20: 단어 단위 차이(src/utils/wordDiff.ts). 새 의존성 없이 직접 계산한 LCS를 확인한다.
import { describe, expect, it } from 'vitest';
import { diffWords, hasWordChanges } from '../../src/utils/wordDiff.ts';

/** 덩어리를 [종류, 글] 목록으로 */
const shape = (parts) => parts.map((p) => [p.kind, p.text]);
/** 덩어리를 다시 이어 붙인 글(종류별로 고른다) */
const joined = (parts, kinds) =>
    parts
        .filter((p) => kinds.includes(p.kind))
        .map((p, i) => (i === 0 ? p.text : p.lead + p.text))
        .join('');

describe('diffWords', () => {
    it('같은 글은 차이 없음', () => {
        const parts = diffWords('가짜 힌트 하나', '가짜 힌트 하나');
        expect(shape(parts)).toEqual([['same', '가짜 힌트 하나']]);
        expect(hasWordChanges(parts)).toBe(false);
    });

    it('빈 글끼리는 덩어리 없음', () => {
        expect(diffWords('', '')).toEqual([]);
        expect(hasWordChanges(diffWords('', ''))).toBe(false);
    });

    it('앞에 단어 추가', () => {
        expect(shape(diffWords('둘 셋', '하나 둘 셋'))).toEqual([
            ['ins', '하나'],
            ['same', '둘 셋'],
        ]);
    });

    it('가운데에 단어 추가', () => {
        expect(shape(diffWords('하나 셋', '하나 둘 셋'))).toEqual([
            ['same', '하나'],
            ['ins', '둘'],
            ['same', '셋'],
        ]);
    });

    it('끝에 단어 추가', () => {
        expect(shape(diffWords('하나 둘', '하나 둘 셋 넷'))).toEqual([
            ['same', '하나 둘'],
            ['ins', '셋 넷'],
        ]);
    });

    it('단어 삭제', () => {
        expect(shape(diffWords('하나 둘 셋', '하나 셋'))).toEqual([
            ['same', '하나'],
            ['del', '둘'],
            ['same', '셋'],
        ]);
    });

    it('단어 바꿈은 삭제 다음 추가', () => {
        expect(shape(diffWords('하나 둘 셋', '하나 이 셋'))).toEqual([
            ['same', '하나'],
            ['del', '둘'],
            ['ins', '이'],
            ['same', '셋'],
        ]);
    });

    it('연달아 바뀐 단어는 한 덩어리(삭제 하나, 추가 하나)', () => {
        const parts = diffWords('가짜 힌트 첫째 둘째 셋째', '가짜 힌트 첫째 바뀐 넷째 셋째 추가끝');
        expect(shape(parts)).toEqual([
            ['same', '가짜 힌트 첫째'],
            ['del', '둘째'],
            ['ins', '바뀐 넷째'],
            ['same', '셋째'],
            ['ins', '추가끝'],
        ]);
        expect(shape(diffWords('a b c d', 'a x y d'))).toEqual([
            ['same', 'a'],
            ['del', 'b c'],
            ['ins', 'x y'],
            ['same', 'd'],
        ]);
    });

    it('공백·줄바꿈만 바뀐 글은 단어 차이 없음', () => {
        const parts = diffWords('가짜 힌트  첫째\n둘째', '가짜 힌트 첫째 둘째');
        expect(parts.every((p) => p.kind === 'same')).toBe(true);
        expect(hasWordChanges(parts)).toBe(false);
        expect(hasWordChanges(diffWords('  하나\t둘  ', '하나\n\n둘'))).toBe(false);
    });

    it('줄바꿈을 그대로 둔다(덩어리 안과 덩어리 앞)', () => {
        const parts = diffWords('하나\n둘\n셋', '하나\n둘\n넷\n다섯');
        expect(shape(parts)).toEqual([
            ['same', '하나\n둘'],
            ['del', '셋'],
            ['ins', '넷\n다섯'],
        ]);
        expect(parts[1].lead).toBe('\n');
        expect(parts[2].lead).toBe('\n');
        expect(joined(parts, ['same', 'ins'])).toBe('하나\n둘\n넷\n다섯');
        expect(joined(parts, ['same', 'del'])).toBe('하나\n둘\n셋');
    });

    it('한글·영문·숫자 섞인 글', () => {
        expect(shape(diffWords('Promise는 3번 resolve 된다', 'Promise는 2번 then 뒤에 resolve 된다'))).toEqual([
            ['same', 'Promise는'],
            ['del', '3번'],
            ['ins', '2번 then 뒤에'],
            ['same', 'resolve 된다'],
        ]);
    });

    it('맨 앞 덩어리에는 앞 공백이 없다', () => {
        const parts = diffWords('  하나 둘', '  셋 둘');
        expect(parts[0]).toEqual({ kind: 'del', lead: '', text: '하나' });
        expect(parts[1].kind).toBe('ins');
    });

    it('1000자 글 두 개도 계산한다', () => {
        const make = (seed) =>
            Array.from({ length: 400 }, (_, i) => `w${(i * seed) % 97}`)
                .join(' ')
                .slice(0, 1000)
                .trimEnd()
                .padEnd(1000, 'z');
        const before = make(7);
        const after = make(11);
        expect(before.length).toBe(1000);
        expect(after.length).toBe(1000);
        const started = Date.now();
        const parts = diffWords(before, after);
        expect(Date.now() - started).toBeLessThan(2_000);
        expect(joined(parts, ['same', 'del']).split(/\s+/)).toEqual(before.split(/\s+/));
        expect(joined(parts, ['same', 'ins']).split(/\s+/)).toEqual(after.split(/\s+/));
        // 같은 단어 수는 LCS 길이와 같아 앞뒤 단어 수보다 크지 않다
        const same = parts.filter((p) => p.kind === 'same').flatMap((p) => p.text.split(/\s+/));
        expect(same.length).toBeLessThanOrEqual(Math.min(before.split(' ').length, after.split(' ').length));
        expect(hasWordChanges(parts)).toBe(true);
    });
});
