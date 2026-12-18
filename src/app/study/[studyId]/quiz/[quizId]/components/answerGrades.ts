/*
 * 출제자 채점 결과와 늦게 온 답변 목록 응답 맞추기(#173).
 * 목록 요청마다 순번(seq)을 둔다. 채점이 성공하면 그때까지 보낸 마지막 순번과 결과를 답변 id별로 기억한다.
 * 그 순번 이하의 목록 응답(채점 전에 보낸 요청)은 옛 결과일 수 있어 기억한 결과를 덮어 적용하고,
 * 그 뒤에 보낸 목록 응답은 서버 값을 믿고 기억을 지운다.
 */

export interface GradeMark {
    result: 'CORRECT' | 'INCORRECT';
    gradedBy: string;
    gradedAt: string | null;
    /** 채점 성공 때 보낸 목록 요청의 마지막 순번 */
    seq: number;
}

export type GradeMarks = Map<string, GradeMark>;

interface GradableItem {
    answerId: string;
    result?: string | null;
    gradedBy?: string | null;
    gradedAt?: string | null;
    regradeNeeded?: boolean;
}

/** 순번 seq로 보낸 목록 응답 items에 기억한 채점을 적용한다. 더 이상 필요 없는 기억은 marks에서 지운다. */
export function applyGradeMarks<T extends GradableItem>(
    items: T[],
    marks: GradeMarks,
    seq: number,
): T[] {
    if (marks.size === 0) return items;
    const out = items.map((item) => {
        const mark = marks.get(item.answerId);
        if (!mark || seq > mark.seq) return item;
        return {
            ...item,
            result: mark.result,
            gradedBy: mark.gradedBy,
            gradedAt: mark.gradedAt,
            regradeNeeded: false,
        };
    });
    for (const [id, mark] of marks) if (seq > mark.seq) marks.delete(id);
    return out;
}
