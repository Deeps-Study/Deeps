export interface MyAnswerModel {
    answerId: string;
    content: string;
    /** 내 답변이 받은 추천 수(백엔드 #39부터). 없으면 화면에 수를 숨긴다. */
    recommendCount?: number;
}

export interface OtherAnswerModel {
    answerId: string;
    author: { nickname: string; image: string };
    content: string;
    recommendCount: number;
    recommended: boolean;
}

export interface RecommendResult {
    answerId: string;
    recommended: boolean;
    recommendCount: number;
}
