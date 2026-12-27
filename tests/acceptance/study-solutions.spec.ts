// 이슈 #183(개편 3차 3-7): 스터디 풀이 탭(내가 제출한 풀이 모아 보기) 인수 테스트(구현 전에 완료 조건만 보고 씀).
//
// 근거: 이슈 #183 완료 조건 1~21, docs/decisions.md 2026-12-15(3-7 질문 1~7 팀장 결정 A, PM 9-1 추천 수·댓글 넣음),
// 백엔드 API 모양 deeps-server#57(PR #59). 요청·응답 모양은 support/my-answers-shape.mjs, 댓글은 support/comment-shape.mjs.
//
// 가짜 백엔드: myAnswersList를 켜면 GET /studies/:id/answers/me(정렬·커서·쿼리 확인), 끄면 그 API가 없는 옛 백엔드(404).
// 카드 항목은 응답 꼴 그대로 넣는다(일부 필드를 빼 옛 응답을 흉내 냄). 댓글 펼침은 3-6 댓글 목록 흉내(answerComments)를 쓰고,
// 그 문제 상세·답변·마감(실제 시계로 하루 전)을 함께 넣는다. 브라우저 시계는 2030-03-15 10:00 KST로 고정한다(support/study.ts NOW).
// 실행 시간을 아끼려고 폭은 1280px을 기본으로 하고, 폭 조건(1·18)만 다른 폭을 본다. 조건 17의 BFF 규칙은 auth-matrix.spec.ts,
// 조건 21(전체 검사·CI)은 이 파일 밖이다.
//
// QA가 정한 해석(팀장 확인 필요):
// 1. 탭은 support/study.ts tab()(링크 또는 role=tab, 이름 정확히). "모양이 같다"는 선택 안 된 풀이 탭과 선택 안 된 문제 탭,
//    선택된 풀이 탭과 선택된 개요 탭의 글자색·바탕·글자 크기·굵기·안쪽 여백·아래 테두리·그림자가 같은 것이다.
//    "탭 좌우 여백"은 탭 요소 자신의 padding-left·right다. "한 줄"은 탭 윗변이 모두 같고(±2px) 탭 줄에 가로 스크롤이 없는 것이다.
// 2. 머리(2)는 탭 줄보다 위에 그려진 글(문서 순서)이고, aside는 "추천 랭킹"이 든 aside의 보이는 글이다. 개요와 풀이에서 같아야 한다.
// 3. 카드는 목록(이름 "내가 제출한 풀이") 바로 아래 li이고, 카드 Card는 li 안(또는 li)에서 제목 위로 처음 만나는 테두리 있는 흰 바탕 요소다.
//    "큰 Card로 감싸지 않음"은 목록 위로 aside를 담은 요소 전까지 테두리와 바탕이 함께 있는 요소가 없는 것이다.
// 4. 배지는 카드 안에서 글이 정확히 그 배지 글인 보이는 요소이고, 모양(톤)은 그 요소와 바탕이 칠해진 가장 가까운 조상의 글자색·바탕색이다.
//    "제출 완료"는 문제 탭 진행 중 제출한 행의 "제출 완료"와 같아야 한다. 정답·오답·채점 대기는 아이콘(svg)과 "자동 채점" 글이 없는 것만 본다.
// 5. 메타는 링크 안에서 그려진 글(sr-only 제외, 공백 무시)이 기대 문자열과 같은 가장 작은 요소다. 덩어리가 안 갈린다는 것은 덩어리 글의
//    범위가 한 줄(윗변 차이 3px 이내)에 있는 것이다. 320px에서도 메타가 한 줄에 들어갈 수 있어 메타 폭을 150px로 줄여 본다.
//    "·"는 링크 이름에 없고 쉼표로 읽히는 것으로 본다.
// 6. 두 줄 말줄임은 요소 높이가 줄 높이 2배 이하(+1px)이고 내용이 잘린(scrollHeight > clientHeight) 것이다.
//    "HTML을 그리지 않음"은 답변 HTML의 태그(mark·img)가 카드 안에 요소로 생기지 않는 것이다.
// 7. 포커스 윤곽선은 outline(style none 아님, 2px, 녹색)이다. "내용에서 8px"은 링크 안 요소들을 감싼 사각형과 윤곽선 안쪽 가장자리
//    (링크 사각형 + outline-offset) 사이가 네 방향 모두 8px(±1.5)인 것이다. "녹색"은 G가 R보다 40 이상 크고 B 이상인 색이다.
// 8. 펼친 자리의 "얇은 구분선"은 버튼 아래, 댓글 목록 위에 있는 1~2px 실선 윗테두리(또는 hr·separator)다.
//    "3-6 댓글 상자 그대로"는 같은 댓글을 문제 화면과 풀이 탭에서 그렸을 때 상자·닉네임·글의 스타일과 답글 들여쓰기가 같은 것이다.
// 9. 읽는 중 회색 블록은 펼친 자리 안 aria-hidden 요소다. "늘 있는 role=status"는 누르기 전에도 카드 안에 있는 것으로 본다.
//    알림 횟수는 live 영역(role=status·alert, output, aria-live) 글이 그 문구로 바뀐 횟수다(바깥 live 영역 안의 것은 한 번만 셈).
// 10. 처음 읽기 404(그 API가 없는 백엔드, Nest 기본 "Cannot GET …")는 기본 문구 "풀이 기록을 불러오지 못했어요."로 본다(3-3 결정 E와 같음).
// 11. "더 보기" 폭 꽉 참은 버튼 폭이 카드 목록 폭과 같은(±1px) 것이다. 꺼진 동안 버튼과 조상의 불투명도는 모두 1이다.
// 12. 세션 만료 흐름은 "로그인 세션이 만료되었어요" 글이 보이는 것이다(3-5·3-6과 같음).
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { patchFakes, readFakes, resetFakes, type FakeAnswer, type FakeComment, type FakeMyAnswer, type FakeState } from './support/fakes';
import { NOW, ONGOING, S, STUDY_PATH, isTabSelected, openStudy, quizRow, studyFakes, tab, tabQuery } from './support/study';
import { F, quizTypeRaw } from './support/quiz-shape.mjs';
import { fakeComment, uuid } from './support/comment-shape.mjs';
import { compareItems, decodeCursor, myAnswersPage, myAnswersPath } from './support/my-answers-shape.mjs';
import { contrastRatio, toSrgb } from './support/color';

// ─── 문구 ──────────────────────────────────────────────────────
const HEADING = '내가 제출한 풀이';
const SUBMITTED = '제출 완료';
const CORRECT = '정답';
const INCORRECT = '오답';
const PENDING = '채점 대기';
const MY_ANSWER_LABEL = '내 답변';
const LATE = '마감 후 풀이';
const COMMENTS_LIST = '내 답변 댓글';
const REPLIES_LIST = '답글';
const COLLAPSE = '댓글 접기';
const showN = (n: number) => `댓글 ${n}개 보기`;
const GO_COMMENT = '문제에서 댓글 남기기';
const NO_COMMENTS = '댓글이 없어요.';
const DELETED_PLACE = '삭제된 댓글이에요.';
const C_LOADING = '댓글을 불러오는 중';
const C_FAILED = '댓글을 불러오지 못했어요.';
const RETRY = '다시 시도';
const BUSY = '불러오는 중…';
const MORE = '더 보기';
const MORE_FAILED = '풀이를 더 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
const EMPTY_1 = '아직 제출한 풀이가 없어요.';
const EMPTY_2 = '문제 탭에서 진행 중인 문제를 풀어 보세요.';
const L_LOADING = '풀이를 불러오는 중';
const L_FAILED = '풀이 기록을 불러오지 못했어요.';
const SESSION_EXPIRED = '로그인 세션이 만료되었어요';
const CREATOR_TAG = /^\s*·\s*출제자\s*$/;

// ─── 시간·경로 ─────────────────────────────────────────────────
const SEC = 1000;
const DAY = 24 * 60 * 60 * SEC;
const SOL = `?tab=${encodeURIComponent('풀이')}`;
const QUIZ_TAB = `?tab=${encodeURIComponent('문제')}`;
const LIST_PATH = myAnswersPath(S);
const LIST_KEY = `GET ${LIST_PATH}`;
const commentsPath = (deepsId: string) => `/studies/${S}/deeps/${deepsId}/comments`;
const quizPath = (deepsId: string) => `${STUDY_PATH}/quiz/${deepsId}`;

// ─── 가짜 데이터 ───────────────────────────────────────────────
type Who = { id: string; nickname: string };
const ME: Who = { id: 'user-1', nickname: 'tester' };
const HOSTM: Who = { id: 'user-2', nickname: '방장멤버' };
const THIRD: Who = { id: 'user-3', nickname: '세번째멤버' };

function my(n: number, o: Partial<FakeMyAnswer> & { title: string }): FakeMyAnswer {
    return {
        answerId: uuid(500 + n),
        deepsId: `m-${n}`,
        type: 'SUBJECTIVE',
        submittedAt: '2030-03-01T01:00:00.000Z',
        revealed: true,
        result: 'CORRECT',
        recommendCount: 0,
        commentCount: 0,
        content: '<p>가짜 답</p>',
        lateSolved: false,
        ...o,
    };
}
/** 응답에서 필드를 뺀다(옛 응답 흉내) */
const without = (item: FakeMyAnswer, ...keys: (keyof FakeMyAnswer)[]) => {
    const out = { ...item } as Record<string, unknown>;
    for (const k of keys) delete out[k];
    return out as unknown as FakeMyAnswer;
};

const LONG_TITLE = `가짜 긴 제목 ${'스코프와 호이스팅과 실행 컨텍스트 '.repeat(8)}끝`;
const LONG_TEXT = `가짜 긴 답변 ${'클로저는 함수가 만들어질 때의 렉시컬 환경을 기억합니다. '.repeat(14)}끝`;
const CODE_RAW = "\n\nconst tag = '<div>';\n  return tag;\n\n";
const CODE_SHOWN = "const tag = '<div>';\n  return tag;";

/** 기본 카드 묶음(제출 시각은 브라우저 시계 2030-03-15 기준 KST 날짜) */
const D = my(1, { title: '가짜 마감 전에 낸 답', submittedAt: '2030-03-14T23:00:00.000Z', revealed: false, result: null, commentCount: 3, content: '<p>가짜 마감 전 <mark>표시</mark> 답</p><p>둘째 문단</p>' });
const A = my(2, { title: '가짜 클로저가 상태를 기억하는 이유', type: 'OX', submittedAt: '2030-03-14T01:00:00.000Z', recommendCount: 12, commentCount: 4, content: 'O' });
const B = my(3, { title: '가짜 이벤트 루프 순서 고르기', type: 'MULTIPLE_CHOICE', submittedAt: '2030-03-13T01:00:00.000Z', result: 'INCORRECT', content: '보기 가\n보기 나', lateSolved: true });
const C = my(4, { title: '가짜 코드 답 문제', type: 'CODE', submittedAt: '2030-03-12T01:00:00.000Z', result: 'PENDING', recommendCount: 5, commentCount: 2, content: CODE_RAW });
const K = my(5, { title: '가짜 댓글이 지워진 문제', type: 'OX', submittedAt: '2030-03-11T01:00:00.000Z', result: 'INCORRECT', recommendCount: 1, commentCount: 1, content: 'X' });
const E = without(my(6, { title: '가짜 유형 없는 옛 문제', submittedAt: '2030-03-10T01:00:00.000Z', recommendCount: 2, content: '<p>가짜 유형 없는 답</p>' }), 'type', 'result');
const Fx = without(my(7, { title: '가짜 빈 답변 문제', submittedAt: '2030-03-09T01:00:00.000Z', revealed: false, content: '<p></p>' }), 'result');
const I = my(8, { title: LONG_TITLE, submittedAt: '2030-03-08T01:00:00.000Z', result: 'PENDING', content: `<p>${LONG_TEXT}</p>` });
const G = my(9, { title: '가짜 이미지만 낸 문제', submittedAt: null, content: '<p><img src="https://example.invalid/a.png"><img src="https://example.invalid/b.png"></p>' });
const H = my(10, { title: '가짜 글과 이미지 문제', submittedAt: 'not-a-date', content: '<p>가짜 글과 이미지</p><p><img src="https://example.invalid/c.png"></p>' });
const BASE = [I, G, A, K, D, H, C, E, B, Fx];
const ordered = (items: FakeMyAnswer[]) => [...items].sort(compareItems);

/** 채울 카드 n개(O/X, 공개 뒤, 댓글 없음). 제목은 겹치지 않는다 */
const fillers = (n: number, from = 100) =>
    Array.from({ length: n }, (_, i) =>
        my(from + i, {
            title: `가짜 채움 문제 ${String(from + i).padStart(3, '0')}`,
            type: 'OX',
            content: 'O',
            submittedAt: new Date(Date.parse('2030-02-01T00:00:00.000Z') - i * 3_600_000).toISOString(),
        }),
    );

let seq = 0;
function cm(answerId: string, author: Who, content: string, createdAt: string, o: { parent?: FakeComment; deleted?: boolean } = {}): FakeComment {
    return fakeComment({
        id: uuid(9000 + ++seq),
        answerId,
        author: { ...author, image: '' },
        parentId: o.parent ? o.parent.id : null,
        content,
        createdAt,
        deleted: Boolean(o.deleted),
    }) as FakeComment;
}
const OTHER_A = (deepsId: string) => `a-other-${deepsId}`;
/** A의 댓글: 지운 댓글(답글 있음) → 출제자 댓글(내 답글) → 멤버 댓글. 다른 답변 댓글 하나 */
function commentsOfA() {
    const c3 = cm(A.answerId, THIRD, '가짜 지운 댓글', '2030-03-14T01:00:00.000Z', { deleted: true });
    const r2 = cm(A.answerId, HOSTM, '가짜 지운 댓글 아래 답글', '2030-03-14T05:00:00.000Z', { parent: c3 });
    const x1 = cm(OTHER_A(A.deepsId), ME, '가짜 다른 답변에 단 댓글', '2030-03-14T01:30:00.000Z');
    const c1 = cm(A.answerId, HOSTM, '가짜 출제자 피드백', '2030-03-14T02:00:00.000Z');
    const r1 = cm(A.answerId, ME, '가짜 내 답글', '2030-03-14T04:00:00.000Z', { parent: c1 });
    const c2 = cm(A.answerId, THIRD, '가짜 멤버 댓글', '2030-03-14T03:00:00.000Z');
    return [c3, r2, x1, c1, r1, c2];
}
const A_ORDER = [DELETED_PLACE, '가짜 지운 댓글 아래 답글', '가짜 출제자 피드백', '가짜 내 답글', '가짜 멤버 댓글'];
/** #190(3-9): A의 댓글에서 프로필 버튼이 있는 작성자(화면 순서, 지운 댓글 빼고) */
const A_AUTHORS = [HOSTM, HOSTM, ME, THIRD];
const profileName = (who: Who) => `${who.nickname} 프로필 보기`;
const commentsOfC = () => [
    cm(C.answerId, HOSTM, '가짜 코드 답 댓글 하나', '2030-03-12T02:00:00.000Z'),
    cm(C.answerId, THIRD, '가짜 코드 답 댓글 둘', '2030-03-12T03:00:00.000Z'),
];
const commentsOfK = () => [cm(OTHER_A(K.deepsId), THIRD, '가짜 K 다른 답변 댓글', '2030-03-11T02:00:00.000Z')];

/** 댓글을 읽을 문제 상세(문제 화면도 열리게, 3-2 유형 필드 포함). 마감은 실제 시계로 하루 전 */
function quizDetail(item: FakeMyAnswer, expiredAt: string) {
    const type = (item.type ?? 'SUBJECTIVE') as 'OX' | 'SUBJECTIVE' | 'CODE' | 'MULTIPLE_CHOICE';
    return {
        id: item.deepsId,
        title: item.title,
        description: '<p>가짜 3-7 문제 본문</p>',
        durationSeconds: 3 * 24 * 60 * 60,
        createdAt: new Date(Date.parse(expiredAt) - 3 * DAY).toISOString(),
        expiredAt,
        hint: null,
        myAnswerStatus: 'SUBMITTED',
        isCreatedByMe: false,
        hasAnswers: true,
        creator: { nickname: HOSTM.nickname, profileImageUrl: '' },
        explanation: '<p>가짜 해설</p>',
        ...quizTypeRaw({ type, choices: ['보기 가', '보기 나'], correct: [0], ox: true, guide: null, template: null }),
    };
}
function answerRow(answerId: string, who: Who, content: string, createdAt: string, extra: Partial<FakeAnswer> = {}): FakeAnswer {
    return {
        answerId,
        authorId: who.id,
        author: { nickname: who.nickname, image: '' },
        content,
        likedBy: [],
        createdAt,
        [F.selectedChoiceIndexes]: [],
        [F.selectedOx]: null,
        ...extra,
    };
}

interface Opts {
    items?: FakeMyAnswer[];
    host?: boolean;
    /** false면 그 API가 없는 옛 백엔드(404) */
    on?: boolean;
    extra?: Partial<FakeState>;
}

function fakes(o: Opts = {}): Partial<FakeState> {
    const base = studyFakes({ isHost: o.host ?? false });
    const expiredAt = new Date(Date.now() - DAY).toISOString();
    const responses: Record<string, unknown> = { ...(base.responses ?? {}) };
    const answers: Record<string, FakeAnswer[]> = {};
    for (const item of [A, C, K]) {
        responses[`/studies/${S}/deeps/${item.deepsId}`] = quizDetail(item, expiredAt);
        const ox = item.type === 'OX' ? { [F.selectedOx]: item.content === 'O' } : {};
        answers[item.deepsId] = [
            answerRow(item.answerId, ME, item.content, item.submittedAt ?? expiredAt, ox),
            answerRow(OTHER_A(item.deepsId), THIRD, item.content, item.submittedAt ?? expiredAt, ox),
        ];
    }
    const { responses: extraResponses, ...rest } = o.extra ?? {};
    return {
        ...base,
        responses: { ...responses, ...(extraResponses ?? {}) },
        coins: true,
        myAnswersList: o.on ?? true,
        myAnswers: { [S]: o.items ?? BASE },
        answerComments: true,
        answers,
        comments: { [A.deepsId]: commentsOfA(), [C.deepsId]: commentsOfC(), [K.deepsId]: commentsOfK() },
        deepsCreatorIds: { [A.deepsId]: HOSTM.id, [C.deepsId]: HOSTM.id, [K.deepsId]: HOSTM.id },
        ...rest,
    };
}

// ─── 찾기 도우미 ───────────────────────────────────────────────
const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const h2 = (page: Page) => page.getByRole('heading', { level: 2, name: HEADING, exact: true });
const list = (page: Page) => page.getByRole('list', { name: HEADING, exact: true });
const cards = (page: Page) => list(page).locator(':scope > li');
const cardOf = (page: Page, item: FakeMyAnswer) =>
    cards(page).filter({ has: page.getByRole('heading', { level: 3, name: item.title, exact: true }) });
const titleOf = (page: Page, item: FakeMyAnswer) => cardOf(page, item).getByRole('heading', { level: 3, name: item.title, exact: true });
const linkOf = (page: Page, item: FakeMyAnswer) => cardOf(page, item).getByRole('link', { name: new RegExp(`^${esc(item.title)}`) });
const commentButton = (scope: Locator) => scope.getByRole('button', { name: /^(댓글 \d+개 보기|댓글 접기)$/ });
const button = (scope: Page | Locator, name: string | RegExp) =>
    scope.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name }).filter({ visible: true });
const moreButton = (page: Page) => page.getByRole('button', { name: /^(더 보기|불러오는 중…)$/ });
const text = (scope: Page | Locator, t: string) => scope.getByText(t, { exact: true }).filter({ visible: true });
const aside = (page: Page) => page.locator('aside').filter({ hasText: '추천 랭킹' });

const signedOut = () => patchFakes({ redis: { 'token:refresh-e2e': null }, accessTokens: [], refreshTokens: {}, rejectStatus: 401 });
const backendCalls = async (p: string) => (await readFakes()).calls.filter((c) => c.method === 'GET' && c.path === p);

/** 그려진 글(sr-only·display none 제외) */
const visualText = (locator: Locator) =>
    locator.first().evaluate((root) => {
        const hidden = (start: Element | null) => {
            for (let e = start; e; e = e.parentElement) {
                const st = getComputedStyle(e);
                if (st.display === 'none' || st.visibility === 'hidden') return true;
                const r = e.getBoundingClientRect();
                if (st.overflow === 'hidden' && r.width <= 1 && r.height <= 1) return true;
                if (/rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)/.test(st.clip) || /inset\(50%\)/.test(st.clipPath)) return true;
                if (e === root) break;
            }
            return false;
        };
        const out: string[] = [];
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) if (!hidden(n.parentElement)) out.push(n.textContent ?? '');
        return out.join(' ').replace(/\s+/g, ' ').trim();
    });

let markSeq = 0;
/** anchor에서 찾은 요소에 표시를 달아 다시 찾는다 */
async function mark(page: Page, anchor: Locator, find: (el: Element, arg: string) => Element | null, what: string, arg = ''): Promise<Locator> {
    const key = `qa-sol-${++markSeq}`;
    await expect(anchor.first(), what).toBeAttached({ timeout: 10_000 });
    const handle = await anchor.first().evaluateHandle(find, arg);
    const ok = await handle.evaluate((el, key) => {
        if (!(el instanceof Element)) return false;
        el.setAttribute('data-qa-sol', key);
        return true;
    }, key);
    expect(ok, `${what}을(를) 찾지 못함`).toBe(true);
    return page.locator(`[data-qa-sol="${key}"]`);
}

/** 해석 3: 카드 Card(li 안 또는 li, 제목 위로 처음 만나는 테두리 있는 흰 바탕) */
const cardBox = (page: Page, item: FakeMyAnswer) =>
    mark(
        page,
        titleOf(page, item),
        (el) => {
            for (let e = el.parentElement; e; e = e.parentElement) {
                const s = getComputedStyle(e);
                if (parseFloat(s.borderTopWidth) > 0 && s.backgroundColor === 'rgb(255, 255, 255)') return e;
                if (e.tagName === 'LI') break;
            }
            return null;
        },
        `카드 Card ${item.title}`,
    );

/** 해석 5: 링크 안에서 그려진 글이 기대 문자열과 같은 가장 작은 요소 */
const byVisual = (page: Page, scope: Locator, want: string, what: string) =>
    mark(
        page,
        scope,
        (root, want) => {
            const vis = (el: Element) => {
                const hidden = (start: Element | null) => {
                    for (let e = start; e; e = e.parentElement) {
                        const st = getComputedStyle(e);
                        if (st.display === 'none' || st.visibility === 'hidden') return true;
                        if (/rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)/.test(st.clip) || /inset\(50%\)/.test(st.clipPath)) return true;
                        const r = e.getBoundingClientRect();
                        if (st.overflow === 'hidden' && r.width <= 1 && r.height <= 1) return true;
                        if (e === el) break;
                    }
                    return false;
                };
                const out: string[] = [];
                const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
                for (let n = w.nextNode(); n; n = w.nextNode()) if (!hidden(n.parentElement)) out.push(n.textContent ?? '');
                return out.join('').replace(/\s+/g, '');
            };
            const target = want.replace(/\s+/g, '');
            let best: Element | null = null;
            for (const e of Array.from(root.querySelectorAll('*'))) {
                if (vis(e) === target && (!best || best.contains(e))) best = e;
            }
            return best;
        },
        what,
        want,
    );

/** 미리보기 상자(회색): "내 답변" 이름에서 위로 처음 만나는 바탕 칠한 요소 */
const previewBox = (page: Page, item: FakeMyAnswer) =>
    mark(
        page,
        cardOf(page, item).getByText(MY_ANSWER_LABEL, { exact: true }),
        (el) => {
            for (let e = el.parentElement; e && e.tagName !== 'LI'; e = e.parentElement) {
                const bg = getComputedStyle(e).backgroundColor;
                if (!/rgba\(0, 0, 0, 0\)|transparent/.test(bg)) return e;
            }
            return null;
        },
        `미리보기 상자 ${item.title}`,
    );

async function rect(locator: Locator) {
    const b = await locator.first().boundingBox();
    if (!b) throw new Error('요소 위치를 읽지 못함');
    return b;
}

const colorOf = (locator: Locator) => locator.first().evaluate((el) => getComputedStyle(el).color);
const isGreen = (c: string) => {
    const [r, g, b] = toSrgb(c);
    return g > r + 40 && g >= b;
};
const sameRgb = (a: string, b: string) => {
    const x = toSrgb(a);
    const y = toSrgb(b);
    return Math.abs(x[0] - y[0]) <= 1 && Math.abs(x[1] - y[1]) <= 1 && Math.abs(x[2] - y[2]) <= 1 && Math.abs(x[3] - y[3]) <= 0.02;
};

/** 글자 대비(조상 배경을 겹쳐 계산) */
async function contrastOf(locator: Locator): Promise<number> {
    const { color, layers } = await locator.first().evaluate((el) => {
        const layers: string[] = [];
        for (let e: Element | null = el; e; e = e.parentElement) layers.push(getComputedStyle(e).backgroundColor);
        return { color: getComputedStyle(el).color, layers: layers.reverse() };
    });
    let [r, g, b] = [255, 255, 255];
    for (const layer of layers) {
        const [lr, lg, lb, la] = toSrgb(layer);
        if (la <= 0) continue;
        [r, g, b] = [lr * la + r * (1 - la), lg * la + g * (1 - la), lb * la + b * (1 - la)];
    }
    const [cr, cg, cb, ca] = toSrgb(color);
    expect(ca, `색이 불투명해야 함(${color})`).toBeGreaterThan(0);
    return contrastRatio(`rgb(${cr * ca + r * (1 - ca)}, ${cg * ca + g * (1 - ca)}, ${cb * ca + b * (1 - ca)})`, `rgb(${r}, ${g}, ${b})`);
}
async function expectContrast(locator: Locator, name: string, min = 4.5) {
    await expect(locator.first(), name).toBeVisible();
    const ratio = await contrastOf(locator);
    expect(ratio, `${name} 대비 ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(min);
}

/** 배지 모양: 글 요소 색 + 바탕 칠한 가장 가까운 조상(자신 포함 4단계) */
const badgeLook = (locator: Locator) =>
    locator.first().evaluate((el) => {
        let bg = 'rgba(0, 0, 0, 0)';
        let pill: Element = el;
        for (let e: Element | null = el, i = 0; e && i < 4; e = e.parentElement, i += 1) {
            const c = getComputedStyle(e).backgroundColor;
            if (!/rgba\(0, 0, 0, 0\)|transparent/.test(c)) {
                bg = c;
                pill = e;
                break;
            }
        }
        const s = getComputedStyle(el);
        return { color: s.color, bg, fontSize: s.fontSize, fontWeight: s.fontWeight, svg: pill.querySelectorAll('svg').length };
    });

/** 포커스가 locator에 있고 0.5초 뒤에도 남아 있다(QA 메모리: 늦은 빠짐) */
async function expectFocusStays(locator: Locator, name: string) {
    await expect(locator, name).toBeFocused({ timeout: 10_000 });
    await locator.page().waitForTimeout(500);
    await expect(locator, `${name}(0.5초 뒤)`).toBeFocused({ timeout: 100 });
}

/** 키보드로 누르기(포커스를 옮긴 뒤 Enter) */
async function pressOn(locator: Locator, key = 'Enter') {
    await locator.focus();
    await locator.page().keyboard.press(key);
}

/** 해석 6: 두 줄 말줄임 */
const clampLook = (locator: Locator) =>
    locator.first().evaluate((el) => {
        const s = getComputedStyle(el);
        const lh = parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.5;
        const r = el.getBoundingClientRect();
        return { height: r.height, lineHeight: lh, clipped: el.scrollHeight > el.clientHeight + 1, clamp: s.webkitLineClamp, overflow: s.overflow, textOverflow: s.textOverflow };
    });
async function expectTwoLineClamp(locator: Locator, name: string) {
    const c = await clampLook(locator);
    expect(c.height, `${name}: 두 줄 이하(${JSON.stringify(c)})`).toBeLessThanOrEqual(c.lineHeight * 2 + 1);
    expect(c.height, `${name}: 두 줄은 보임`).toBeGreaterThan(c.lineHeight * 1.5);
    expect(c.clipped, `${name}: 내용이 잘림`).toBe(true);
    expect(c.clamp === '2' || c.textOverflow === 'ellipsis', `${name}: 말줄임(${JSON.stringify(c)})`).toBe(true);
}

/** 글 덩어리가 그려진 줄 수(윗변 3px 이내는 한 줄) */
const linesOf = (scope: Locator, chunk: string | null) =>
    scope.first().evaluate((root, chunk) => {
        const nodes: [Text, number][] = [];
        let all = '';
        const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode() as Text | null; n; n = w.nextNode() as Text | null) {
            const st = getComputedStyle(n.parentElement as Element);
            if (/rect\(0/.test(st.clip) || /inset\(50%\)/.test(st.clipPath)) {
                all += '\u0000'.repeat(n.data.length);
                continue;
            }
            nodes.push([n, all.length]);
            all += n.data;
        }
        const range = document.createRange();
        if (chunk === null) {
            range.selectNodeContents(root);
        } else {
            const i = all.indexOf(chunk);
            if (i < 0) return -1;
            const at = (pos: number): [Text, number] => {
                for (let k = nodes.length - 1; k >= 0; k -= 1) if (nodes[k][1] <= pos) return [nodes[k][0], pos - nodes[k][1]];
                return [nodes[0][0], 0];
            };
            const [sn, so] = at(i);
            const [en, eo] = at(i + chunk.length - 1);
            range.setStart(sn, so);
            range.setEnd(en, eo + 1);
        }
        const tops: number[] = [];
        for (const r of Array.from(range.getClientRects())) {
            if (r.width < 1 || r.height < 1) continue;
            if (!tops.some((t) => Math.abs(t - r.top) <= 3)) tops.push(r.top);
        }
        return tops.length;
    }, chunk);

/** live 영역(role=status·alert, output, aria-live) 글이 바뀔 때마다 기록한다(바깥 live 영역 안의 것은 빼고) */
const LIVE_LOG = () => {
    const w = window as unknown as { __qaLive: string[] };
    const seen = new WeakMap<Element, string>();
    w.__qaLive = [];
    const sel = '[role="status"],[role="alert"],output,[aria-live]';
    const scan = () => {
        for (const el of Array.from(document.querySelectorAll(sel))) {
            if (el.parentElement?.closest(sel)) continue;
            const t = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
            if (seen.get(el) !== t) {
                seen.set(el, t);
                if (t) w.__qaLive.push(t);
            }
        }
    };
    new MutationObserver(scan).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
};
const liveCount = (page: Page, t: string) =>
    page.evaluate((t) => (window as unknown as { __qaLive?: string[] }).__qaLive?.filter((x) => x === t).length ?? 0, t);

/** 공백을 모두 뺀 글(글 노드 나뉨·CSS 간격과 관계없이 비교) */
const squash = (t: string) => t.replace(/\s+/g, '');

const pageOverflow = (page: Page) =>
    page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth);

/** 포커스 윤곽선과 링크 안 내용 사각형 */
const focusRing = (link: Locator) =>
    link.evaluate(async (el) => {
        await Promise.all(el.getAnimations().map((a) => a.finished.catch(() => undefined)));
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        let [l, t, ri, b] = [Infinity, Infinity, -Infinity, -Infinity];
        for (const c of Array.from(el.querySelectorAll('*'))) {
            const x = c.getBoundingClientRect();
            const cs = getComputedStyle(c);
            if (x.width <= 1 || x.height <= 1 || /rect\(0/.test(cs.clip) || /inset\(50%\)/.test(cs.clipPath)) continue;
            [l, t, ri, b] = [Math.min(l, x.left), Math.min(t, x.top), Math.max(ri, x.right), Math.max(b, x.bottom)];
        }
        const off = parseFloat(s.outlineOffset) || 0;
        return { visible: el.matches(':focus-visible'), style: s.outlineStyle, width: s.outlineWidth, color: s.outlineColor, off, link: { l: r.left, t: r.top, r: r.right, b: r.bottom }, content: { l, t, r: ri, b } };
    });

// ─── 화면 열기 ─────────────────────────────────────────────────
async function open(page: Page, o: Opts = {}, { width = 1280, search = SOL } = {}) {
    await resetFakes(fakes(o));
    await page.setViewportSize({ width, height: 900 });
    await openStudy(page, search);
}
/** 풀이 탭을 열고 카드가 n개 보일 때까지 */
async function openCards(page: Page, o: Opts = {}, width = 1280) {
    await open(page, o, { width });
    const n = Math.min((o.items ?? BASE).length, 20);
    await expect(cards(page)).toHaveCount(n, { timeout: 15_000 });
}
/** 펼치고 다 읽을 때까지 */
async function expand(page: Page, item: FakeMyAnswer) {
    const btn = commentButton(cardOf(page, item));
    await pressOn(btn);
    await expect(btn).toHaveText(COLLAPSE, { timeout: 10_000 });
    await expect(cardOf(page, item).getByRole('link', { name: GO_COMMENT, exact: true })).toBeVisible({ timeout: 10_000 });
}

// ═════════════════════════════════════════════════════════════
// 탭(1~3)
// ═════════════════════════════════════════════════════════════
const TAB_PROPS = ['color', 'backgroundColor', 'fontSize', 'fontWeight', 'paddingLeft', 'paddingRight', 'paddingTop', 'paddingBottom', 'borderBottomWidth', 'borderBottomColor', 'boxShadow', 'textDecorationLine'] as const;
const tabLook = async (locator: Locator) => {
    await locator.page().mouse.move(0, 0);
    return locator.first().evaluate(async (el, props) => {
        await Promise.all(el.getAnimations().map((a) => a.finished.catch(() => undefined)));
        const s = getComputedStyle(el) as unknown as Record<string, string>;
        return Object.fromEntries(props.map((p) => [p, s[p]]));
    }, TAB_PROPS as unknown as string[]);
};
/** 탭 줄: 개요 탭에서 위로 문제 탭까지 함께 담은 첫 조상 */
const tabBar = async (page: Page) =>
    mark(
        page,
        tab(page, '개요'),
        (el) => {
            for (let e = el.parentElement; e; e = e.parentElement) {
                const names = Array.from(e.querySelectorAll('a, [role="tab"]')).map((x) => (x.textContent ?? '').trim());
                if (names.includes('문제')) return e;
            }
            return null;
        },
        '탭 줄',
    );
const tabNames = (bar: Locator) =>
    bar.evaluate((el) => Array.from(el.querySelectorAll('a, [role="tab"]')).map((x) => (x.textContent ?? '').replace(/\s+/g, ' ').trim()));

test.describe('1. 탭: 개요·문제·풀이·설정 순서, 풀이 주소·aria-current·같은 모양·아이콘 없음', () => {
    test('방장 넷·멤버 셋, 풀이 탭을 누르면 ?tab=풀이이고 모양은 다른 탭과 같다', async ({ page }) => {
        await open(page, { host: true }, { search: '' });
        const bar = await tabBar(page);
        expect(await tabNames(bar), '방장 탭 순서').toEqual(['개요', '문제', '풀이', '설정']);
        const sol = tab(page, '풀이');
        await expect(sol).toHaveCount(1);
        await expect(sol.locator('svg'), '풀이 탭 아이콘 없음').toHaveCount(0);
        expect(await isTabSelected(sol)).toBe(false);
        // 선택 안 된 모양: 문제 탭과 같다
        expect(await tabLook(sol), '선택 안 된 풀이 = 선택 안 된 문제').toEqual(await tabLook(tab(page, '문제')));
        const selectedLook = await tabLook(tab(page, '개요'));
        await expect(async () => {
            if (tabQuery(page) !== '풀이') await sol.click({ timeout: 3_000 });
            expect(tabQuery(page)).toBe('풀이');
        }).toPass({ timeout: 15_000 });
        await expect(h2(page)).toBeVisible({ timeout: 10_000 });
        await expect(sol).toHaveAttribute('aria-current', 'page');
        for (const name of ['개요', '문제', '설정']) expect(await isTabSelected(tab(page, name)), `${name} 선택 아님`).toBe(false);
        expect(await tabLook(sol), '선택된 풀이 = 선택된 개요').toEqual(selectedLook);

        // 멤버: 설정 없음
        await open(page, { host: false }, { search: SOL });
        expect(await tabNames(await tabBar(page)), '멤버 탭 순서').toEqual(['개요', '문제', '풀이']);
        await expect(tab(page, '풀이')).toHaveAttribute('aria-current', 'page');
    });

    test('탭 좌우 여백 639px 16px·640px 20px, 320px에서 방장 탭 넷이 가로 스크롤 없이 한 줄', async ({ page }) => {
        await open(page, { host: true }, { width: 320 });
        const bar = await tabBar(page);
        const names = ['개요', '문제', '풀이', '설정'];
        const pads = async () => Promise.all(names.map((n) => tab(page, n).evaluate((el) => [getComputedStyle(el).paddingLeft, getComputedStyle(el).paddingRight])));
        expect(await pads(), '320px 여백 16px').toEqual(names.map(() => ['16px', '16px']));
        const tops = await Promise.all(names.map(async (n) => (await rect(tab(page, n))).y));
        expect(Math.max(...tops) - Math.min(...tops), `한 줄(${tops})`).toBeLessThanOrEqual(2);
        const scroll = await bar.evaluate((el) => {
            const out: number[] = [];
            for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) out.push(e.scrollWidth - e.clientWidth);
            return out;
        });
        expect(Math.max(...scroll), `탭 줄과 조상 가로 스크롤 없음(${scroll})`).toBeLessThanOrEqual(0);
        const barBox = await rect(bar);
        for (const n of names) {
            const b = await rect(tab(page, n));
            expect(b.x + b.width, `${n} 탭이 탭 줄 안`).toBeLessThanOrEqual(barBox.x + barBox.width + 0.5);
            expect(b.x + b.width, `${n} 탭이 화면 안`).toBeLessThanOrEqual(320.5);
        }
        expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
        for (const [w, px] of [[639, '16px'], [640, '20px'], [1280, '20px']] as const) {
            await page.setViewportSize({ width: w, height: 900 });
            await expect.poll(pads, { message: `${w}px 여백` }).toEqual(names.map(() => [px, px]));
        }
    });
});

test.describe('2. 풀이 탭에서도 스터디 머리와 aside(월간 퀘스트·추천 랭킹)는 그대로', () => {
    test('개요와 풀이 탭에서 탭 줄 위 글과 aside 글이 같다', async ({ page }) => {
        await open(page, { host: true }, { search: '' });
        const read = async () => {
            await expect(aside(page).getByText('월간 퀘스트', { exact: true }).first()).toBeVisible({ timeout: 10_000 });
            const bar = await tabBar(page);
            const top = (await rect(bar)).y;
            const head = await page.evaluate((top) => {
                const out: string[] = [];
                const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
                for (let n = w.nextNode(); n; n = w.nextNode()) {
                    const p = n.parentElement;
                    if (!p || p.closest('script,style') || !n.textContent?.trim()) continue;
                    const r = document.createRange();
                    r.selectNodeContents(n);
                    const b = r.getBoundingClientRect();
                    if (b.width > 0 && b.bottom <= top + 1) out.push(n.textContent.trim());
                }
                return out.join(' ');
            }, top);
            return { head, aside: await visualText(aside(page)) };
        };
        const overview = await read();
        expect(overview.head, '머리에 스터디 제목').toContain('가짜 프론트엔드 딥다이브');
        expect(overview.aside).toContain('추천 랭킹');
        await expect(async () => {
            if (tabQuery(page) !== '풀이') await tab(page, '풀이').click({ timeout: 3_000 });
            expect(tabQuery(page)).toBe('풀이');
        }).toPass({ timeout: 15_000 });
        await expect(cards(page).first()).toBeVisible({ timeout: 10_000 });
        expect(await read(), '풀이 탭 머리·aside').toEqual(overview);
    });
});

test.describe('3. 풀이 목록은 풀이 탭을 열 때만 읽고, 다른 탭에 갔다 오면 처음 쪽부터 다시 읽는다', () => {
    test('개요·문제 탭에서는 요청 없음 → 풀이 탭 → 더 보기 → 개요 → 풀이: 처음 쪽 20개', async ({ page }) => {
        const items = fillers(25);
        const seen: string[] = [];
        page.on('request', (r) => {
            const u = new URL(r.url());
            if (u.pathname.endsWith('/answers/me') && u.pathname.startsWith('/api/studies/')) seen.push(u.pathname + u.search);
        });
        await open(page, { items }, { search: '' });
        await page.waitForLoadState('networkidle');
        await page.waitForTimeout(800);
        await tab(page, '문제').click();
        await expect.poll(() => tabQuery(page)).toBe('문제');
        await page.waitForLoadState('networkidle');
        await page.waitForTimeout(800);
        expect(await backendCalls(LIST_PATH), '개요·문제 탭에서는 요청 없음').toEqual([]);
        expect(seen, '브라우저 요청 없음').toEqual([]);

        await tab(page, '풀이').click();
        await expect(cards(page)).toHaveCount(20, { timeout: 15_000 });
        await pressOn(moreButton(page));
        await expect(cards(page)).toHaveCount(25, { timeout: 10_000 });
        const calls1 = await backendCalls(LIST_PATH);
        expect(calls1).toHaveLength(2);
        expect(new URLSearchParams(calls1[0].search).get('cursor') ?? '', '첫 쪽은 커서 없음').toBe('');

        await tab(page, '개요').click();
        await expect.poll(() => tabQuery(page)).toBeNull();
        await tab(page, '풀이').click();
        await expect(cards(page)).toHaveCount(20, { timeout: 15_000 });
        await expect(moreButton(page)).toBeVisible();
        const calls2 = await backendCalls(LIST_PATH);
        expect(calls2, '돌아오면 다시 읽음').toHaveLength(3);
        expect(new URLSearchParams(calls2[2].search).get('cursor') ?? '', '처음 쪽부터').toBe('');
    });
});

// ═════════════════════════════════════════════════════════════
// 카드(4~8)
// ═════════════════════════════════════════════════════════════
test.describe('4·5·8. 카드 목록·배지·추천·머리 줄', () => {
    test('h2 아래 처음 제출 최신순 카드, 큰 Card 없음·카드마다 흰 Card, 배지(공개 전 "제출 완료"·결과·옛 응답), "추천 N"', async ({ page }) => {
        // 문제 탭 진행 중 제출 행의 "제출 완료" 모양을 먼저 읽는다
        await open(page, {}, { search: QUIZ_TAB });
        const ongoingBadge = quizRow(page.locator('body'), ONGOING.c).getByText(SUBMITTED, { exact: true }).filter({ visible: true });
        await expect(ongoingBadge).toHaveCount(1, { timeout: 10_000 });
        const ongoingLook = await badgeLook(ongoingBadge);
        await expect(async () => {
            if (tabQuery(page) !== '풀이') await tab(page, '풀이').click({ timeout: 3_000 });
            expect(tabQuery(page)).toBe('풀이');
        }).toPass({ timeout: 15_000 });
        await expect(cards(page)).toHaveCount(BASE.length, { timeout: 15_000 });

        // h2와 순서
        await expect(h2(page)).toBeVisible();
        expect((await rect(list(page))).y, '목록은 h2 아래').toBeGreaterThan((await rect(h2(page))).y);
        const titles = await cards(page).evaluateAll((lis) => lis.map((li) => (li.querySelector('h3')?.textContent ?? '').trim()));
        expect(titles, '처음 제출 시각 최신순').toEqual(ordered(BASE).map((i) => i.title));

        // 큰 Card 없음
        const wrapped = await list(page).evaluate((ul) => {
            const out: string[] = [];
            for (let e = ul.parentElement; e && !e.querySelector('aside'); e = e.parentElement) {
                const s = getComputedStyle(e);
                if (parseFloat(s.borderTopWidth) > 0 && !/rgba\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor)) out.push(e.tagName);
            }
            return out;
        });
        expect(wrapped, '목록을 감싼 Card 없음').toEqual([]);
        for (const item of BASE) await cardBox(page, item);

        // 배지
        const want: [FakeMyAnswer, string][] = [
            [D, SUBMITTED],
            [A, CORRECT],
            [B, INCORRECT],
            [C, PENDING],
            [E, SUBMITTED],
            [Fx, SUBMITTED],
        ];
        for (const [item, badge] of want) {
            const card = cardOf(page, item);
            const el = text(card, badge);
            await expect(el, `${item.title}: ${badge}`).toHaveCount(1);
            for (const other of [SUBMITTED, CORRECT, INCORRECT, PENDING].filter((b) => b !== badge)) {
                await expect(text(card, other), `${item.title}: ${other} 없음`).toHaveCount(0);
            }
            const look = await badgeLook(el);
            expect(look.svg, `${item.title}: 배지 아이콘 없음`).toBe(0);
            await expect(card.getByText(/자동 채점/)).toHaveCount(0);
            if (badge === SUBMITTED) {
                expect(sameRgb(look.color, ongoingLook.color) && sameRgb(look.bg, ongoingLook.bg), `${item.title}: 문제 목록 "제출 완료"와 같은 톤 ${JSON.stringify([look, ongoingLook])}`).toBe(true);
            }
        }
        const tone = async (item: FakeMyAnswer, badge: string) => toSrgb((await badgeLook(text(cardOf(page, item), badge))).bg);
        const [cr, cg] = await tone(A, CORRECT);
        expect(cg, '정답은 녹색 쪽').toBeGreaterThan(cr);
        const [ir, ig, ib] = await tone(B, INCORRECT);
        expect(ir > ig && ir > ib, '오답은 빨강 쪽').toBe(true);
        const [pr, pg, pb] = await tone(C, PENDING);
        expect(pr > pb && pg > pb, '채점 대기는 주황·노랑이 아님(이슈 #211 3-12d 힌트 슬레이트: 파랑 ≥ 빨강)').toBe(false);
        // 이슈 #211 3-12d(완료 조건 10): 채점 대기 배지에 ring(hint-border #CBD5E1)이 있어 중립 회색 배지와 가른다
        const ring = await text(cardOf(page, C), PENDING).first().evaluate((el) => getComputedStyle(el).boxShadow);
        expect(ring, '채점 대기 배지 ring(box-shadow)').toContain('rgb(203, 213, 225)');

        // 추천 N: 공개 뒤만, 0도, 아이콘 숨김, 고정폭 숫자
        for (const [item, n] of [[A, 12], [B, 0], [C, 5], [E, 2]] as const) {
            const rec = text(cardOf(page, item), `추천 ${n}`);
            await expect(rec, `${item.title}: 추천 ${n}`).toHaveCount(1);
            const look = await rec.evaluate((el) => {
                let host: Element = el;
                for (let i = 0; i < 2 && !host.querySelector('svg') && host.parentElement; i += 1) host = host.parentElement;
                const svgs = Array.from(host.querySelectorAll('svg'));
                const hidden = svgs.every((s) => s.getAttribute('aria-hidden') === 'true' || Boolean(s.closest('[aria-hidden="true"]')));
                let digits: Element | null = null;
                const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
                for (let n = w.nextNode(); n; n = w.nextNode()) if (/\d/.test(n.textContent ?? '')) digits = n.parentElement;
                return { svgs: svgs.length, hidden, numeric: digits ? getComputedStyle(digits).fontVariantNumeric : '' };
            });
            expect(look.svgs, `${item.title}: 엄지 아이콘`).toBe(1);
            expect(look.hidden, `${item.title}: 아이콘 숨김`).toBe(true);
            expect(look.numeric, `${item.title}: 고정폭 숫자`).toContain('tabular-nums');
        }
        for (const item of [D, Fx]) await expect(cardOf(page, item).getByText(/추천/), `${item.title}: 공개 전 추천 없음`).toHaveCount(0);

        // 머리 줄: 배지 왼쪽·추천 오른쪽 한 줄, 제목·메타는 아래 카드 폭
        const badge = await rect(text(cardOf(page, A), CORRECT));
        const rec = await rect(text(cardOf(page, A), '추천 12'));
        const title = await rect(titleOf(page, A));
        const box = await rect(await cardBox(page, A));
        expect(rec.y < badge.y + badge.height && badge.y < rec.y + rec.height, '배지와 추천이 한 줄').toBe(true);
        expect(rec.x, '추천은 배지 오른쪽').toBeGreaterThan(badge.x + badge.width);
        expect(box.x + box.width - (rec.x + rec.width), '추천은 카드 오른쪽 끝(안쪽 여백 32px 이내)').toBeLessThanOrEqual(32);
        expect(title.y, '제목은 머리 줄 아래').toBeGreaterThanOrEqual(Math.max(badge.y + badge.height, rec.y + rec.height) - 1);
        expect(Math.abs(title.x - badge.x), '제목 왼쪽 = 배지 왼쪽').toBeLessThanOrEqual(1);
        const longTitle = await rect(titleOf(page, I));
        const longRec = await rect(text(cardOf(page, I), '추천 0'));
        expect(longTitle.x + longTitle.width, '긴 제목이 카드 폭(추천 오른쪽 끝까지)을 쓴다').toBeGreaterThanOrEqual(longRec.x + longRec.width - 1);
        // 공개 전: 머리 줄에 배지만, 제목 위치는 공개 뒤 카드와 같다
        const dBadge = await rect(text(cardOf(page, D), SUBMITTED));
        const dTitle = await rect(titleOf(page, D));
        const dBox = await rect(await cardBox(page, D));
        expect(Math.abs(dTitle.y - dBox.y - (title.y - box.y)), '공개 전 제목 위치 = 공개 뒤').toBeLessThanOrEqual(1);
        expect(Math.abs(dBadge.x - dTitle.x), '배지 왼쪽 정렬').toBeLessThanOrEqual(1);
    });
});

test.describe('5. 제목·메타', () => {
    test('제목 h3(긴 제목 두 줄 말줄임), 메타 "{유형} · {M}월 {D}일 제출"·<time>·"· 마감 후 풀이"(알약 아님), 날짜 없으면 유형만', async ({ page }) => {
        await openCards(page);
        await expectTwoLineClamp(titleOf(page, I), '긴 제목');
        const metas: [FakeMyAnswer, string, string | null][] = [
            [D, '주관식 · 3월 15일 제출', '3월 15일'],
            [A, 'O/X · 3월 14일 제출', '3월 14일'],
            [B, `객관식 · 3월 13일 제출 · ${LATE}`, '3월 13일'],
            [C, '코드 · 3월 12일 제출', '3월 12일'],
            [E, '주관식 · 3월 10일 제출', '3월 10일'],
            [G, '주관식', null],
            [H, '주관식', null],
        ];
        for (const [item, want, time] of metas) {
            const link = linkOf(page, item);
            const meta = await byVisual(page, link, want, `${item.title} 메타 "${want}"`);
            const t = meta.locator('time');
            if (time) {
                await expect(t, `${item.title}: <time>`).toHaveCount(1);
                await expect(t).toHaveText(time);
                expect((await rect(meta)).y, '메타는 제목 아래').toBeGreaterThan((await rect(titleOf(page, item))).y);
            } else {
                await expect(link.locator('time'), `${item.title}: 날짜 없음`).toHaveCount(0);
                expect(await visualText(link), `${item.title}: "제출" 덩어리 없음`).not.toMatch(/·|\d+월|제출/);
            }
        }
        // "마감 후 풀이"는 메타 줄 글(알약 아님)
        const late = linkOf(page, B).getByText(LATE, { exact: false }).filter({ visible: true }).last();
        const lateLook = await late.evaluate((el) => {
            let e: Element | null = el;
            const out = { bg: false, border: false, radius: false };
            for (let i = 0; e && i < 2; e = e.parentElement, i += 1) {
                const s = getComputedStyle(e);
                if ((e.textContent ?? '').includes('객관식')) break;
                if (!/rgba\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor)) out.bg = true;
                if (parseFloat(s.borderTopWidth) > 0) out.border = true;
            }
            return out;
        });
        expect(lateLook, '마감 후 풀이: 바탕·테두리 없는 글').toEqual({ bg: false, border: false, radius: false });
        expect(await colorOf(late), '마감 후 풀이 색 = 메타 색').toBe(await colorOf(linkOf(page, B).getByText('객관식', { exact: false }).first()));
    });

    for (const [tz, why] of [
        ['Pacific/Pago_Pago', 'UTC-11: KST 1월 1일이 브라우저로는 전날·전해'],
        ['Pacific/Kiritimati', 'UTC+14: KST 전해 12월 31일이 브라우저로는 다음 해 1월 1일'],
    ] as const) {
        test.describe(tz, () => {
            test.use({ timezoneId: tz });
            test(`KST 날짜·KST "올해"(${why}), 좁은 폭에서 메타 덩어리 사이에서만 꺾임`, async ({ page }) => {
                const newYear = my(40, { title: '가짜 새해 첫 답', type: 'OX', content: 'O', submittedAt: '2029-12-31T15:30:00.000Z' });
                const lastYear = my(41, { title: '가짜 작년 마지막 답', type: 'MULTIPLE_CHOICE', content: '보기 가', submittedAt: '2029-12-31T14:30:00.000Z', lateSolved: true });
                await openCards(page, { items: [newYear, lastYear] }, 320);
                expect(NOW.toISOString()).toBe('2030-03-15T01:00:00.000Z');
                await byVisual(page, linkOf(page, newYear), 'O/X · 1월 1일 제출', '새해 메타');
                const meta = await byVisual(page, linkOf(page, lastYear), `객관식 · 2029년 12월 31일 제출 · ${LATE}`, '작년 메타');
                await expect(linkOf(page, lastYear)).toHaveAccessibleName(/^가짜 작년 마지막 답 정답 객관식\s*,\s*2029년 12월 31일 제출\s*,\s*마감 후 풀이 추천 0$/);
                // 320px에서도 한 줄에 들어갈 수 있어(흉내 배치에서 확인) 메타 폭을 150px로 줄여 꺾이는 자리를 본다
                await meta.evaluate((el) => ((el as HTMLElement).style.maxWidth = '150px'));
                expect(await linesOf(meta, null), '좁힌 메타가 여러 줄(검사 전제)').toBeGreaterThan(1);
                for (const chunk of ['객관식', '2029년 12월 31일 제출', LATE]) {
                    expect(await linesOf(meta, chunk), `덩어리 "${chunk}" 한 줄`).toBe(1);
                }
            });
        });
    }
});

test.describe('6. "내 답변" 미리보기', () => {
    test('유형별 글(주관식 글만·이미지만 "이미지 N장"·코드 원문 고정폭·객관식 쉼표·O/X), HTML 안 그림, 빈 답변은 상자 없음', async ({ page }) => {
        await page.addInitScript(() => ((window as unknown as { __qaXss: number }).__qaXss = 0));
        const xss = my(60, { title: '가짜 위험한 코드 답', type: 'CODE', content: '<img src=x onerror="window.__qaXss=1">', submittedAt: '2030-03-01T00:00:00.000Z' });
        const items = [...BASE, xss];
        await openCards(page, { items });
        const previews: [FakeMyAnswer, string][] = [
            [D, '가짜 마감 전 표시 답'],
            [A, 'O'],
            [B, '보기 가, 보기 나'],
            [C, CODE_SHOWN],
            [K, 'X'],
            [E, '가짜 유형 없는 답'],
            [G, '이미지 2장'],
            [H, '가짜 글과 이미지'],
        ];
        for (const [item, want] of previews) {
            const card = cardOf(page, item);
            const box = await previewBox(page, item);
            const bg = toSrgb(await box.evaluate((el) => getComputedStyle(el).backgroundColor));
            expect(bg[3] > 0 && bg[0] < 255 && Math.abs(bg[0] - bg[2]) < 20, `${item.title}: 회색 상자`).toBe(true);
            expect((await rect(box)).y, `${item.title}: 상자는 메타 아래`).toBeGreaterThan((await rect(titleOf(page, item))).y);
            const body = box.getByText(want.split('\n')[0], { exact: false }).filter({ visible: true }).last();
            await expect(body, `${item.title}: 미리보기 "${want}"`).toBeVisible();
            if (item === C) {
                const look = await body.evaluate((el) => ({ text: (el as HTMLElement).innerText, font: getComputedStyle(el).fontFamily, ws: getComputedStyle(el).whiteSpace }));
                expect(look.text, '코드: 원문 그대로(앞뒤 빈 줄만 뺌)').toBe(CODE_SHOWN);
                expect(look.font, '코드: 고정폭 글꼴').toMatch(/mono|courier|consolas|menlo/i);
                expect(['pre', 'pre-wrap', 'break-spaces'], '코드: 줄바꿈·들여쓰기 유지').toContain(look.ws);
            } else {
                expect((await visualText(box)).replace(MY_ANSWER_LABEL, '').trim(), `${item.title}: 글`).toContain(want);
            }
            await expect(linkOf(page, item)).toHaveAccessibleDescription(new RegExp(esc(want.split('\n')[0])));
            await expect(card.locator('mark, strong, em, p img, img'), `${item.title}: 답변 HTML을 그리지 않음`).toHaveCount(0);
        }
        expect(await visualText(await previewBox(page, D)), '주관식 둘째 문단도 글로').toContain('둘째 문단');
        await expect(cardOf(page, H).getByText(/이미지 \d+장/), '글과 이미지면 글만').toHaveCount(0);
        // 코드 안 HTML은 글 그대로
        await expect(cardOf(page, xss).getByText('<img src=x onerror="window.__qaXss=1">', { exact: true })).toBeVisible();
        expect(await page.evaluate(() => (window as unknown as { __qaXss: number }).__qaXss), '스크립트 실행 없음').toBe(0);
        // 빈 답변: 상자 없음, 설명 없음
        await expect(cardOf(page, Fx).getByText(MY_ANSWER_LABEL, { exact: true }), '빈 답변: 상자 없음').toHaveCount(0);
        await expect(linkOf(page, Fx)).toHaveAccessibleDescription('');
        // 긴 글은 두 줄 말줄임
        const longBody = (await previewBox(page, I)).getByText(/가짜 긴 답변/).last();
        await expectTwoLineClamp(longBody, '긴 미리보기');
    });
});

test.describe('7. 카드 링크: 이름·설명·hover·포커스·이동', () => {
    test('이름은 제목→배지→메타→추천, hover는 제목만 녹색, 키보드 포커스 윤곽선 2px·8px·카드 안, 누르면 문제 화면', async ({ page }) => {
        await openCards(page);
        const link = linkOf(page, A);
        await expect(link, '링크 하나').toHaveCount(1);
        await expect(link).toHaveAccessibleName(/^가짜 클로저가 상태를 기억하는 이유 정답 O\/X\s*,\s*3월 14일 제출 추천 12$/);
        await expect(linkOf(page, D)).toHaveAccessibleName(/^가짜 마감 전에 낸 답 제출 완료 주관식\s*,\s*3월 15일 제출$/);
        await expect(link).toHaveAttribute('href', quizPath(A.deepsId));
        // 링크 안에 배지·추천·제목·메타·미리보기가 모두 있다
        for (const part of [CORRECT, '추천 12', A.title, MY_ANSWER_LABEL]) await expect(text(link, part), `링크 안: ${part}`).toHaveCount(1);
        await expect(link.locator('time')).toHaveCount(1);

        // hover
        const title = titleOf(page, A);
        const bgs = () => link.evaluate((el) => [el, ...Array.from(el.querySelectorAll('*'))].map((e) => getComputedStyle(e).backgroundColor));
        await page.mouse.move(0, 0);
        const before = { color: await colorOf(title), bgs: await bgs() };
        expect(isGreen(before.color), `hover 전 제목은 녹색 아님(${before.color})`).toBe(false);
        await link.hover({ position: { x: 20, y: 5 } });
        await expect.poll(async () => isGreen(await colorOf(title)), { message: 'hover 때 제목 녹색' }).toBe(true);
        await page.waitForTimeout(400);
        expect(await bgs(), '링크 영역 바탕 그대로').toEqual(before.bgs);
        expect(toSrgb(await link.evaluate((el) => getComputedStyle(el).backgroundColor))[3], '링크 바탕 칠 없음').toBe(0);
        await page.mouse.move(0, 0);

        // 키보드 포커스: D 링크(첫 카드, 댓글 버튼 없음) 다음 Tab
        await linkOf(page, D).focus();
        await page.keyboard.press('Tab');
        await expect(link).toBeFocused();
        const ring = await focusRing(link);
        expect(ring.visible, ':focus-visible').toBe(true);
        expect(ring.style, '윤곽선 있음').not.toBe('none');
        expect(ring.width, '2px').toBe('2px');
        expect(isGreen(ring.color), `녹색(${ring.color})`).toBe(true);
        const inner = { l: ring.link.l - ring.off, t: ring.link.t - ring.off, r: ring.link.r + ring.off, b: ring.link.b + ring.off };
        const gaps = [ring.content.l - inner.l, ring.content.t - inner.t, inner.r - ring.content.r, inner.b - ring.content.b];
        for (const g of gaps) expect(Math.abs(g - 8), `내용에서 8px(${gaps.map((x) => x.toFixed(1))})`).toBeLessThanOrEqual(1.5);
        const box = await rect(await cardBox(page, A));
        const outer = { l: inner.l - 2, t: inner.t - 2, r: inner.r + 2, b: inner.b + 2 };
        expect(outer.l >= box.x && outer.t >= box.y && outer.r <= box.x + box.width && outer.b <= box.y + box.height, `윤곽선이 카드 안 ${JSON.stringify([outer, box])}`).toBe(true);
        const ringContrast = contrastRatio(ring.color, 'rgb(255, 255, 255)');
        expect(ringContrast, `윤곽선 대비 ${ringContrast.toFixed(2)}(19)`).toBeGreaterThanOrEqual(3);

        // 누르면 문제 화면
        await link.click();
        await expect(page).toHaveURL(new RegExp(`${esc(quizPath(A.deepsId))}$`), { timeout: 15_000 });
    });
});

// ═════════════════════════════════════════════════════════════
// 댓글 펼치기(9~11)
// ═════════════════════════════════════════════════════════════
test.describe('9·10. "댓글 N개 보기" 펼치기·접기', () => {
    test('버튼 자리·속성·아이콘·hover, 펼치면 내 답변 댓글만 읽기 전용(오래된 순·답글·지운 자리·출제자), 끝에 링크, 접으면 비움, 다시 펼치면 다시 읽음', async ({ page }) => {
        const seen: string[] = [];
        page.on('request', (r) => {
            const u = new URL(r.url());
            if (u.pathname.endsWith('/comments')) seen.push(`${r.method()} ${u.pathname}`);
        });
        await openCards(page);
        // 있는 곳·없는 곳
        for (const item of [A, C, K]) await expect(commentButton(cardOf(page, item)), `${item.title}: 버튼`).toHaveText(showN(item.commentCount));
        for (const item of [D, B, E, Fx, G, H, I]) await expect(commentButton(cardOf(page, item)), `${item.title}: 버튼 없음`).toHaveCount(0);
        const card = cardOf(page, A);
        const btn = commentButton(card);
        const link = linkOf(page, A);
        expect(await btn.evaluate((el) => Boolean(el.closest('a'))), '링크 밖').toBe(false);
        const lb = await rect(link);
        const bb = await rect(btn);
        expect(bb.y, '링크 아래').toBeGreaterThanOrEqual(lb.y + lb.height - 1);
        const box = await rect(await cardBox(page, A));
        expect(bb.y + bb.height, '카드 안').toBeLessThanOrEqual(box.y + box.height);
        await expect(btn).toHaveAttribute('type', 'button');
        await expect(btn).toHaveAttribute('aria-expanded', 'false');
        const controls = await btn.getAttribute('aria-controls');
        expect(controls, 'aria-controls').toBeTruthy();
        expect(await btn.locator('svg').count(), '말풍선·화살표 아이콘').toBe(2);
        const chevron = btn.locator('svg').last();
        const chevronState = () =>
            chevron.evaluate((el) => {
                const cls = el.getAttribute('class') ?? '';
                if (/chevron-up/.test(cls)) return 'up';
                for (let e: Element | null = el, i = 0; e && i < 2; e = e.parentElement, i += 1) {
                    const s = getComputedStyle(e);
                    if (/^matrix\(-1, [^,]+, [^,]+, -1/.test(s.transform) || /^180deg$/.test(s.rotate)) return 'up';
                }
                return 'down';
            });
        expect(await chevronState(), '접힘: 아래 화살표').toBe('down');
        // hover
        await page.mouse.move(0, 0);
        expect(isGreen(await colorOf(btn))).toBe(false);
        await btn.hover();
        await expect.poll(async () => isGreen(await colorOf(btn)), { message: 'hover 때 녹색' }).toBe(true);
        await page.mouse.move(0, 0);

        // 펼치기(Enter)
        await pressOn(btn, 'Enter');
        await expect(btn).toHaveText(COLLAPSE, { timeout: 10_000 });
        await expect(btn).toHaveAttribute('aria-expanded', 'true');
        await expect.poll(chevronState, { message: '펼침: 위 화살표' }).toBe('up');
        const panel = page.locator(`[id="${controls}"]`);
        const listEl = card.getByRole('list', { name: COMMENTS_LIST, exact: true });
        await expect(listEl).toBeVisible({ timeout: 10_000 });
        expect(await listEl.evaluate((el, id) => Boolean(el.closest(`[id="${id}"]`)), controls), 'aria-controls가 펼친 자리').toBe(true);
        await expect(panel).toBeVisible();
        expect(seen, '3-6 댓글 목록 BFF로 한 번').toEqual([`GET /api/studies/${S}/deeps/${A.deepsId}/comments`]);
        // 자리: 버튼 바로 아래 카드 안, 위 구분선
        const lt = await rect(listEl);
        expect(lt.y, '버튼 아래').toBeGreaterThan(bb.y + bb.height - 1);
        expect(lt.y + lt.height, '카드 안').toBeLessThanOrEqual((await rect(await cardBox(page, A))).y + (await rect(await cardBox(page, A))).height);
        const divider = await listEl.evaluate((el, btnTop) => {
            for (let e: Element | null = el; e && e.tagName !== 'LI'; e = e.parentElement) {
                const s = getComputedStyle(e);
                const w = parseFloat(s.borderTopWidth);
                if (w > 0 && w <= 2 && s.borderTopStyle === 'solid' && e.getBoundingClientRect().top >= btnTop) return true;
                const prev = e.previousElementSibling;
                if (prev && (prev.tagName === 'HR' || prev.getAttribute('role') === 'separator')) return true;
            }
            return false;
        }, bb.y);
        expect(divider, '펼친 자리 위 얇은 구분선').toBe(true);
        // 내용: 내 답변 댓글만, 오래된 순, 답글 들여쓰기 목록, 지운 자리, 출제자 꼬리표
        const shown = await visualText(listEl);
        const pos = A_ORDER.map((t) => shown.indexOf(t));
        expect(pos.every((p) => p >= 0), `댓글 모두: ${shown}`).toBe(true);
        expect([...pos].sort((a, b) => a - b), '오래된 순(답글은 그 댓글 아래)').toEqual(pos);
        expect(shown, '다른 답변 댓글 없음').not.toContain('가짜 다른 답변에 단 댓글');
        await expect(listEl.locator(':scope > li')).toHaveCount(3);
        const c1li = listEl.locator(':scope > li').filter({ hasText: '가짜 출제자 피드백' });
        await expect(c1li.getByRole('list', { name: REPLIES_LIST, exact: true }).getByText('가짜 내 답글', { exact: true })).toBeVisible();
        await expect(c1li.getByText(CREATOR_TAG).first()).toBeVisible();
        await expect(c1li.getByText(HOSTM.nickname, { exact: true }).first()).toBeVisible();
        // 읽기 전용. #190(3-9): 누를 것은 지우지 않은 댓글·답글마다 작성자 프로필 버튼 하나뿐이다(지운 자리에는 없음).
        await expect(panel.getByRole('textbox')).toHaveCount(0);
        const pressable = await listEl.evaluate((el) =>
            Array.from(el.querySelectorAll('a, button, input, textarea, select, [tabindex]:not([tabindex="-1"])')).map(
                (e) => `${e.tagName} ${e.getAttribute('aria-label') ?? e.textContent ?? ''}`,
            ),
        );
        expect(pressable, '목록 안 누를 것은 프로필 버튼뿐').toEqual(A_AUTHORS.map((w) => `BUTTON ${profileName(w)}`));
        await expect(panel.getByRole('button'), '답글·삭제 버튼 없음').toHaveCount(A_AUTHORS.length);
        // 끝 링크
        const go = card.getByRole('link', { name: GO_COMMENT, exact: true });
        await expect(go).toHaveAttribute('href', quizPath(A.deepsId));
        expect((await rect(go)).y, '목록 끝').toBeGreaterThan(lt.y + lt.height - 1);
        expect(await go.locator('svg').count(), '오른쪽 화살표').toBeGreaterThanOrEqual(1);
        expect(isGreen(await colorOf(go)), '녹색 글').toBe(true);
        await expectFocusStays(btn, '펼친 뒤 포커스는 버튼');

        // 접기(Space): 비움
        await page.keyboard.press('Space');
        await expect(btn).toHaveText(showN(4));
        await expect(btn).toHaveAttribute('aria-expanded', 'false');
        await expect.poll(chevronState).toBe('down');
        await expect(card.getByText('가짜 출제자 피드백', { exact: true }), '펼친 내용 비움').toHaveCount(0);
        await expect(card.getByRole('link', { name: GO_COMMENT })).toHaveCount(0);
        await expectFocusStays(btn, '접은 뒤 포커스는 버튼');
        // 다시 펼치면 다시 읽음
        await page.keyboard.press('Enter');
        await expect(card.getByText('가짜 출제자 피드백', { exact: true })).toBeVisible({ timeout: 10_000 });
        expect(seen, '다시 읽음').toHaveLength(2);
        expect(await backendCalls(commentsPath(A.deepsId))).toHaveLength(2);

        // 그사이 모두 지워짐: "댓글이 없어요." + 링크만
        const kCard = cardOf(page, K);
        await pressOn(commentButton(kCard));
        await expect(text(kCard, NO_COMMENTS)).toBeVisible({ timeout: 10_000 });
        await expect(kCard.getByRole('link', { name: GO_COMMENT, exact: true })).toHaveAttribute('href', quizPath(K.deepsId));
        await expect(kCard.getByRole('list', { name: COMMENTS_LIST })).toHaveCount(0);
        expect(await visualText(kCard)).not.toContain('가짜 K 다른 답변 댓글');
    });

    test('읽기 전용 댓글 상자는 문제 화면 댓글과 같은 모양이다(같은 댓글을 두 화면에서 비교)', async ({ page }) => {
        const extra: Partial<FakeState> = {
            answersBackend: true,
            quizTypes: true,
            lateHints: true,
            hints: { [A.deepsId]: [] },
            hintPurchases: {},
            lateChoices: { [A.deepsId]: {} },
        };
        const look = async (scope: Locator) => {
            const li = scope.getByText('가짜 출제자 피드백', { exact: true }).first().locator('xpath=ancestor::li[1]');
            const reply = scope.getByText('가짜 내 답글', { exact: true }).first();
            return li.evaluate((root, replyEl) => {
                const boxOf = (start: Element): Element | null => {
                    for (const c of Array.from(start.children)) {
                        if (c.tagName === 'UL' || c.tagName === 'OL') continue;
                        const s = getComputedStyle(c);
                        if (!/rgba\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor) || s.borderTopStyle === 'dashed') return c;
                        const inner = boxOf(c);
                        if (inner) return inner;
                    }
                    return null;
                };
                const box = boxOf(root) as Element;
                const replyLi = (replyEl as Element).closest('li') as Element;
                const replyBox = boxOf(replyLi) as Element;
                const pick = (el: Element) => {
                    const s = getComputedStyle(el);
                    return [s.backgroundColor, s.borderTopLeftRadius, s.paddingLeft, s.paddingTop, s.borderTopWidth].join(' ');
                };
                const textLook = (t: string) => {
                    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
                    for (let n = w.nextNode(); n; n = w.nextNode()) {
                        if ((n.textContent ?? '').trim() === t) {
                            const s = getComputedStyle(n.parentElement as Element);
                            return [s.color, s.fontSize, s.fontWeight, s.lineHeight].join(' ');
                        }
                    }
                    return 'none';
                };
                return {
                    box: pick(box),
                    replyBox: pick(replyBox),
                    indent: Math.round(replyBox.getBoundingClientRect().left - box.getBoundingClientRect().left),
                    nickname: textLook('방장멤버'),
                    content: textLook('가짜 출제자 피드백'),
                };
            }, await reply.elementHandle());
        };
        // 문제 화면
        await resetFakes(fakes({ extra }));
        await page.setViewportSize({ width: 1280, height: 900 });
        await openStudy(page, '');
        await page.goto(quizPath(A.deepsId));
        const myBox = page.getByRole('textbox', { name: '내 답변에 댓글', exact: true });
        await expect(myBox).toBeVisible({ timeout: 20_000 });
        await expect(page.getByText('가짜 출제자 피드백', { exact: true }).first()).toBeVisible({ timeout: 10_000 });
        const onQuiz = await look(page.locator('body'));
        // 풀이 탭
        await page.goto(`${STUDY_PATH}${SOL}`);
        await expect(cards(page)).toHaveCount(BASE.length, { timeout: 15_000 });
        await expand(page, A);
        const onTab = await look(cardOf(page, A).getByRole('list', { name: COMMENTS_LIST, exact: true }));
        expect(onTab, '문제 화면 댓글과 같은 모양').toEqual(onQuiz);
    });
});

test.describe('11. 펼침 읽는 중·못 읽음·401', () => {
    test('읽는 중 회색 블록·"댓글을 불러오는 중"·aria-disabled, 실패 점선 한 줄·다시 시도(다른 카드 그대로), 다시 시도 중·성공 포커스·실패 포커스', async ({ page }) => {
        await page.addInitScript(LIVE_LOG);
        await openCards(page);
        const card = cardOf(page, A);
        const btn = commentButton(card);
        const status = card.locator('[role="status"], output');
        await expect(status, '카드 안 status 줄이 누르기 전에도 있다').toHaveCount(1);
        await expect(status).toHaveText('');
        // 읽는 중
        await patchFakes({ delays: { [`GET ${commentsPath(A.deepsId)}`]: 2_000 } });
        await pressOn(btn);
        await expect(status).toHaveText(C_LOADING);
        await expect(btn).toHaveAttribute('aria-disabled', 'true');
        await expect(btn).toBeFocused();
        const panel = page.locator(`[id="${await btn.getAttribute('aria-controls')}"]`);
        const block = await panel.evaluate((el) => {
            for (const e of Array.from(el.querySelectorAll('*'))) {
                const r = e.getBoundingClientRect();
                const bg = getComputedStyle(e).backgroundColor;
                if (r.width >= 80 && r.height >= 8 && !/rgba\(0, 0, 0, 0\)|transparent/.test(bg) && e.closest('[aria-hidden="true"]') && !(e.textContent ?? '').trim()) return true;
            }
            return false;
        });
        expect(block, '펼친 자리에 aria-hidden 회색 블록').toBe(true);
        await expect(card.getByText('가짜 출제자 피드백', { exact: true })).toBeVisible({ timeout: 10_000 });
        await expect(status).not.toHaveText(C_LOADING);
        await pressOn(btn); // 접기
        await expect(btn).toHaveText(showN(4));

        // 실패
        await patchFakes({ delays: { [`GET ${commentsPath(A.deepsId)}`]: null }, errors: { [`GET ${commentsPath(A.deepsId)}`]: { status: 500, body: {} } } });
        await pressOn(btn);
        const failed = text(card, C_FAILED);
        await expect(failed).toBeVisible({ timeout: 10_000 });
        const retry = button(card, RETRY);
        await expect(retry).toHaveAttribute('type', 'button');
        const dashed = await failed.evaluate((el) => {
            for (let e: Element | null = el; e && e.tagName !== 'LI'; e = e.parentElement) if (getComputedStyle(e).borderTopStyle === 'dashed') return true;
            return false;
        });
        expect(dashed, '점선 상자').toBe(true);
        await expectContrast(failed, '펼침 실패 문구');
        await expect(commentButton(cardOf(page, C)), '다른 카드 그대로').toHaveText(showN(2));
        await expect(text(cardOf(page, C), C_FAILED)).toHaveCount(0);
        // 다시 시도: 중 → 성공(포커스는 "댓글 접기")
        await patchFakes({ errors: { [`GET ${commentsPath(A.deepsId)}`]: null }, delays: { [`GET ${commentsPath(A.deepsId)}`]: 1_500 } });
        await pressOn(retry);
        const busy = button(card, BUSY);
        await expect(busy).toHaveAttribute('aria-disabled', 'true');
        await expect(busy).toBeFocused();
        await expect(card.getByText('가짜 출제자 피드백', { exact: true })).toBeVisible({ timeout: 10_000 });
        await expectFocusStays(btn, '다시 시도 성공 뒤 "댓글 접기"');
        await expect(btn).toHaveText(COLLAPSE);
        // 다시 시도 실패: 포커스는 "다시 시도"
        await pressOn(btn);
        await patchFakes({ delays: { [`GET ${commentsPath(A.deepsId)}`]: null }, errors: { [`GET ${commentsPath(A.deepsId)}`]: { status: 500, body: {} } } });
        await pressOn(btn);
        await expect(failed).toBeVisible({ timeout: 10_000 });
        await patchFakes({ delays: { [`GET ${commentsPath(A.deepsId)}`]: 800 } });
        await pressOn(button(card, RETRY));
        await expect(failed).toBeVisible({ timeout: 10_000 });
        await expect(button(card, BUSY)).toHaveCount(0, { timeout: 10_000 });
        await expectFocusStays(button(card, RETRY), '다시 시도 실패 뒤 "다시 시도"');
    });

    test('펼칠 때 세션이 만료되면(401) 세션 만료 흐름', async ({ page }) => {
        await openCards(page);
        await signedOut();
        await pressOn(commentButton(cardOf(page, A)));
        await expect(page.getByText(SESSION_EXPIRED).filter({ visible: true }).first()).toBeVisible({ timeout: 10_000 });
    });
});

// ═════════════════════════════════════════════════════════════
// 더 보기(12·13)
// ═════════════════════════════════════════════════════════════
test.describe('12·13. 더 보기', () => {
    test('20 → 40 → 45, 응답 커서 그대로·중복 없음, 폭 꽉 찬 보조 버튼, 요청 중 꺼짐·대비·두 번 눌러도 한 번, 새 첫 카드 링크로 포커스, 끝이면 버튼 없음', async ({ page }) => {
        const items = fillers(45);
        await openCards(page, { items });
        const more = moreButton(page);
        await expect(more).toHaveText(MORE);
        await expect(more).toHaveAttribute('type', 'button');
        const lb = await rect(list(page));
        const mb = await rect(more);
        expect(Math.abs(mb.width - lb.width), `폭 꽉 참(${mb.width} vs ${lb.width})`).toBeLessThanOrEqual(1);
        expect(Math.abs(mb.x - lb.x)).toBeLessThanOrEqual(1);
        expect(mb.y, '목록 아래').toBeGreaterThan(lb.y + lb.height - 1);
        const secondary = await more.evaluate((el) => {
            const s = getComputedStyle(el);
            return { border: parseFloat(s.borderTopWidth), bg: s.backgroundColor };
        });
        expect(secondary.border, '보조 버튼 테두리').toBeGreaterThan(0);
        const [r, g, b] = toSrgb(secondary.bg);
        expect((r + g + b) / 3, '보조 버튼 바탕 밝음').toBeGreaterThan(200);
        await expectContrast(more, '켜진 더 보기');

        // 요청 중
        await patchFakes({ delays: { [LIST_KEY]: 2_000 } });
        await pressOn(more);
        await expect(more).toHaveText(BUSY);
        await expect(more).toHaveAttribute('aria-disabled', 'true');
        await expect(more).toBeFocused();
        const opacity = await more.evaluate((el) => {
            let o = 1;
            for (let e: Element | null = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
            return o;
        });
        expect(opacity, '흐리게 만들지 않음').toBe(1);
        await expectContrast(more, '꺼진 더 보기');
        await more.click({ force: true }).catch(() => undefined);
        await page.keyboard.press('Enter');
        await expect(cards(page)).toHaveCount(40, { timeout: 10_000 });
        await page.waitForTimeout(800);
        const calls = await backendCalls(LIST_PATH);
        expect(calls, '두 번 눌러도 요청 한 번').toHaveLength(2);
        const page1 = myAnswersPage(items, null, 20);
        expect(new URLSearchParams(calls[1].search).get('cursor'), '응답 커서 그대로').toBe(page1.nextCursor);
        await expectFocusStays(cards(page).nth(20).getByRole('link').first(), '새로 붙은 첫 카드 링크');
        await expect(cards(page).nth(20).getByRole('link').first()).toHaveAccessibleName(new RegExp(`^${esc(ordered(items)[20].title)}`));

        // 마지막 쪽
        await patchFakes({ delays: { [LIST_KEY]: null } });
        await pressOn(more);
        await expect(cards(page)).toHaveCount(45, { timeout: 10_000 });
        await expect(moreButton(page), '다 보이면 버튼 없음').toHaveCount(0);
        await expectFocusStays(cards(page).nth(40).getByRole('link').first(), '마지막 쪽 첫 카드 링크');
        const titles = await cards(page).evaluateAll((lis) => lis.map((li) => (li.querySelector('h3')?.textContent ?? '').trim()));
        expect(new Set(titles).size, '중복 없음').toBe(45);
        expect(titles).toEqual(ordered(items).map((i) => i.title));
        const third = (await backendCalls(LIST_PATH))[2];
        const page2 = myAnswersPage(items, decodeCursor(page1.nextCursor as string), 20);
        expect(new URLSearchParams(third.search).get('cursor'), '둘째 응답 커서 그대로').toBe(page2.nextCursor);
    });

    test('실패: 카드 그대로, 버튼 위 role=alert(기본 문구·백엔드 message)·버튼 설명, 포커스는 버튼, 다시 누르면 지워짐', async ({ page }) => {
        const items = fillers(30);
        await openCards(page, { items });
        const more = moreButton(page);
        await patchFakes({ errors: { [LIST_KEY]: { status: 500, body: {} } } });
        await pressOn(more);
        const alert = page.getByRole('alert').filter({ hasText: MORE_FAILED });
        await expect(alert).toBeVisible({ timeout: 10_000 });
        await expect(cards(page), '이미 보인 카드 그대로').toHaveCount(20);
        expect((await rect(alert)).y, '버튼 위').toBeLessThan((await rect(more)).y);
        await expect(more).toHaveAccessibleDescription(MORE_FAILED);
        await expectFocusStays(more, '실패 뒤 포커스는 버튼');
        await expect(more).toHaveText(MORE);
        await expectContrast(alert, '더 보기 오류 문구');
        // 다시 누르면 지워지고(요청 중), 백엔드 message면 그 글
        await patchFakes({ errors: { [LIST_KEY]: { status: 500, body: { statusCode: 500, message: '가짜 백엔드 목록 오류', error: 'Error' } } }, delays: { [LIST_KEY]: 1_500 } });
        await pressOn(more);
        await expect(more).toHaveText(BUSY);
        await expect(page.getByRole('alert').filter({ hasText: MORE_FAILED }), '다시 누르면 지워짐').toHaveCount(0);
        const alert2 = page.getByRole('alert').filter({ hasText: '가짜 백엔드 목록 오류' });
        await expect(alert2).toBeVisible({ timeout: 10_000 });
        await expect(more).toHaveAccessibleDescription('가짜 백엔드 목록 오류');
        await expect(more).toBeFocused();
        // 성공하면 지워짐
        await patchFakes({ errors: { [LIST_KEY]: null }, delays: { [LIST_KEY]: null } });
        await pressOn(more);
        await expect(cards(page)).toHaveCount(30, { timeout: 10_000 });
        await expect(page.getByRole('alert').filter({ hasText: '가짜 백엔드 목록 오류' })).toHaveCount(0);
    });
});

// ═════════════════════════════════════════════════════════════
// 빈 상태·읽는 중·못 읽음(14~16)
// ═════════════════════════════════════════════════════════════
test.describe('14. 빈 상태', () => {
    test('점선 상자 두 줄, "문제 탭" 링크는 늘 밑줄, 누르면 문제 탭', async ({ page }) => {
        await open(page, { items: [] });
        const first = text(page, EMPTY_1);
        await expect(first).toBeVisible({ timeout: 15_000 });
        const second = page.getByText(EMPTY_2).filter({ visible: true }).last();
        await expect(second).toBeVisible();
        expect(squash(await visualText(second))).toBe(squash(EMPTY_2));
        const dashed = await first.evaluate((el) => {
            for (let e: Element | null = el; e; e = e.parentElement) if (getComputedStyle(e).borderTopStyle === 'dashed') return e.textContent?.includes('문제 탭') ?? false;
            return false;
        });
        expect(dashed, '두 줄을 담은 점선 상자').toBe(true);
        await expect(list(page).locator(':scope > li')).toHaveCount(0);
        const link = page.getByRole('link', { name: '문제 탭', exact: true });
        await expect(link).toHaveCount(1);
        await page.mouse.move(0, 0);
        expect(await link.evaluate((el) => getComputedStyle(el).textDecorationLine), '늘 밑줄').toContain('underline');
        await expectContrast(first, '빈 상태 첫 줄');
        await expectContrast(second, '빈 상태 둘째 줄');
        await expectContrast(link, '"문제 탭" 링크');
        await link.click();
        await expect.poll(() => tabQuery(page)).toBe('문제');
        await expect(tab(page, '문제')).toHaveAttribute('aria-current', 'page');
    });
});

test.describe('15. 처음 읽는 중', () => {
    test('카드 틀 Skeleton 3개(aria-hidden), 목록 위 늘 있는 role=status에 "풀이를 불러오는 중" 한 번', async ({ page }) => {
        await page.addInitScript(LIVE_LOG);
        await open(page, { extra: { delays: { [LIST_KEY]: 3_000 } } });
        await expect(h2(page)).toBeVisible();
        const section = h2(page).locator('xpath=ancestor::*[.//*[@role="status"] or .//output][1]');
        const listStatus = section.locator('[role="status"]:not(li [role="status"]), output:not(li output)');
        await expect(listStatus).toHaveText(L_LOADING);
        const skeletons = () =>
            section.evaluate((root) => {
                const found: Element[] = [];
                for (const e of Array.from(root.querySelectorAll('[aria-hidden="true"] *, [aria-hidden="true"]'))) {
                    const s = getComputedStyle(e);
                    if (parseFloat(s.borderTopWidth) > 0 && s.backgroundColor === 'rgb(255, 255, 255)' && !found.some((f) => f.contains(e))) found.push(e);
                }
                return found.map((e) => {
                    const s = getComputedStyle(e);
                    return { radius: s.borderTopLeftRadius, border: s.borderTopWidth, bg: s.backgroundColor, pad: s.paddingTop, text: (e.textContent ?? '').trim() };
                });
            });
        const sk = await skeletons();
        expect(sk, `Skeleton 카드 3개 ${JSON.stringify(sk)}`).toHaveLength(3);
        expect(sk.every((s) => s.text === ''), '글 없음').toBe(true);
        await expect(cards(page)).toHaveCount(BASE.length, { timeout: 15_000 });
        const real = await (await cardBox(page, A)).evaluate((e) => {
            const s = getComputedStyle(e);
            return { radius: s.borderTopLeftRadius, border: s.borderTopWidth, bg: s.backgroundColor, pad: s.paddingTop, text: '' };
        });
        expect(sk[0], '카드와 같은 틀').toEqual(real);
        await expect(listStatus, '다 읽은 뒤에도 status 줄은 남는다').toHaveCount(1);
        await expect(listStatus).not.toHaveText(L_LOADING);
        expect((await rect(listStatus)).y, '목록 위').toBeLessThanOrEqual((await rect(list(page))).y);
        expect(await liveCount(page, L_LOADING), '한 번 알림').toBe(1);
    });
});

test.describe('16. 처음 읽기 실패', () => {
    test('점선 상자 기본 문구·"다시 시도", 다시 시도 중 상자 유지·"불러오는 중…"·포커스, 성공하면 h2로 포커스', async ({ page }) => {
        await open(page, { extra: { errors: { [LIST_KEY]: { status: 500, body: {} } } } });
        const failed = text(page, L_FAILED);
        await expect(failed).toBeVisible({ timeout: 15_000 });
        await expect(button(page, RETRY)).toHaveAttribute('type', 'button');
        const box = await mark(page, failed, (el) => {
            for (let e: Element | null = el; e; e = e.parentElement) if (getComputedStyle(e).borderTopStyle === 'dashed') return e;
            return null;
        }, '실패 점선 상자');
        await expect(box.getByRole('button', { name: RETRY, exact: true })).toHaveCount(1);
        await expectContrast(failed, '실패 문구');
        expect((await rect(box)).y, '카드 자리(h2 아래)').toBeGreaterThan((await rect(h2(page))).y);
        await patchFakes({ errors: { [LIST_KEY]: null }, delays: { [LIST_KEY]: 1_500 } });
        await pressOn(box.getByRole('button', { name: RETRY, exact: true }));
        const busy = box.getByRole('button', { name: BUSY, exact: true });
        await expect(busy).toHaveAttribute('aria-disabled', 'true');
        await expect(busy).toBeFocused();
        await expect(box, '다시 시도 중 상자 유지').toBeVisible();
        await expect(cards(page)).toHaveCount(BASE.length, { timeout: 10_000 });
        await expectFocusStays(h2(page), '성공 뒤 h2');
    });

    test('백엔드 message를 보이고, 다시 시도가 실패하면 포커스는 버튼·실패 문구를 다시 알린다', async ({ page }) => {
        await page.addInitScript(LIVE_LOG);
        const msg = '가짜 백엔드 풀이 목록 오류';
        await open(page, { extra: { errors: { [LIST_KEY]: { status: 500, body: { statusCode: 500, message: msg, error: 'Error' } } } } });
        const failed = text(page, msg);
        await expect(failed).toBeVisible({ timeout: 15_000 });
        await expect(text(page, L_FAILED)).toHaveCount(0);
        await expect.poll(() => liveCount(page, msg), { message: '처음 실패 알림' }).toBeGreaterThanOrEqual(1);
        const before = await liveCount(page, msg);
        await patchFakes({ delays: { [LIST_KEY]: 800 } });
        const retry = button(page, RETRY);
        await pressOn(retry);
        await expect(button(page, BUSY)).toBeVisible();
        await expect(button(page, BUSY)).toHaveCount(0, { timeout: 10_000 });
        await expectFocusStays(retry, '다시 시도 실패 뒤 버튼');
        await expect(failed).toBeVisible();
        await expect.poll(() => liveCount(page, msg), { message: '실패 문구를 다시 알림' }).toBeGreaterThan(before);
    });

    test('백엔드에 API가 없어 404여도 같은 기본 문구, 다른 탭은 그대로', async ({ page }) => {
        await open(page, { on: false });
        await expect(text(page, L_FAILED)).toBeVisible({ timeout: 15_000 });
        expect(await visualText(page.locator('body'))).not.toContain('Cannot GET');
        await tab(page, '개요').click();
        await expect.poll(() => tabQuery(page)).toBeNull();
        await expect(page.getByText(ONGOING.a.title, { exact: true }).filter({ visible: true }).first()).toBeVisible({ timeout: 10_000 });
        await expect(aside(page).getByText('월간 퀘스트', { exact: true }).first()).toBeVisible();
        await expect(text(page, L_FAILED)).toHaveCount(0);
    });

    // 탭 이동은 서버 렌더를 거쳐(세션 없으면 /login) 클라이언트 목록 요청까지 가지 않는다. 처음 읽기를 실패시켜 둔 뒤
    // 세션을 끊고 "다시 시도"로 목록 요청을 보내 그 요청이 401일 때의 흐름을 본다(팀장 결정 A, 2026-12-15).
    test('처음 읽기 목록 요청이 401이면(다시 시도) 세션 만료 흐름', async ({ page }) => {
        await open(page, { extra: { errors: { [LIST_KEY]: { status: 500, body: {} } } } });
        await expect(text(page, L_FAILED)).toBeVisible({ timeout: 15_000 });
        await signedOut();
        await patchFakes({ errors: { [LIST_KEY]: null } });
        await pressOn(button(page, RETRY));
        await expect(page.getByText(SESSION_EXPIRED).filter({ visible: true }).first()).toBeVisible({ timeout: 15_000 });
    });
});

// ═════════════════════════════════════════════════════════════
// 폭·대비·구조(18~20)
// ═════════════════════════════════════════════════════════════
/** 풀이 탭 본문(h2에서 위로 목록·상자·버튼을 함께 담은 첫 조상) */
const solRoot = (page: Page) => h2(page).locator('xpath=ancestor::*[.//li or .//button or .//a][1]');
async function expectNoOverflow(page: Page, width: number, what: string) {
    expect(await pageOverflow(page), `${what}: 문서 가로 스크롤 없음`).toBeLessThanOrEqual(0);
    const bad = await solRoot(page).evaluate((main, width) => {
        const out: string[] = [];
        for (const e of Array.from(main.querySelectorAll('li, a, button, p, h2, h3, time, span'))) {
            const r = e.getBoundingClientRect();
            if (r.width < 1 || r.height < 1) continue;
            const st = getComputedStyle(e);
            if (/rect\(0/.test(st.clip) || /inset\(50%\)/.test(st.clipPath)) continue;
            if (r.left < -0.5 || r.right > width + 0.5) out.push(`${e.tagName} ${(e.textContent ?? '').trim().slice(0, 20)} ${Math.round(r.left)}~${Math.round(r.right)}`);
        }
        for (const li of Array.from(main.querySelectorAll('li'))) {
            if (li.scrollWidth > li.clientWidth + 1) out.push(`li 안 넘침 ${(li.textContent ?? '').trim().slice(0, 20)}`);
        }
        return out;
    }, width);
    expect(bad, `${what}: 화면 밖·안 넘침`).toEqual([]);
    const bar = await tabBar(page);
    expect(await bar.evaluate((el) => el.scrollWidth - el.clientWidth), `${what}: 탭 줄 가로 스크롤 없음`).toBeLessThanOrEqual(0);
}

test.describe('18. 폭 320px·1024px·1280px에서 넘침 없음, 누르는 높이 24px 이상', () => {
    for (const width of [320, 1024, 1280]) {
        test(`${width}px: 탭 줄·카드·펼친 댓글·더 보기`, async ({ page }) => {
            const longCode = my(70, { title: '가짜 긴 식별자 코드', type: 'CODE', result: 'PENDING', content: `const ${'veryLongIdentifierName'.repeat(12)} = 1;`, submittedAt: '2030-03-02T00:00:00.000Z' });
            const items = [...BASE, longCode, ...fillers(10)];
            await openCards(page, { items, host: true }, width);
            await expect(moreButton(page)).toBeVisible();
            await expand(page, A);
            await expectNoOverflow(page, width, `${width}px 카드·펼침`);
            const box = await previewBox(page, longCode);
            expect(await box.evaluate((el) => el.scrollWidth - el.clientWidth), '긴 식별자는 상자 안에서 꺾임').toBeLessThanOrEqual(0);
            const btnH = (await rect(commentButton(cardOf(page, C)))).height;
            expect(btnH, '"댓글 N개 보기" 높이').toBeGreaterThanOrEqual(24);
            expect((await rect(cardOf(page, A).getByRole('link', { name: GO_COMMENT, exact: true }))).height, '"문제에서 댓글 남기기" 높이').toBeGreaterThanOrEqual(24);
            const names = ['개요', '문제', '풀이', '설정'];
            const tops = await Promise.all(names.map(async (n) => (await rect(tab(page, n))).y));
            expect(Math.max(...tops) - Math.min(...tops), '방장 탭 넷 한 줄').toBeLessThanOrEqual(2);
        });
    }

    test('320px·1024px: 빈 상태·처음 읽기 실패 상자·더 보기 오류', async ({ page }) => {
        for (const width of [320, 1024]) {
            await open(page, { items: [] }, { width });
            await expect(text(page, EMPTY_1)).toBeVisible({ timeout: 15_000 });
            await expectNoOverflow(page, width, `${width}px 빈 상태`);
            await open(page, { extra: { errors: { [LIST_KEY]: { status: 500, body: {} } } } }, { width });
            await expect(text(page, L_FAILED)).toBeVisible({ timeout: 15_000 });
            await expectNoOverflow(page, width, `${width}px 실패`);
            await openCards(page, { items: fillers(25) }, width);
            await patchFakes({ errors: { [LIST_KEY]: { status: 500, body: {} } } });
            await pressOn(moreButton(page));
            await expect(page.getByRole('alert').filter({ hasText: MORE_FAILED })).toBeVisible({ timeout: 10_000 });
            await expectNoOverflow(page, width, `${width}px 더 보기 오류`);
        }
    });
});

test.describe('19. 새 글자·배지·버튼 대비 4.5 이상', () => {
    test('배지·메타·추천·"내 답변"·미리보기·"이미지 N장"·"댓글 N개 보기"·"문제에서 댓글 남기기"·"댓글이 없어요."', async ({ page }) => {
        await openCards(page);
        await page.mouse.move(0, 0);
        const checks: [Locator, string][] = [
            [text(cardOf(page, D), SUBMITTED), '제출 완료 배지'],
            [text(cardOf(page, A), CORRECT), '정답 배지'],
            [text(cardOf(page, B), INCORRECT), '오답 배지'],
            [text(cardOf(page, C), PENDING), '채점 대기 배지'],
            [cardOf(page, A).locator('time'), '메타 날짜'],
            [linkOf(page, B).getByText(LATE, { exact: false }).last(), '메타 마감 후 풀이'],
            [text(cardOf(page, A), '추천 12'), '추천 N'],
            [text(cardOf(page, A), MY_ANSWER_LABEL), '"내 답변" 이름'],
            [(await previewBox(page, D)).getByText(/가짜 마감 전/).last(), '미리보기 글'],
            [(await previewBox(page, C)).getByText(/const tag/).last(), '코드 미리보기'],
            [(await previewBox(page, G)).getByText(/이미지 2장/).last(), '"이미지 N장"'],
            [commentButton(cardOf(page, A)), '"댓글 N개 보기"'],
        ];
        for (const [loc, name] of checks) await expectContrast(loc, name);
        await expand(page, A);
        await expectContrast(cardOf(page, A).getByRole('link', { name: GO_COMMENT, exact: true }), '"문제에서 댓글 남기기"');
        await pressOn(commentButton(cardOf(page, K)));
        await expect(text(cardOf(page, K), NO_COMMENTS)).toBeVisible({ timeout: 10_000 });
        await expectContrast(text(cardOf(page, K), NO_COMMENTS), '"댓글이 없어요."');
    });
});

test.describe('20. 목록 구조·버튼·키보드 순서', () => {
    test('ul/li 이름 "내가 제출한 풀이", 버튼은 type=button, Tab: 카드 링크 → 댓글 버튼 → (펼침) 작성자 프로필·링크 / (실패) 다시 시도 → 다음 카드 … → 더 보기', async ({ page }) => {
        const items = [...BASE, ...fillers(11)];
        await openCards(page, { items });
        expect(await list(page).evaluate((el) => el.tagName)).toBe('UL');
        expect(await cards(page).evaluateAll((lis) => lis.every((li) => li.tagName === 'LI'))).toBe(true);
        const types = await solRoot(page).evaluate((root) => Array.from(root.querySelectorAll('button')).map((b) => b.getAttribute('type')));
        expect(types.length).toBeGreaterThan(0);
        expect(types.every((t) => t === 'button'), `모든 버튼 type=button ${types}`).toBe(true);
        // A 펼침(Space), C는 실패 상태로 펼침
        await pressOn(commentButton(cardOf(page, A)), 'Space');
        await expect(cardOf(page, A).getByRole('link', { name: GO_COMMENT, exact: true })).toBeVisible({ timeout: 10_000 });
        await patchFakes({ errors: { [`GET ${commentsPath(C.deepsId)}`]: { status: 500, body: {} } } });
        await pressOn(commentButton(cardOf(page, C)), 'Enter');
        await expect(text(cardOf(page, C), C_FAILED)).toBeVisible({ timeout: 10_000 });

        const order = ordered(items).slice(0, 20);
        const expected: string[] = [];
        for (const item of order) {
            expected.push(`link:${item.title}`);
            if (item.revealed && item.commentCount > 0) expected.push('button:comment');
            // #190(3-9): 펼친 댓글마다 작성자 프로필 버튼 하나
            if (item === A) expected.push(...A_AUTHORS.map((w) => `button:${profileName(w)}`), `link:${GO_COMMENT}`);
            if (item === C) expected.push(`button:${RETRY}`);
        }
        expected.push(`button:${MORE}`);
        await linkOf(page, order[0]).focus();
        const got: string[] = [];
        for (let i = 0; i < expected.length; i += 1) {
            got.push(
                await page.evaluate(() => {
                    const el = document.activeElement as HTMLElement;
                    const role = el.tagName === 'A' ? 'link' : el.tagName === 'BUTTON' ? 'button' : el.tagName;
                    const own = el.getAttribute('aria-label') ?? el.textContent ?? '';
                    const name = el.tagName === 'A' ? (el.querySelector('h3')?.textContent ?? el.textContent ?? '') : / 프로필 보기$/.test(own) ? own : el.textContent ?? '';
                    const label = name.replace(/\s+/g, ' ').trim();
                    return `${role}:${role === 'button' && /^댓글 (\d+개 보기|접기)$/.test(label) ? 'comment' : label}`;
                }),
            );
            await page.keyboard.press('Tab');
        }
        expect(got, 'Tab 순서').toEqual(expected);
        // Enter·Space로 쓴다: 더 보기는 Space
        await pressOn(moreButton(page), 'Space');
        await expect(cards(page)).toHaveCount(items.length, { timeout: 10_000 });
    });
});
