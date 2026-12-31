import { BACKEND_URL } from './env';

export interface BackendCall {
    method: string;
    path: string;
    search: string;
    authorization: string | null;
    body: unknown;
}

export interface FakeAnswer {
    answerId: string;
    authorId: string;
    author: { nickname: string; image: string; /** #206 닉네임 컬러 코드 */ nicknameColor?: string | null };
    content: string;
    /** 추천한 사용자 id */
    likedBy: string[];
    createdAt: string;
    /** #170 객관식 선택(0부터). 필드 이름은 support/quiz-shape.mjs */
    selectedChoiceIndexes?: number[];
    /** #170 O/X 선택(true = O) */
    selectedOx?: boolean | null;
    /** #173 출제자 채점(주관식·코드). 없으면 채점 전 */
    result?: 'CORRECT' | 'INCORRECT' | null;
    gradedBy?: 'AUTHOR' | null;
    gradedAt?: string | null;
    /** #173 답변 수정 시각(없으면 createdAt) */
    updatedAt?: string;
}

export interface FakeState {
    calls: BackendCall[];
    redisCommands: string[][];
    redis: Record<string, string>;
    refreshTokens: Record<string, { accessToken: string; refreshToken: string }>;
    rejectStatus: number;
    codes: Record<
        string,
        {
            accessToken: string;
            refreshToken: string;
            nickname: string | null;
            isNewUser: boolean;
        }
    >;
    accessTokens: string[];
    studies: unknown[];
    user: unknown;
    forcedStatus: number | null;
    /** GET 업무 경로 -> 응답 본문 */
    responses: Record<string, unknown>;
    /** 'METHOD 경로'(GET 말고) -> 응답 본문. 없으면 { ok: true } */
    mutations: Record<string, unknown>;
    failures: Record<string, number | 'drop'>;
    /** 'METHOD 경로' -> 세션 확인 뒤 돌려줄 오류 응답(본문 그대로, 예: Nest { statusCode, message, error }) */
    errors: Record<string, { status: number; body?: unknown }>;
    /** 켜면 PATCH 본문을 같은 경로의 GET 응답에 합친다 */
    mergePatch: boolean;
    /** 켜면 문제 출제·수정을 백엔드 규칙(deeps-server #37)대로 흉내 낸다 */
    deepsBackend: boolean;
    /** 켜면 문제 상세(GET)·답변 경로를 백엔드 규칙(answers.service, deeps-server #39)대로 흉내 낸다 */
    answersBackend: boolean;
    /** 문제 id -> 답변(작성자 id·추천한 사람 id 포함). 목록은 본인 답변을 빼고 제출 순으로 준다 */
    answers: Record<string, FakeAnswer[]>;
    /** false면 answers/me 응답에 recommendCount가 없다(#39 배포 전 백엔드) */
    myRecommendCount: boolean;
    /** 'METHOD 경로' -> 응답 전에 기다릴 ms */
    delays: Record<string, number>;
    /** 닉네임 중복 확인이 "사용 중"(available: false)으로 답할 닉네임 */
    takenNicknames: string[];
    /** 닉네임 값 -> 중복 확인 응답 전에 기다릴 ms */
    checkDelays: Record<string, number>;
    /** 켜면 닉네임 저장(user.nickname 변경, 남의 닉네임이면 409)·탈퇴를 백엔드 규칙대로 흉내 낸다 */
    usersBackend: boolean;
    /** #194: 로그아웃은 받은 refresh token 하나, 탈퇴는 모두 폐기한다(실제 백엔드처럼). 세션 저장소는 그대로 */
    authRevokes: boolean;
    /** #194: 갱신마다 다른 새 refresh token('<새 토큰>~<순번>') */
    uniqueRotation: boolean;
    rotations: number;
    redisFailure: {
        commands: string[];
        mode: 'http' | 'command' | 'invalid' | 'drop';
    } | null;
    /**
     * 이번 주 학습 리포트(#168): 대상 문제 수·완료 수·이어갈 스터디 id(없으면 null). 기본은 대상 0개.
     * 백엔드 경로·응답 모양은 fake-servers.mjs의 WEEKLY_REPORT_PATH·weeklyReportBody에만 있다.
     */
    weeklyReport: WeeklyReport;
    /** 리포트 요청 실패: 상태 코드 또는 'drop'(연결 끊기) */
    weeklyReportFailure: number | 'drop' | null;
    /** 리포트 응답 전에 기다릴 ms */
    weeklyReportDelay: number;
    /**
     * #170: 켜면 문제 유형·정답·자동 채점 필드를 응답에 넣고 유형별 답변 본문을 받는다(deeps-server#45).
     * 끄면(기본) 옛 백엔드 응답 모양. 모양은 support/quiz-shape.mjs.
     */
    quizTypes: boolean;
    /**
     * #176: 켜면 출제·첫 답변 보상(coinReward)·퀘스트·코인 내역 경로를 흉내 낸다(deeps-server#50).
     * 끄면(기본) 보상 필드가 없고 퀘스트·내역 경로는 404. 잔액은 user.coinBalance. 모양은 support/coin-shape.mjs.
     */
    coins: boolean;
    /** #176 퀘스트 상태(coin-shape questState). null이면 이번 달 0회 */
    quests: FakeQuests | null;
    /** #176 코인 내역(순서 무관, 응답은 새것부터) */
    coinTransactions: FakeCoinTransaction[];
    /**
     * #178: 켜면 마감 후 풀기·힌트(deeps-server#52)를 흉내 낸다. 모양은 support/late-hint-shape.mjs.
     * 끄면(기본) 옛 백엔드(hint 한 칸, 마감 모달 없음).
     */
    lateHints: boolean;
    /** #178 문제별 힌트: versions 마지막이 최신 글 */
    hints: Record<string, FakeHint[]>;
    /** #178 힌트 id -> { 사용자 id: 산 판 번호(1부터) } */
    hintPurchases: Record<string, Record<string, number>>;
    /** #178 문제 id -> { 사용자 id: 'SOLVE' | 'VIEW_ANSWER' } */
    lateChoices: Record<string, Record<string, 'SOLVE' | 'VIEW_ANSWER'>>;
    /** #178 선택·구매 응답에서 balance를 뺀다 */
    lateOmitBalance: boolean;
    /**
     * #180: 켜면 답변 댓글·답글(deeps-server#54)을 흉내 낸다. 모양은 support/comment-shape.mjs.
     * 멤버 답변·내 답변 commentCount, 댓글 목록·작성·삭제(문제 목록 수치는 PM 결정 2026-12-15로 뺐다).
     * 끄면(기본) 수치 필드가 없는 옛 백엔드.
     */
    answerComments: boolean;
    /** #180 문제 id -> 댓글 행(지운 행 포함) */
    comments: Record<string, FakeComment[]>;
    /** #180 문제 id -> 출제자 id(byDeepsCreator 계산) */
    deepsCreatorIds: Record<string, string | null>;
    /**
     * #182(deeps-server#56): 켜면 문제 목록·멤버 목록 읽기도 studyAccess로 멤버 확인을 한다.
     * 끄면(기본) 두 목록은 확인 없이 응답하는 옛 백엔드. 스터디 상세는 studyAccess가 있으면 언제나 확인한다.
     */
    studyReadAuth: boolean;
    /** #182 스터디 id -> 거절 사유. 없으면 멤버. missing·archived는 404, nonMember는 403(백엔드 assertStudyMember 문구) */
    studyAccess: Record<string, 'nonMember' | 'missing' | 'archived'>;
    /**
     * #183(deeps-server#57): 켜면 GET /studies/:id/answers/me(내가 이 스터디에 낸 답변 목록)를 흉내 낸다.
     * 끄면(기본) 그 API가 없는 옛 백엔드처럼 404. 모양은 support/my-answers-shape.mjs.
     */
    myAnswersList: boolean;
    /** #183 스터디 id -> 응답 항목(순서 무관, 정렬·커서는 가짜가 한다) */
    myAnswers: Record<string, FakeMyAnswer[]>;
    /**
     * #188(deeps-server#60): 켜면 GET /users/me/learning(내 학습 목록)과 GET /users/me/learning/deeps/:id(문제 하나)를 흉내 낸다.
     * 끄면(기본) 그 API가 없는 옛 백엔드처럼 404. 모양은 support/my-learning-shape.mjs.
     */
    myLearning: boolean;
    /** #188 탭(kind)별 응답 항목(순서 무관, 정렬·커서는 가짜가 한다) */
    learning: { answered: FakeLearningItem[]; created: FakeLearningItem[] };
    /** #188 deepsId -> 문제 하나 응답(그대로). 없으면 404 */
    learningDeeps: Record<string, unknown>;
    /**
     * #190(deeps-server#62): 켜면 GET /users/me에 imageEditable: true를 넣고 PUT·DELETE /users/me/image를 흉내 낸다.
     * 끄면(기본) 신호가 없는 옛 백엔드이고 두 경로는 404. 모양은 support/profile-image-shape.mjs.
     */
    imageEditable: boolean;
    /** #190 성공한 올리기 수 */
    imageUploads: number;
    /**
     * #192(deeps-server#64): 켜면 탐색 목록(GET /explore/studies)과 exploreVisible·exploreSupported를 흉내 낸다.
     * 끄면(기본) 지금 운영 백엔드처럼 목록 404·신호 없음·본문의 exploreVisible은 400. 모양은 support/explore-shape.mjs.
     */
    explore: boolean;
    /** #192 탐색 목록 행(순서 무관, 정렬·검색·커서는 가짜가 한다) */
    exploreStudies: FakeExploreStudy[];
    /** #192 켠 채로 옛 백엔드처럼 뺄 것: 목록 404, 내 정보 신호 없음, 상세 공개 값 없음 */
    exploreOmit: ('list' | 'me' | 'detail')[];
    /** #192 다듬은 검색어 -> 목록 응답 전에 기다릴 ms(전체 목록은 '') */
    exploreDelays: Record<string, number>;
    /** #192 다음 쪽이 앞쪽과 겹치는 개수 */
    exploreOverlap: number;
    /**
     * #203(3-11): 켜면 연속 학습(GET /users/me/streak)·복구(POST …/recovery, 10코인)·배지(GET /users/me/badges)·대표 배지(PUT …/pinned)를 흉내 낸다.
     * 끄면(기본) 그 API가 없는 옛 백엔드처럼 404. 모양은 support/streak-shape.mjs.
     */
    streakApi: boolean;
    /** #203 연속 학습 상태. recoveredDays는 복구 성공 뒤 일수(없으면 days + 1) */
    streak: { state: 'ACTIVE' | 'RECOVERABLE' | 'NONE'; days: number; recoverableUntil?: string; recoveredDays?: number };
    /** #203 획득한 배지(코드 -> 획득 시각 ISO)와 대표 배지 */
    badges: { earned: Record<string, string>; pinned: string | null };
    /**
     * #206(3-12a): 켜면 보유·적용·구매(GET /users/me/cosmetics, PUT …/nickname-color·theme, POST …/purchase)를 흉내 낸다.
     * 끄면(기본) 그 API가 없는 옛 백엔드처럼 404. 모양은 support/cosmetics-shape.mjs.
     */
    cosmeticsApi: boolean;
    /** #206 보유·적용 상태. 적용·구매는 user.nicknameColor·serviceTheme도 바꾼다 */
    cosmetics: { color: { selected: string | null; owned: string[] }; theme: { selected: string; owned: string[] } };
    /**
     * #217(3-13): 켜면 출제 bounty·수정 제한·참여(POST …/bounty/join)·참여 전 답변 403을 흉내 낸다.
     * 끄면(기본) 옛 백엔드(본문 bounty 400, 참여 404). 상세·목록의 bounty는 테스트가 responses에 넣은 그대로. 모양은 support/bounty-shape.mjs.
     */
    bountyApi: boolean;
    /**
     * #224(deeps-server#89): 켜면 의견 보내기(POST /feedback)와 관리자 의견함(GET /admin/feedback, PATCH …/:id)을 흉내 낸다.
     * 관리자는 user.isAdmin === true. 끄면(기본) 그 API가 없는 옛 백엔드처럼 404. 모양은 support/feedback-shape.mjs.
     */
    feedbackApi: boolean;
    /** #224 의견 행(순서 무관) */
    feedback: FakeFeedback[];
}

/** #224 의견함 응답 항목 */
export interface FakeFeedback {
    /** UUID(커서 검사) */
    id: string;
    kind: 'BUG' | 'SUGGESTION' | 'OTHER';
    content: string;
    pagePath: string | null;
    createdAt: string;
    checkedAt: string | null;
    /** 탈퇴했으면 null */
    author: { nickname: string | null } | null;
}

/** #192 탐색 목록 행. createdAt은 정렬에만 쓰고 응답에는 없다. 그 밖의 필드는 응답에 그대로 나간다 */
export interface FakeExploreStudy {
    /** UUID(커서 검사) */
    id: string;
    title: string;
    description: string | null;
    tags: string[];
    startDate: string;
    endDate: string;
    status: 'BEFORE_START' | 'IN_PROGRESS';
    currentMemberCount: number;
    maxMemberCount: number;
    isMember: boolean;
    /** 비밀번호가 있는지. undefined면 응답에 없다(값을 주지 않는 백엔드) */
    hasPassword?: boolean;
    createdAt: string | null;
    [extra: string]: unknown;
}

/** #190 multipart 본문 기록(BackendCall.body) */
export interface MultipartBody {
    multipart: { name: string; filename: string | null; type: string | null; size: number; head: string; sha256: string }[] | null;
}

/** #188 내 학습 목록 응답 항목. 옛 응답 흉내로 isMember·studyStatus·type·result를 뺄 수 있다 */
export interface FakeLearningItem {
    /** UUID(커서 검사, 문제 하나 경로) */
    deepsId: string;
    studyId: string;
    studyTitle: string;
    studyStatus?: 'BEFORE_START' | 'IN_PROGRESS' | 'ENDED';
    isMember?: boolean;
    title: string;
    type?: 'SUBJECTIVE' | 'CODE' | 'MULTIPLE_CHOICE' | 'OX' | null;
    at: string | null;
    expiredAt: string;
    revealed: boolean;
    result?: 'CORRECT' | 'INCORRECT' | 'PENDING' | null;
    content: string | null;
    lateSolved: boolean;
}

/** #183 내 답변 목록 응답 항목. 옛 응답 흉내로 type·result를 뺄 수 있다 */
export interface FakeMyAnswer {
    /** UUID(커서 검사) */
    answerId: string;
    deepsId: string;
    title: string;
    type?: 'SUBJECTIVE' | 'CODE' | 'MULTIPLE_CHOICE' | 'OX' | null;
    submittedAt: string | null;
    revealed: boolean;
    result?: 'CORRECT' | 'INCORRECT' | 'PENDING' | null;
    recommendCount: number;
    commentCount: number;
    content: string;
    lateSolved: boolean;
}

export interface FakeComment {
    /** UUID */
    id: string;
    answerId: string;
    authorId: string;
    author: { nickname: string; image: string; /** #206 닉네임 컬러 코드 */ nicknameColor?: string | null };
    /** 답글이면 부모 댓글 id */
    parentId: string | null;
    content: string;
    /** 지운 시각(지운 행은 content '') */
    deletedAt: string | null;
    createdAt: string;
}

export interface FakeHint {
    id: string;
    /** null 판은 산 시점 글을 주지 않는 백엔드 흉내(purchasedContent null) */
    versions: (string | null)[];
}

export interface FakeQuests {
    /** 'YYYY-MM'. null이면 지금 달 */
    month: string | null;
    create: { count: number; rewardedLevels: number[] };
    solve: { count: number; rewardedLevels: number[] };
}

export interface FakeCoinTransaction {
    id: string;
    amount: number;
    balanceAfter: number;
    reason: string;
    createdAt: string;
    seq?: number;
}

export interface WeeklyReport {
    total: number;
    completed: number;
    nextStudyId: string | null;
}

export async function resetFakes(state: Partial<FakeState> = {}) {
    const res = await fetch(`${BACKEND_URL}/__control/reset`, {
        method: 'POST',
        body: JSON.stringify(state),
    });
    if (!res.ok) throw new Error('가짜 서버 초기화 실패');
}

/**
 * 초기화하지 않고 최상위 키를 바꾼다. 둘 다 객체면 한 단계 합치고(responses·errors·delays), 그때 값이 null인 키는 지운다.
 * 호출 기록은 그대로다.
 */
export async function patchFakes(state: { [K in keyof FakeState]?: unknown }) {
    const res = await fetch(`${BACKEND_URL}/__control/patch`, {
        method: 'POST',
        body: JSON.stringify(state),
    });
    if (!res.ok) throw new Error('가짜 서버 상태 변경 실패');
}

export async function readFakes(): Promise<FakeState> {
    const res = await fetch(`${BACKEND_URL}/__control/state`);
    return (await res.json()) as FakeState;
}

/** 토큰 발급(/auth/token)을 뺀 나머지 백엔드 호출 */
export function businessCalls(state: FakeState): BackendCall[] {
    return state.calls.filter((call) => call.path !== '/auth/token');
}
