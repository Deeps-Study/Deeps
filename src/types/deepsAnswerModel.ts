import type { AnswerResult } from './deeps';

/** #170 객관식·O/X 선택과 결과(옛 백엔드면 없다) */
export interface AnswerChoiceFields {
    /** 객관식 고른 보기 번호(0부터) */
    selectedChoiceIndexes?: number[];
    /** O/X 선택(true = O) */
    selectedOx?: boolean | null;
    /** 공개 전에는 null */
    result?: AnswerResult | null;
    /** #178 마감 뒤 2코인으로 푼 답변인지(옛 백엔드면 없다) */
    lateSolved?: boolean;
}

export interface MyAnswerModel extends AnswerChoiceFields {
    answerId: string;
    content: string;
    /** 내 답변이 받은 추천 수(백엔드 #39부터). 없으면 화면에 수를 숨긴다. */
    recommendCount?: number;
    /** #180 지우지 않은 댓글·답글 수(공개 전 0). 옛 백엔드면 없다 */
    commentCount?: number;
}

export interface OtherAnswerModel extends AnswerChoiceFields {
    answerId: string;
    author: { nickname: string; image: string; nicknameColor?: string | null };
    content: string;
    recommendCount: number;
    recommended: boolean;
    /** 'AUTO'면 시스템 자동 채점, 'AUTHOR'면 출제자 채점(#173). 공개 전·미채점은 null */
    gradedBy?: string | null;
    /** 출제자 채점 시각(#173) */
    gradedAt?: string | null;
    /** 답변 수정 시각(#173). 채점 요청의 answerUpdatedAt에 그대로 보낸다 */
    updatedAt?: string | null;
    /** 채점된 뒤 풀이자가 답을 고쳐 채점이 지워졌는지(#175). 출제자에게만 true가 온다 */
    regradeNeeded?: boolean;
    /** #180 지우지 않은 댓글·답글 수(공개 전 0). 옛 백엔드면 없다(댓글 영역을 그리지 않음) */
    commentCount?: number;
}

/** #180 답변 댓글·답글(GET …/comments items, POST 응답). 지운 자리는 author·content null */
export interface AnswerCommentModel {
    id: string;
    answerId: string;
    /** 답글이면 부모 댓글 id */
    parentId: string | null;
    author: {
        nickname: string;
        image: string;
        nicknameColor?: string | null;
    } | null;
    /** 작성자가 이 문제 출제자인지 */
    byDeepsCreator: boolean;
    isMine: boolean;
    deleted: boolean;
    content: string | null;
    createdAt: string;
}

/** 출제자 채점 응답(#173) */
export interface GradeResult {
    answerId: string;
    result: 'CORRECT' | 'INCORRECT';
    gradedBy: string;
    gradedAt: string | null;
}

export interface RecommendResult {
    answerId: string;
    recommended: boolean;
    recommendCount: number;
}
