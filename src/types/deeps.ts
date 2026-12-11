import { UserProfileModel } from './user';

/** 문제 유형(#170, deeps-server#45). 응답에 없으면 유형 이전의 기존 문제다. */
export type DeepsType = 'MULTIPLE_CHOICE' | 'OX' | 'SUBJECTIVE' | 'CODE';

/** 채점 결과. 공개 시점(마감 + 제출 여유) 전에는 응답에 null로 온다. */
export type AnswerResult = 'CORRECT' | 'INCORRECT' | 'PENDING';

export interface DeepsDetailModel {
    id: string;
    title: string;
    description: string;
    durationSeconds: number;
    createdAt: string;
    expiredAt: string;
    hint: string | null;
    myAnswerStatus: 'SUBMITTED' | 'NOT_SUBMITTED';
    isCreatedByMe: boolean;
    hasAnswers: boolean;
    creator: UserProfileModel | null;
    explanation: string | null;
    // ─── #170 유형 필드(옛 백엔드면 없다) ─────────────────────────
    type?: DeepsType;
    /** 객관식 보기 글 */
    choices?: string[];
    codeTemplate?: string | null;
    isMultipleAnswer?: boolean;
    /** 객관식 정답 번호(0부터). 공개 뒤 또는 출제자에게만 */
    correctChoiceIndexes?: number[] | null;
    /** O/X 정답(true = O). 공개 뒤 또는 출제자에게만 */
    correctOx?: boolean | null;
    /** 주관식 채점 키워드 가이드. 출제자에게만 */
    gradingGuide?: string | null;
    myAnswer?: {
        selectedChoiceIndexes: number[];
        selectedOx: boolean | null;
    } | null;
    myResult?: AnswerResult | null;
}

export interface DeepsItemResponse {
    id: string;
    title: string;
    creator: UserProfileModel;
    createdAt: string;
    expiredAt: string;
    isSubmitted: boolean;
    isCreator: boolean;
    submittedCount: number;
    /** #170 유형(옛 백엔드면 없다) */
    type?: DeepsType;
    /** #170 내 결과. 공개 전·미제출·내가 낸 문제면 null */
    myResult?: AnswerResult | null;
}
