// #173: 채점 성공 뒤 늦게 온 옛 답변 목록 응답이 결과를 덮지 않는다(src/.../components/answerGrades.ts)
import { describe, expect, it } from 'vitest';
import { applyGradeMarks } from '../../src/app/study/[studyId]/quiz/[quizId]/components/answerGrades.ts';

const item = (answerId, result = 'PENDING') => ({ answerId, result, gradedBy: null, gradedAt: null });
const mark = (result, seq) => ({ result, gradedBy: 'AUTHOR', gradedAt: '2030-01-01T00:00:00.000Z', seq });

describe('applyGradeMarks', () => {
    it('기억이 없으면 목록 그대로', () => {
        const items = [item('a')];
        expect(applyGradeMarks(items, new Map(), 3)).toBe(items);
    });

    it('채점 전에 보낸 목록 응답(순번 이하)은 기억한 채점으로 덮고 기억을 남긴다', () => {
        const marks = new Map([['a', mark('CORRECT', 2)]]);
        const out = applyGradeMarks([item('a'), item('b')], marks, 2);
        expect(out[0]).toMatchObject({ answerId: 'a', result: 'CORRECT', gradedBy: 'AUTHOR' });
        expect(out[1]).toEqual(item('b'));
        expect(marks.has('a')).toBe(true);
    });

    it('채점 뒤에 보낸 목록 응답은 서버 값을 믿고 기억을 지운다', () => {
        const marks = new Map([['a', mark('CORRECT', 2)]]);
        const out = applyGradeMarks([item('a', 'INCORRECT')], marks, 3);
        expect(out[0].result).toBe('INCORRECT');
        expect(marks.size).toBe(0);
    });

    it('순서: 목록 요청(1) → 채점 성공 → 늦은 응답(1)은 덮이고, 다음 요청(2)은 서버 값', () => {
        const marks = new Map();
        let seq = 1; // 공개 시점 다시 읽기를 보냄
        marks.set('a', mark('INCORRECT', seq)); // 그사이 채점 성공
        expect(applyGradeMarks([item('a')], marks, 1)[0].result).toBe('INCORRECT');
        seq += 1; // 409 등으로 다시 읽음: 서버가 지운 채점(PENDING)을 그대로 보인다
        expect(applyGradeMarks([item('a')], marks, seq)[0].result).toBe('PENDING');
    });
});
