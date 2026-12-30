// 가짜 백엔드와 가짜 Upstash REST 서버. 상태는 /__control로만 바꾼다.
import http from 'node:http';
import { assertLoopback } from './loopback.mjs';
import {
    DEEPS_TYPE_KEYS,
    afterAnswerEdit,
    answerFromBody,
    checkAnswerBody,
    checkDeepsTypeBody,
    detailFields,
    gradeAnswer,
    memberAnswerFields,
    myAnswerFields,
    rawOf,
    storedType,
    stripTypeFields,
} from './quiz-shape.mjs';
import { COIN_PATHS, OWN_ANSWER_MESSAGE, grant, questsBody, transactionsPage } from './coin-shape.mjs';
import {
    CHOICE,
    COST,
    HINT_OPEN_RE,
    LATE_CHOICE_RE,
    MSG as LATE_MSG,
    REASON as LATE_REASON,
    charge,
    createHints,
    entitled as lateEntitled,
    hintItem,
    hintItems,
    lateChoiceOf,
    legacyHint,
    updateHints,
} from './late-hint-shape.mjs';
import {
    COMMENT_CREATE_RE,
    COMMENT_DELETE_RE,
    COMMENT_LIST_RE,
    COMMENT_MSG,
    answerCommentCount,
    checkCreateBody,
    commentView,
    listBody as commentListBody,
} from './comment-shape.mjs';
import { MY_ANSWERS_MSG, MY_ANSWERS_RE, myAnswersPage, parseQuery as parseMyAnswersQuery } from './my-answers-shape.mjs';
import {
    LEARNING_DEEPS_RE,
    LEARNING_MSG,
    LEARNING_PATH,
    isNestUuid,
    learningPage,
    parseQuery as parseLearningQuery,
} from './my-learning-shape.mjs';
import { IMAGE_PATH, checkImageBody, multipartSummary, uploadedUrl } from './profile-image-shape.mjs';
import { EXPLORE_PATH, checkExploreVisible, explorePage, parseQuery as parseExploreQuery } from './explore-shape.mjs';
import { COSMETIC_PATHS, apply as applyCosmetic, cosmeticsBody, emptyCosmetics, purchase as purchaseCosmetic } from './cosmetics-shape.mjs';
import { STREAK_PATHS, badgesBody, pin, recover, REASON as STREAK_REASON, streakBody } from './streak-shape.mjs';
import { BOUNTY_JOIN_RE, MSG as BOUNTY_MSG, REASON as BOUNTY_REASON, betOf, checkCreateBounty, checkPatchBounty, join as joinBounty } from './bounty-shape.mjs';
import {
    ADMIN_FEEDBACK_PATH,
    FEEDBACK_ITEM_RE,
    FEEDBACK_MSG,
    FEEDBACK_PATH,
    createFeedback,
    feedbackPage,
    parseQuery as parseFeedbackQuery,
    uncheckedCount,
} from './feedback-shape.mjs';
import { randomUUID } from 'node:crypto';

const backendUrl = assertLoopback('BACKEND_URL');
const redisUrl = assertLoopback('UPSTASH_REDIS_REST_URL');
const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;

const initialState = () => ({
    // 백엔드가 받은 요청 기록
    calls: [],
    // Upstash가 받은 명령 기록
    redisCommands: [],
    redis: {},
    // refresh token -> 회전 결과 { accessToken, refreshToken }
    refreshTokens: {},
    // 등록되지 않은 refresh token을 거부할 때의 상태 코드
    rejectStatus: 401,
    // OAuth code -> { accessToken, refreshToken, nickname, isNewUser }
    codes: {},
    accessTokens: [],
    studies: [],
    user: null,
    // 업무 API가 강제로 돌려줄 상태 코드
    forcedStatus: null,
    // GET 업무 경로 -> 응답 본문
    responses: {},
    // 'METHOD 경로'(GET 말고) -> 응답 본문. 없으면 { ok: true }
    mutations: {},
    // 백엔드 경로 -> 상태 코드 또는 'drop'(연결 끊기). 오류 본문에 요청을 되풀이한다.
    failures: {},
    // 'METHOD 경로' -> { status, body }. 세션 확인 뒤 그 응답을 그대로 돌려준다(Nest 오류 본문 흉내).
    errors: {},
    // 켜면 PATCH 본문을 같은 경로의 GET 응답(responses)에 합친다(저장 뒤 다시 읽기 시험용).
    mergePatch: false,
    // 켜면 문제 출제(POST /studies/:s/deeps)·수정(PATCH /studies/:s/deeps/:q)을 백엔드 규칙대로 흉내 낸다
    // (deeps-server #37: deadline, 진행 중 스터디만 출제, 수정 권한). mutations·errors가 있으면 그쪽이 먼저다.
    deepsBackend: false,
    // 켜면 문제 상세(GET)와 답변 경로(목록·내 답변·제출·수정·추천)를 백엔드 규칙대로 흉내 낸다
    // (deeps-server answers.service, #39: answers/me에 recommendCount, 목록은 제출 순).
    // 문제 상세는 responses의 값을 원본으로 쓰고, explanation(해설)·myAnswerStatus·hasAnswers는 지금 시각과 answers로 계산한다.
    // errors·failures·mutations가 있으면 그쪽이 먼저다.
    answersBackend: false,
    // 문제 id -> 답변 [{ answerId, authorId, author: { nickname, image }, content, likedBy: [userId], createdAt }]
    answers: {},
    // false면 answers/me 응답에 recommendCount를 넣지 않는다(#39 배포 전 백엔드 흉내)
    myRecommendCount: true,
    // 'METHOD 경로' -> 응답 전에 기다릴 ms(불러오는 중 화면 시험용)
    delays: {},
    // 닉네임 중복 확인(GET /users/me/nickname/check)이 "사용 중"으로 답할 닉네임
    takenNicknames: [],
    // 닉네임 값 -> 중복 확인 응답 전에 기다릴 ms(늦은 응답 시험용, delays는 경로 단위라 값을 가리지 못한다)
    checkDelays: {},
    // 켜면 내 정보 경로를 백엔드 규칙(deeps-server users.controller)대로 흉내 낸다.
    // 닉네임 저장(PATCH /users/me/nickname)은 user.nickname을 바꾸고 바뀐 사용자를 돌려주며,
    // 다른 사람이 쓰는 닉네임(takenNicknames, 내 지금 닉네임 제외)이면 409 "이미 사용 중인 닉네임입니다.".
    // 탈퇴(DELETE /users/me)는 { message: '회원 탈퇴가 완료되었습니다.' }이고 세션(redis·토큰)을 지운다. errors·failures·mutations가 있으면 그쪽이 먼저다.
    usersBackend: false,
    // 이슈 #194: 켜면 로그아웃(POST /auth/logout)이 받은 refresh token 하나만, 탈퇴(DELETE /users/me)가 모든
    // refresh token을 폐기한다(deeps-server auth.service). 세션 저장소와 이미 발급한 access token은 건드리지 않는다.
    authRevokes: false,
    // 이슈 #194: 켜면 갱신할 때마다 다른 새 refresh token을 준다(실제 백엔드처럼). 이름은 '<등록한 새 토큰>~<순번>'.
    uniqueRotation: false,
    rotations: 0,
    // Upstash 실패: { commands: ['get'], mode: 'http' | 'command' | 'invalid' | 'drop' }
    redisFailure: null,
    // 이번 주 학습 리포트(#168). 대상 문제 수·완료 수·이어갈 스터디 id(없으면 null). 기본은 대상 0개(배너 없음).
    // 경로와 응답 모양은 아래 WEEKLY_REPORT_PATH·weeklyReportBody 한 곳에서만 정한다.
    // 이슈 #172: 백엔드는 "이번 주 마감"이 아니라 "마감 전인 모든 대상 문제"를 센다. 응답 모양이 같고 이 가짜는
    // 계산하지 않고 정해 둔 수를 그대로 돌려주므로 바꿀 것이 없다.
    weeklyReport: { total: 0, completed: 0, nextStudyId: null },
    // 리포트 요청 실패: 상태 코드 또는 'drop'(연결 끊기). null이면 성공
    weeklyReportFailure: null,
    // 리포트 응답 전에 기다릴 ms(늦은 응답 시험용)
    weeklyReportDelay: 0,
    // 켜면 문제 유형·정답·자동 채점 필드(#170, deeps-server#45)를 응답에 넣고 유형별 답변 본문을 받는다.
    // 끄면(기본) 응답에 그 필드가 없는 옛 백엔드처럼 굴고 답변은 { content }만 받는다(완료 조건 21).
    // 출제·수정 본문의 유형 필드 검사는 켜고 끔과 관계없이 한다. 모양은 support/quiz-shape.mjs 한 곳에 있다.
    quizTypes: false,
    // 이슈 #176(3-4) 코인·월간 퀘스트(deeps-server#50). 모양은 support/coin-shape.mjs 한 곳에 있다.
    // 켜면 출제·첫 답변 응답에 coinReward를 넣고 잔액(user.coinBalance)·퀘스트·내역을 늘리며, 출제자 자기 문제 답변은 403이다.
    // 퀘스트(GET /users/me/quests)·내역(GET /users/me/coin-transactions)도 켰을 때만 답한다.
    // 끄면(기본) 보상 필드가 없고 두 경로는 404(그 API가 없는 옛 백엔드 흉내, 완료 조건 11·16). 잔액은 user에 coinBalance를 넣을 때만 나온다.
    coins: false,
    // 퀘스트 상태(coin-shape questState). null이면 이번 달 0회
    quests: null,
    // 코인 내역 [{ id, amount, balanceAfter, reason, createdAt, seq? }] (순서 무관, 응답은 새것부터)
    coinTransactions: [],
    // 이슈 #178(3-5) 마감 후 풀기·힌트(deeps-server#52). 모양은 support/late-hint-shape.mjs 한 곳에 있다.
    // 켜면: 상세에 hints·lateChoice를 넣고 공개 뒤 열람 자격이 없으면 해설·정답·결과를 가린다. 멤버 답변·추천은 403,
    // 답변 항목에 lateSolved, 마감 후 선택(POST …/late-choice)·힌트 구매(POST …/hints/:hintId/open), 출제·수정 hints 규칙.
    // 끄면(기본) 옛 백엔드(hint 한 칸, 모달 없음). 출제·수정 본문의 hints는 켜고 끔과 관계없이 받아 첫 글을 옛 hint로 둔다.
    lateHints: false,
    // { [deepsId]: [{ id, versions: string[] }] }
    hints: {},
    // { [hintId]: { [userId]: 산 판 번호(1부터) } }
    hintPurchases: {},
    // { [deepsId]: { [userId]: 'SOLVE' | 'VIEW_ANSWER' } }
    lateChoices: {},
    // 켜면 선택·구매 응답에서 balance를 뺀다(조건 31: 잔액이 없으면 내 정보를 다시 읽음)
    lateOmitBalance: false,
    // 이슈 #180(3-6) 답변 댓글·답글(deeps-server#54). 모양은 support/comment-shape.mjs 한 곳에 있다.
    // 켜면: 멤버 답변·내 답변 항목에 commentCount(문제 목록 수치는 PM 결정 2026-12-15로 뺐다),
    // 댓글 목록(GET …/comments)·작성(POST …/answers/:answerId/comments)·삭제(DELETE …/comments/:commentId)를 백엔드 규칙대로 흉내 낸다.
    // 끄면(기본) 수치 필드가 없는 옛 백엔드(조건 26). 댓글 경로는 따로 흉내 내지 않는다(기본 응답).
    answerComments: false,
    // { [deepsId]: [{ id, answerId, authorId, author, parentId, content, deletedAt, createdAt }] }
    comments: {},
    // { [deepsId]: 출제자 userId }. 없으면 상세 isCreatedByMe면 나, 아니면 null
    deepsCreatorIds: {},
    // 이슈 #182(백엔드 deeps-server#56) 스터디 읽기 멤버 확인. 백엔드 assertStudyMember와 같은 상태·문구.
    // studyAccess: { [studyId]: 'nonMember' | 'missing' | 'archived' }. 없으면 멤버다.
    // 표가 있으면 스터디 상세(GET /studies/:id)는 언제나 확인한다(백엔드가 이미 확인하던 곳).
    // studyReadAuth를 켜면 문제 목록(GET /studies/:id/deeps)·멤버 목록(GET /studies/:id/members)도 확인한다.
    // 끄면(기본) 두 목록은 확인 없이 응답한다(#56 전 옛 백엔드). 참여(POST /studies/:id/members)는 nonMember를 지운다.
    studyReadAuth: false,
    studyAccess: {},
    // 이슈 #183(3-7) 스터디 풀이 탭: 내가 이 스터디에 낸 답변 목록(deeps-server#57). 모양은 support/my-answers-shape.mjs.
    // 켜면 GET /studies/:id/answers/me를 쿼리 확인·멤버 확인(studyAccess)·정렬·커서대로 흉내 낸다.
    // 끄면(기본) 그 API가 없는 옛 백엔드처럼 Nest 기본 404. errors·delays가 있으면 그쪽이 먼저다(경로 키는 쿼리 없이).
    myAnswersList: false,
    // { [studyId]: 응답 항목[] } (순서 무관)
    myAnswers: {},
    // 이슈 #188(3-8) 내 학습: 내가 답한 문제·낸 문제 목록과 문제 하나(deeps-server#60). 모양은 support/my-learning-shape.mjs.
    // 켜면 GET /users/me/learning(kind·limit·cursor 확인, 정렬·커서)과 GET /users/me/learning/deeps/:id(UUID 확인, 없으면 404)를 흉내 낸다.
    // 끄면(기본) 그 API가 없는 옛 백엔드처럼 Nest 기본 404. errors·delays가 있으면 그쪽이 먼저다(경로 키는 쿼리 없이).
    myLearning: false,
    // { answered: 항목[], created: 항목[] } (순서 무관)
    learning: { answered: [], created: [] },
    // { [deepsId]: 문제 하나 응답 }
    learningDeeps: {},
    // 이슈 #190(3-9) 프로필 이미지 올리기·지우기(deeps-server#62). 모양은 support/profile-image-shape.mjs 한 곳에 있다.
    // 켜면: GET /users/me에 imageEditable: true, PUT·DELETE /users/me/image가 user.image를 바꾼다(형식·크기·파일 수 400).
    // 끄면(기본) 신호가 없는 옛 백엔드(조건 20)이고 두 경로는 Nest 기본 404. errors·delays·failures가 있으면 그쪽이 먼저다.
    imageEditable: false,
    // 성공한 올리기 수(새 주소 번호)
    imageUploads: 0,
    // 이슈 #192(3-10) 스터디 탐색과 "탐색에 공개"(deeps-server#64). 모양과 아래 상태의 뜻은 support/explore-shape.mjs 한 곳에 있다.
    // 켜면: GET /explore/studies(검색·커서·400), GET /users/me에 exploreSupported: true, GET·PATCH /studies/:id에 exploreVisible,
    // 만들기·수정의 exploreVisible 확인(boolean, 비밀번호와 함께 보낼 수 있음). 끄면(기본) 지금 운영 백엔드처럼 목록 404·신호 없음·모르는 필드 400.
    explore: false,
    exploreStudies: [],
    exploreOmit: [],
    exploreDelays: {},
    exploreOverlap: 0,
    // 이슈 #203(3-11) 연속 학습·복구·배지(백엔드 3-11). 모양은 support/streak-shape.mjs 한 곳에 있다.
    // 켜면: GET /users/me/streak, POST /users/me/streak/recovery(잔액 10코인, 원장 STREAK_RECOVERY), GET /users/me/badges,
    // PUT /users/me/badges/pinned를 흉내 낸다. 끄면(기본) 그 API가 없는 옛 백엔드처럼 Nest 기본 404.
    // errors·delays·failures가 있으면 그쪽이 먼저다(경로 키는 쿼리 없이).
    streakApi: false,
    // { state: 'ACTIVE'|'RECOVERABLE'|'NONE', days, recoverableUntil?, recoveredDays?(복구 뒤 일수, 없으면 days + 1) }
    streak: { state: 'NONE', days: 0 },
    // { earned: { [BadgeCode]: awardedAt ISO }, pinned: BadgeCode | null }
    badges: { earned: {}, pinned: null },
    // 이슈 #206(3-12a) 닉네임 컬러(백엔드 3-12). 모양은 support/cosmetics-shape.mjs 한 곳에 있다.
    // 켜면: GET /users/me/cosmetics, PUT …/nickname-color, PUT …/theme, POST …/purchase(잔액 1·5코인, 원장 NICKNAME_COLOR_PURCHASE·THEME_PURCHASE)를 흉내 낸다.
    // 끄면(기본) 그 API가 없는 옛 백엔드처럼 Nest 기본 404. 적용·구매는 state.user.nicknameColor·serviceTheme도 바꾼다.
    cosmeticsApi: false,
    // { color: { selected: 코드|null, owned: [코드] }, theme: { selected: 코드, owned: [코드] } }
    cosmetics: emptyCosmetics(),
    // 이슈 #217(3-13) 코인 현상금(백엔드 deeps-server#83). 모양은 support/bounty-shape.mjs 한 곳에 있다.
    // 켜면: 출제 본문 bounty(객관식·O/X, 난이도 1~5, 베팅 = 2 × 난이도, 출제 보상 전 잔액 부족이면 409),
    // 수정 본문 bounty 400·현상금 문제의 주관식·코드 변경 400, 참여(POST …/bounty/join), 참여 전 답변 403을 흉내 낸다.
    // 끄면(기본) 옛 백엔드: 출제·수정 본문의 bounty는 모르는 필드 400, 참여 경로는 Nest 기본 404.
    // 상세·목록 응답의 bounty는 켜고 끔과 관계없이 테스트가 responses에 넣은 값을 그대로 준다(없으면 칸 없음).
    bountyApi: false,
    // 이슈 #224 의견 보내기·관리자 의견함(백엔드 deeps-server#89). 모양은 support/feedback-shape.mjs 한 곳에 있다.
    // 켜면: POST /feedback, 관리자(user.isAdmin === true)만 GET /admin/feedback·PATCH /admin/feedback/:id(아니면 404)를 흉내 낸다.
    // 끄면(기본) 그 API가 없는 옛 백엔드처럼 셋 다 Nest 기본 404. errors·delays·failures가 있으면 그쪽이 먼저다(경로 키는 쿼리 없이).
    feedbackApi: false,
    // [{ id, kind, content, pagePath, createdAt, checkedAt, author: { nickname } | null }] (순서 무관)
    feedback: [],
});
let state = initialState();

// ─── 이번 주 학습 리포트(#168) ─────────────────────────────────
// 백엔드 API가 아직 없어 경로와 응답 모양을 QA가 임시로 정했다(팀장 확인 필요).
// 백엔드가 정해지면 이 두 곳만 바꾼다. 테스트는 state.weeklyReport의 세 값(total·completed·nextStudyId)만 쓴다.
const WEEKLY_REPORT_PATH = '/users/me/weekly-report';
const weeklyReportBody = ({ total, completed, nextStudyId }) => ({
    totalCount: total,
    completedCount: completed,
    nextStudyId,
});

async function readBody(req) {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks);
    // #190: 파일은 원문 대신 칸 이름·크기·해시로 기록한다(4MB 파일, 글로 바꾸면 깨지는 바이트)
    const contentType = req.headers['content-type'] ?? '';
    if (/^multipart\/form-data/i.test(contentType)) return multipartSummary(raw, contentType);
    const text = raw.toString('utf8');
    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
}

function sendEmpty(res, status) {
    res.writeHead(status);
    res.end();
}

/** PATCH /studies/:id/host 성공: 같은 스터디의 GET 응답(상세·미리보기·멤버)을 새 방장 기준으로 바꾼다. */
function applyHostChange(studyId, nextHostId) {
    for (const key of [`/studies/${studyId}`, `/studies/${studyId}/preview`]) {
        const detail = state.responses[key];
        if (detail && typeof detail === 'object') {
            state.responses[key] = { ...detail, hostId: nextHostId, isHost: false };
        }
    }
    state.studies = state.studies.map((s) =>
        s && s.id === studyId ? { ...s, hostId: nextHostId, isHost: false } : s,
    );
    const list = state.responses[`/studies/${studyId}/members`];
    if (Array.isArray(list)) {
        state.responses[`/studies/${studyId}/members`] = list.map((m) => ({ ...m, isHost: m.id === nextHostId }));
    }
}

/** DELETE /studies/:id/members/:userId 성공: 멤버 목록에서 빼고 현재 인원을 줄인다. */
function applyKick(studyId, userId) {
    const list = state.responses[`/studies/${studyId}/members`];
    if (!Array.isArray(list)) return;
    const next = list.filter((m) => m.id !== userId);
    state.responses[`/studies/${studyId}/members`] = next;
    for (const key of [`/studies/${studyId}`, `/studies/${studyId}/preview`]) {
        const detail = state.responses[key];
        if (detail && typeof detail === 'object') {
            state.responses[key] = { ...detail, currentMemberCount: next.length };
        }
    }
}

const DAY_MS = 24 * 60 * 60 * 1000;
const KST_MS = 9 * 60 * 60 * 1000;
/** 시각(ms)의 한국 시간 날짜 YYYY-MM-DD */
const kstDate = (ms) => new Date(ms + KST_MS).toISOString().slice(0, 10);
const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const nest = (status, message) => ({
    status,
    body: { statusCode: status, message, error: status === 403 ? 'Forbidden' : status === 404 ? 'Not Found' : 'Bad Request' },
});
/** #182 백엔드 assertStudyMember 문구 */
const STUDY_NOT_FOUND = '존재하지 않는 스터디입니다.';
const STUDY_NOT_MEMBER = '스터디 멤버만 이용할 수 있습니다.';

/** #182 스터디 읽기 멤버 확인. 거절이면 Nest 오류, 통과면 null */
function studyReadDenial(call) {
    const access = state.studyAccess ?? {};
    const m = call.path.match(/^\/studies\/([^/]+)(\/deeps|\/members)?$/);
    if (!m || call.method !== 'GET' || !(m[1] in access)) return null;
    if (m[2] && !state.studyReadAuth) return null;
    if (access[m[1]] === 'missing' || access[m[1]] === 'archived') return nest(404, STUDY_NOT_FOUND);
    if (access[m[1]] === 'nonMember') return nest(403, STUDY_NOT_MEMBER);
    return null;
}

const DEEPS_FIELDS = ['title', 'description', 'deadline', 'durationSeconds', 'hint', 'hints', 'solution', ...DEEPS_TYPE_KEYS];

/** 생성·수정 본문 확인(DTO). 문제가 있으면 Nest 오류, 없으면 null */
function checkDeepsBody(body) {
    if (!body || typeof body !== 'object') return nest(400, 'fake: 본문이 없습니다.');
    const extra = Object.keys(body).filter((k) => !DEEPS_FIELDS.includes(k));
    if (extra.length > 0) return nest(400, `fake: property ${extra[0]} should not exist`);
    const hasDeadline = body.deadline !== undefined;
    const hasDuration = body.durationSeconds !== undefined;
    if (hasDeadline === hasDuration) return nest(400, 'fake: deadline과 durationSeconds 중 하나만 보내야 합니다.');
    if (hasDeadline) {
        const ok = typeof body.deadline === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.deadline)
            && new Date(`${body.deadline}T00:00:00Z`).toISOString().slice(0, 10) === body.deadline;
        if (!ok) return nest(400, 'fake: deadline 형식이 아닙니다.');
    }
    for (const key of ['title', 'description', 'solution']) {
        if (typeof body[key] !== 'string' || body[key].length === 0) return nest(400, `fake: ${key}가 없습니다.`);
    }
    const typeError = checkDeepsTypeBody(body);
    if (typeError) return nest(400, typeError);
    return null;
}

/** deadline 범위: 한국 시간 오늘 ~ min(오늘+6일, 스터디 종료일) */
function checkDeadlineRange(deadline, study) {
    const today = kstDate(Date.now());
    let end = addDays(today, 6);
    if (study && typeof study.endDate === 'string' && study.endDate < end) end = study.endDate;
    if (deadline < today || deadline > end) {
        return nest(400, `마감 날짜는 ${today}부터 ${end}까지 선택할 수 있습니다.`);
    }
    return null;
}

const deadlineAt = (deadline) => new Date(`${deadline}T23:59:59.999+09:00`).toISOString();

function sendError(res, error) {
    return send(res, error.status, error.body);
}

/** POST /studies/:s/deeps (deeps-server #37 규칙) */
function createDeeps(studyId, call, res) {
    const study = state.responses[`/studies/${studyId}`];
    if (!study) return sendError(res, nest(404, '스터디를 찾을 수 없습니다.'));
    if (study.status === 'BEFORE_START') return sendError(res, nest(403, '시작 전인 스터디에는 문제를 출제할 수 없습니다.'));
    if (study.status === 'ENDED') return sendError(res, nest(403, '종료된 스터디에는 문제를 출제할 수 없습니다.'));
    // #217: 현상금 흉내가 켜져 있으면 bounty 칸을 따로 검사한다(꺼져 있으면 모르는 필드 400)
    let bounty = null;
    let checked = call.body;
    if (state.bountyApi && call.body && typeof call.body === 'object' && 'bounty' in call.body) {
        const { bounty: _b, ...rest } = call.body;
        void _b;
        checked = rest;
    }
    const invalid = checkDeepsBody(checked);
    if (invalid) return sendError(res, invalid);
    if (state.bountyApi) {
        const out = checkCreateBounty(call.body);
        if (out.error) return sendError(res, nest(400, out.error));
        bounty = out.bounty;
        if (bounty && (state.user?.coinBalance ?? 0) < betOf(bounty.difficulty)) {
            return send(res, 409, { statusCode: 409, message: BOUNTY_MSG.low, error: 'Conflict' });
        }
    }
    const body = checked;
    // #178: hints(문자열 배열) 또는 옛 hint
    const created = createHints(body);
    if (created.error) return sendError(res, nest(400, created.error));
    let expiredAt;
    if (body.deadline !== undefined) {
        const out = checkDeadlineRange(body.deadline, study);
        if (out) return sendError(res, out);
        expiredAt = deadlineAt(body.deadline);
    } else {
        expiredAt = new Date(Date.now() + body.durationSeconds * 1000).toISOString();
    }
    const listKey = `/studies/${studyId}/deeps`;
    const list = Array.isArray(state.responses[listKey]) ? state.responses[listKey] : [];
    const id = `deeps-new-${list.length + 1}`;
    const createdAt = new Date().toISOString();
    const nickname = state.user?.nickname ?? 'tester';
    state.responses[`/studies/${studyId}/deeps/${id}`] = {
        id,
        title: body.title,
        description: body.description,
        durationSeconds: Math.max(1, Math.ceil((Date.parse(expiredAt) - Date.now()) / 1000)),
        createdAt,
        expiredAt,
        hint: created.list[0] ?? null,
        myAnswerStatus: 'NOT_SUBMITTED',
        isCreatedByMe: true,
        hasAnswers: false,
        creator: { nickname },
        explanation: body.solution,
        ...(state.quizTypes ? storedType(body) : {}),
        ...(state.bountyApi
            ? {
                  bounty: bounty
                      ? { difficulty: bounty.difficulty, prize: betOf(bounty.difficulty), participantCount: 0, joined: false, settled: false, winnerCount: null, myPrize: null, refunded: null }
                      : null,
              }
            : {}),
    };
    state.responses[`/studies/${studyId}/deeps/${id}/answers`] = [];
    state.hints = { ...state.hints, [id]: created.list.map((t, i) => ({ id: `${id}-hint-${i + 1}`, versions: [t] })) };
    state.failures[`/studies/${studyId}/deeps/${id}/answers/me`] = 404;
    state.responses[listKey] = [
        ...list,
        {
            id,
            title: body.title,
            creator: { nickname, profileImageUrl: '' },
            createdAt,
            expiredAt,
            isSubmitted: false,
            isCreator: true,
            submittedCount: 0,
            ...(state.quizTypes ? { type: storedType(body).type, myResult: null } : {}),
            ...(state.bountyApi ? { bounty: bounty ? { difficulty: bounty.difficulty, prize: betOf(bounty.difficulty), participantCount: 0 } : null } : {}),
        },
    ];
    const reward = coinRewardFor('CREATE');
    if (bounty) {
        // 베팅 차감(출제 보상 뒤 최종 잔액이 coinReward.balance)
        const bet = betOf(bounty.difficulty);
        const balance = (state.user?.coinBalance ?? 0) - bet;
        state.user = { ...(state.user ?? {}), coinBalance: balance };
        const tx = state.coinTransactions;
        state.coinTransactions = [...tx, { id: `tx-${tx.length + 1}`, amount: -bet, balanceAfter: balance, reason: BOUNTY_REASON.BET, createdAt: new Date().toISOString(), seq: tx.length + 1 }];
        if (reward.coinReward) reward.coinReward = { ...reward.coinReward, balance };
        return send(res, 201, { id, title: body.title, expiredAt, ...reward, bounty: { difficulty: bounty.difficulty, prize: bet } });
    }
    return send(res, 201, { id, title: body.title, expiredAt, ...reward, ...(state.bountyApi ? { bounty: null } : {}) });
}

/** PATCH /studies/:s/deeps/:q (deeps-server #37 규칙) */
function updateDeeps(studyId, deepsId, call, res) {
    const key = `/studies/${studyId}/deeps/${deepsId}`;
    const detail = state.responses[key];
    if (!detail) return sendError(res, nest(404, '딥스를 찾을 수 없습니다.'));
    if (!detail.isCreatedByMe) return sendError(res, nest(403, '본인이 출제한 딥스만 수정할 수 있습니다.'));
    if (Date.parse(detail.expiredAt) <= Date.now()) return sendError(res, nest(403, '제한 시간이 종료된 딥스는 수정할 수 없습니다.'));
    if (detail.hasAnswers) return sendError(res, nest(403, '이미 답변이 제출된 딥스는 수정할 수 없습니다.'));
    if (state.bountyApi) {
        const bountyError = checkPatchBounty(detail, call.body);
        if (bountyError) return sendError(res, nest(400, bountyError));
    }
    const invalid = checkDeepsBody(call.body);
    if (invalid) return sendError(res, invalid);
    const body = call.body;
    let { expiredAt } = detail;
    if (body.deadline !== undefined && body.deadline !== kstDate(Date.parse(detail.expiredAt))) {
        const out = checkDeadlineRange(body.deadline, state.responses[`/studies/${studyId}`]);
        if (out) return sendError(res, out);
        expiredAt = deadlineAt(body.deadline);
    }
    // #178: 힌트 규칙(산 힌트 삭제 409·비우기 400이면 문제 전체를 저장하지 않음)
    let seq = 0;
    const hintsOut = updateHints(state.hints[deepsId] ?? [], body, state.hintPurchases, () => `${deepsId}-hint-new-${Date.now()}-${++seq}`);
    if (hintsOut.status) return sendError(res, nest(hintsOut.status, hintsOut.message));
    state.hints = { ...state.hints, [deepsId]: hintsOut.next };
    const firstHint = hintsOut.next[0] ? hintsOut.next[0].versions[hintsOut.next[0].versions.length - 1] : null;
    const next = {
        ...detail,
        title: body.title,
        description: body.description,
        hint: body.hints !== undefined || body.hint !== undefined ? firstHint : (detail.hint ?? null),
        explanation: body.solution,
        expiredAt,
        ...(state.quizTypes ? storedType(body) : {}),
    };
    state.responses[key] = next;
    const listKey = `/studies/${studyId}/deeps`;
    if (Array.isArray(state.responses[listKey])) {
        state.responses[listKey] = state.responses[listKey].map((q) =>
            q && q.id === deepsId ? { ...q, title: body.title, expiredAt } : q,
        );
    }
    return send(res, 200, { id: deepsId, title: body.title, expiredAt });
}

// ─── 답변(deeps-server answers.service 흉내) ─────────────────────
const REVEAL_WAIT_MS = 30_000;
const GRACE_MS = 2_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const me = () => state.user?.id ?? 'user-1';
const answersOf = (deepsId) => (Array.isArray(state.answers[deepsId]) ? state.answers[deepsId] : []);
const byCreatedAt = (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt);

/**
 * 공개 시점 = 마감 + 제출 여유 2초(제출·수정이 막히는 시각). 해설·정답·결과·비출제자 멤버 답변·추천·awaitReveal 모두
 * 이 시각이다(deeps-server#45, 팀장 전달 2026-12-09). 출제자의 문제 수정 마감은 expiredAt 그대로다.
 */
const revealAt = (expiredAt) => Date.parse(expiredAt) + GRACE_MS;

/**
 * 공개 시점 30초 이내면 공개 시점까지 기다린다(waitIfCloseToDeadline(getRevealTime)).
 * Node 타이머는 Date.now() 기준으로 1ms쯤 일찍 깰 수 있어(실측 300번 중 28~43번), 깬 뒤 revealed()가 거짓이면
 * 결과·해설 없는 상세가 나간다(#179 CI quiz-types 15 한 번 실패). 그래서 공개 시점을 넘길 때까지 다시 잔다.
 */
async function waitIfClose(expiredAt) {
    const at = revealAt(expiredAt);
    if (at - Date.now() > REVEAL_WAIT_MS) return;
    while (Date.now() < at) await sleep(Math.max(1, at - Date.now()));
}

/** 답변이 바뀌면 저장된 상세의 hasAnswers도 맞춘다(문제 수정 흉내 deepsBackend가 본다). */
function syncHasAnswers(studyId, deepsId) {
    const key = `/studies/${studyId}/deeps/${deepsId}`;
    const detail = state.responses[key];
    if (detail && typeof detail === 'object') {
        state.responses[key] = { ...detail, hasAnswers: answersOf(deepsId).length > 0 };
    }
}

/** 답변 본문 검사: 유형 흉내가 켜져 있으면 유형별(#45), 아니면 { content }만 */
function checkAnswer(detail, body) {
    if (!state.quizTypes) return checkContent(body);
    const message = checkAnswerBody(rawOf(detail), body);
    return message ? nest(400, message) : null;
}

/** 저장할 답변 값 */
function answerValues(detail, body) {
    return state.quizTypes ? answerFromBody(rawOf(detail), body) : { content: body.content };
}

function checkContent(body) {
    const content = body && typeof body === 'object' ? body.content : undefined;
    if (typeof content !== 'string' || content.length === 0) return nest(400, 'fake: content가 없습니다.');
    if (content.length > 10000) return nest(400, 'fake: content는 10000자 이하여야 합니다.');
    const extra = Object.keys(body).filter((k) => k !== 'content');
    if (extra.length > 0) return nest(400, `fake: property ${extra[0]} should not exist`);
    return null;
}

// ─── #178 마감 후 풀기·힌트(late-hint-shape.mjs) ─────────────────
const choiceOf = (deepsId, userId = me()) => state.lateChoices?.[deepsId]?.[userId];
const canSee = (deepsId, isCreator, answered) => lateEntitled({ isCreator, answered, choice: choiceOf(deepsId) });
const lateSolvedField = (deepsId, answer) =>
    state.lateHints ? { lateSolved: state.lateChoices?.[deepsId]?.[answer.authorId] === CHOICE.SOLVE } : {};

function chargeMe(amount, reason) {
    const out = charge({ balance: state.user?.coinBalance ?? 0, transactions: state.coinTransactions }, amount, reason);
    if (!out) return false;
    state.user = { ...(state.user ?? {}), coinBalance: out.balance };
    state.coinTransactions = out.transactions;
    return true;
}
const balanceField = () => (state.lateOmitBalance ? {} : { balance: state.user?.coinBalance ?? 0 });

/** POST …/late-choice, POST …/hints/:hintId/open. 맡으면 true */
function lateRoute(call, res) {
    if (call.method !== 'POST') return false;
    const choiceM = call.path.match(LATE_CHOICE_RE);
    const openM = call.path.match(HINT_OPEN_RE);
    if (!choiceM && !openM) return false;
    const [, studyId, deepsId] = choiceM ?? openM;
    const detail = state.responses[`/studies/${studyId}/deeps/${deepsId}`];
    if (!detail || typeof detail !== 'object') {
        sendError(res, nest(404, LATE_MSG.noDeeps));
        return true;
    }
    const fail = (status, message) => {
        sendError(res, nest(status, message));
        return true;
    };
    const ok = (body) => {
        send(res, 200, body);
        return true;
    };
    const userId = me();
    const isCreator = Boolean(detail.isCreatedByMe);
    const answered = answersOf(deepsId).some((a) => a.authorId === userId);
    const revealed = Date.now() >= revealAt(detail.expiredAt);
    if (choiceM) {
        const choice = call.body?.choice;
        if (choice !== CHOICE.SOLVE && choice !== CHOICE.VIEW_ANSWER) {
            sendError(res, nest(400, 'fake: choice는 SOLVE 또는 VIEW_ANSWER입니다.'));
            return true;
        }
        if (isCreator) return fail(403, LATE_MSG.ownQuiz);
        if (!revealed) return fail(403, LATE_MSG.beforeReveal);
        if (answered) return fail(409, LATE_MSG.alreadyAnswered);
        const before = choiceOf(deepsId);
        if (before === choice) return ok({ choice, charged: 0, ...balanceField() });
        if (before) return fail(409, LATE_MSG.alreadyChosen);
        if (choice === CHOICE.SOLVE && !chargeMe(COST.SOLVE, LATE_REASON.LATE_SOLVE)) {
            sendError(res, nest(409, LATE_MSG.insufficient));
            return true;
        }
        state.lateChoices = { ...state.lateChoices, [deepsId]: { ...(state.lateChoices[deepsId] ?? {}), [userId]: choice } };
        send(res, 200, { choice, charged: choice === CHOICE.SOLVE ? COST.SOLVE : 0, ...balanceField() });
        return true;
    }
    const hintId = openM[3];
    const list = state.hints[deepsId] ?? [];
    const index = list.findIndex((h) => h.id === hintId);
    if (index < 0) return fail(404, LATE_MSG.noHint);
    const h = list[index];
    let charged = 0;
    const already = state.hintPurchases[hintId]?.[userId] !== undefined;
    if (!isCreator && !revealed && !already) {
        if (!chargeMe(COST.HINT, LATE_REASON.HINT_OPEN)) return fail(409, LATE_MSG.insufficient);
        charged = COST.HINT;
        state.hintPurchases = { ...state.hintPurchases, [hintId]: { ...(state.hintPurchases[hintId] ?? {}), [userId]: h.versions.length } };
    }
    const hint = hintItem(h, index, { userId, isCreator, revealed, purchases: state.hintPurchases });
    send(res, 200, { hint, charged, ...balanceField() });
    return true;
}

// ─── #180 답변 댓글(comment-shape.mjs) ──────────────────────────
const commentsOf = (deepsId) => (Array.isArray(state.comments?.[deepsId]) ? state.comments[deepsId] : []);
const commentCountField = (deepsId, answer, revealed) =>
    state.answerComments ? { commentCount: answerCommentCount(commentsOf(deepsId), answer.answerId, revealed) } : {};
function creatorIdOf(deepsId, detail) {
    if (state.deepsCreatorIds && deepsId in state.deepsCreatorIds) return state.deepsCreatorIds[deepsId];
    return detail.isCreatedByMe ? me() : null;
}

/** GET …/comments, POST …/answers/:answerId/comments, DELETE …/comments/:commentId. 맡으면 true */
async function commentsRoute(call, res) {
    const listM = call.method === 'GET' ? call.path.match(COMMENT_LIST_RE) : null;
    const createM = call.method === 'POST' ? call.path.match(COMMENT_CREATE_RE) : null;
    const deleteM = call.method === 'DELETE' ? call.path.match(COMMENT_DELETE_RE) : null;
    if (!listM && !createM && !deleteM) return false;
    const fail = (status, message) => {
        sendError(res, nest(status, message));
        return true;
    };
    // DTO 검사가 먼저다(ValidationPipe)
    if (createM) {
        const invalid = checkCreateBody(call.body);
        if (invalid) return fail(400, invalid);
    }
    const [, studyId, deepsId] = listM ?? createM ?? deleteM;
    const detail = state.responses[`/studies/${studyId}/deeps/${deepsId}`];
    if (!detail || typeof detail !== 'object') return fail(404, COMMENT_MSG.noDeeps);
    const userId = me();
    const isCreator = Boolean(detail.isCreatedByMe);
    const revealed = () => Date.now() >= revealAt(detail.expiredAt);
    const allowed = () =>
        lateEntitled({ isCreator, answered: answersOf(deepsId).some((a) => a.authorId === userId), choice: choiceOf(deepsId) });
    const creatorId = creatorIdOf(deepsId, detail);

    if (listM) {
        // 30초보다 많이 남았으면 바로 403, 이내면 공개 시점까지 기다린다(waitUntilRevealed)
        if (revealAt(detail.expiredAt) - Date.now() > REVEAL_WAIT_MS) return fail(403, COMMENT_MSG.readBeforeReveal);
        await waitIfClose(detail.expiredAt);
        if (!allowed()) return fail(403, COMMENT_MSG.needChoice);
        send(res, 200, commentListBody(commentsOf(deepsId), creatorId, userId));
        return true;
    }

    if (createM) {
        const answerId = createM[3];
        if (!answersOf(deepsId).some((a) => a.answerId === answerId)) return fail(404, COMMENT_MSG.answerNotFound);
        const content = call.body.content.trim();
        if (!revealed()) return fail(403, COMMENT_MSG.writeBeforeReveal);
        if (!allowed()) return fail(403, COMMENT_MSG.needChoice);
        const parentId = call.body.parentId ?? null;
        if (parentId !== null) {
            const parent = commentsOf(deepsId).find((c) => c.id === parentId);
            if (!parent || parent.answerId !== answerId || parent.deletedAt) return fail(404, COMMENT_MSG.parentNotFound);
            if (parent.parentId !== null) return fail(400, COMMENT_MSG.replyToReply);
        }
        const row = {
            id: randomUUID(),
            answerId,
            authorId: userId,
            author: { nickname: state.user?.nickname ?? 'tester', image: state.user?.image ?? '' },
            parentId,
            content,
            deletedAt: null,
            createdAt: new Date().toISOString(),
        };
        state.comments = { ...state.comments, [deepsId]: [...commentsOf(deepsId), row] };
        send(res, 201, commentView(row, creatorId, userId));
        return true;
    }

    const commentId = deleteM[3];
    if (!revealed()) return fail(403, COMMENT_MSG.writeBeforeReveal);
    if (!allowed()) return fail(403, COMMENT_MSG.needChoice);
    const target = commentsOf(deepsId).find((c) => c.id === commentId);
    if (!target) return fail(404, COMMENT_MSG.commentNotFound);
    if (target.authorId !== userId) return fail(403, COMMENT_MSG.notMine);
    if (!target.deletedAt) {
        const deletedAt = new Date().toISOString();
        state.comments = {
            ...state.comments,
            [deepsId]: commentsOf(deepsId).map((c) => (c.id === commentId ? { ...c, deletedAt, content: '' } : c)),
        };
    }
    sendEmpty(res, 204);
    return true;
}

// ─── #183 스터디 내 답변 목록(my-answers-shape.mjs) ───────────────
function myAnswersRoute(studyId, call, res) {
    if (!state.myAnswersList) return send(res, 404, { statusCode: 404, message: `Cannot GET ${call.path}`, error: 'Not Found' });
    // 쿼리 확인(parseMyAnswersQuery)이 멤버 확인보다 먼저다(백엔드 listMyStudyAnswers 순서)
    const query = parseMyAnswersQuery(call.search);
    if (query.error) return sendError(res, nest(400, query.error));
    const access = state.studyAccess?.[studyId];
    if (access === 'missing' || access === 'archived') return sendError(res, nest(404, MY_ANSWERS_MSG.noStudy));
    if (access === 'nonMember') return sendError(res, nest(403, MY_ANSWERS_MSG.notMember));
    const items = Array.isArray(state.myAnswers?.[studyId]) ? state.myAnswers[studyId] : [];
    return send(res, 200, myAnswersPage(items, query.cursor, query.limit));
}

// ─── #188 내 학습(my-learning-shape.mjs) ──────────────────────────
function learningRoute(call, res) {
    if (!state.myLearning) return send(res, 404, { statusCode: 404, message: `Cannot GET ${call.path}`, error: 'Not Found' });
    if (call.path === LEARNING_PATH) {
        const query = parseLearningQuery(call.search);
        if (query.error) return sendError(res, nest(400, query.error));
        const items = Array.isArray(state.learning?.[query.kind]) ? state.learning[query.kind] : [];
        return send(res, 200, learningPage(items, query.cursor, query.limit));
    }
    const deepsId = call.path.match(LEARNING_DEEPS_RE)[1];
    if (!isNestUuid(deepsId)) return sendError(res, nest(400, LEARNING_MSG.uuid));
    const detail = state.learningDeeps?.[deepsId];
    if (!detail) return sendError(res, nest(404, LEARNING_MSG.notFound));
    return send(res, 200, detail);
}

// ─── #192 스터디 탐색(explore-shape.mjs) ─────────────────────────
const exploreOn = (part) => state.explore && !state.exploreOmit.includes(part);
async function exploreRoute(call, res) {
    if (!exploreOn('list')) return send(res, 404, { statusCode: 404, message: `Cannot GET ${call.path}`, error: 'Not Found' });
    const query = parseExploreQuery(call.search);
    if (query.error) return sendError(res, nest(400, query.error));
    const wait = state.exploreDelays[query.q];
    if (wait) await sleep(wait);
    return send(res, 200, explorePage(state.exploreStudies, query, state.exploreOverlap));
}
/** 스터디 상세·수정 응답에 공개 값을 더한다(저장된 값이 없으면 false) */
const withExplore = (detail) =>
    exploreOn('detail') && detail && typeof detail === 'object' ? { ...detail, exploreVisible: detail.exploreVisible ?? false } : detail;
/** 만들기·수정 본문의 공개 값 확인. 틀리면 Nest 400, 맞으면 null */
function exploreBodyError(call) {
    const patch = call.method === 'PATCH' && /^\/studies\/[^/]+$/.test(call.path);
    if (!patch && !(call.method === 'POST' && call.path === '/studies')) return null;
    const message = checkExploreVisible(call.body, { on: state.explore });
    return message ? nest(400, message) : null;
}

// ─── #203 연속 학습·복구·배지(streak-shape.mjs) ───────────────────
function streakRoute(call, res) {
    const notFound = () => send(res, 404, { statusCode: 404, message: `Cannot ${call.method} ${call.path}`, error: 'Not Found' });
    if (!state.streakApi) return notFound();
    if (call.method === 'GET' && call.path === STREAK_PATHS.streak) return send(res, 200, streakBody(state.streak));
    if (call.method === 'GET' && call.path === STREAK_PATHS.badges) return send(res, 200, badgesBody(state.badges));
    if (call.method === 'POST' && call.path === STREAK_PATHS.recovery) {
        const out = recover(state.streak, state.user?.coinBalance);
        if (out.status === 200) {
            state.streak = out.next;
            state.user = { ...(state.user ?? {}), coinBalance: out.balance };
            if (state.coins) {
                const tx = state.coinTransactions;
                state.coinTransactions = [
                    ...tx,
                    { id: `tx-${tx.length + 1}`, amount: -10, balanceAfter: out.balance, reason: STREAK_REASON, createdAt: new Date().toISOString(), seq: tx.length + 1 },
                ];
            }
        }
        return send(res, out.status, out.body);
    }
    if (call.method === 'PUT' && call.path === STREAK_PATHS.pinned) {
        const out = pin(state.badges, call.body);
        if (out.status === 200) state.badges = { ...state.badges, pinned: out.pinned };
        return send(res, out.status, out.body);
    }
    return notFound();
}
const STREAK_ROUTES = [
    ['GET', STREAK_PATHS.streak],
    ['POST', STREAK_PATHS.recovery],
    ['GET', STREAK_PATHS.badges],
    ['PUT', STREAK_PATHS.pinned],
];

// ─── #206 닉네임 컬러·서비스 테마(cosmetics-shape.mjs) ───────────────
function cosmeticsRoute(call, res) {
    const notFound = () => send(res, 404, { statusCode: 404, message: `Cannot ${call.method} ${call.path}`, error: 'Not Found' });
    if (!state.cosmeticsApi) return notFound();
    const syncUser = () => {
        state.user = { ...(state.user ?? {}), nicknameColor: state.cosmetics.color.selected, serviceTheme: state.cosmetics.theme.selected };
    };
    if (call.method === 'GET' && call.path === COSMETIC_PATHS.list) return send(res, 200, cosmeticsBody(state.cosmetics));
    if (call.method === 'PUT' && (call.path === COSMETIC_PATHS.color || call.path === COSMETIC_PATHS.theme)) {
        const out = applyCosmetic(state.cosmetics, call.path === COSMETIC_PATHS.color ? 'NICKNAME_COLOR' : 'THEME', call.body);
        if (out.next) {
            state.cosmetics = out.next;
            syncUser();
        }
        return send(res, out.status, out.body);
    }
    if (call.method === 'POST' && call.path === COSMETIC_PATHS.purchase) {
        const out = purchaseCosmetic(state.cosmetics, state.user?.coinBalance, call.body);
        if (out.next) {
            state.cosmetics = out.next;
            state.user = { ...(state.user ?? {}), coinBalance: out.balance };
            syncUser();
            if (state.coins && out.charged) {
                const tx = state.coinTransactions;
                state.coinTransactions = [
                    ...tx,
                    { id: `tx-${tx.length + 1}`, amount: -out.price, balanceAfter: out.balance, reason: out.reason, createdAt: new Date().toISOString(), seq: tx.length + 1 },
                ];
            }
        }
        return send(res, out.status, out.body);
    }
    return notFound();
}
// ─── #217 코인 현상금 참여(bounty-shape.mjs) ─────────────────────
function bountyRoute(studyId, deepsId, call, res) {
    if (!state.bountyApi) return send(res, 404, { statusCode: 404, message: `Cannot POST ${call.path}`, error: 'Not Found' });
    const key = `/studies/${studyId}/deeps/${deepsId}`;
    const detail = state.responses[key];
    if (!detail || typeof detail !== 'object') return sendError(res, nest(404, '존재하지 않는 딥스입니다.'));
    const out = joinBounty({ detail, balance: state.user?.coinBalance, now: Date.now() });
    if (out.status === 200 && out.charged) {
        state.responses[key] = { ...detail, bounty: out.nextBounty };
        state.user = { ...(state.user ?? {}), coinBalance: out.balance };
        const tx = state.coinTransactions;
        state.coinTransactions = [...tx, { id: `tx-${tx.length + 1}`, amount: -out.charged, balanceAfter: out.balance, reason: BOUNTY_REASON.ENTRY, createdAt: new Date().toISOString(), seq: tx.length + 1 }];
        const listKey = `/studies/${studyId}/deeps`;
        if (Array.isArray(state.responses[listKey])) {
            state.responses[listKey] = state.responses[listKey].map((q) =>
                q && q.id === deepsId && q.bounty ? { ...q, bounty: { ...q.bounty, participantCount: out.nextBounty.participantCount } } : q,
            );
        }
    }
    return send(res, out.status, out.body);
}

const COSMETIC_ROUTES = [
    ['GET', COSMETIC_PATHS.list],
    ['PUT', COSMETIC_PATHS.color],
    ['PUT', COSMETIC_PATHS.theme],
    ['POST', COSMETIC_PATHS.purchase],
];

/** #206: 테스트가 author에 넣은 nicknameColor(코드|null)를 그대로 내보낸다. 없으면 필드 없음(옛 백엔드) */
const nickColorField = (author) => (author && 'nicknameColor' in author ? { nicknameColor: author.nicknameColor } : {});

/** #176: 코인 흉내가 켜져 있으면 보상을 주고 { coinReward }를, 아니면 {}를 돌려준다 */
function coinRewardFor(kind) {
    if (!state.coins) return {};
    const out = grant(
        { balance: state.user?.coinBalance ?? 0, quests: state.quests, transactions: state.coinTransactions },
        kind,
    );
    state.user = { ...(state.user ?? {}), coinBalance: out.balance };
    state.quests = out.quests;
    state.coinTransactions = out.transactions;
    return { coinReward: out.coinReward };
}

/** 답변 흉내가 맡는 요청이면 응답하고 true, 아니면 false */
async function answersRoute(call, res) {
    const m = call.path.match(/^\/studies\/([^/]+)\/deeps\/([^/]+)(\/answers(?:\/(me|[^/]+\/like|[^/]+\/grade))?)?$/);
    if (!m || m[2] === 'images') return false;
    const [, studyId, deepsId, answersPart, sub] = m;
    const detail = state.responses[`/studies/${studyId}/deeps/${deepsId}`];
    if (!detail || typeof detail !== 'object') {
        sendError(res, nest(404, '존재하지 않는 딥스입니다.'));
        return true;
    }
    const userId = me();
    const list = answersOf(deepsId);
    const mine = list.find((a) => a.authorId === userId);
    const expiredMs = Date.parse(detail.expiredAt);
    const raw = rawOf(detail);
    const revealed = () => Date.now() >= revealAt(detail.expiredAt);

    // GET 상세
    if (!answersPart) {
        if (call.method !== 'GET') return false;
        if (new URLSearchParams(call.search).get('awaitReveal') === 'true') await waitIfClose(detail.expiredAt);
        const now = answersOf(deepsId);
        const myNow = now.find((a) => a.authorId === userId);
        const isCreator = Boolean(detail.isCreatedByMe);
        // #178: 공개 뒤 열람 자격이 없으면 해설·정답·결과를 가린다
        const open = revealed() && (!state.lateHints || canSee(deepsId, isCreator, Boolean(myNow)));
        const late = {};
        if (state.lateHints) {
            const items = hintItems(state.hints[deepsId], { userId, isCreator, revealed: revealed(), purchases: state.hintPurchases });
            late.hints = items;
            late.hint = legacyHint(items);
            late.lateChoice = lateChoiceOf({ isCreator, revealed: revealed(), answered: Boolean(myNow), choice: choiceOf(deepsId) });
        }
        send(res, 200, {
            ...stripTypeFields(detail),
            myAnswerStatus: myNow ? 'SUBMITTED' : 'NOT_SUBMITTED',
            hasAnswers: now.length > 0,
            explanation: open || isCreator ? detail.explanation : null,
            ...(state.quizTypes ? detailFields(raw, { revealed: open, isCreator, mine: myNow }) : {}),
            ...late,
        });
        return true;
    }

    // GET 목록(본인 답변 제외, 제출 순)
    if (!sub) {
        if (call.method === 'GET') {
            if (!detail.isCreatedByMe) {
                if (revealAt(detail.expiredAt) - Date.now() > REVEAL_WAIT_MS) {
                    sendError(res, nest(403, '제한 시간이 지나야 다른 멤버의 답변을 볼 수 있습니다.'));
                    return true;
                }
                await waitIfClose(detail.expiredAt);
                // #178: 공개 뒤 열람 자격이 없으면 403(기다린 뒤의 답변으로 판단)
                const answeredNow = answersOf(deepsId).some((a) => a.authorId === userId);
                if (state.lateHints && revealed() && !canSee(deepsId, false, answeredNow)) {
                    sendError(res, nest(403, LATE_MSG.listForbidden));
                    return true;
                }
            }
            const others = answersOf(deepsId)
                .filter((a) => a.authorId !== userId)
                .sort(byCreatedAt)
                .map((a) => ({
                    answerId: a.answerId,
                    author: { nickname: a.author?.nickname ?? '닉네임 없음', image: a.author?.image ?? '', ...nickColorField(a.author) },
                    content: a.content,
                    recommendCount: (a.likedBy ?? []).length,
                    recommended: (a.likedBy ?? []).includes(userId),
                    ...(state.quizTypes ? memberAnswerFields(raw, a, revealed(), Boolean(detail.isCreatedByMe)) : {}),
                    ...lateSolvedField(deepsId, a),
                    ...commentCountField(deepsId, a, revealed()),
                }));
            send(res, 200, others);
            return true;
        }
        if (call.method === 'POST') {
            if (Date.now() >= expiredMs + GRACE_MS) {
                // #178: 공개 뒤에는 SOLVE 선택 기록이 있을 때만 받는다(시각 제한 없음)
                const choice = state.lateHints ? choiceOf(deepsId) : undefined;
                if (choice !== CHOICE.SOLVE) {
                    const message = !state.lateHints
                        ? '제한 시간이 지나 답변을 제출할 수 없습니다.'
                        : choice === CHOICE.VIEW_ANSWER
                          ? LATE_MSG.submitViewed
                          : LATE_MSG.submitNoChoice;
                    sendError(res, nest(403, message));
                    return true;
                }
            }
            const invalid = checkAnswer(detail, call.body);
            if (invalid) {
                sendError(res, invalid);
                return true;
            }
            if (state.coins && detail.isCreatedByMe) {
                sendError(res, nest(403, OWN_ANSWER_MESSAGE));
                return true;
            }
            // #217: 현상금 문제는 마감 전 참여 기록이 있어야 제출할 수 있다(마감 후 풀기 제출은 그대로)
            if (state.bountyApi && detail.bounty && !detail.bounty.joined && Date.now() < expiredMs + GRACE_MS) {
                sendError(res, nest(403, BOUNTY_MSG.needJoin));
                return true;
            }
            if (mine) {
                sendError(res, { status: 409, body: { statusCode: 409, message: '이미 제출한 답변이 있습니다. 수정 기능을 이용해주세요.', error: 'Conflict' } });
                return true;
            }
            const createdAt = new Date().toISOString();
            const answer = {
                answerId: `answer-${userId}-${list.length + 1}`,
                authorId: userId,
                author: { nickname: state.user?.nickname ?? 'tester', image: '' },
                ...answerValues(detail, call.body),
                likedBy: [],
                createdAt,
            };
            state.answers = { ...state.answers, [deepsId]: [...list, answer] };
            syncHasAnswers(studyId, deepsId);
            send(res, 201, { answerId: answer.answerId, content: answer.content, createdAt, ...coinRewardFor('SOLVE') });
            return true;
        }
        return false;
    }

    // GET·PATCH 내 답변
    if (sub === 'me') {
        if (call.method === 'GET') {
            if (!mine) {
                sendError(res, nest(404, '아직 제출한 답변이 없습니다.'));
                return true;
            }
            const body = { answerId: mine.answerId, content: mine.content };
            if (state.myRecommendCount) body.recommendCount = (mine.likedBy ?? []).length;
            if (state.quizTypes) Object.assign(body, myAnswerFields(raw, mine, revealed()));
            Object.assign(body, lateSolvedField(deepsId, mine));
            Object.assign(body, commentCountField(deepsId, mine, revealed()));
            send(res, 200, body);
            return true;
        }
        if (call.method === 'PATCH') {
            if (Date.now() >= expiredMs + GRACE_MS) {
                sendError(res, nest(403, '제한 시간이 지나 답변을 수정할 수 없습니다.'));
                return true;
            }
            const invalid = checkAnswer(detail, call.body);
            if (invalid) {
                sendError(res, invalid);
                return true;
            }
            if (!mine) {
                sendError(res, nest(404, '아직 제출한 답변이 없습니다.'));
                return true;
            }
            const values = answerValues(detail, call.body);
            // #173: 수정 시각을 바꾸고 주관식·코드면 채점을 지운다(#48)
            const edited = afterAnswerEdit(raw, { ...mine, ...values });
            state.answers = {
                ...state.answers,
                [deepsId]: list.map((a) => (a === mine ? edited : a)),
            };
            send(res, 200, { answerId: mine.answerId, content: values.content, updatedAt: edited.updatedAt });
            return true;
        }
        return false;
    }

    // PUT 출제자 채점(#173, deeps-server#48)
    if (sub.endsWith('/grade')) {
        if (call.method !== 'PUT') return false;
        const answerId = sub.slice(0, -'/grade'.length);
        const target = list.find((a) => a.answerId === answerId);
        const out = gradeAnswer(raw, target, { isCreator: Boolean(detail.isCreatedByMe), userId, body: call.body });
        if (out.status !== 200) {
            sendError(res, nest(out.status, out.message));
            return true;
        }
        if (out.next !== target) {
            state.answers = { ...state.answers, [deepsId]: list.map((a) => (a === target ? out.next : a)) };
        }
        send(res, 200, out.body);
        return true;
    }

    // POST 추천 토글
    if (call.method !== 'POST') return false;
    const answerId = sub.slice(0, -'/like'.length);
    if (!revealed()) {
        sendError(res, nest(403, '제한 시간이 지나야 다른 멤버의 답변에 추천할 수 있습니다.'));
        return true;
    }
    if (state.lateHints && !canSee(deepsId, Boolean(detail.isCreatedByMe), Boolean(mine))) {
        sendError(res, nest(403, LATE_MSG.listForbidden));
        return true;
    }
    const target = list.find((a) => a.answerId === answerId);
    if (!target) {
        sendError(res, nest(404, '존재하지 않는 답변입니다.'));
        return true;
    }
    if (target.authorId === userId) {
        sendError(res, nest(403, '자신의 답변에는 추천할 수 없습니다.'));
        return true;
    }
    const liked = (target.likedBy ?? []).includes(userId);
    const likedBy = liked ? target.likedBy.filter((u) => u !== userId) : [...(target.likedBy ?? []), userId];
    state.answers = {
        ...state.answers,
        [deepsId]: answersOf(deepsId).map((a) => (a.answerId === answerId ? { ...a, likedBy } : a)),
    };
    send(res, 200, { answerId, recommended: !liked, recommendCount: likedBy.length });
    return true;
}

function send(res, status, body) {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
}

function control(url, body, res) {
    if (url.pathname === '/__control/reset') {
        state = { ...initialState(), ...body };
        return send(res, 200, {});
    }
    if (url.pathname === '/__control/state') return send(res, 200, state);
    if (url.pathname === '/__control/patch') {
        // 최상위 키를 바꾼다. 둘 다 객체(배열 아님)면 한 단계 합치고, 합칠 때 값이 null인 키는 지운다.
        const isObject = (v) => v && typeof v === 'object' && !Array.isArray(v);
        for (const [key, value] of Object.entries(body ?? {})) {
            if (isObject(state[key]) && isObject(value)) {
                const merged = { ...state[key], ...value };
                for (const [k, v] of Object.entries(value)) if (v === null) delete merged[k];
                state[key] = merged;
            } else {
                state[key] = value;
            }
        }
        return send(res, 200, {});
    }
    return send(res, 200, { ok: true });
}

/** #224 의견 보내기·관리자 의견함 */
function feedbackRoute(call, res) {
    const missing = () => send(res, 404, { statusCode: 404, message: `Cannot ${call.method} ${call.path}`, error: 'Not Found' });
    if (!state.feedbackApi) return missing();
    if (call.path === FEEDBACK_PATH) {
        const { error, row } = createFeedback(call.body, { id: randomUUID(), now: new Date().toISOString(), nickname: state.user?.nickname ?? null });
        if (error) return sendError(res, nest(400, error));
        state.feedback = [...state.feedback, row];
        return send(res, 201, { id: row.id, createdAt: row.createdAt });
    }
    if (state.user?.isAdmin !== true) return missing();
    if (call.method === 'GET') {
        const query = parseFeedbackQuery(call.search);
        return query.error ? sendError(res, nest(400, query.error)) : send(res, 200, feedbackPage(state.feedback, query));
    }
    const checked = call.body?.checked;
    if (typeof checked !== 'boolean') return sendError(res, nest(400, 'checked must be a boolean value'));
    const id = call.path.match(FEEDBACK_ITEM_RE)[1];
    const found = state.feedback.find((f) => f.id === id);
    if (!found) return sendError(res, nest(404, FEEDBACK_MSG.notFound));
    const checkedAt = checked ? (found.checkedAt ?? new Date().toISOString()) : null;
    state.feedback = state.feedback.map((f) => (f.id === id ? { ...f, checkedAt } : f));
    return send(res, 200, { id, checkedAt, uncheckedCount: uncheckedCount(state.feedback) });
}
const isFeedbackCall = (call) =>
    (call.method === 'POST' && call.path === FEEDBACK_PATH) ||
    (call.method === 'GET' && call.path === ADMIN_FEEDBACK_PATH) ||
    (call.method === 'PATCH' && FEEDBACK_ITEM_RE.test(call.path));

async function business(call, res) {
    const delay = state.delays[`${call.method} ${call.path}`];
    if (delay) await new Promise((r) => setTimeout(r, delay));
    // #192: 미리보기는 백엔드에서 로그인 없이 열리는 공개 API다(BFF도 토큰 없이 부른다)
    const open = call.method === 'GET' && /^\/studies\/[^/]+\/preview$/.test(call.path);
    if (!open && !state.accessTokens.some((t) => call.authorization === `Bearer ${t}`)) {
        return send(res, 401, { message: 'fake unauthorized' });
    }
    if (state.forcedStatus) {
        return send(res, state.forcedStatus, { message: 'fake error' });
    }
    if (call.method === 'GET' && call.path === WEEKLY_REPORT_PATH) {
        if (state.weeklyReportDelay) await sleep(state.weeklyReportDelay);
        const failure = state.weeklyReportFailure;
        if (failure === 'drop') return res.socket?.destroy();
        if (failure) return send(res, failure, { statusCode: failure, message: 'fake weekly report error' });
        return send(res, 200, weeklyReportBody(state.weeklyReport));
    }
    const mutation = `${call.method} ${call.path}`;
    const error = state.errors[mutation];
    if (error) return send(res, error.status, error.body ?? {});
    if (isFeedbackCall(call)) return feedbackRoute(call, res);
    const denial = studyReadDenial(call);
    if (denial) return sendError(res, denial);
    const join = call.path.match(/^\/studies\/([^/]+)\/members$/);
    if (call.method === 'POST' && join && state.studyAccess?.[join[1]] === 'nonMember') delete state.studyAccess[join[1]];
    if (state.lateHints && !(mutation in state.mutations) && lateRoute(call, res)) return;
    const bountyJoin = call.method === 'POST' ? call.path.match(BOUNTY_JOIN_RE) : null;
    if (bountyJoin && !(mutation in state.mutations)) return bountyRoute(bountyJoin[1], bountyJoin[2], call, res);
    const mine = call.method === 'GET' ? call.path.match(MY_ANSWERS_RE) : null;
    if (mine) return myAnswersRoute(mine[1], call, res);
    if (call.method === 'GET' && (call.path === LEARNING_PATH || LEARNING_DEEPS_RE.test(call.path))) return learningRoute(call, res);
    if (call.method === 'GET' && call.path === EXPLORE_PATH) return exploreRoute(call, res);
    if (STREAK_ROUTES.some(([m, p]) => m === call.method && p === call.path)) return streakRoute(call, res);
    if (COSMETIC_ROUTES.some(([m, p]) => m === call.method && p === call.path)) return cosmeticsRoute(call, res);
    const exploreError = exploreBodyError(call);
    if (exploreError) return sendError(res, exploreError);
    if (state.answerComments && !(mutation in state.mutations) && (await commentsRoute(call, res))) return;
    if (state.answersBackend && !(mutation in state.mutations) && (await answersRoute(call, res))) return;
    // #176 퀘스트·코인 내역(coin-shape.mjs)
    if (call.method === 'GET' && (call.path === COIN_PATHS.quests || call.path === COIN_PATHS.transactions)) {
        if (!state.coins) return send(res, 404, { statusCode: 404, message: `Cannot GET ${call.path}`, error: 'Not Found' });
        if (call.path === COIN_PATHS.quests) return send(res, 200, questsBody(state.quests));
        const q = new URLSearchParams(call.search);
        const limit = q.has('limit') ? Number(q.get('limit')) : undefined;
        return send(res, 200, transactionsPage(state.coinTransactions, q.get('cursor') || null, limit));
    }
    if (call.method === 'GET' && call.path in state.responses) {
        const body = state.responses[call.path];
        return send(res, 200, /^\/studies\/(?!me$)[^/]+$/.test(call.path) ? withExplore(body) : body);
    }
    const host = call.path.match(/^\/studies\/([^/]+)\/host$/);
    if (call.method === 'PATCH' && host && !(mutation in state.mutations)) {
        applyHostChange(host[1], call.body?.nextHostId);
        return sendEmpty(res, 204);
    }
    const kick = call.path.match(/^\/studies\/([^/]+)\/members\/([^/]+)$/);
    if (call.method === 'DELETE' && kick && kick[2] !== 'me' && !(mutation in state.mutations)) {
        applyKick(kick[1], kick[2]);
        return sendEmpty(res, 204);
    }
    const deeps = call.path.match(/^\/studies\/([^/]+)\/deeps(?:\/([^/]+))?$/);
    if (state.deepsBackend && deeps && !(mutation in state.mutations)) {
        if (call.method === 'POST' && !deeps[2]) return createDeeps(deeps[1], call, res);
        if (call.method === 'PATCH' && deeps[2] && deeps[2] !== 'images') return updateDeeps(deeps[1], deeps[2], call, res);
    }
    if (
        state.mergePatch &&
        call.method === 'PATCH' &&
        !(mutation in state.mutations) &&
        call.path in state.responses &&
        call.body &&
        typeof call.body === 'object'
    ) {
        state.responses[call.path] = { ...state.responses[call.path], ...call.body };
        return send(res, 200, withExplore(state.responses[call.path]));
    }
    if (call.method !== 'GET' && mutation in state.mutations) {
        return send(res, 200, state.mutations[mutation]);
    }
    if (state.authRevokes && mutation === 'POST /auth/logout') {
        delete state.refreshTokens[call.body?.refreshToken];
        return send(res, 200, { message: '로그아웃 되었습니다.' });
    }
    if (state.authRevokes && mutation === 'DELETE /users/me') {
        state.refreshTokens = {};
        return send(res, 200, { message: '회원 탈퇴가 완료되었습니다.' });
    }
    if (state.usersBackend && mutation === 'PATCH /users/me/nickname') {
        const nickname = call.body && typeof call.body === 'object' ? call.body.nickname : undefined;
        if (typeof nickname !== 'string' || nickname.length === 0) return sendError(res, nest(400, 'fake: nickname이 없습니다.'));
        const current = state.user && typeof state.user === 'object' ? state.user.nickname : undefined;
        if (nickname !== current && state.takenNicknames.includes(nickname)) {
            return send(res, 409, { statusCode: 409, message: '이미 사용 중인 닉네임입니다.', error: 'Conflict' });
        }
        state.takenNicknames = [...state.takenNicknames.filter((n) => n !== current), nickname];
        state.user = { ...(state.user ?? {}), nickname };
        return send(res, 200, state.user);
    }
    if (state.usersBackend && mutation === 'DELETE /users/me') {
        // 실제 백엔드는 사용자와 refresh token을 지운다. 세션 저장소와 토큰도 비워 다시 로그인해야 하게 한다.
        state.redis = {};
        state.accessTokens = [];
        state.refreshTokens = {};
        return send(res, 200, { message: '회원 탈퇴가 완료되었습니다.' });
    }
    if (call.path === IMAGE_PATH && (call.method === 'PUT' || call.method === 'DELETE')) {
        if (!state.imageEditable) return send(res, 404, { statusCode: 404, message: `Cannot ${mutation}`, error: 'Not Found' });
        const invalid = call.method === 'PUT' ? checkImageBody(call.body) : null;
        if (invalid) return sendError(res, nest(400, invalid));
        const image = call.method === 'PUT' ? uploadedUrl(++state.imageUploads) : null;
        state.user = { ...(state.user ?? {}), image };
        return send(res, 200, { image });
    }
    if (call.method === 'GET' && call.path === '/users/me') {
        return send(res, 200, {
            ...(state.user ?? {}),
            ...(state.imageEditable ? { imageEditable: true } : {}),
            ...(exploreOn('me') ? { exploreSupported: true } : {}),
        });
    }
    if (call.method === 'GET' && call.path === '/users/me/nickname/check') {
        const nickname = new URLSearchParams(call.search).get('nickname') ?? '';
        const wait = state.checkDelays[nickname];
        if (wait) await sleep(wait);
        return send(res, 200, { available: !state.takenNicknames.includes(nickname) });
    }
    if (call.method === 'GET' && call.path === '/users/me/activity') {
        // 응답을 정하지 않았으면 백엔드처럼 오늘(KST)까지 84일을 모두 0회로 준다.
        const today = kstDate(Date.now());
        const days = Array.from({ length: 84 }, (_, i) => ({ date: addDays(today, i - 83), count: 0 }));
        return send(res, 200, { days });
    }
    if (call.method === 'GET' && call.path === '/studies/me') {
        return send(res, 200, state.studies);
    }
    if (call.method === 'POST' && call.path === '/studies') {
        const study = {
            ...call.body,
            id: `created-${state.studies.length + 1}`,
            status: 'BEFORE_START',
            currentMemberCount: 1,
            hasPassword: Boolean(call.body.password),
        };
        state.studies.push(study);
        return send(res, 201, study);
    }
    return send(res, 200, { ok: true });
}

const backend = http.createServer(async (req, res) => {
    const url = new URL(req.url, backendUrl);
    const body = await readBody(req);
    if (url.pathname.startsWith('/__control/')) return control(url, body, res);

    const call = {
        method: req.method,
        path: url.pathname,
        search: url.search,
        authorization: req.headers.authorization ?? null,
        body,
    };
    state.calls.push(call);

    const failure = state.failures[call.path];
    if (failure === 'drop') return req.socket.destroy();
    if (failure) {
        const echo = JSON.stringify([call.authorization, call.body]);
        return send(res, failure, { message: `fake error: ${echo}` });
    }

    if (call.method === 'GET' && call.path === '/auth/google') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        return res.end('<h1>fake oauth start</h1>');
    }
    if (call.method === 'POST' && call.path === '/auth/token') {
        let pair = state.refreshTokens[body?.refreshToken];
        if (pair && state.uniqueRotation) pair = { ...pair, refreshToken: `${pair.refreshToken}~${++state.rotations}` };
        // #194: delays['POST /auth/token']는 요청을 받은 때의 결과를 늦게 돌려준다.
        const wait = state.delays['POST /auth/token'];
        if (wait) await sleep(wait);
        return pair
            ? send(res, 200, pair)
            : send(res, state.rejectStatus, { message: 'fake rejected' });
    }
    if (call.method === 'POST' && call.path === '/auth/exchange') {
        const result = state.codes[body?.code];
        return result
            ? send(res, 200, result)
            : send(res, 401, { message: 'fake rejected' });
    }
    return business(call, res);
});

function execute([name, key, value, ...rest]) {
    const command = String(name).toLowerCase();
    if (command === 'get') return state.redis[key] ?? null;
    if (command === 'set') {
        // SET ... NX는 키가 있으면 쓰지 않고 null을 돌려준다(#194). 만료 시간은 흉내 내지 않는다.
        if (rest.some((o) => String(o).toLowerCase() === 'nx') && key in state.redis) return null;
        state.redis[key] = value;
        return 'OK';
    }
    if (command === 'del') {
        // DEL은 키를 여러 개 받고 지운 수를 돌려준다(value·rest도 키다).
        const keys = [key, value, ...rest].filter((k) => k !== undefined && k in state.redis);
        for (const k of keys) delete state.redis[k];
        return keys.length;
    }
    throw new Error(`지원하지 않는 명령: ${command}`);
}

const redis = http.createServer(async (req, res) => {
    const body = await readBody(req);
    if (req.headers.authorization !== `Bearer ${redisToken}`) {
        return send(res, 401, { error: 'WRONGPASS' });
    }
    const isBase64 = req.headers['upstash-encoding'] === 'base64';
    const run = (command) => {
        state.redisCommands.push(command);
        try {
            const result = execute(command);
            const encoded =
                isBase64 && typeof result === 'string' && result !== 'OK'
                    ? Buffer.from(result).toString('base64')
                    : result;
            return { result: encoded };
        } catch (error) {
            return { error: String(error) };
        }
    };
    const isPipeline = req.url.startsWith('/pipeline');
    const commands = isPipeline ? body : [body];
    const { redisFailure } = state;
    const isFailing = commands.some(([name]) =>
        redisFailure?.commands.includes(String(name).toLowerCase()),
    );
    if (isFailing) {
        state.redisCommands.push(...commands);
        const error = `ERR fake, command was: ${JSON.stringify(body)}`;
        if (redisFailure.mode === 'drop') return req.socket.destroy();
        if (redisFailure.mode === 'http') return send(res, 400, { error });
        if (redisFailure.mode === 'command') {
            return send(
                res,
                200,
                isPipeline ? commands.map(() => ({ error })) : { error },
            );
        }
        res.writeHead(502, { 'Content-Type': 'text/html' });
        return res.end(`<p>${error}</p>`);
    }
    send(res, 200, isPipeline ? body.map(run) : run(body));
});

backend.listen(Number(backendUrl.port), '127.0.0.1');
redis.listen(Number(redisUrl.port), '127.0.0.1');
