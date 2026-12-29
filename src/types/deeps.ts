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
    // ─── #178 마감 후 풀기·힌트(옛 백엔드면 없다) ─────────────────
    /** 힌트 목록(number 1부터). 없으면 옛 hint 한 칸을 쓴다 */
    hints?: DeepsHintModel[];
    /** 공개 시점 뒤 미제출 풀이자의 선택. 출제자·제출자·공개 전이면 null */
    lateChoice?: LateChoice | null;
    // ─── #217 코인 현상금(옛 백엔드면 없다) ───────────────────────
    /** 현상금 문제면 값, 아니면 null */
    bounty?: DeepsBountyModel | null;
}

/** 상세의 현상금(#217, deeps-server#83). 정산 전에는 winnerCount·myPrize·refunded가 null */
export interface DeepsBountyModel {
    /** 난이도 1~5 */
    difficulty: number;
    /** 상금(= 베팅 2 × 난이도) */
    prize: number;
    participantCount: number;
    /** 내가 참여했는지 */
    joined: boolean;
    settled: boolean;
    winnerCount: number | null;
    /** 내가 받은 상금. 받지 않았으면 null */
    myPrize: number | null;
    /** 정답자가 없어 출제자에게 돌아갔는지 */
    refunded: boolean | null;
}

/** 목록 행의 현상금(#217) */
export interface DeepsItemBounty {
    difficulty: number;
    prize: number;
    participantCount: number;
}

/** 마감 후 선택: 아직 안 고름 / 2코인으로 풀기 / 정답 바로 보기 */
export type LateChoice = 'NONE' | 'SOLVE' | 'VIEW_ANSWER';

/** 상세의 힌트 하나(#178, deeps-server#52) */
export interface DeepsHintModel {
    id: string;
    number: number;
    /** 사지 않은 마감 전 힌트면 null */
    content: string | null;
    purchased: boolean;
    /** 산 뒤 출제자가 고쳤는지 */
    modified: boolean;
    /** 산 시점 글(고쳐졌을 때만) */
    purchasedContent: string | null;
    /** 누가 샀는지(출제자에게만) */
    hasBuyers?: boolean;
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
    /** #217 현상금 문제면 값(옛 백엔드면 없다) */
    bounty?: DeepsItemBounty | null;
}
