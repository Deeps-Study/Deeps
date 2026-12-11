import type { AnswerResult } from './deeps';

/** #170 객관식·O/X 선택과 결과(옛 백엔드면 없다) */
export interface AnswerChoiceFields {
    /** 객관식 고른 보기 번호(0부터) */
    selectedChoiceIndexes?: number[];
    /** O/X 선택(true = O) */
    selectedOx?: boolean | null;
    /** 공개 전에는 null */
    result?: AnswerResult | null;
}

export interface MyAnswerModel extends AnswerChoiceFields {
    answerId: string;
    content: string;
    /** 내 답변이 받은 추천 수(백엔드 #39부터). 없으면 화면에 수를 숨긴다. */
    recommendCount?: number;
}

export interface OtherAnswerModel extends AnswerChoiceFields {
    answerId: string;
    author: { nickname: string; image: string };
    content: string;
    recommendCount: number;
    recommended: boolean;
    /** 'AUTO'면 시스템 자동 채점. 공개 전에는 null */
    gradedBy?: string | null;
}

export interface RecommendResult {
    answerId: string;
    recommended: boolean;
    recommendCount: number;
}
