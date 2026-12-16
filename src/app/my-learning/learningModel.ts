import type { AnswerResult, DeepsType } from '@/types/deeps';
import { deepsTypeOf, resultOf } from '@/components/studyParts';

/*
 * #188(3-8) 내 학습 응답 모양(deeps-server#60).
 * 목록: GET /users/me/learning?kind=answered|created → { items, nextCursor }
 * 문제 하나: GET /users/me/learning/deeps/:deepsId
 * 새 필드가 없는 옛 응답(조건 19): isMember 없음은 지금 멤버, studyStatus 없음은 라벨 숨김, 유형 없음은 주관식, 결과 없음은 "제출 완료".
 */

export type LearningKind = 'answered' | 'created';
export type StudyStatus = 'BEFORE_START' | 'IN_PROGRESS' | 'ENDED';

export const TAB_ANSWERED = '푼 문제';
export const TAB_CREATED = '낸 문제';

/** 주소의 tab 값 → 목록 종류(모르는 값은 푼 문제) */
export const kindOfTab = (tab: unknown): LearningKind =>
    tab === TAB_CREATED ? 'created' : 'answered';

export interface LearningItem {
    deepsId: string;
    studyId: string;
    studyTitle: string;
    studyStatus: StudyStatus | null;
    /** 없으면(옛 응답) null: 지금 멤버로 본다 */
    isMember: boolean | null;
    title: string;
    type: DeepsType | null;
    /** 처음 제출(푼 문제)·출제(낸 문제) 시각 */
    at: string | null;
    revealed: boolean;
    result: AnswerResult | null;
    content: string;
    lateSolved: boolean;
}

export interface LearningPage {
    items: LearningItem[];
    nextCursor: string | null;
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');

export function studyStatusOf(value: unknown): StudyStatus | null {
    return value === 'BEFORE_START' || value === 'IN_PROGRESS' || value === 'ENDED'
        ? value
        : null;
}

/** 응답 { items, nextCursor }. 모양이 틀리면 null(실패로 본다) */
export function parseLearningPage(data: unknown): LearningPage | null {
    const body = data as { items?: unknown; nextCursor?: unknown } | null;
    if (!body || !Array.isArray(body.items)) return null;
    const items: LearningItem[] = [];
    for (const raw of body.items as unknown[]) {
        if (!raw || typeof raw !== 'object') continue;
        const r = raw as Record<string, unknown>;
        if (typeof r.deepsId !== 'string' || !r.deepsId) continue;
        items.push({
            deepsId: r.deepsId,
            studyId: str(r.studyId),
            studyTitle: str(r.studyTitle),
            studyStatus: studyStatusOf(r.studyStatus),
            isMember: typeof r.isMember === 'boolean' ? r.isMember : null,
            title: str(r.title),
            type: deepsTypeOf(r.type),
            at: typeof r.at === 'string' ? r.at : null,
            revealed: r.revealed === true,
            result: resultOf(r.result),
            content: str(r.content),
            lateSolved: r.lateSolved === true,
        });
    }
    const nextCursor =
        typeof body.nextCursor === 'string' && body.nextCursor ? body.nextCursor : null;
    return { items, nextCursor };
}

/** 스터디 상태 라벨 글. 멤버가 아니면 "나간 스터디"(나감·내보내짐·보관), 상태를 모르면 null(숨김) */
export function studyLabelOf(
    isMember: boolean | null,
    status: StudyStatus | null,
): string | null {
    if (isMember === false) return '나간 스터디';
    if (isMember === null) return null;
    if (status === 'BEFORE_START') return '시작 전';
    if (status === 'IN_PROGRESS') return '진행 중';
    if (status === 'ENDED') return '종료됨';
    return null;
}

/** 지금 멤버인 스터디의 문제는 지금 문제 화면, 아니면 읽기 전용 화면 */
export function learningHref(item: Pick<LearningItem, 'deepsId' | 'studyId' | 'isMember'>) {
    return item.isMember === false || !item.studyId
        ? `/my-learning/${encodeURIComponent(item.deepsId)}`
        : `/study/${encodeURIComponent(item.studyId)}/quiz/${encodeURIComponent(item.deepsId)}`;
}

// ─── 문제 하나 ─────────────────────────────────────────────────

export interface LearningAnswer {
    content: string;
    selectedChoiceIndexes: number[];
    selectedOx: boolean | null;
    submittedAt: string | null;
    result: AnswerResult | null;
    lateSolved: boolean;
}

export interface LearningDetail {
    deepsId: string;
    studyId: string;
    studyTitle: string;
    studyStatus: StudyStatus | null;
    isMember: boolean | null;
    creator: boolean;
    title: string;
    description: string;
    type: DeepsType | null;
    choices: string[];
    isMultipleAnswer: boolean;
    codeTemplate: string | null;
    createdAt: string | null;
    expiredAt: string | null;
    revealed: boolean;
    explanation: string | null;
    correctChoiceIndexes: number[] | null;
    correctOx: boolean | null;
    gradingGuide: string | null;
    myAnswer: LearningAnswer | null;
}

const indexList = (v: unknown): number[] | null =>
    Array.isArray(v) && v.every((i) => Number.isInteger(i)) ? (v as number[]) : null;

/** 문제 하나 응답에서 화면이 쓰는 값만 꺼낸다(힌트·출제자·다른 멤버 답변 등은 버림). 모양이 틀리면 null */
export function parseLearningDetail(data: unknown): LearningDetail | null {
    if (!data || typeof data !== 'object') return null;
    const r = data as Record<string, unknown>;
    if (typeof r.deepsId !== 'string') return null;
    const a = r.myAnswer && typeof r.myAnswer === 'object' ? (r.myAnswer as Record<string, unknown>) : null;
    return {
        deepsId: r.deepsId,
        studyId: str(r.studyId),
        studyTitle: str(r.studyTitle),
        studyStatus: studyStatusOf(r.studyStatus),
        isMember: typeof r.isMember === 'boolean' ? r.isMember : null,
        creator: r.role === 'CREATED' || (r.role !== 'ANSWERED' && !a),
        title: str(r.title),
        description: str(r.description),
        type: deepsTypeOf(r.type),
        choices: Array.isArray(r.choices)
            ? r.choices.filter((c): c is string => typeof c === 'string')
            : [],
        isMultipleAnswer: r.isMultipleAnswer === true,
        codeTemplate: typeof r.codeTemplate === 'string' ? r.codeTemplate : null,
        createdAt: typeof r.createdAt === 'string' ? r.createdAt : null,
        expiredAt: typeof r.expiredAt === 'string' ? r.expiredAt : null,
        revealed: r.revealed === true,
        explanation: typeof r.explanation === 'string' ? r.explanation : null,
        correctChoiceIndexes: indexList(r.correctChoiceIndexes),
        correctOx: typeof r.correctOx === 'boolean' ? r.correctOx : null,
        gradingGuide: typeof r.gradingGuide === 'string' ? r.gradingGuide : null,
        myAnswer: a
            ? {
                  content: str(a.content),
                  selectedChoiceIndexes: indexList(a.selectedChoiceIndexes) ?? [],
                  selectedOx: typeof a.selectedOx === 'boolean' ? a.selectedOx : null,
                  submittedAt: typeof a.submittedAt === 'string' ? a.submittedAt : null,
                  result: resultOf(a.result),
                  lateSolved: a.lateSolved === true,
              }
            : null,
    };
}
