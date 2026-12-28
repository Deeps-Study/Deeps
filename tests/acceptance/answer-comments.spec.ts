// 이슈 #180(개편 3차 3-6): 멤버 답변 댓글·답글(한 단계)·내 댓글 삭제 인수 테스트(구현 전에 완료 조건만 보고 씀).
// PM 피드백 2026-12-15: 지난 문제 행 "추천 N · 댓글 N"과 목록 응답의 두 필드를 뺐고(23~25), 640px 미만 문제 목록 행을 2열로 바꾼다(설계 14절, 14-9 모두 A).
//
// 근거: 이슈 #180 완료 조건 1~32, docs/stage3-6-design.md, docs/decisions.md 2026-12-14(3-6 질문 1~4 팀장 결정 A: 640px 미만 댓글 글은
// 아바타 아래까지, "답글"·"삭제"는 글 아래 한 줄, 지난 문제 메타 줄 전체 foreground-muted, "· 답변 작성자" 없음, 요청 중 입력칸 readOnly·버튼 aria-disabled),
// 백엔드 API 모양 deeps-server#54(PR #55). 요청·응답 모양은 support/comment-shape.mjs 한 곳에 있다.
//
// 가짜 백엔드: answerComments를 켜면 멤버 답변·내 답변 commentCount, 댓글 목록·작성·삭제(공개 시점·열람 자격 규칙,
// 목록은 공개 30초 이내면 공개까지 대기). 끄면 옛 백엔드(조건 26). 시간: 앱 서버·가짜 백엔드·브라우저 모두 실제 시계, 공개 시점 = 마감 + 2초.
// 실행 시간을 줄이려고 폭은 1280px을 기본으로 하고, 폭 조건(7·18·25·28)만 다른 폭을 본다. 마감이 지나는 시험은 4 하나다.
// 조건 32(전체 검사·CI)는 이 파일 밖이다.
//
// QA가 정한 해석(팀장 확인 필요):
// 1. 답변 항목은 답변 본문 글에서 위로 올라가 처음 만나는 li 또는 테두리·둥근 모서리 있는 요소다. 내 답변 항목은 "내 답변에 댓글" 입력칸이 든 항목이다.
// 2. 댓글·답글 항목은 그 글에서 위로 처음 만나는 li, 그 "상자"는 li 안(답글 목록 밖)에서 배경색 또는 점선 테두리가 있는 첫 요소다.
// 3. 아바타는 상자 안에서 폭·높이 20~48px로 거의 정사각형이고 둥근(반지름이 폭의 40% 이상) 요소다.
// 4. "포커스는 입력칸에 남고"(15)는 등록 버튼을 눌렀어도 성공 뒤 포커스가 그 답변의 댓글 입력칸에 있는 것으로 본다(버튼으로만 등록하므로).
//    요청 중에는 포커스가 body로 빠지지 않는 것만 본다.
// 5. 꺼짐은 aria-disabled="true"다(toBeDisabled 아님). "회색으로 바뀜"은 켜진 버튼 바탕이 어둡고(상대 휘도 0.1 미만) 꺼진 버튼 바탕은 밝은(0.5 이상) 것이다.
// 6. 화면 읽기 알림은 Card 안 aria-live="polite" 요소의 글이다. "다시 읽힘"은 같은 글이라도 알릴 때마다 그 요소에 DOM 변화가 생기는 것이다.
// 7. 회색 블록(11)은 aria-hidden 안에서 글 없이 배경색이 있고 폭 80px·높이 8px 이상인 가장 안쪽 요소다.
// 8. 답글 들여쓰기(18)는 답글 상자 왼쪽 끝 − 그 댓글 상자 왼쪽 끝이다(약 22px·32px, ±4px). 세로줄은 그 사이의 실선 왼쪽 테두리다.
// 9. 메타(25)는 "출제자 {닉네임}" 한 줄(높이 20px 이하)이고, 화면 읽기 글은 aria-hidden을 뺀(sr-only 포함) 글을 이어 붙여 공백을 줄인 것이다.
// 10. "버튼 줄 자체가 없다"(20)는 남의 답글 상자 안에 버튼이 없고, 상자 아래 끝이 글 아래 끝에서 20px 안인 것이다.
// 11. 모달 [삭제]의 빨강은 배경색 R이 G·B보다 크고 140 이상인 것이다. 바깥 클릭은 화면 왼쪽 위(5,5) 클릭이다.
// 12. 401은 세션을 지운 뒤 요청해 "로그인 세션이 만료되었어요" 글이 보이는 것으로 본다(3-5와 같음).
// 13. 수치 표시 제거(23)는 응답에 옛 recommendCount·commentCount가 남아 있어도 행에 보이지 않는 것까지 본다(배포 순서가 섞여도 같은 화면).
// 14. 좁은 화면 행(14절)의 위치는 행(링크) 왼쪽 위 기준이다. 640px 이상은 3244fba에서 잰 열 위치·세로 위치·높이(±1px)와 같아야 한다.
//     글자 폭에 묶인 값(제목 폭 등)은 OS마다 달라 보지 않는다.
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { BROWSER_URL } from './support/env';
import { patchFakes, readFakes, resetFakes, type FakeAnswer, type FakeComment, type FakeState } from './support/fakes';
import { member, quizRow, sectionOf, type FakeQuiz } from './support/study';
import { F, quizTypeRaw } from './support/quiz-shape.mjs';
import { commentPaths, fakeComment, uuid } from './support/comment-shape.mjs';
import { contrastRatio, toSrgb } from './support/color';
import { expectSessionExpiredOnTop } from './support/session-expired';

// ─── 문구 ──────────────────────────────────────────────────────
const HEADING_NEW = '멤버 답변과 댓글';
const SUB_NEW = '답변별 추천과 토론을 확인하세요.';
const HEADING_OLD = '멤버 답변';
const SUB_OLD = '답변별 추천을 확인하세요.';
const PLACEHOLDER = '이 답변에 댓글을 남겨보세요.';
const REPLY_PLACEHOLDER = '답글을 남겨보세요.';
const SUBMIT = '댓글 등록';
const REPLY_SUBMIT = '답글 등록';
const CANCEL = '취소';
const BUSY = '등록하는 중…';
const EMPTY_REASON = '댓글 내용을 입력해 주세요.';
const REPLY_EMPTY_REASON = '답글 내용을 입력해 주세요.';
const POSTED = '댓글을 등록했어요.';
const REPLIED = '답글을 등록했어요.';
const DELETED_MSG = '댓글을 삭제했어요.';
const POST_FAILED = '댓글을 등록하지 못했어요. 잠시 후 다시 시도해 주세요.';
const REPLY_FAILED = '답글을 등록하지 못했어요. 잠시 후 다시 시도해 주세요.';
const DELETE_FAILED = '댓글을 삭제하지 못했어요. 잠시 후 다시 시도해 주세요.';
const PARENT_GONE = '삭제된 댓글에는 답글을 달 수 없어요.';
const DELETED_PLACE = '삭제된 댓글이에요.';
const LOADING = '댓글을 불러오는 중';
const LOAD_FAILED = '댓글을 불러오지 못했어요.';
const RETRY = '다시 시도';
const RETRYING = '불러오는 중…';
const CONFIRM_C = '댓글을 삭제할까요?';
const CONFIRM_R = '답글을 삭제할까요?';
const CONFIRM_BODY = '삭제하면 되돌릴 수 없어요.';
const DELETE = '삭제';
const DELETING = '삭제하는 중…';
const DEL_MINE_C = '내 댓글 삭제';
const DEL_MINE_R = '내 답글 삭제';
const CREATOR_TAG = /^\s*·\s*출제자\s*$/;
const SESSION_EXPIRED = '로그인 세션이 만료되었어요';
const LATE_TITLE = '마감된 문제예요';
const SOLVE = '2코인으로 문제 풀기';
const ANSWER_SUBMIT = '답변 제출하기';
const WRITE_HEADING = '답변 작성';

// ─── 시간·경로 ─────────────────────────────────────────────────
const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const KST = 9 * HOUR;
const kstDate = (ms = Date.now()) => new Date(ms + KST).toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
/** 2026-12-01 UTC h:m (+ 일) */
const T = (h: number, m: number, d = 1) => new Date(Date.UTC(2026, 11, d, h, m)).toISOString();

const S = 'study-1';
const Q = 'deeps-1';
const STUDY = `/study/${S}`;
const STUDY_QUIZ_TAB = `${STUDY}?tab=${encodeURIComponent('문제')}`;
const QUIZ = `${STUDY}/quiz/${Q}`;
const LIST_PATH = commentPaths.list(S, Q);
const createPath = (answerId: string) => commentPaths.create(S, Q, answerId);
const deletePath = (commentId: string) => commentPaths.remove(S, Q, commentId);

// ─── 가짜 데이터 ───────────────────────────────────────────────
type Who = { id: string; nickname: string };
const ME: Who = { id: 'user-1', nickname: 'tester' };
const CREATOR: Who = { id: 'user-2', nickname: '개발하는 민지' };
const A: Who = { id: 'user-3', nickname: '가짜멤버가' };
const B: Who = { id: 'user-4', nickname: '가짜멤버나' };
const TITLE = '가짜 3-6 문제: 클로저';
const MY_TEXT = '가짜 내 답변 글';
const A_TEXT = '가짜 멤버가 답변 글';
const B_TEXT = '가짜 멤버나 답변 글';
const aid = (who: Who) => `a-${who.id}`;
const boxName = (who: Who | 'mine') => (who === 'mine' ? '내 답변에 댓글' : `${who.nickname} 답변에 댓글`);
const replyName = (nickname: string) => `${nickname} 댓글에 답글`;
/** #190(3-9) 댓글·답글 작성자 프로필 버튼 이름 */
const profileName = (nickname: string) => `${nickname} 프로필 보기`;

type Viewer = 'member' | 'creator' | 'viewAnswer' | 'none' | 'solve';
type QuizType = 'OX' | 'SUBJECTIVE';

function quiz({ type = 'SUBJECTIVE' as QuizType, mine = false, expiresIn = -HOUR } = {}) {
    const expiredAt = Date.now() + expiresIn;
    return {
        id: Q,
        title: TITLE,
        description: '<p>가짜 3-6 문제 본문</p>',
        durationSeconds: 3 * 24 * 60 * 60,
        createdAt: new Date(expiredAt - 3 * DAY).toISOString(),
        expiredAt: new Date(expiredAt).toISOString(),
        hint: null as string | null,
        myAnswerStatus: 'NOT_SUBMITTED',
        isCreatedByMe: mine,
        hasAnswers: false,
        creator: { nickname: mine ? ME.nickname : CREATOR.nickname, profileImageUrl: '' },
        explanation: '<p>가짜 3-6 해설</p>',
        ...quizTypeRaw({ type, choices: [], correct: [], ox: true, guide: null, template: null }),
    };
}
type Quiz = ReturnType<typeof quiz>;

function answer(who: Who, content: string, minutesAgo: number, extra: Partial<FakeAnswer> = {}): FakeAnswer {
    return {
        answerId: aid(who),
        authorId: who.id,
        author: { nickname: who.nickname, image: '' },
        content: `<p>${content}</p>`,
        likedBy: [],
        createdAt: new Date(Date.now() - minutesAgo * MIN).toISOString(),
        [F.selectedChoiceIndexes]: [],
        [F.selectedOx]: null,
        ...extra,
    };
}
const oxAnswer = (who: Who, minutesAgo: number) => answer(who, 'O', minutesAgo, { [F.selectedOx]: true, content: 'O' });

let seq = 0;
/** 댓글 행. id는 UUID */
function cm(answerOf: Who, author: Who, content: string, createdAt: string, o: { parent?: FakeComment; deleted?: boolean } = {}): FakeComment {
    return fakeComment({
        id: uuid(++seq),
        answerId: aid(answerOf),
        author: { ...author, image: '' },
        parentId: o.parent ? o.parent.id : null,
        content,
        createdAt,
        deleted: Boolean(o.deleted),
    }) as FakeComment;
}

function studyDetail() {
    const today = kstDate();
    return {
        id: S,
        title: '가짜 3-6 스터디',
        description: '',
        rule: '',
        status: 'IN_PROGRESS',
        startDate: addDays(today, -40),
        endDate: addDays(today, 30),
        currentMemberCount: 4,
        maxMemberCount: 10,
        tags: ['fake'],
        hasPassword: false,
        hostId: CREATOR.id,
        isHost: false,
    };
}

interface Opts {
    viewer?: Viewer;
    q?: Quiz;
    answers?: FakeAnswer[];
    comments?: FakeComment[];
    /** false면 옛 백엔드(수치·댓글 없음) */
    comments_on?: boolean;
    /** 문제 목록 응답(없으면 이 문제 하나) */
    list?: unknown[];
    extra?: Partial<FakeState>;
}

function fakes(o: Opts = {}): Partial<FakeState> {
    const viewer = o.viewer ?? 'member';
    const q = o.q ?? quiz({ mine: viewer === 'creator' });
    const answers =
        o.answers ??
        (viewer === 'member'
            ? [answer(ME, MY_TEXT, 120), answer(A, A_TEXT, 100), answer(B, B_TEXT, 80)]
            : [answer(A, A_TEXT, 100), answer(B, B_TEXT, 80)]);
    const detail = studyDetail();
    const choices: Record<string, 'SOLVE' | 'VIEW_ANSWER'> = {};
    if (viewer === 'viewAnswer') choices[ME.id] = 'VIEW_ANSWER';
    if (viewer === 'solve') choices[ME.id] = 'SOLVE';
    return {
        redis: { 'token:refresh-e2e': 'access-e2e' },
        accessTokens: ['access-e2e'],
        studies: [detail],
        user: {
            id: ME.id,
            nickname: ME.nickname,
            image: null,
            accounts: [{ provider: 'google', email: 'tester@example.com' }],
            attendance: [],
            coinBalance: 24,
        },
        responses: {
            [`/studies/${S}`]: detail,
            [`/studies/${S}/preview`]: detail,
            [`/studies/${S}/members`]: [
                member({ id: ME.id, nickname: ME.nickname, isHost: false, likes: 3 }),
                member({ id: CREATOR.id, nickname: CREATOR.nickname, isHost: true, likes: 5 }),
                member({ id: A.id, nickname: A.nickname, isHost: false, likes: 1 }),
                member({ id: B.id, nickname: B.nickname, isHost: false, likes: 2 }),
            ],
            [`/studies/${S}/deeps`]: o.list ?? [
                {
                    id: q.id,
                    title: q.title,
                    creator: q.creator,
                    createdAt: q.createdAt,
                    expiredAt: q.expiredAt,
                    isSubmitted: answers.some((a) => a.authorId === ME.id),
                    isCreator: q.isCreatedByMe,
                    submittedCount: answers.length,
                },
            ],
            [`/studies/${S}/deeps/${Q}`]: { ...q, hasAnswers: answers.length > 0 },
        },
        answersBackend: true,
        deepsBackend: true,
        quizTypes: true,
        usersBackend: true,
        answers: { [Q]: answers },
        lateHints: true,
        hints: { [Q]: [] },
        hintPurchases: {},
        lateChoices: { [Q]: choices },
        answerComments: o.comments_on ?? true,
        comments: { [Q]: o.comments ?? [] },
        deepsCreatorIds: { [Q]: q.isCreatedByMe ? ME.id : CREATOR.id },
        ...o.extra,
    };
}

const nest = (status: number, message?: string) => ({
    status,
    body: message === undefined ? { statusCode: status } : { statusCode: status, message, error: 'Error' },
});

/** 기본 댓글(회원 시점): A 답변에 출제자 댓글 c1(답글 r1·r2), 내 댓글 c3. 내 답변에 A의 댓글 c2. B 답변에는 없음 */
function baseComments() {
    const c1 = cm(A, CREATOR, '가짜 출제자 피드백 글', T(4, 5));
    const c2 = cm(ME, A, '가짜 내 답변에 단 댓글', T(4, 10));
    const c3 = cm(A, ME, '가짜 내가 쓴 댓글', T(5, 0));
    const r1 = cm(A, B, '가짜 멤버나 답글', T(15, 30), { parent: c1 });
    const r2 = cm(A, ME, '가짜 내가 쓴 답글', T(16, 0), { parent: c1 });
    return { c1, c2, c3, r1, r2, all: [c1, c2, c3, r1, r2] };
}

// ─── 찾기 도우미 ───────────────────────────────────────────────
const signIn = (page: Page) =>
    page.context().addCookies([{ name: 'refresh_token', value: 'refresh-e2e', url: BROWSER_URL }]);
const h1 = (page: Page) => page.getByRole('heading', { level: 1, name: TITLE, exact: true });
const text = (scope: Page | Locator, t: string) => scope.getByText(t, { exact: true }).filter({ visible: true });
const button = (scope: Page | Locator, name: string | RegExp) =>
    scope.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name }).filter({ visible: true });
const heading = (scope: Page | Locator, name: string) => scope.getByRole('heading', { name, exact: true }).filter({ visible: true });
const textbox = (scope: Page | Locator, name: string) => scope.getByRole('textbox', { name, exact: true });
const anyCommentBox = (scope: Page | Locator) => scope.getByRole('textbox', { name: /답변에 댓글$/ });
const dialog = (page: Page) => page.getByRole('dialog').or(page.getByRole('alertdialog')).filter({ visible: true });
const cardOf = (page: Page, name: string) =>
    heading(page, name)
        .first()
        .locator(`xpath=ancestor::*[self::section or contains(concat(' ', normalize-space(@class), ' '), ' card ')][1]`);
const card = (page: Page) => cardOf(page, HEADING_NEW);
const submitOf = (scope: Locator) => scope.getByRole('button', { name: /^(댓글 등록|등록하는 중…)$/ });
const replySubmitOf = (scope: Locator) => scope.getByRole('button', { name: /^(답글 등록|등록하는 중…)$/ });
const counterOf = (scope: Locator) => scope.getByText(/^\s*\d+\s*\/\s*1000\s*$/);
const liveRegion = (page: Page) => card(page).locator('[aria-live="polite"]');

async function waitHydrated(locator: Locator) {
    await expect
        .poll(() => locator.first().evaluate((el) => Object.keys(el).some((k) => k.startsWith('__react'))), {
            message: '하이드레이션',
            timeout: 20_000,
        })
        .toBe(true);
}

/** 접근 가능한 설명(aria-describedby 글) */
const described = (locator: Locator) =>
    locator.first().evaluate((el) =>
        (el.getAttribute('aria-describedby') ?? '')
            .split(/\s+/)
            .filter(Boolean)
            .map((id) => document.getElementById(id)?.textContent ?? '')
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim(),
    );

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

/** activeElement 요약 */
const active = (page: Page) =>
    page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        return {
            tag: el?.tagName ?? '',
            role: el?.getAttribute('role') ?? '',
            name: (
                el?.getAttribute('aria-label') ??
                ((el?.getAttribute('aria-labelledby') ?? '')
                    .split(/\s+/)
                    .map((id) => (id ? document.getElementById(id)?.textContent ?? '' : ''))
                    .join(' ')
                    .trim() ||
                ((el as HTMLTextAreaElement | null)?.labels?.[0]?.textContent ?? '') ||
                el?.innerText ||
                '')
            )
                .replace(/\s+/g, ' ')
                .trim(),
            inDialog: Boolean(el?.closest('[role="dialog"],[role="alertdialog"]')),
        };
    });

/** 포커스가 locator에 있고 0.5초 뒤에도 남아 있다(QA 메모리: 늦은 빠짐) */
async function expectFocusStays(locator: Locator, name: string) {
    await expect(locator, name).toBeFocused({ timeout: 10_000 });
    await locator.page().waitForTimeout(500);
    await expect(locator, `${name}(0.5초 뒤)`).toBeFocused({ timeout: 100 });
}

let markSeq = 0;
/** anchor에서 찾은 요소에 표시를 달아 다시 찾는다 */
async function mark(page: Page, anchor: Locator, find: (el: Element) => Element | null, what: string): Promise<Locator> {
    const key = `qa-cmt-${++markSeq}`;
    await expect(anchor.first(), what).toBeAttached({ timeout: 10_000 });
    const handle = await anchor.first().evaluateHandle(find);
    const ok = await handle.evaluate((el, key) => {
        if (!(el instanceof Element)) return false;
        el.setAttribute('data-qa-cmt', key);
        return true;
    }, key);
    expect(ok, `${what}을(를) 찾지 못함`).toBe(true);
    return page.locator(`[data-qa-cmt="${key}"]`);
}

/** 해석 1: 답변 항목(li가 있으면 가장 가까운 li, 없으면 테두리·둥근 모서리 있는 첫 조상) */
const itemFrom = (el: Element): Element | null => {
    const li = el.parentElement?.closest('li');
    if (li) return li;
    for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
        const s = getComputedStyle(e);
        if (parseFloat(s.borderTopWidth) > 0 && parseFloat(s.borderTopLeftRadius) > 0) return e;
    }
    return null;
};
const answerItem = (page: Page, contentText: string) =>
    mark(page, card(page).getByText(contentText, { exact: true }), itemFrom, `답변 항목 ${contentText}`);
/** 입력칸 이름으로 답변 항목 */
const answerItemByBox = (page: Page, name: string) => mark(page, textbox(card(page), name), itemFrom, `답변 항목 ${name}`);

/** 해석 2: 댓글·답글 li(글에서 위로 처음 만나는 li) */
const commentLi = (scope: Page | Locator, t: string) => scope.getByText(t, { exact: true }).first().locator('xpath=ancestor::li[1]');
/** 해석 2: li 안(답글 목록 밖) 배경색 또는 점선 테두리 있는 첫 상자 */
const boxIn = (page: Page, li: Locator, what: string) =>
    mark(
        page,
        li,
        (root) => {
            const walk = (e: Element): Element | null => {
                for (const c of Array.from(e.children)) {
                    if (c.tagName === 'UL' || c.tagName === 'OL') continue;
                    const s = getComputedStyle(c);
                    const bg = !/rgba\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor);
                    if (bg || s.borderTopStyle === 'dashed') return c;
                    const inner = walk(c);
                    if (inner) return inner;
                }
                return null;
            };
            return walk(root);
        },
        `${what} 상자`,
    );
const commentsList = (scope: Locator) => scope.getByRole('list', { name: '댓글', exact: true });
const repliesList = (scope: Locator) => scope.getByRole('list', { name: '답글', exact: true });
const topItems = (scope: Locator) => commentsList(scope).locator(':scope > li');
const replyItems = (li: Locator) => repliesList(li).locator(':scope > li');

/** 해석 3: 상자 안 아바타(20~48px, 거의 정사각형, 둥근 요소) */
const avatarIn = (page: Page, box: Locator, what: string) =>
    mark(
        page,
        box,
        (root) => {
            for (const e of Array.from(root.querySelectorAll('*'))) {
                const r = e.getBoundingClientRect();
                const s = getComputedStyle(e);
                const radius = parseFloat(s.borderTopLeftRadius);
                if (r.width >= 20 && r.width <= 48 && Math.abs(r.width - r.height) <= 2 && (radius >= r.width * 0.4 || s.borderTopLeftRadius.endsWith('%'))) return e;
                if (e.tagName === 'IMG' && r.width >= 20 && r.width <= 48) return e;
            }
            return null;
        },
        `${what} 아바타`,
    );
/** 입력칸 왼쪽의 아바타 수 */
const avatarsLeftOf = async (scope: Locator, field: Locator) =>
    field.first().evaluate((f, root) => {
        const fr = f.getBoundingClientRect();
        let n = 0;
        for (const e of Array.from((root as Element).querySelectorAll('*'))) {
            const r = e.getBoundingClientRect();
            const s = getComputedStyle(e);
            const round = parseFloat(s.borderTopLeftRadius) >= r.width * 0.4 || s.borderTopLeftRadius.endsWith('%') || e.tagName === 'IMG';
            if (r.width >= 20 && r.width <= 48 && Math.abs(r.width - r.height) <= 2 && round && r.right <= fr.left + 1 && r.bottom > fr.top - 4 && r.top < fr.bottom) n += 1;
        }
        return n;
    }, await scope.elementHandle());

async function rect(locator: Locator) {
    const b = await locator.first().boundingBox();
    if (!b) throw new Error('요소 위치를 읽지 못함');
    return b;
}

const backendCalls = async (method: string, p: string) => (await readFakes()).calls.filter((c) => c.method === method && c.path === p);

/** 브라우저가 보낸 /api/ 요청 */
function watchRequests(page: Page) {
    const seen: string[] = [];
    page.on('request', (r) => {
        const u = new URL(r.url());
        if (u.pathname.startsWith('/api/')) seen.push(`${r.method()} ${u.pathname}`);
    });
    return seen;
}
const commentRequests = (seen: string[]) => seen.filter((r) => /\/comments(\/|$)/.test(r));

const colorOf = (locator: Locator) => locator.first().evaluate((el) => getComputedStyle(el).color);
const bgOf = (locator: Locator) => locator.first().evaluate((el) => getComputedStyle(el).backgroundColor);
const hex = (h: string) => {
    const n = parseInt(h.slice(1), 16);
    return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};
const sameColor = (a: string, b: string) => {
    const [r1, g1, b1] = toSrgb(a);
    const [r2, g2, b2] = toSrgb(b);
    return Math.abs(r1 - r2) <= 1 && Math.abs(g1 - g2) <= 1 && Math.abs(b1 - b2) <= 1;
};
const luminance = (c: string) => {
    const [r, g, b] = toSrgb(c).map((v) => {
        const x = v / 255;
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** 글자 대비(조상 배경을 겹쳐 계산) */
async function contrastOf(locator: Locator, prop: 'color' | 'outlineColor' | 'borderTopColor' = 'color'): Promise<number> {
    const { color, layers } = await locator.first().evaluate((el, prop) => {
        const layers: string[] = [];
        const start = prop === 'color' ? el : el.parentElement;
        for (let e: Element | null = start; e; e = e.parentElement) layers.push(getComputedStyle(e).backgroundColor);
        return { color: (getComputedStyle(el) as unknown as Record<string, string>)[prop], layers: layers.reverse() };
    }, prop);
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
    await expect(locator.first(), name).toBeAttached();
    const ratio = await contrastOf(locator);
    expect(ratio, `${name} 대비 ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(min);
}

const pageOverflow = (page: Page) =>
    page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth);
async function expectInside(locator: Locator, width: number, name: string) {
    const n = await locator.count();
    for (let i = 0; i < n; i += 1) {
        const item = locator.nth(i);
        if (!(await item.isVisible())) continue;
        const b = await rect(item);
        expect(b.x, `${name} ${i + 1} 왼쪽`).toBeGreaterThanOrEqual(-0.5);
        expect(b.x + b.width, `${name} ${i + 1} 오른쪽`).toBeLessThanOrEqual(width + 0.5);
    }
}
const noInnerOverflow = (locator: Locator) => locator.first().evaluate((el) => el.scrollWidth - el.clientWidth);

const dropSession = () => patchFakes({ redis: { 'token:refresh-e2e': null }, accessTokens: [], refreshTokens: {}, rejectStatus: 401 });

// ─── 화면 열기 ─────────────────────────────────────────────────
async function open(page: Page, o: Opts = {}, width = 1280) {
    await resetFakes(fakes(o));
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await signIn(page);
    await page.goto(QUIZ);
    await expect(h1(page)).toBeAttached({ timeout: 15_000 });
    await waitHydrated(h1(page));
}

/** 댓글까지 읽힌 화면 */
async function openReady(page: Page, o: Opts = {}, width = 1280) {
    await open(page, o, width);
    const first = anyCommentBox(card(page)).first();
    await expect(first).toBeVisible({ timeout: 15_000 });
    await waitHydrated(first);
}

async function openRows(page: Page, list: unknown[], width = 1280, on = true) {
    await resetFakes(fakes({ list, comments_on: on }));
    await page.setViewportSize({ width, height: 900 });
    await signIn(page);
    await page.goto(STUDY_QUIZ_TAB);
}

// ═════════════════════════════════════════════════════════════
// 보이는 곳과 자격(1~4)
// ═════════════════════════════════════════════════════════════
test.describe('1·5·12. 공개 뒤 열람 자격이 있으면 "멤버 답변과 댓글", 답변마다 댓글 영역·입력칸', () => {
    for (const viewer of ['member', 'creator', 'viewAnswer'] as const) {
        test(`${viewer}: 제목·설명, 항목마다 추천·본문 아래 댓글 영역, 입력칸 이름·placeholder·내 아바타·"댓글 등록", 요청 한 번`, async ({ page }) => {
            const seen = watchRequests(page);
            const c = cm(A, B, '가짜 A에 단 B 댓글', T(4, 0));
            await openReady(page, { viewer, comments: [c] });
            await expect(heading(page, HEADING_NEW)).toHaveCount(1);
            await expect(heading(page, HEADING_OLD)).toHaveCount(0);
            const cd = card(page);
            await expect(text(cd, SUB_NEW)).toHaveCount(1);
            await expect(text(cd, SUB_OLD)).toHaveCount(0);
            const items: [string, string][] = [
                ...(viewer === 'member' ? ([[MY_TEXT, boxName('mine')]] as [string, string][]) : []),
                [A_TEXT, boxName(A)],
                [B_TEXT, boxName(B)],
            ];
            await expect(anyCommentBox(cd)).toHaveCount(items.length);
            for (const [content, name] of items) {
                const item = await answerItem(page, content);
                const field = textbox(item, name);
                await expect(field, name).toBeVisible();
                await expect(field).toHaveAttribute('placeholder', PLACEHOLDER);
                await expect(button(item, SUBMIT), `${name} 등록 버튼`).toHaveCount(1);
                const body = await rect(item.getByText(content, { exact: true }));
                expect((await rect(field)).y, `${name}: 본문 아래`).toBeGreaterThan(body.y + body.height - 1);
                const rec = item.getByText(/추천\s*\d+/).filter({ visible: true }).first();
                if (await rec.count()) expect((await rect(field)).y, `${name}: 추천 아래`).toBeGreaterThan((await rect(rec)).y);
                expect(await avatarsLeftOf(item, field), `${name}: 입력칸 왼쪽 내 아바타`).toBe(1);
            }
            // 댓글은 그 답변 항목 안, 본문 아래
            const itemA = await answerItem(page, A_TEXT);
            await expect(itemA.getByText('가짜 A에 단 B 댓글', { exact: true })).toBeVisible();
            const bodyA = await rect(itemA.getByText(A_TEXT, { exact: true }));
            expect((await rect(commentsList(itemA))).y, '댓글 목록은 본문 아래').toBeGreaterThan(bodyA.y + bodyA.height - 1);
            // 출제자 aside 제출 현황 안에는 댓글이 없다(범위 밖)
            await expect(anyCommentBox(page.locator('aside'))).toHaveCount(0);
            await page.waitForTimeout(800);
            expect(await backendCalls('GET', LIST_PATH), '댓글 요청 한 번(조건 5)').toHaveLength(1);
            expect(commentRequests(seen).filter((r) => r.startsWith('GET'))).toHaveLength(1);
        });
    }
});

test.describe('2. 마감 전에는 출제자·풀이자 모두 댓글 영역이 없고 댓글 요청이 없다', () => {
    test('제출한 풀이자와 출제자', async ({ page }) => {
        const seen = watchRequests(page);
        for (const viewer of ['member', 'creator'] as const) {
            await open(page, { viewer, q: quiz({ mine: viewer === 'creator', expiresIn: 2 * HOUR }), comments: [cm(A, B, '가짜 마감 전 댓글', T(4, 0))] });
            await page.waitForLoadState('networkidle');
            await page.waitForTimeout(1_000);
            await expect(anyCommentBox(page), viewer).toHaveCount(0);
            await expect(page.getByRole('list', { name: '댓글', exact: true }), viewer).toHaveCount(0);
            await expect(page.getByRole('button', { name: SUBMIT, exact: true }), viewer).toHaveCount(0);
            await expect(heading(page, HEADING_NEW), viewer).toHaveCount(0);
        }
        expect(commentRequests(seen), '브라우저 댓글 요청 없음').toEqual([]);
        expect(await backendCalls('GET', LIST_PATH), '백엔드 댓글 요청 없음').toEqual([]);
    });
});

test.describe('3. 마감 후 선택 모달·2코인 고르고 제출 전에는 댓글 없음, 제출하면 새로고침 없이 보인다', () => {
    test('모달 → 2코인으로 풀기 → 제출', async ({ page }) => {
        const seen = watchRequests(page);
        await open(page, {
            viewer: 'none',
            q: quiz({ type: 'OX' }),
            answers: [oxAnswer(A, 100)],
            comments: [cm(A, B, '가짜 공개 뒤 보일 댓글', T(4, 0))],
        });
        const late = page.getByRole('dialog', { name: LATE_TITLE, exact: true });
        await expect(late).toBeVisible({ timeout: 10_000 });
        await page.waitForLoadState('networkidle');
        await page.waitForTimeout(1_000);
        expect(commentRequests(seen), '모달 동안 요청 없음').toEqual([]);
        await expect(anyCommentBox(page)).toHaveCount(0);
        const solve = button(late, SOLVE);
        await waitHydrated(solve);
        await solve.click();
        await expect(heading(page, WRITE_HEADING)).toBeVisible({ timeout: 10_000 });
        await page.waitForTimeout(1_000);
        expect(commentRequests(seen), '제출 전 요청 없음').toEqual([]);
        expect(await backendCalls('GET', LIST_PATH)).toEqual([]);
        await expect(anyCommentBox(page)).toHaveCount(0);
        await page.evaluate(() => ((window as unknown as { __qaMark: number }).__qaMark = 1));
        await page.getByRole('button', { name: 'O', exact: true }).or(page.getByRole('radio', { name: 'O', exact: true })).click();
        await page.getByRole('button', { name: ANSWER_SUBMIT, exact: true }).click();
        await expect(textbox(page, boxName('mine'))).toBeVisible({ timeout: 15_000 });
        await expect(textbox(page, boxName(A))).toBeVisible();
        await expect(page.getByText('가짜 공개 뒤 보일 댓글', { exact: true })).toBeVisible();
        expect(await page.evaluate(() => (window as unknown as { __qaMark?: number }).__qaMark), '새로고침 없음').toBe(1);
        expect((await backendCalls('GET', LIST_PATH)).length).toBeGreaterThanOrEqual(1);
    });

    // 회귀(QA 반려 R1): 다른 답변이 없으면 내 답변의 commentCount만으로 댓글 영역을 켜야 한다
    test('다른 답변이 없는 문제를 2코인으로 풀어 혼자 제출해도 새로고침 없이 "멤버 답변과 댓글"·내 답변 입력칸', async ({ page }) => {
        await open(page, { viewer: 'none', q: quiz({ type: 'OX' }), answers: [] });
        const late = page.getByRole('dialog', { name: LATE_TITLE, exact: true });
        await expect(late).toBeVisible({ timeout: 10_000 });
        const solve = button(late, SOLVE);
        await waitHydrated(solve);
        await solve.click();
        await expect(heading(page, WRITE_HEADING)).toBeVisible({ timeout: 10_000 });
        await page.evaluate(() => ((window as unknown as { __qaMark: number }).__qaMark = 1));
        await page.getByRole('button', { name: 'O', exact: true }).or(page.getByRole('radio', { name: 'O', exact: true })).click();
        await page.getByRole('button', { name: ANSWER_SUBMIT, exact: true }).click();
        await expect(heading(page, HEADING_NEW)).toBeVisible({ timeout: 15_000 });
        await expect(textbox(page, boxName('mine'))).toBeVisible({ timeout: 10_000 });
        expect(await page.evaluate(() => (window as unknown as { __qaMark?: number }).__qaMark), '새로고침 없음').toBe(1);
    });
});

test.describe('4. 마감 전에 연 화면이 공개 시점을 지나면 멤버 답변과 함께 댓글도 읽는다', () => {
    test('제출한 풀이자', async ({ page }) => {
        test.setTimeout(60_000);
        await open(page, {
            viewer: 'member',
            q: quiz({ expiresIn: 5 * SEC }),
            answers: [answer(ME, MY_TEXT, 30), answer(A, A_TEXT, 20)],
            comments: [cm(A, CREATOR, '가짜 공개 시점 뒤 댓글', T(4, 0))],
        });
        await expect(anyCommentBox(page)).toHaveCount(0);
        await page.evaluate(() => ((window as unknown as { __qaMark: number }).__qaMark = 1));
        await expect(heading(page, HEADING_NEW)).toBeVisible({ timeout: 30_000 });
        await expect(card(page).getByText('가짜 공개 시점 뒤 댓글', { exact: true })).toBeVisible({ timeout: 15_000 });
        await expect(textbox(card(page), boxName(A))).toBeVisible();
        expect(await page.evaluate(() => (window as unknown as { __qaMark?: number }).__qaMark), '새로고침 없음').toBe(1);
    });

    // 회귀(QA 반려 R2): 마감 전에 혼자 제출하고 연 채 공개 시점을 넘긴다
    test('다른 답변 없이 마감 전에 혼자 제출하고 연 채 공개 시점을 넘기면 새로고침 없이 "멤버 답변과 댓글"·내 답변 입력칸', async ({ page }) => {
        test.setTimeout(60_000);
        await open(page, { viewer: 'none', q: quiz({ type: 'OX', expiresIn: 10 * SEC }), answers: [] });
        const submit = page.getByRole('button', { name: ANSWER_SUBMIT, exact: true });
        await waitHydrated(submit);
        await page.evaluate(() => ((window as unknown as { __qaMark: number }).__qaMark = 1));
        await page.getByRole('button', { name: 'O', exact: true }).or(page.getByRole('radio', { name: 'O', exact: true })).click();
        await submit.click();
        await expect.poll(async () => (await backendCalls('POST', `/studies/${S}/deeps/${Q}/answers`)).length, '마감 전 제출').toBe(1);
        await expect(anyCommentBox(page), '공개 전에는 댓글 없음').toHaveCount(0);
        await expect(heading(page, HEADING_NEW)).toBeVisible({ timeout: 30_000 });
        await expect(textbox(page, boxName('mine'))).toBeVisible({ timeout: 10_000 });
        expect(await page.evaluate(() => (window as unknown as { __qaMark?: number }).__qaMark), '새로고침 없음').toBe(1);
    });
});

// ═════════════════════════════════════════════════════════════
// 댓글 목록(5~11)
// ═════════════════════════════════════════════════════════════
test.describe('5·6·9. 한 번에 받아 답변별로, 오래된 순, 답글은 그 댓글 안 목록, 더 보기 없음, 댓글 없으면 입력칸만', () => {
    test('A 답변 댓글 22개(답글 2개), 내 답변 1개, B 답변 0개', async ({ page }) => {
        const base = baseComments();
        const fillers = Array.from({ length: 20 }, (_, i) => cm(A, B, `가짜 채움 댓글 ${i + 1}`, T(6, i)));
        await openReady(page, { comments: [...base.all, ...fillers] });
        const itemA = await answerItem(page, A_TEXT);
        const tops = topItems(itemA);
        await expect(tops).toHaveCount(22);
        await expect(tops.nth(0)).toContainText(base.c1.content);
        await expect(tops.nth(1)).toContainText(base.c3.content);
        await expect(tops.nth(2)).toContainText('가짜 채움 댓글 1');
        await expect(tops.nth(21)).toContainText('가짜 채움 댓글 20');
        const replies = replyItems(tops.nth(0));
        await expect(replies).toHaveCount(2);
        await expect(replies.nth(0)).toContainText(base.r1.content);
        await expect(replies.nth(1)).toContainText(base.r2.content);
        await expect(repliesList(tops.nth(1))).toHaveCount(0);
        // 답글 묶음 안에 또 답글 목록은 없다(한 단계)
        await expect(repliesList(replies.nth(0))).toHaveCount(0);
        const itemMine = await answerItemByBox(page, boxName('mine'));
        await expect(topItems(itemMine)).toHaveCount(1);
        await expect(topItems(itemMine).first()).toContainText(base.c2.content);
        const itemB = await answerItem(page, B_TEXT);
        await expect(commentsList(itemB)).toHaveCount(0);
        await expect(textbox(itemB, boxName(B))).toBeVisible();
        expect(await visualText(itemB), '빈 상태 문구 없음').not.toMatch(/댓글이 없|첫 댓글|아직 댓글/);
        await expect(card(page).getByRole('button', { name: /더\s?보기/ })).toHaveCount(0);
        await page.waitForTimeout(500);
        expect(await backendCalls('GET', LIST_PATH)).toHaveLength(1);
    });
});

test.describe('7. 댓글·답글 상자', () => {
    // 브라우저 시간대가 한국이 아니어도 KST로 보인다
    test.use({ timezoneId: 'America/Los_Angeles' });

    test('회색 상자·아바타·굵은 닉네임 줄 아래 글, 출제자 "· 출제자" 녹색, 일반 닉네임 색, KST 시각 <time>, 꼬리표·상대 시각 없음', async ({ page }) => {
        const base = baseComments();
        await openReady(page, { comments: base.all });
        const itemA = await answerItem(page, A_TEXT);
        const itemB = await answerItem(page, B_TEXT);
        const headerNickColor = await colorOf(itemB.getByText(B.nickname, { exact: true }).first());
        const cases: [FakeComment, Who, string][] = [
            [base.c1, CREATOR, '2026.12.01 13:05'],
            [base.r1, B, '2026.12.02 00:30'],
            [base.c3, ME, '2026.12.01 14:00'],
        ];
        for (const [c, who, time] of cases) {
            const li = commentLi(itemA, c.content);
            const box = await boxIn(page, li, c.content);
            await avatarIn(page, box, c.content);
            const nick = box.getByText(who.nickname, { exact: true }).first();
            await expect(nick, `${c.content} 닉네임`).toBeVisible();
            expect(Number(await nick.evaluate((el) => getComputedStyle(el).fontWeight)), '굵은 닉네임').toBeGreaterThanOrEqual(600);
            const content = box.getByText(c.content, { exact: true });
            const nb = await rect(nick);
            expect((await rect(content)).y, '닉네임 줄 아래 글').toBeGreaterThanOrEqual(nb.y + nb.height - 1);
            const t = box.locator('time');
            await expect(t, `${c.content} time`).toHaveCount(1);
            await expect(t).toHaveText(time);
            const tb = await rect(t);
            expect(tb.y + tb.height / 2, '시각은 닉네임 줄').toBeGreaterThan(nb.y - 2);
            expect(tb.y + tb.height / 2, '시각은 닉네임 줄').toBeLessThan(nb.y + nb.height + 2);
            const tag = box.getByText(CREATOR_TAG);
            if (who === CREATOR) {
                await expect(tag, '출제자 꼬리표').toHaveCount(1);
                const green = hex('#047857');
                expect(sameColor(await colorOf(nick), green), `출제자 닉네임 녹색 ${await colorOf(nick)}`).toBe(true);
                expect(sameColor(await colorOf(tag), green), `"· 출제자" 녹색 ${await colorOf(tag)}`).toBe(true);
                expect((await rect(tag)).x, '닉네임 뒤').toBeGreaterThanOrEqual(nb.x + nb.width - 1);
            } else {
                await expect(tag, '출제자 아님').toHaveCount(0);
                expect(sameColor(await colorOf(nick), headerNickColor), `일반 닉네임 = 답변 머리 닉네임 색(${await colorOf(nick)} / ${headerNickColor})`).toBe(true);
            }
        }
        const all = await visualText(card(page));
        expect(all, '답변 작성자 꼬리표 없음').not.toContain('작성자');
        expect(all, '상대 시각 없음').not.toMatch(/\d+\s*(초|분|시간|일)\s*전|방금/);
    });

    test('640px 이상은 글이 아바타 오른쪽 열, 640px 미만은 아바타 아래까지 상자 폭', async ({ page }) => {
        const base = baseComments();
        await openReady(page, { comments: base.all }, 1280);
        const itemA = await answerItem(page, A_TEXT);
        const li = commentLi(itemA, base.c1.content);
        const box = await boxIn(page, li, 'c1');
        const avatar = await avatarIn(page, box, 'c1');
        const content = box.getByText(base.c1.content, { exact: true });
        for (const width of [1280, 640]) {
            await page.setViewportSize({ width, height: 900 });
            await expect.poll(async () => (await rect(content)).x - ((await rect(avatar)).x + (await rect(avatar)).width), { message: `${width}px 글은 아바타 오른쪽` }).toBeGreaterThanOrEqual(-0.5);
        }
        await page.setViewportSize({ width: 639, height: 900 });
        await expect.poll(async () => (await rect(content)).x - (await rect(avatar)).x, { message: '639px 글은 아바타 열부터' }).toBeLessThanOrEqual(1);
        const inner = await box.evaluate((el) => {
            const s = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return r.width - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - parseFloat(s.borderLeftWidth) - parseFloat(s.borderRightWidth);
        });
        expect((await rect(content)).width, '글 칸이 상자 안쪽 폭을 다 쓴다').toBeGreaterThanOrEqual(inner - 2);
    });
});

test.describe('8. 댓글 글은 일반 글: HTML 해석 없음, 줄바꿈·연속 공백 유지, 긴 단어·주소 줄바꿈', () => {
    test('태그 글·여러 줄·긴 주소', async ({ page }) => {
        const html = '<b>가짜굵게</b><img src="x" onerror="window.__qaXss=1">';
        const url = `https://example.com/${'a'.repeat(300)}`;
        const c = cm(B, A, `${html}\n둘째 줄   세 칸 공백\n${url}`, T(4, 0));
        await openReady(page, { comments: [c] });
        const itemB = await answerItem(page, B_TEXT);
        const li = itemB.getByText(/가짜굵게/).first().locator('xpath=ancestor::li[1]');
        await expect(li).toBeVisible();
        await expect(li.locator('b, img[src="x"]')).toHaveCount(0);
        const content = li.getByText(/가짜굵게/).first();
        const inner = await content.evaluate((el) => (el as HTMLElement).innerText);
        expect(inner, '태그 글 그대로').toContain(html);
        expect(inner, '줄바꿈·연속 공백').toContain('\n둘째 줄   세 칸 공백\n');
        expect(await page.evaluate(() => (window as unknown as { __qaXss?: number }).__qaXss)).toBeUndefined();
        const box = await boxIn(page, li, '긴 주소');
        expect(await noInnerOverflow(box), '상자 안 넘침 없음').toBeLessThanOrEqual(1);
        const bb = await rect(box);
        const cb = await rect(content);
        expect(cb.x + cb.width, '글이 상자 안').toBeLessThanOrEqual(bb.x + bb.width + 0.5);
        expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
    });
});

test.describe('10. 지운 댓글', () => {
    test('답글이 남은 지운 댓글은 점선 흰 상자 "삭제된 댓글이에요."만, 답글 없는 지운 댓글·지운 답글은 없음', async ({ page }) => {
        const d1 = cm(A, B, '', T(4, 0), { deleted: true });
        const rd1 = cm(A, A, '가짜 남은 답글', T(4, 30), { parent: d1 });
        const d2 = cm(A, B, '', T(4, 5), { deleted: true });
        const c5 = cm(A, B, '가짜 살아 있는 댓글', T(4, 10));
        const rd2 = cm(A, B, '가짜 지운 답글', T(4, 40), { parent: c5, deleted: true });
        const d3 = cm(A, B, '', T(4, 15), { deleted: true });
        const rd3 = cm(A, A, '가짜 지운 답글 둘', T(4, 50), { parent: d3, deleted: true });
        await openReady(page, { comments: [d1, rd1, d2, c5, rd2, d3, rd3] });
        const itemA = await answerItem(page, A_TEXT);
        const tops = topItems(itemA);
        await expect(tops).toHaveCount(2);
        await expect(tops.nth(0)).toContainText(DELETED_PLACE);
        await expect(replyItems(tops.nth(0))).toHaveCount(1);
        await expect(replyItems(tops.nth(0)).first()).toContainText('가짜 남은 답글');
        await expect(tops.nth(1)).toContainText('가짜 살아 있는 댓글');
        await expect(replyItems(tops.nth(1))).toHaveCount(0);
        await expect(card(page).getByText(DELETED_PLACE, { exact: true })).toHaveCount(1);
        await expect(card(page).getByText(/가짜 지운 답글/)).toHaveCount(0);
        const place = await boxIn(page, tops.nth(0), '삭제된 자리');
        await expect(place).toContainText(DELETED_PLACE);
        const st = await place.evaluate((el) => {
            const s = getComputedStyle(el);
            const textEl = Array.from(el.querySelectorAll('*')).find((e) => e.textContent?.trim() === '삭제된 댓글이에요.') ?? el;
            return { border: s.borderTopStyle, bg: s.backgroundColor, italic: getComputedStyle(textEl).fontStyle };
        });
        expect(st.border, '점선 테두리').toBe('dashed');
        expect(sameColor(st.bg, 'rgb(255, 255, 255)'), `흰 바탕 ${st.bg}`).toBe(true);
        expect(st.italic, '기울임 없음').toBe('normal');
        await expect(place.locator('time, img, button')).toHaveCount(0);
        expect(await place.evaluate((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim()), '글만').toBe(DELETED_PLACE);
        // 지운 자리에 "답글" 버튼이 없고(조건 18), 남의 답글이라 답글·삭제 버튼이 없다. #190(3-9): 남은 답글 작성자의 프로필 버튼 하나만 있다.
        await expect(tops.nth(0).getByRole('button')).toHaveCount(1);
        await expect(replyItems(tops.nth(0)).first().getByRole('button', { name: /프로필 보기$/ })).toHaveCount(1);
    });
});

test.describe('11. 댓글 읽는 중과 못 읽음', () => {
    test('읽는 중: 답변 목록은 보이고 댓글 자리에 회색 블록(댓글 있음 2·없음 1), 입력칸 없음, "댓글을 불러오는 중" status 한 번', async ({ page }) => {
        const base = baseComments();
        await open(page, { comments: base.all, extra: { delays: { [`GET ${LIST_PATH}`]: 5_000 } } });
        const cd = card(page);
        await expect(cd.getByText(B_TEXT, { exact: true })).toBeVisible({ timeout: 10_000 });
        await expect(anyCommentBox(cd)).toHaveCount(0);
        const blocks = (item: Locator) =>
            item.evaluate((root) => {
                const hit = (e: Element) => {
                    const s = getComputedStyle(e);
                    const r = e.getBoundingClientRect();
                    return (
                        Boolean(e.closest('[aria-hidden="true"]')) &&
                        !/rgba\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor) &&
                        (e.textContent ?? '').trim() === '' &&
                        r.width >= 80 &&
                        r.height >= 8
                    );
                };
                const all = Array.from(root.querySelectorAll('*')).filter(hit);
                return all.filter((e) => !all.some((o) => o !== e && e.contains(o))).length;
            });
        const itemA = await answerItem(page, A_TEXT);
        const itemB = await answerItem(page, B_TEXT);
        const itemMine = await answerItem(page, MY_TEXT);
        expect(await blocks(itemA), 'A(댓글 있음) 블록').toBe(2);
        expect(await blocks(itemMine), '내 답변(댓글 있음) 블록').toBe(2);
        expect(await blocks(itemB), 'B(댓글 없음) 블록').toBe(1);
        const status = cd.getByRole('status').filter({ hasText: LOADING });
        await expect(status).toHaveCount(1);
        expect(await page.getByText(LOADING).count(), '한 번만').toBe(1);
        await expect(textbox(cd, boxName(B))).toBeVisible({ timeout: 10_000 });
        await expect(cd.getByText(base.c1.content, { exact: true })).toBeVisible();
        expect(await blocks(itemA), '다 읽으면 블록 없음').toBe(0);
    });

    test('못 읽음: 답변 목록 위 점선 한 줄과 "다시 시도" 하나, 입력칸 없음, 다시 시도 중 "불러오는 중…"·aria-disabled·포커스 유지, 성공하면 줄 사라지고 Card 제목에 포커스', async ({ page }) => {
        const base = baseComments();
        await open(page, { comments: base.all, extra: { errors: { [`GET ${LIST_PATH}`]: nest(500) } } });
        const cd = card(page);
        const line = text(cd, LOAD_FAILED);
        await expect(line).toHaveCount(1, { timeout: 10_000 });
        await expect(cd.getByText(A_TEXT, { exact: true })).toBeVisible();
        await expect(anyCommentBox(cd)).toHaveCount(0);
        await expect(commentsList(cd)).toHaveCount(0);
        const retry = cd.getByRole('button', { name: /^(다시 시도|불러오는 중…)$/ });
        await expect(retry).toHaveCount(1);
        await expect(retry).toHaveAccessibleName(RETRY);
        expect((await rect(line)).y, '답변 목록 위').toBeLessThan((await rect(cd.getByText(MY_TEXT, { exact: true }))).y);
        const dashed = await line.evaluate((el) => {
            for (let e: Element | null = el; e; e = e.parentElement) if (getComputedStyle(e).borderTopStyle === 'dashed') return true;
            return false;
        });
        expect(dashed, '점선 테두리').toBe(true);
        await expectContrast(line, '못 읽음 줄');
        await expectContrast(retry, '다시 시도');
        await waitHydrated(retry);
        await patchFakes({ errors: { [`GET ${LIST_PATH}`]: null }, delays: { [`GET ${LIST_PATH}`]: 1_500 } });
        await retry.focus();
        await page.keyboard.press('Enter');
        await expect(retry).toHaveAccessibleName(RETRYING);
        await expect(retry).toHaveAttribute('aria-disabled', 'true');
        await expect(retry).toBeFocused();
        await expect(line).toHaveCount(1);
        await expect(line).toHaveCount(0, { timeout: 10_000 });
        await expect(cd.getByText(base.c1.content, { exact: true })).toBeVisible();
        await expectFocusStays(heading(page, HEADING_NEW), 'Card 제목');
    });

    test('다시 시도가 실패하면 줄이 그대로이고 포커스는 버튼', async ({ page }) => {
        await open(page, { comments: baseComments().all, extra: { errors: { [`GET ${LIST_PATH}`]: nest(500) }, delays: { [`GET ${LIST_PATH}`]: 800 } } });
        const cd = card(page);
        const retry = cd.getByRole('button', { name: /^(다시 시도|불러오는 중…)$/ });
        await expect(retry).toHaveAccessibleName(RETRY, { timeout: 10_000 });
        await waitHydrated(retry);
        const before = (await backendCalls('GET', LIST_PATH)).length;
        await retry.click();
        await expect.poll(async () => (await backendCalls('GET', LIST_PATH)).length, { timeout: 10_000 }).toBeGreaterThan(before);
        await expect(retry).toHaveAccessibleName(RETRY, { timeout: 10_000 });
        await expect(text(cd, LOAD_FAILED)).toHaveCount(1);
        await expectFocusStays(retry, '다시 시도');
    });

    test('401이면 세션 만료 흐름', async ({ page }) => {
        await open(page, { comments: baseComments().all, extra: { errors: { [`GET ${LIST_PATH}`]: nest(500) } } });
        const retry = card(page).getByRole('button', { name: RETRY, exact: true });
        await expect(retry).toHaveCount(1, { timeout: 10_000 });
        await waitHydrated(retry);
        await dropSession();
        await retry.click();
        await expect(page.getByText(SESSION_EXPIRED).filter({ visible: true }).first()).toBeVisible({ timeout: 10_000 });
    });
});

// ═════════════════════════════════════════════════════════════
// 댓글·답글 쓰기(12~19)
// ═════════════════════════════════════════════════════════════
test.describe('13. 입력칸: 여러 줄, 포커스 테두리, Enter는 줄바꿈, 1000자, 같은 줄 오른쪽 "N/1000", 설명 연결', () => {
    test('B 답변 입력칸', async ({ page }) => {
        await openReady(page, {});
        const itemB = await answerItem(page, B_TEXT);
        const field = textbox(itemB, boxName(B));
        expect(await field.evaluate((el) => el.tagName === 'TEXTAREA' || el.getAttribute('aria-multiline') === 'true'), '여러 줄').toBe(true);
        const ring = () =>
            field.evaluate(async (el) => {
                await Promise.all(el.getAnimations().map((a) => a.finished.catch(() => undefined)));
                const s = getComputedStyle(el);
                return `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor} | ${s.boxShadow} | ${s.borderTopColor} ${s.borderTopWidth}`;
            });
        const blurred = await ring();
        await field.click();
        expect(await ring(), '포커스 테두리').not.toBe(blurred);
        const counter = counterOf(itemB);
        await expect(counter).toHaveText(/^\s*0\s*\/\s*1000\s*$/);
        expect(await described(field), '글자 수가 입력칸 설명').toMatch(/0\s*\/\s*1000/);
        expect(await counter.evaluate((el) => Boolean(el.closest('[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"]'))), '칠 때마다 알리지 않음').toBe(false);
        await page.keyboard.type('가짜 첫 줄');
        await page.keyboard.press('Enter');
        await page.keyboard.type('둘째');
        await expect(field).toHaveValue('가짜 첫 줄\n둘째');
        await page.waitForTimeout(500);
        expect(await backendCalls('POST', createPath(aid(B))), 'Enter로 등록 안 됨').toEqual([]);
        await field.fill('a'.repeat(999));
        await field.press('End');
        await page.keyboard.type('bcd');
        await expect.poll(async () => (await field.inputValue()).length, { message: '1000자를 넘지 않음' }).toBe(1000);
        await expect(counter).toHaveText(/^\s*1000\s*\/\s*1000\s*$/);
        const sb = await rect(button(itemB, SUBMIT));
        const cb = await rect(counter);
        expect(cb.y < sb.y + sb.height && sb.y < cb.y + cb.height, '등록 버튼과 같은 줄').toBe(true);
        expect(cb.x, '버튼 오른쪽').toBeGreaterThan(sb.x + sb.width);
    });
});

test.describe('14. 비었거나 공백·줄바꿈만이면 "댓글 등록"이 꺼진다', () => {
    test('aria-disabled·회색 바탕·Tab·이유 설명, 눌러도 요청 없음, 보낼 때 앞뒤 공백 뺌', async ({ page }) => {
        await openReady(page, {});
        const itemB = await answerItem(page, B_TEXT);
        const field = textbox(itemB, boxName(B));
        const submit = button(itemB, SUBMIT);
        await expect(submit).toHaveAttribute('aria-disabled', 'true');
        expect(await described(submit)).toContain(EMPTY_REASON);
        expect(await visualText(itemB), '이유 글은 보이지 않음').not.toContain(EMPTY_REASON);
        const offBg = await bgOf(submit);
        await field.click();
        await page.keyboard.press('Tab');
        await expect(submit, 'Tab으로 감').toBeFocused();
        await submit.click({ force: true });
        await field.fill('   \n  \n ');
        await expect(submit).toHaveAttribute('aria-disabled', 'true');
        await submit.click({ force: true });
        await page.waitForTimeout(400);
        expect(await backendCalls('POST', createPath(aid(B))), '꺼진 버튼은 요청 없음').toEqual([]);
        await field.fill('  가짜 공백 댓글  \n');
        await expect(submit).not.toHaveAttribute('aria-disabled', 'true');
        const onBg = await bgOf(submit);
        expect(luminance(onBg), `켜짐 바탕 어두움 ${onBg}`).toBeLessThan(0.1);
        expect(luminance(offBg), `꺼짐 바탕 밝은 회색 ${offBg}`).toBeGreaterThanOrEqual(0.5);
        await submit.click();
        await expect.poll(async () => (await backendCalls('POST', createPath(aid(B)))).length, { timeout: 10_000 }).toBe(1);
        const sent = (await backendCalls('POST', createPath(aid(B))))[0].body as Record<string, unknown>;
        expect(sent.content, '앞뒤 공백 뺌').toBe('가짜 공백 댓글');
        expect(sent.parentId ?? null, '댓글은 parentId 없음').toBeNull();
    });
});

test.describe('15·31. "댓글 등록"', () => {
    test('두 번 눌러도 한 번, 요청 중 "등록하는 중…"·aria-disabled·readOnly, 성공하면 맨 끝에 붙고 비고 포커스 입력칸, Card 알림 한 곳', async ({ page }) => {
        const prior = cm(B, A, '가짜 먼저 단 댓글', T(4, 0));
        await openReady(page, { comments: [prior], extra: { delays: { [`POST ${createPath(aid(B))}`]: 1_500 } } });
        const itemB = await answerItem(page, B_TEXT);
        const field = textbox(itemB, boxName(B));
        const submit = submitOf(itemB);
        await field.fill('가짜 새 댓글');
        await submit.dblclick();
        await expect(submit).toHaveAccessibleName(BUSY);
        await expect(submit).toHaveAttribute('aria-disabled', 'true');
        expect(await field.evaluate((el) => (el as HTMLTextAreaElement).readOnly), 'readOnly').toBe(true);
        expect((await active(page)).tag, '포커스가 body로 빠지지 않음').not.toBe('BODY');
        await submit.click({ force: true });
        await expect(submit).toHaveAccessibleName(SUBMIT, { timeout: 10_000 });
        const tops = topItems(itemB);
        await expect(tops).toHaveCount(2);
        await expect(tops.nth(1)).toContainText('가짜 새 댓글');
        await expect(tops.nth(1)).toContainText(ME.nickname);
        await expect(tops.nth(1).getByRole('button', { name: DEL_MINE_C, exact: true })).toHaveCount(1);
        await expect(field).toHaveValue('');
        await expectFocusStays(field, '댓글 입력칸');
        expect(await backendCalls('POST', createPath(aid(B))), '요청 한 번').toHaveLength(1);
        const live = liveRegion(page).filter({ hasText: POSTED });
        await expect(live).toHaveCount(1);
        expect(await page.getByText(POSTED).count(), '토스트 없음(알림 줄 하나)').toBe(1);
    });

    test('실패: 글 남음, 버튼 줄 아래 role="alert"·버튼 설명, message 그대로/기본 문구, 다시 입력하거나 누르면 지워짐', async ({ page }) => {
        const key = `POST ${createPath(aid(B))}`;
        await openReady(page, { extra: { errors: { [key]: nest(400, '가짜 백엔드 거절 문구') } } });
        const itemB = await answerItem(page, B_TEXT);
        const field = textbox(itemB, boxName(B));
        const submit = submitOf(itemB);
        await field.fill('가짜 실패할 댓글');
        await submit.click();
        const alert = itemB.getByRole('alert').filter({ hasText: '가짜 백엔드 거절 문구' });
        await expect(alert).toBeVisible({ timeout: 10_000 });
        await expect(field).toHaveValue('가짜 실패할 댓글');
        const sb = await rect(submit);
        expect((await rect(alert)).y, '버튼 줄 아래').toBeGreaterThanOrEqual(sb.y + sb.height - 1);
        expect(await described(submit)).toContain('가짜 백엔드 거절 문구');
        expect(await alert.evaluate((el) => Boolean(el.closest('[aria-live="polite"]'))), '알림 줄이 아니라 자리마다').toBe(false);
        await field.press('End');
        await page.keyboard.type('!');
        await expect(itemB.getByRole('alert')).toHaveCount(0);
        await patchFakes({ errors: { [key]: nest(500) } });
        await submit.click();
        await expect(itemB.getByRole('alert').filter({ hasText: POST_FAILED })).toBeVisible({ timeout: 10_000 });
        await patchFakes({ errors: { [key]: null }, delays: { [key]: 1_500 } });
        await submit.click();
        await expect(submit).toHaveAccessibleName(BUSY);
        await expect(itemB.getByRole('alert'), '다시 누르면 지워짐').toHaveCount(0);
        await expect(topItems(itemB)).toHaveCount(1, { timeout: 10_000 });
    });

    test('401이면 세션 만료 흐름', async ({ page }) => {
        await openReady(page, {});
        const itemB = await answerItem(page, B_TEXT);
        await textbox(itemB, boxName(B)).fill('가짜 만료 댓글');
        await dropSession();
        await submitOf(itemB).click();
        await expect(page.getByText(SESSION_EXPIRED).filter({ visible: true }).first()).toBeVisible({ timeout: 10_000 });
    });
});

test.describe('16. "답글" 버튼과 답글 입력칸', () => {
    test('이름·aria-expanded, 열면 답글 아래 같은 들여쓰기 안 입력칸(아바타 없음)·"답글 등록"·"취소"·글자 수, 포커스, 다시 누르면 닫힘', async ({ page }) => {
        const base = baseComments();
        await openReady(page, { comments: base.all });
        const itemA = await answerItem(page, A_TEXT);
        const c1 = commentLi(itemA, base.c1.content);
        const toggle = c1.getByRole('button', { name: replyName(CREATOR.nickname), exact: true });
        await expect(toggle).toHaveCount(1);
        await expect(toggle).toHaveText(/^\s*답글\s*$/);
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await toggle.click();
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        const field = textbox(c1, replyName(CREATOR.nickname));
        await expect(field).toBeVisible();
        await expect(field).toHaveAttribute('placeholder', REPLY_PLACEHOLDER);
        await expect(field).toBeFocused();
        await expect(button(c1, REPLY_SUBMIT)).toHaveCount(1);
        await expect(button(c1, CANCEL)).toHaveCount(1);
        await expect(counterOf(c1)).toHaveText(/^\s*0\s*\/\s*1000\s*$/);
        const lastReply = await boxIn(page, replyItems(c1).nth(1), 'r2');
        const rb = await rect(lastReply);
        const fb = await rect(field);
        expect(fb.y, '답글 아래').toBeGreaterThanOrEqual(rb.y + rb.height - 1);
        expect(Math.abs(fb.x - rb.x), `같은 들여쓰기(${fb.x} / ${rb.x})`).toBeLessThanOrEqual(2);
        expect(await avatarsLeftOf(c1, field), '아바타 없음').toBe(0);
        await toggle.click();
        await expect(field).toHaveCount(0);
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    });

    test('한 답변 안에 하나만 열림(앞 글은 버림), 답글 요청 중에는 다른 "답글"을 눌러도 아무 일 없음', async ({ page }) => {
        const base = baseComments();
        await openReady(page, { comments: base.all, extra: { delays: { [`POST ${createPath(aid(A))}`]: 2_000 } } });
        const itemA = await answerItem(page, A_TEXT);
        const c1 = commentLi(itemA, base.c1.content);
        const c3 = commentLi(itemA, base.c3.content);
        const t1 = c1.getByRole('button', { name: replyName(CREATOR.nickname), exact: true });
        const t3 = c3.getByRole('button', { name: replyName(ME.nickname), exact: true });
        const f1 = textbox(itemA, replyName(CREATOR.nickname));
        const f3 = textbox(itemA, replyName(ME.nickname));
        await t1.click();
        await f1.fill('가짜 버려질 글');
        await t3.click();
        await expect(f1).toHaveCount(0);
        await expect(f3).toBeVisible();
        await expect(t1).toHaveAttribute('aria-expanded', 'false');
        await t1.click();
        await expect(f1).toHaveValue('');
        await expect(f3).toHaveCount(0);
        await f1.fill('가짜 요청 중 답글');
        await replySubmitOf(c1).click();
        await expect(replySubmitOf(c1)).toHaveAccessibleName(BUSY);
        await t3.click({ force: true });
        await expect(f3, '요청 중 다른 답글 안 열림').toHaveCount(0);
        await expect(f1).toBeVisible();
        await expect(f1).toHaveCount(0, { timeout: 10_000 });
        await expect(replyItems(c1)).toHaveCount(3);
    });
});

test.describe('17. 답글 등록·취소', () => {
    test('빈 이유, 요청 중 "등록하는 중…"·"취소" aria-disabled·readOnly·Esc 무시, 성공하면 닫히고 답글 맨 끝·포커스 "답글"·알림, 본문 { content, parentId }', async ({ page }) => {
        const base = baseComments();
        const key = `POST ${createPath(aid(A))}`;
        await openReady(page, { comments: base.all, extra: { delays: { [key]: 1_500 } } });
        const itemA = await answerItem(page, A_TEXT);
        const c1 = commentLi(itemA, base.c1.content);
        const toggle = c1.getByRole('button', { name: replyName(CREATOR.nickname), exact: true });
        await toggle.click();
        const field = textbox(c1, replyName(CREATOR.nickname));
        const submit = replySubmitOf(c1);
        await expect(submit).toHaveAttribute('aria-disabled', 'true');
        expect(await described(submit)).toContain(REPLY_EMPTY_REASON);
        await field.fill('  가짜 새 답글  ');
        await expect(submit).not.toHaveAttribute('aria-disabled', 'true');
        await field.focus();
        await page.keyboard.press('Tab');
        await expect(submit).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(submit).toHaveAccessibleName(BUSY);
        await expect(submit).toHaveAttribute('aria-disabled', 'true');
        await expect(c1.getByRole('button', { name: CANCEL, exact: true })).toHaveAttribute('aria-disabled', 'true');
        expect(await field.evaluate((el) => (el as HTMLTextAreaElement).readOnly), 'readOnly').toBe(true);
        await field.focus();
        await page.keyboard.press('Escape');
        await expect(field, '요청 중 Esc 무시').toBeVisible();
        await expect(field).toHaveCount(0, { timeout: 10_000 });
        await expect(replyItems(c1)).toHaveCount(3);
        await expect(replyItems(c1).nth(2)).toContainText('가짜 새 답글');
        await expectFocusStays(toggle, '"답글" 버튼');
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await expect(liveRegion(page).filter({ hasText: REPLIED })).toHaveCount(1);
        const posts = await backendCalls('POST', createPath(aid(A)));
        expect(posts).toHaveLength(1);
        expect(posts[0].body).toEqual({ content: '가짜 새 답글', parentId: base.c1.id });
    });

    test('"취소"·Esc는 닫고 포커스 "답글", 쓴 글은 버림', async ({ page }) => {
        const base = baseComments();
        await openReady(page, { comments: base.all });
        const itemA = await answerItem(page, A_TEXT);
        const c1 = commentLi(itemA, base.c1.content);
        const toggle = c1.getByRole('button', { name: replyName(CREATOR.nickname), exact: true });
        const field = textbox(c1, replyName(CREATOR.nickname));
        await toggle.click();
        await field.fill('가짜 취소할 글');
        await button(c1, CANCEL).click();
        await expect(field).toHaveCount(0);
        await expectFocusStays(toggle, '취소 뒤 "답글"');
        await toggle.click();
        await expect(field).toHaveValue('');
        await page.keyboard.type('가짜 Esc 글');
        await page.keyboard.press('Escape');
        await expect(field).toHaveCount(0);
        await expectFocusStays(toggle, 'Esc 뒤 "답글"');
        expect(await backendCalls('POST', createPath(aid(A)))).toEqual([]);
    });

    test('실패: 기본 문구·message, role="alert", 글 남음', async ({ page }) => {
        const base = baseComments();
        const key = `POST ${createPath(aid(A))}`;
        await openReady(page, { comments: base.all, extra: { errors: { [key]: nest(500) } } });
        const itemA = await answerItem(page, A_TEXT);
        const c1 = commentLi(itemA, base.c1.content);
        await c1.getByRole('button', { name: replyName(CREATOR.nickname), exact: true }).click();
        const field = textbox(c1, replyName(CREATOR.nickname));
        await field.fill('가짜 실패할 답글');
        await replySubmitOf(c1).click();
        await expect(c1.getByRole('alert').filter({ hasText: REPLY_FAILED })).toBeVisible({ timeout: 10_000 });
        await expect(field).toHaveValue('가짜 실패할 답글');
        expect(await described(replySubmitOf(c1))).toContain(REPLY_FAILED);
        await patchFakes({ errors: { [key]: nest(403, '가짜 답글 거절 문구') } });
        await replySubmitOf(c1).click();
        await expect(c1.getByRole('alert').filter({ hasText: '가짜 답글 거절 문구' })).toBeVisible({ timeout: 10_000 });
    });
});

test.describe('18. 답글 들여쓰기와 세로줄', () => {
    test('640px 미만 약 22px, 이상 약 32px, 왼쪽 세로줄, 답글에는 "답글" 버튼 없음', async ({ page }) => {
        const base = baseComments();
        await openReady(page, { comments: base.all }, 1280);
        const itemA = await answerItem(page, A_TEXT);
        const c1 = commentLi(itemA, base.c1.content);
        const parent = await boxIn(page, c1, 'c1');
        const reply = await boxIn(page, replyItems(c1).first(), 'r1');
        const indent = async () => (await rect(reply)).x - (await rect(parent)).x;
        for (const [width, want] of [
            [1280, 32],
            [639, 22],
        ] as const) {
            await page.setViewportSize({ width, height: 900 });
            await expect.poll(indent, { message: `${width}px 들여쓰기 약 ${want}px` }).toBeGreaterThanOrEqual(want - 4);
            expect(await indent()).toBeLessThanOrEqual(want + 4);
            const line = await repliesList(c1).evaluate((list, li) => {
                for (let e: Element | null = list; e && e !== li; e = e.parentElement) {
                    const s = getComputedStyle(e);
                    if (parseFloat(s.borderLeftWidth) >= 1 && s.borderLeftStyle === 'solid') return e.getBoundingClientRect().left;
                }
                return null;
            }, await c1.elementHandle());
            expect(line, `${width}px 세로줄`).not.toBeNull();
            const pb = await rect(parent);
            expect(line as number).toBeGreaterThanOrEqual(pb.x - 0.5);
            expect(line as number).toBeLessThan((await rect(reply)).x);
        }
        for (let i = 0; i < 2; i += 1) {
            await expect(replyItems(c1).nth(i).getByRole('button', { name: /댓글에 답글$/ })).toHaveCount(0);
        }
    });
});

test.describe('19. 답글을 다는 사이 그 댓글이 지워져 404', () => {
    test('답글이 남아 "삭제된 댓글이에요." 자리가 되면 입력칸은 열린 채, 글 남음, "답글 등록" 꺼짐·오류가 이유', async ({ page }) => {
        const c1 = cm(A, CREATOR, '가짜 곧 지워질 댓글', T(4, 0));
        const r1 = cm(A, B, '가짜 남는 답글', T(4, 30), { parent: c1 });
        await openReady(page, { comments: [c1, r1] });
        const itemA = await answerItem(page, A_TEXT);
        const li = commentLi(itemA, c1.content);
        await li.getByRole('button', { name: replyName(CREATOR.nickname), exact: true }).click();
        const field = textbox(itemA, replyName(CREATOR.nickname));
        await field.fill('가짜 늦은 답글');
        await patchFakes({ comments: { [Q]: [{ ...c1, content: '', deletedAt: T(5, 0) }, r1] } });
        const before = (await backendCalls('GET', LIST_PATH)).length;
        await replySubmitOf(itemA).click();
        await expect(itemA.getByRole('alert').filter({ hasText: PARENT_GONE })).toBeVisible({ timeout: 10_000 });
        await expect.poll(async () => (await backendCalls('GET', LIST_PATH)).length, { message: '댓글을 다시 읽음' }).toBeGreaterThan(before);
        await expect(itemA.getByText(DELETED_PLACE, { exact: true })).toBeVisible({ timeout: 10_000 });
        await expect(itemA.getByText('가짜 남는 답글', { exact: true })).toBeVisible();
        await expect(field).toBeVisible();
        await expect(field).toHaveValue('가짜 늦은 답글');
        const submit = replySubmitOf(itemA);
        await expect(submit).toHaveAttribute('aria-disabled', 'true');
        expect(await described(submit)).toContain(PARENT_GONE);
    });

    test('그 댓글이 목록에서 사라지면 입력칸도 사라지고 포커스는 그 답변의 댓글 입력칸', async ({ page }) => {
        const c6 = cm(A, B, '가짜 답글 없는 댓글', T(4, 0));
        await openReady(page, { comments: [c6] });
        const itemA = await answerItem(page, A_TEXT);
        await commentLi(itemA, c6.content).getByRole('button', { name: replyName(B.nickname), exact: true }).click();
        const field = textbox(itemA, replyName(B.nickname));
        await field.fill('가짜 늦은 답글');
        await patchFakes({ comments: { [Q]: [{ ...c6, content: '', deletedAt: T(5, 0) }] } });
        await replySubmitOf(itemA).click();
        await expect(field).toHaveCount(0, { timeout: 10_000 });
        await expect(itemA.getByText(c6.content, { exact: true })).toHaveCount(0);
        await expectFocusStays(textbox(itemA, boxName(A)), 'A 댓글 입력칸');
    });
});

// ═════════════════════════════════════════════════════════════
// 내 댓글 삭제(20~22)
// ═════════════════════════════════════════════════════════════
test.describe('20. "삭제"는 내 댓글·답글에만', () => {
    test('출제자 시점: 내 댓글 "답글"·"삭제", 내 답글 "삭제", 남의 댓글 "답글"만, 남의 답글은 버튼 줄 없음', async ({ page }) => {
        const k1 = cm(A, ME, '가짜 출제자 내 댓글', T(4, 0));
        const kr1 = cm(A, ME, '가짜 출제자 내 답글', T(4, 10), { parent: k1 });
        const kr2 = cm(A, A, '가짜 남의 답글', T(4, 20), { parent: k1 });
        const k2 = cm(A, A, '가짜 남의 댓글', T(4, 30));
        await openReady(page, { viewer: 'creator', comments: [k1, kr1, kr2, k2] });
        const itemA = await answerItem(page, A_TEXT);
        const names = async (box: Locator) =>
            box.getByRole('button').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? (e as HTMLElement).innerText.trim()));
        const b1 = await boxIn(page, commentLi(itemA, k1.content), 'k1');
        // #190(3-9): 머리 줄 맨 앞은 작성자 프로필 버튼
        expect(await names(b1)).toEqual([profileName(ME.nickname), replyName(ME.nickname), DEL_MINE_C]);
        await expect(b1.getByRole('button', { name: DEL_MINE_C, exact: true })).toHaveText(/^\s*삭제\s*$/);
        const rb = await rect(b1.getByRole('button', { name: replyName(ME.nickname), exact: true }));
        const db = await rect(b1.getByRole('button', { name: DEL_MINE_C, exact: true }));
        expect(db.x, '"삭제"는 "답글" 다음').toBeGreaterThan(rb.x);
        const cb = await rect(b1.getByText(k1.content, { exact: true }));
        expect(rb.y, '글 아래 한 줄').toBeGreaterThanOrEqual(cb.y + cb.height - 1);
        await expect(b1.getByText(CREATOR_TAG), '내가 출제자면 "· 출제자"').toHaveCount(1);
        const br1 = await boxIn(page, commentLi(itemA, kr1.content), 'kr1');
        expect(await names(br1)).toEqual([profileName(ME.nickname), DEL_MINE_R]);
        const br2 = await boxIn(page, commentLi(itemA, kr2.content), 'kr2');
        expect(await names(br2)).toEqual([profileName(A.nickname)]);
        const gap = await br2.evaluate((box, t) => {
            const el = Array.from(box.querySelectorAll('*')).find((e) => e.textContent?.trim() === t && e.children.length === 0) as Element;
            return box.getBoundingClientRect().bottom - el.getBoundingClientRect().bottom;
        }, kr2.content);
        expect(gap, '남의 답글은 버튼 줄 없음').toBeLessThan(20);
        const b2 = await boxIn(page, commentLi(itemA, k2.content), 'k2');
        expect(await names(b2), '출제자에게도 남의 댓글 삭제 없음').toEqual([profileName(A.nickname), replyName(A.nickname)]);
    });
});

test.describe('21. 삭제 확인 모달', () => {
    test('제목·본문·[취소][삭제] 나란히([삭제] 빨강), 처음 포커스 [취소], Tab은 두 버튼만, 답글이면 "답글을 삭제할까요?"', async ({ page }) => {
        const base = baseComments();
        await openReady(page, { comments: base.all });
        const itemA = await answerItem(page, A_TEXT);
        const del = commentLi(itemA, base.c3.content).getByRole('button', { name: DEL_MINE_C, exact: true });
        await del.click();
        const d = page.getByRole('dialog', { name: CONFIRM_C, exact: true }).or(page.getByRole('alertdialog', { name: CONFIRM_C, exact: true }));
        await expect(d).toBeVisible();
        await expect(text(d, CONFIRM_BODY)).toHaveCount(1);
        const cancel = button(d, CANCEL);
        const ok = button(d, DELETE);
        await expect(d.getByRole('button')).toHaveCount(2);
        const cb = await rect(cancel);
        const ob = await rect(ok);
        expect(Math.abs(cb.y - ob.y), '나란히').toBeLessThanOrEqual(2);
        expect(cb.x, '[취소] 왼쪽').toBeLessThan(ob.x);
        const [r, g, b] = toSrgb(await bgOf(ok));
        expect(r > g && r > b && r >= 140, `[삭제] 빨강 ${await bgOf(ok)}`).toBe(true);
        await expect(cancel).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(ok).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(cancel).toBeFocused();
        await page.keyboard.press('Shift+Tab');
        await expect(ok).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(dialog(page)).toHaveCount(0);
        await commentLi(itemA, base.r2.content).getByRole('button', { name: DEL_MINE_R, exact: true }).click();
        await expect(page.getByRole('dialog', { name: CONFIRM_R, exact: true }).or(page.getByRole('alertdialog', { name: CONFIRM_R, exact: true }))).toBeVisible();
    });

    test('[취소]·Esc·바깥 클릭은 아무것도 바꾸지 않고 닫고 포커스는 누른 "삭제"', async ({ page }) => {
        const base = baseComments();
        await openReady(page, { comments: base.all });
        const itemA = await answerItem(page, A_TEXT);
        const del = commentLi(itemA, base.c3.content).getByRole('button', { name: DEL_MINE_C, exact: true });
        for (const how of ['취소', 'Esc', '바깥'] as const) {
            await del.click();
            const d = dialog(page);
            await expect(d).toBeVisible();
            await waitHydrated(button(d, CANCEL));
            if (how === '취소') await button(d, CANCEL).click();
            if (how === 'Esc') await page.keyboard.press('Escape');
            if (how === '바깥') await page.mouse.click(5, 5);
            await expect(d, how).toHaveCount(0);
            await expectFocusStays(del, `${how} 뒤 "삭제"`);
        }
        await expect(itemA.getByText(base.c3.content, { exact: true })).toBeVisible();
        expect(await backendCalls('DELETE', deletePath(base.c3.id))).toEqual([]);
    });
});

test.describe('21·22. 삭제 요청', () => {
    test('요청 중 두 버튼 aria-disabled(Tab 남음)·"삭제하는 중…"·Esc·바깥 무시, 성공하면 자리로 바뀐 뒤 닫힘·알림·포커스 댓글 입력칸', async ({ page }) => {
        const c7 = cm(B, ME, '가짜 지울 내 댓글', T(4, 0));
        const r7 = cm(B, A, '가짜 남을 답글', T(4, 30), { parent: c7 });
        await openReady(page, { comments: [c7, r7], extra: { delays: { [`DELETE ${deletePath(c7.id)}`]: 1_500 } } });
        const itemB = await answerItem(page, B_TEXT);
        await commentLi(itemB, c7.content).getByRole('button', { name: DEL_MINE_C, exact: true }).click();
        const d = dialog(page);
        await expect(d).toBeVisible();
        await page.evaluate((place) => {
            const w = window as unknown as { __qaPlaceAtClose?: boolean };
            const obs = new MutationObserver(() => {
                if (w.__qaPlaceAtClose === undefined && !document.querySelector('[role="dialog"],[role="alertdialog"]')) {
                    w.__qaPlaceAtClose = (document.body.textContent ?? '').includes(place);
                    obs.disconnect();
                }
            });
            obs.observe(document.body, { childList: true, subtree: true, characterData: true });
        }, DELETED_PLACE);
        const ok = d.getByRole('button', { name: /^(삭제|삭제하는 중…)$/ });
        const cancel = d.getByRole('button', { name: CANCEL, exact: true });
        await waitHydrated(ok);
        await ok.click();
        await expect(ok).toHaveAccessibleName(DELETING);
        await expect(ok).toHaveAttribute('aria-disabled', 'true');
        await expect(cancel).toHaveAttribute('aria-disabled', 'true');
        await page.keyboard.press('Tab');
        expect((await active(page)).inDialog, 'Tab은 모달 버튼에 남음').toBe(true);
        await page.keyboard.press('Escape');
        await page.mouse.click(5, 5);
        await expect(d, 'Esc·바깥 무시').toBeVisible();
        await expect(d).toHaveCount(0, { timeout: 10_000 });
        expect(await page.evaluate(() => (window as unknown as { __qaPlaceAtClose?: boolean }).__qaPlaceAtClose), '목록이 바뀐 뒤 닫힘').toBe(true);
        await expect(itemB.getByText(DELETED_PLACE, { exact: true })).toBeVisible();
        await expect(itemB.getByText('가짜 남을 답글', { exact: true })).toBeVisible();
        await expect(itemB.getByText(c7.content, { exact: true })).toHaveCount(0);
        await expect(liveRegion(page).filter({ hasText: DELETED_MSG })).toHaveCount(1);
        await expectFocusStays(textbox(itemB, boxName(B)), 'B 댓글 입력칸');
        expect(await backendCalls('DELETE', deletePath(c7.id))).toHaveLength(1);
    });

    test('답글 없는 댓글은 사라지고, 지운 댓글의 마지막 답글을 지우면 자리도 사라진다. 같은 알림 글도 다시 알린다', async ({ page }) => {
        const dd = cm(A, B, '', T(4, 0), { deleted: true });
        const mr = cm(A, ME, '가짜 마지막 내 답글', T(4, 10), { parent: dd });
        const mc = cm(A, ME, '가짜 답글 없는 내 댓글', T(4, 20));
        await openReady(page, { comments: [dd, mr, mc] });
        const itemA = await answerItem(page, A_TEXT);
        await expect(itemA.getByText(DELETED_PLACE, { exact: true })).toBeVisible();
        await card(page).evaluate((root, msg) => {
            const w = window as unknown as { __qaAnnounced: number };
            w.__qaAnnounced = 0;
            new MutationObserver((records) => {
                const regions = new Set<Element>();
                for (const r of records) {
                    const t = r.target instanceof Element ? r.target : r.target.parentElement;
                    const region = t?.closest('[aria-live="polite"]');
                    if (region && root.contains(region)) regions.add(region);
                    for (const n of Array.from(r.addedNodes)) {
                        if (n instanceof Element && n.matches('[aria-live="polite"]')) regions.add(n);
                    }
                }
                for (const region of regions) if ((region.textContent ?? '').includes(msg)) w.__qaAnnounced += 1;
            }).observe(root, { childList: true, subtree: true, characterData: true });
        }, DELETED_MSG);
        const remove = async (name: string, content: string) => {
            await commentLi(itemA, content).getByRole('button', { name, exact: true }).click();
            const d = dialog(page);
            await expect(d).toBeVisible();
            await waitHydrated(button(d, DELETE));
            await button(d, DELETE).click();
            await expect(d).toHaveCount(0, { timeout: 10_000 });
            await expect(itemA.getByText(content, { exact: true })).toHaveCount(0);
            await expectFocusStays(textbox(itemA, boxName(A)), `${content} 뒤 A 댓글 입력칸`);
        };
        await remove(DEL_MINE_C, mc.content);
        await expect(itemA.getByText(DELETED_PLACE, { exact: true })).toBeVisible();
        await remove(DEL_MINE_R, mr.content);
        await expect(itemA.getByText(DELETED_PLACE, { exact: true }), '자리도 사라짐').toHaveCount(0);
        await expect(topItems(itemA)).toHaveCount(0);
        await expect
            .poll(() => page.evaluate(() => (window as unknown as { __qaAnnounced: number }).__qaAnnounced), { message: '"댓글을 삭제했어요." 두 번 알림' })
            .toBeGreaterThanOrEqual(2);
    });

    test('실패: 모달 안 role="alert"(기본 문구·message), 포커스 [삭제], 목록 그대로', async ({ page }) => {
        const base = baseComments();
        const key = `DELETE ${deletePath(base.c3.id)}`;
        await openReady(page, { comments: base.all, extra: { errors: { [key]: nest(500) } } });
        const itemA = await answerItem(page, A_TEXT);
        await commentLi(itemA, base.c3.content).getByRole('button', { name: DEL_MINE_C, exact: true }).click();
        const d = dialog(page);
        const ok = d.getByRole('button', { name: /^(삭제|삭제하는 중…)$/ });
        await waitHydrated(ok);
        await ok.click();
        await expect(d.getByRole('alert').filter({ hasText: DELETE_FAILED })).toBeVisible({ timeout: 10_000 });
        await expectFocusStays(ok, '[삭제]');
        await expect(d).toBeVisible();
        await expect(itemA.getByText(base.c3.content, { exact: true })).toBeVisible();
        await patchFakes({ errors: { [key]: nest(403, '내 댓글만 삭제할 수 있습니다.') } });
        await ok.click();
        await expect(d.getByRole('alert').filter({ hasText: '내 댓글만 삭제할 수 있습니다.' })).toBeVisible({ timeout: 10_000 });
    });
});

// ═════════════════════════════════════════════════════════════
// 지난 문제 행(23~25). PM 결정 2026-12-15: "추천 N · 댓글 N" 표시와 목록 응답의 두 필드를 뺐다. 메타 색 대비는 그대로.
// ═════════════════════════════════════════════════════════════
const ago = (min: number) => new Date(Date.now() - min * MIN).toISOString();
/** 문제 목록 항목. leftover는 응답에 옛 수치 필드가 남은 경우만 흉내 낸다(해석 13) */
function listItem(q: FakeQuiz, leftover?: { rec: number; com: number }) {
    return {
        id: q.id,
        title: q.title,
        creator: { nickname: q.creator, profileImageUrl: '' },
        createdAt: new Date(Date.parse(q.expiredAt) - 3 * DAY).toISOString(),
        expiredAt: q.expiredAt,
        isSubmitted: q.isSubmitted,
        isCreator: q.isCreator,
        submittedCount: 1,
        ...quizTypeRaw({ type: 'SUBJECTIVE' }),
        ...(leftover ? { recommendCount: leftover.rec, commentCount: leftover.com } : {}),
    };
}
const P1: FakeQuiz = { id: 'p-1', title: '가짜 지난 문제 일', creator: CREATOR.nickname, expiredAt: ago(1), isSubmitted: true, isCreator: false };
const P2: FakeQuiz = { id: 'p-2', title: '가짜 지난 문제 이', creator: '가짜출제자둘', expiredAt: ago(2), isSubmitted: false, isCreator: false };
const P3: FakeQuiz = { id: 'p-3', title: '가짜 지난 문제 삼', creator: ME.nickname, expiredAt: ago(3), isSubmitted: false, isCreator: true };
const O1: FakeQuiz = { id: 'o-1', title: '가짜 진행 중 문제', creator: '가짜출제자셋', expiredAt: new Date(Date.now() + 2 * DAY).toISOString(), isSubmitted: false, isCreator: false };
/** 메타 줄: "출제자 {닉네임}" 글 요소 */
const metaOf = (row: Locator, nickname: string) => row.getByText(new RegExp(`출제자\\s*${nickname}`)).first();
const COUNT_RE = /추천\s*\d|댓글\s*\d/;

test.describe('23·24. 지난 문제 행에 "추천 N · 댓글 N"이 없고 메타는 "출제자 {닉네임}", 메타 색 대비', () => {
    test('제출함·미풀이·내 문제(제출 N명)·진행 중: 수치 없음, 아이콘 없음, 대비 4.5 이상', async ({ page }) => {
        await openRows(page, [listItem(P1), listItem(P2), listItem(P3), listItem(O1)]);
        const past = sectionOf(page, '지난 문제', P1.title);
        await expect(past).toBeVisible({ timeout: 15_000 });
        for (const q of [P1, P2, P3]) {
            const row = quizRow(past, q);
            await expect(row, q.title).toBeVisible();
            const t = await visualText(row);
            expect(t, `${q.title} 수치 없음`).not.toMatch(COUNT_RE);
            expect(t, q.title).not.toMatch(/추천|댓글/);
            // #215(3-12f): 내 문제 행(P3)의 메타는 "출제자 {닉네임}" 대신 "내가 출제한 문제"
            const meta = q.isCreator ? row.getByText('내가 출제한 문제', { exact: true }).first() : metaOf(row, q.creator);
            expect(await visualText(meta), `${q.title} 메타 글`).toBe(q.isCreator ? '내가 출제한 문제' : `출제자 ${q.creator}`);
            await expect(meta.locator('svg, img'), `${q.title} 아이콘 없음`).toHaveCount(0);
            expect(sameColor(await colorOf(meta), hex('#94a3b8')), `${q.title} 메타는 예전 subtle보다 진함`).toBe(false);
            await expectContrast(meta, `${q.title} 메타`);
        }
        const ongoing = sectionOf(page, '진행 중인 문제', O1.title);
        const orow = quizRow(ongoing, O1);
        expect(await visualText(orow), '진행 중 행 수치 없음').not.toMatch(COUNT_RE);
        const ometa = metaOf(orow, O1.creator);
        expect(sameColor(await colorOf(ometa), hex('#94a3b8')), '진행 중 메타도 진함').toBe(false);
        await expectContrast(ometa, '진행 중 메타');
    });

    test('응답에 옛 recommendCount·commentCount가 남아 있어도 보이지 않는다(해석 13)', async ({ page }) => {
        await openRows(page, [listItem(P1, { rec: 12, com: 4 }), listItem(P2, { rec: 0, com: 0 }), listItem(O1, { rec: 5, com: 6 })]);
        const past = sectionOf(page, '지난 문제', P1.title);
        await expect(past).toBeVisible({ timeout: 15_000 });
        for (const q of [P1, P2]) {
            const row = quizRow(past, q);
            expect(await visualText(row), q.title).not.toMatch(COUNT_RE);
            expect(await row.evaluate((el) => el.textContent ?? ''), `${q.title} 화면 읽기 글에도 없음`).not.toMatch(/추천|댓글/);
        }
    });
});

test.describe('25. 메타 말줄임·320px·화면 읽기', () => {
    test('긴 닉네임은 한 줄 말줄임, 넘침 없음, 화면 읽기 글은 "출제자 {닉네임}"', async ({ page }) => {
        const long = { ...P1, creator: '아주아주긴닉네임을가진개발하는민지님입니다만더길게' };
        await openRows(page, [listItem(long), listItem(P2)], 320);
        const past = sectionOf(page, '지난 문제', long.title);
        await expect(past).toBeVisible({ timeout: 15_000 });
        expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
        for (const q of [long, P2]) {
            const row = quizRow(past, q);
            const meta = metaOf(row, q.creator.slice(0, 4));
            await expectInside(meta, 320, `${q.title} 메타`);
            const rb = await rect(row);
            const mb = await rect(meta);
            expect(mb.x + mb.width, '행 안').toBeLessThanOrEqual(rb.x + rb.width + 0.5);
            expect(mb.height, `${q.title} 메타 한 줄`).toBeLessThanOrEqual(20);
            const spoken = await meta.evaluate((root) => {
                const parts: string[] = [];
                const walk = (e: Node) => {
                    if (e.nodeType === Node.TEXT_NODE) parts.push(e.textContent ?? '');
                    else if (e.nodeType === Node.ELEMENT_NODE && (e as Element).getAttribute('aria-hidden') !== 'true') e.childNodes.forEach(walk);
                };
                walk(root);
                return parts.join('').replace(/\s+/g, ' ').trim();
            });
            expect(spoken, '화면 읽기 글').toBe(`출제자 ${q.creator}`);
        }
        const meta = metaOf(quizRow(past, long), long.creator.slice(0, 4));
        const truncated = await meta.evaluate((root) => {
            for (let e: Element | null = root; e; e = e.parentElement) {
                const s = getComputedStyle(e);
                if (s.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth) return true;
                if (e.tagName === 'A') break;
            }
            return false;
        });
        expect(truncated, '긴 닉네임 말줄임').toBe(true);
    });
});

// ─── 좁은 화면 문제 목록 행(설계 14절) ─────────────────────────────
type Box = { x: number; y: number; w: number; h: number };
type RowLayout = {
    row: Box;
    icon: Box | null;
    title: Box & { lineHeight: number; clipped: boolean };
    chip: Box | null;
    meta: Box;
    when: Box;
    badge: Box;
    chevron: Box | null;
    overflow: number;
};
/**
 * 행(Link) 안 덩어리의 위치(행 왼쪽 위 기준). 아이콘: aria-hidden이고 34~38px 정사각형인 첫 요소. 제목: h3, 유형 칩: h3 다음 형제.
 * 메타: 글이 "출제자"로 시작하는 가장 안쪽 요소. 시간 덩어리: time의 부모. 배지: 배지 글에서 위로 배경색이 있는 첫 요소.
 * 화살표: 행 바로 아래 svg 중 보이는 것.
 */
async function rowLayout(row: Locator, badge: string): Promise<RowLayout> {
    return row.evaluate((el, badge) => {
        const base = el.getBoundingClientRect();
        const box = (e: Element | null): Box | null => {
            if (!e) return null;
            const r = e.getBoundingClientRect();
            if (r.width === 0 && r.height === 0) return null;
            return { x: r.x - base.x, y: r.y - base.y, w: r.width, h: r.height };
        };
        const all = Array.from(el.querySelectorAll('*'));
        const icon =
            all.find((e) => {
                if (e.getAttribute('aria-hidden') !== 'true') return false;
                const r = e.getBoundingClientRect();
                return r.width >= 34 && r.width <= 38 && Math.abs(r.width - r.height) < 1;
            }) ?? null;
        const h3 = el.querySelector('h3');
        if (!h3) throw new Error('제목 h3 없음');
        const metas = all.filter((e) => (e.textContent ?? '').trim().startsWith('출제자'));
        const meta = metas.find((e) => !Array.from(e.children).some((c) => metas.includes(c)));
        const time = el.querySelector('time');
        const badgeText = all.filter((e) => (e.textContent ?? '').trim() === badge).pop() ?? null;
        let badgeBox: Element | null = badgeText;
        while (badgeBox && badgeBox !== el) {
            const bg = getComputedStyle(badgeBox).backgroundColor;
            if (bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') break;
            badgeBox = badgeBox.parentElement;
        }
        const chevron = Array.from(el.querySelectorAll(':scope > svg')).find((s) => getComputedStyle(s).display !== 'none') ?? null;
        const need = (b: Box | null, what: string): Box => {
            if (!b) throw new Error(`${what} 없음`);
            return b;
        };
        const t = need(box(h3), '제목');
        const lh = parseFloat(getComputedStyle(h3).lineHeight);
        return {
            row: { x: 0, y: 0, w: base.width, h: base.height },
            icon: box(icon),
            title: { ...t, lineHeight: lh, clipped: h3.scrollHeight > h3.clientHeight + 1 || h3.scrollWidth > h3.clientWidth + 1 },
            chip: box(h3.nextElementSibling),
            meta: need(box(meta ?? null), '메타'),
            when: need(box(time?.parentElement ?? null), '시간'),
            badge: need(box(badgeBox && badgeBox !== el ? badgeBox : badgeText), '배지'),
            chevron: box(chevron),
            overflow: el.scrollWidth - el.clientWidth,
        };
    }, badge);
}
const midY = (b: Box) => b.y + b.h / 2;

// 639px 글 열(약 464px)에서도 세 줄 이상이 되도록 길게(두 줄에 다 들어가면 "두 줄 뒤 잘림"을 볼 수 없다)
const LONG_TITLE =
    '아주 긴 지난 문제 제목은 좁은 화면에서 두 줄까지 보이고 그 뒤는 말줄임으로 끝나야 합니다 정말로 아주 길게 써서 넓은 글 열에서도 두 줄을 넘기게 만든 가짜 제목입니다 ' +
    '그래도 모자랄 수 있어 한 번 더 길게 이어 씁니다 이 글은 639px 바로 아래 폭에서도 세 줄 넘게 이어져야 하고 두 줄 뒤는 잘려서 보이지 않아야 하는 가짜 문제 제목입니다';
const PL: FakeQuiz = { ...P2, id: 'p-9', title: LONG_TITLE };
const ROW_CASES: [string, FakeQuiz, string][] = [
    ['지난 문제', P1, '제출함'],
    ['지난 문제', PL, '미풀이'],
    ['진행 중인 문제', O1, '미제출'],
];
async function openLayoutRows(page: Page, width: number) {
    await openRows(page, [listItem(P1), listItem(PL), listItem(O1)], width);
    await expect(sectionOf(page, '지난 문제', P1.title)).toBeVisible({ timeout: 15_000 });
    await expect(sectionOf(page, '진행 중인 문제', O1.title)).toBeVisible({ timeout: 15_000 });
}
const near = (actual: number, expected: number, name: string, tol = 1) =>
    expect(Math.abs(actual - expected), `${name}: ${actual} (기대 ${expected}±${tol})`).toBeLessThanOrEqual(tol);

test.describe('14절(PM 피드백 2026-12-15). 640px 미만 문제 목록 행은 2열: 왼쪽 아이콘 | 제목+유형 / 출제자 / 시간+배지', () => {
    for (const width of [320, 639]) {
        test(`${width}px: 아이콘이 글 열 왼쪽 위, 세 줄, 시간·배지 한 줄, 제목 두 줄까지, 넘침 없음, 행 높이 130px 이하`, async ({ page }) => {
            await openLayoutRows(page, width);
            expect(await pageOverflow(page), '페이지 가로 넘침 없음').toBeLessThanOrEqual(0);
            for (const [section, q, badge] of ROW_CASES) {
                const row = quizRow(sectionOf(page, section, q.title), q);
                const L = await rowLayout(row, badge);
                const name = `${width}px ${q === PL ? '긴 제목' : q.title}`;
                const icon = L.icon;
                if (!icon) throw new Error(`${name} 아이콘 없음`);
                const left = icon.x + icon.w;
                // 2열: 아이콘 오른쪽에 글 열(간격 8~16px), 제목·메타·시간이 같은 왼쪽 선
                expect(L.title.x - left, `${name} 아이콘과 제목 사이 ${L.title.x - left}`).toBeGreaterThanOrEqual(8);
                expect(L.title.x - left, `${name} 아이콘과 제목 사이 ${L.title.x - left}`).toBeLessThanOrEqual(16);
                near(L.meta.x, L.title.x, `${name} 메타 왼쪽 = 제목 왼쪽`);
                near(L.when.x, L.title.x, `${name} 시간 왼쪽 = 제목 왼쪽`);
                // 아이콘은 위에 붙고 제목 줄과 같은 높이에서 시작한다
                expect(L.title.y - icon.y, `${name} 제목 위 - 아이콘 위 ${L.title.y - icon.y}`).toBeGreaterThanOrEqual(-1);
                expect(L.title.y - icon.y, `${name} 제목 위 - 아이콘 위 ${L.title.y - icon.y}`).toBeLessThanOrEqual(8);
                // 세 줄 순서: 제목 → 출제자 → 시간+배지
                expect(L.meta.y, `${name} 메타는 제목 아래`).toBeGreaterThanOrEqual(L.title.y + L.title.h - 1);
                expect(L.when.y, `${name} 시간은 메타 아래`).toBeGreaterThanOrEqual(L.meta.y + L.meta.h - 1);
                // 시간과 배지는 한 줄
                expect(Math.abs(midY(L.when) - midY(L.badge)), `${name} 시간·배지 세로 가운데 차이`).toBeLessThanOrEqual(3);
                expect(L.badge.x, `${name} 배지는 시간 오른쪽`).toBeGreaterThanOrEqual(L.when.x + L.when.w - 0.5);
                // 넘침 없음, 화살표 숨김
                for (const [part, b] of [['제목', L.title], ['메타', L.meta], ['시간', L.when], ['배지', L.badge], ['유형', L.chip]] as const) {
                    if (!b) continue;
                    expect(b.x + b.w, `${name} ${part} 오른쪽이 행 안`).toBeLessThanOrEqual(L.row.w + 0.5);
                }
                expect(L.overflow, `${name} 행 안 가로 넘침`).toBeLessThanOrEqual(0);
                expect(L.chevron, `${name} 화살표 숨김`).toBeNull();
                if (q === PL) {
                    // 긴 제목: 두 줄까지, 그 뒤는 잘림. 유형 칩은 첫 줄에
                    expect(L.title.h, `${name} 제목 두 줄 높이`).toBeGreaterThan(L.title.lineHeight * 2 - 1);
                    expect(L.title.h, `${name} 제목 두 줄 높이`).toBeLessThanOrEqual(L.title.lineHeight * 2 + 1);
                    expect(L.title.clipped, `${name} 두 줄 뒤 잘림`).toBe(true);
                    if (!L.chip) throw new Error(`${name} 유형 칩 없음`);
                    const chipMid = midY(L.chip);
                    expect(chipMid, `${name} 유형 칩이 제목 첫 줄`).toBeGreaterThanOrEqual(L.title.y);
                    expect(chipMid, `${name} 유형 칩이 제목 첫 줄`).toBeLessThanOrEqual(L.title.y + L.title.lineHeight + 3);
                    expect(L.row.h, `${name} 행 높이(두 줄 제목) ${L.row.h}`).toBeLessThanOrEqual(150);
                } else {
                    expect(L.title.h, `${name} 짧은 제목 한 줄`).toBeLessThanOrEqual(L.title.lineHeight + 1);
                    expect(L.row.h, `${name} 행 높이 ${L.row.h}(지금 약 195)`).toBeLessThanOrEqual(130);
                }
            }
        });
    }

    // 640px 이상은 지금과 같다: #180 구현(3244fba)에서 잰 값. 글자 폭에 묶이지 않는 열 위치·세로 위치·높이만 본다.
    for (const width of [640, 1024, 1280]) {
        test(`${width}px: 한 줄 5열 배치가 지금과 같다(아이콘·제목·메타·시간 110px·배지 76px·화살표, 행 높이 84.5px)`, async ({ page }) => {
            await openLayoutRows(page, width);
            expect(await pageOverflow(page), '페이지 가로 넘침 없음').toBeLessThanOrEqual(0);
            for (const [section, q, badge] of ROW_CASES) {
                const row = quizRow(sectionOf(page, section, q.title), q);
                const L = await rowLayout(row, badge);
                const name = `${width}px ${q === PL ? '긴 제목' : q.title}`;
                const W = L.row.w;
                near(L.row.h, 84.5, `${name} 행 높이`);
                if (!L.icon) throw new Error(`${name} 아이콘 없음`);
                near(L.icon.x, 20, `${name} 아이콘 x`);
                near(L.icon.y, 24.25, `${name} 아이콘 y`);
                near(L.title.x, 68, `${name} 제목 x`);
                near(L.title.y, 22.25, `${name} 제목 y`);
                near(L.title.h, L.title.lineHeight, `${name} 제목 한 줄`);
                near(L.meta.x, 68, `${name} 메타 x`);
                near(L.meta.y, 48.5, `${name} 메타 y`);
                near(L.when.x, W - 246, `${name} 시간 x`);
                near(L.when.y, 34.25, `${name} 시간 y`);
                near(L.when.w, 110, `${name} 시간 폭`);
                near(L.badge.x, W - 124, `${name} 배지 x`);
                near(L.badge.y, 30.75, `${name} 배지 y`);
                near(L.badge.w, 76, `${name} 배지 폭`);
                if (!L.chevron) throw new Error(`${name} 화살표 없음`);
                near(L.chevron.x, W - 36, `${name} 화살표 x`);
                if (q === PL) expect(L.title.clipped, `${name} 긴 제목 한 줄 말줄임`).toBe(true);
            }
        });
    }
});

// ═════════════════════════════════════════════════════════════
// 호환·공통(26~31)
// ═════════════════════════════════════════════════════════════
test.describe('26. 옛 백엔드(commentCount·recommendCount 없음)', () => {
    test('Card 제목·설명 그대로, 댓글 영역·요청 없음, 지난 문제 행 메타 그대로', async ({ page }) => {
        const seen = watchRequests(page);
        await open(page, { comments_on: false });
        await expect(heading(page, HEADING_OLD)).toBeVisible({ timeout: 15_000 });
        const cd = cardOf(page, HEADING_OLD);
        await expect(cd.getByText(B_TEXT, { exact: true })).toBeVisible();
        await expect(text(cd, SUB_OLD)).toHaveCount(1);
        await expect(heading(page, HEADING_NEW)).toHaveCount(0);
        await page.waitForTimeout(1_000);
        await expect(anyCommentBox(page)).toHaveCount(0);
        await expect(page.getByRole('button', { name: SUBMIT, exact: true })).toHaveCount(0);
        expect(commentRequests(seen)).toEqual([]);
        await openRows(page, [listItem(P1), listItem(P2)], 1280, false);
        const past = sectionOf(page, '지난 문제', P1.title);
        await expect(past).toBeVisible({ timeout: 15_000 });
        const t = await visualText(quizRow(past, P1));
        expect(t).toContain(`출제자 ${P1.creator}`);
        expect(t).not.toMatch(/추천\s*\d|댓글\s*\d/);
    });
});

test.describe('27. 새 BFF 경로 세 개: 백엔드 상태·message 전달', () => {
    test('목록·작성·삭제', async ({ page }) => {
        await resetFakes(
            fakes({
                extra: {
                    errors: {
                        [`GET ${LIST_PATH}`]: nest(403, '가짜 목록 거절'),
                        [`POST ${createPath(aid(A))}`]: nest(400, '가짜 작성 거절'),
                        [`DELETE ${deletePath(uuid(9))}`]: nest(404, '가짜 삭제 거절'),
                    },
                },
            }),
        );
        await signIn(page);
        const api = (p: string) => `/api${p}`;
        const list = await page.request.get(api(LIST_PATH));
        expect(list.status()).toBe(403);
        expect((await list.json()).message).toBe('가짜 목록 거절');
        const post = await page.request.post(api(createPath(aid(A))), { data: { content: '가짜' } });
        expect(post.status()).toBe(400);
        expect((await post.json()).message).toBe('가짜 작성 거절');
        const del = await page.request.delete(api(deletePath(uuid(9))));
        expect(del.status()).toBe(404);
        expect((await del.json()).message).toBe('가짜 삭제 거절');
        const calls = (await readFakes()).calls.filter((c) => /comments/.test(c.path)).map((c) => [`${c.method} ${c.path}`, c.body]);
        expect(calls).toEqual([
            [`GET ${LIST_PATH}`, ''],
            [`POST ${createPath(aid(A))}`, { content: '가짜' }],
            [`DELETE ${deletePath(uuid(9))}`, ''],
        ]);
    });
});

test.describe('28. 폭 320px·1024px에서 넘침 없음, "답글"·"삭제" 누르는 높이 24px 이상', () => {
    for (const width of [320, 1024]) {
        test(`${width}px: 상자·답글·입력·오류·모달·못 읽음 줄`, async ({ page }) => {
            const longNick: Who = { id: CREATOR.id, nickname: '아주아주긴출제자닉네임입니다길어요' };
            const c1 = cm(A, longNick, `가짜 긴 글 ${'가나다라마바사 '.repeat(20)}`, T(4, 0));
            const r1 = cm(A, ME, '가짜 내 답글', T(4, 30), { parent: c1 });
            const c2 = cm(A, ME, '가짜 내 댓글', T(5, 0));
            const key = `POST ${createPath(aid(B))}`;
            await openReady(page, { comments: [c1, r1, c2], extra: { errors: { [key]: nest(400, '가짜 오류 문구 가짜 오류 문구 가짜 오류 문구') } } }, width);
            const cd = card(page);
            const itemA = await answerItem(page, A_TEXT);
            const itemB = await answerItem(page, B_TEXT);
            await commentLi(itemA, c1.content).getByRole('button', { name: replyName(longNick.nickname), exact: true }).click();
            await textbox(itemA, replyName(longNick.nickname)).fill('가짜 답글 쓰는 중');
            await textbox(itemB, boxName(B)).fill('가짜 실패');
            await submitOf(itemB).click();
            await expect(itemB.getByRole('alert')).toBeVisible({ timeout: 10_000 });
            expect(await pageOverflow(page), '가로 넘침 없음').toBeLessThanOrEqual(0);
            for (const [name, loc] of [
                ['댓글 항목', cd.locator('li')],
                ['입력칸', cd.getByRole('textbox')],
                ['버튼', cd.getByRole('button')],
                ['글자 수', counterOf(cd)],
                ['오류', cd.getByRole('alert')],
                ['시각', cd.locator('time')],
            ] as const) {
                await expectInside(loc, width, name);
            }
            for (const t of [c1.content, r1.content, c2.content]) {
                const box = await boxIn(page, commentLi(itemA, t), t.slice(0, 8));
                expect(await noInnerOverflow(box), `${t.slice(0, 8)} 상자 안 넘침`).toBeLessThanOrEqual(1);
            }
            // 긴 닉네임은 말줄임, "· 출제자"는 줄이지 않음(조건 7)
            const box1 = await boxIn(page, commentLi(itemA, c1.content), 'c1');
            const tag = box1.getByText(CREATOR_TAG);
            await expect(tag).toBeVisible();
            expect(await noInnerOverflow(tag), '"· 출제자" 안 줄임').toBeLessThanOrEqual(0);
            const tb = await rect(tag);
            const bb = await rect(box1);
            expect(tb.x + tb.width, '"· 출제자" 상자 안').toBeLessThanOrEqual(bb.x + bb.width + 0.5);
            if (width === 320) {
                const nickCut = await box1.evaluate((root, nick) => {
                    const el = Array.from(root.querySelectorAll('*')).find((e) => (e.textContent ?? '').trim() === nick);
                    if (!el) return 'none';
                    for (let e: Element | null = el; e && root.contains(e); e = e.parentElement) {
                        const s = getComputedStyle(e);
                        if (s.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth) return 'cut';
                    }
                    return 'whole';
                }, longNick.nickname);
                expect(nickCut, '긴 닉네임 말줄임').toBe('cut');
            }
            for (const b of await cd.getByRole('button', { name: /댓글에 답글$|^내 (댓글|답글) 삭제$/ }).all()) {
                const r = await rect(b);
                expect(r.height, `${await b.getAttribute('aria-label')} 높이`).toBeGreaterThanOrEqual(24);
            }
            await commentLi(itemA, c2.content).getByRole('button', { name: DEL_MINE_C, exact: true }).click();
            const d = dialog(page);
            await expect(d).toBeVisible();
            await expectInside(d, width, '모달');
            await expectInside(d.getByRole('button'), width, '모달 버튼');
            const db = await rect(d);
            for (const b of await d.getByRole('button').all()) {
                const r = await rect(b);
                expect(r.x + r.width, '모달 버튼이 모달 안').toBeLessThanOrEqual(db.x + db.width + 0.5);
            }
            expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
            await page.keyboard.press('Escape');
            // 못 읽음 줄
            await open(page, { comments: [c1], extra: { errors: { [`GET ${LIST_PATH}`]: nest(500) } } }, width);
            await expect(text(card(page), LOAD_FAILED)).toHaveCount(1, { timeout: 10_000 });
            await expectInside(text(card(page), LOAD_FAILED), width, '못 읽음 줄');
            await expectInside(button(card(page), RETRY), width, '다시 시도');
            expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
        });
    }
});

test.describe('29. 새 글자·버튼 대비', () => {
    test('닉네임·"· 출제자"·시각·글·"답글"·"삭제"·자리·글자 수·등록 버튼(켜짐·꺼짐)·"취소"·오류·모달, 입력칸 포커스 테두리 3:1', async ({ page }) => {
        const base = baseComments();
        const d1 = cm(B, A, '', T(3, 0), { deleted: true });
        const rd = cm(B, A, '가짜 자리 아래 답글', T(3, 30), { parent: d1 });
        const key = `POST ${createPath(aid(B))}`;
        await openReady(page, { comments: [...base.all, d1, rd], extra: { errors: { [key]: nest(400, '가짜 대비 오류 문구') } } });
        const itemA = await answerItem(page, A_TEXT);
        const itemB = await answerItem(page, B_TEXT);
        const c1box = await boxIn(page, commentLi(itemA, base.c1.content), 'c1');
        const r1box = await boxIn(page, commentLi(itemA, base.r1.content), 'r1');
        const c3box = await boxIn(page, commentLi(itemA, base.c3.content), 'c3');
        await expectContrast(c1box.getByText(CREATOR.nickname, { exact: true }).first(), '출제자 닉네임');
        await expectContrast(c1box.getByText(CREATOR_TAG), '· 출제자');
        await expectContrast(r1box.getByText(B.nickname, { exact: true }).first(), '일반 닉네임');
        await expectContrast(c1box.locator('time'), '시각');
        await expectContrast(c1box.getByText(base.c1.content, { exact: true }), '댓글 글');
        await expectContrast(c3box.getByRole('button', { name: replyName(ME.nickname), exact: true }), '"답글"');
        await expectContrast(c3box.getByRole('button', { name: DEL_MINE_C, exact: true }), '"삭제"');
        await expectContrast(itemB.getByText(DELETED_PLACE, { exact: true }), '삭제된 댓글이에요.');
        await expectContrast(counterOf(itemB), '글자 수');
        await expectContrast(button(itemB, SUBMIT), '꺼진 "댓글 등록"');
        const field = textbox(itemB, boxName(B));
        await field.fill('가짜 대비 댓글');
        await expectContrast(button(itemB, SUBMIT), '켜진 "댓글 등록"');
        await submitOf(itemB).click();
        await expectContrast(itemB.getByRole('alert'), '오류 문구');
        await commentLi(itemA, base.c1.content).getByRole('button', { name: replyName(CREATOR.nickname), exact: true }).click();
        await expectContrast(button(itemA, CANCEL), '"취소"');
        await expectContrast(button(itemA, REPLY_SUBMIT), '꺼진 "답글 등록"');
        // 입력칸 포커스 테두리(outline이 있으면 outline, 없으면 테두리 색)와 바깥 배경
        await field.focus();
        const ring = await field.evaluate(async (el) => {
            await Promise.all(el.getAnimations().map((a) => a.finished.catch(() => undefined)));
            const s = getComputedStyle(el);
            return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 ? 'outlineColor' : 'borderTopColor';
        });
        const ratio = await contrastOf(field, ring as 'outlineColor' | 'borderTopColor');
        expect(ratio, `포커스 테두리 대비 ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(3);
        await c3box.getByRole('button', { name: DEL_MINE_C, exact: true }).click();
        const d = dialog(page);
        await expect(d).toBeVisible();
        await expectContrast(text(d, CONFIRM_BODY), '모달 본문');
        await expectContrast(button(d, CANCEL), '모달 [취소]');
        await expectContrast(button(d, DELETE), '모달 [삭제]');
    });
});

test.describe('#190. 삭제 모달이 열린 채 세션이 끝나면', () => {
    test('세션 만료 안내가 삭제 모달 위에 보이고 "확인"에 포커스, 누르면 /login', async ({ page }) => {
        const base = baseComments();
        await openReady(page, { comments: base.all });
        const del = page.getByRole('button', { name: DEL_MINE_C, exact: true }).first();
        await del.click();
        // dialog()는 안내(alertdialog)까지 잡으므로 삭제 모달만 찾는다
        const d = page.getByRole('dialog').filter({ visible: true });
        await expect(d).toHaveCount(1);
        await dropSession();
        await button(d, DELETE).click();
        await expectSessionExpiredOnTop(page, d);
    });
});

test.describe('30. 목록 구조·버튼 type·키보드', () => {
    test('ul/li("댓글"·"답글" 중첩), 모든 버튼 type="button", Space로 답글 열기, Tab 순서, Enter로 "댓글 등록"', async ({ page }) => {
        const base = baseComments();
        await openReady(page, { comments: base.all });
        const itemA = await answerItem(page, A_TEXT);
        const list = commentsList(itemA);
        expect(await list.evaluate((el) => el.tagName)).toMatch(/^(UL|OL)$/);
        const c1 = topItems(itemA).first();
        expect(await c1.evaluate((el) => el.tagName)).toBe('LI');
        const replies = repliesList(c1);
        await expect(replies).toHaveCount(1);
        expect(await replies.evaluate((el) => el.tagName)).toMatch(/^(UL|OL)$/);
        const toggle = c1.getByRole('button', { name: replyName(CREATOR.nickname), exact: true });
        await toggle.focus();
        await page.keyboard.press('Space');
        await expect(textbox(c1, replyName(CREATOR.nickname))).toBeFocused();
        const types = await card(page).getByRole('button').evaluateAll((els) => els.map((e) => e.getAttribute('type')));
        expect(types.every((t) => t === 'button'), `type="button" ${JSON.stringify(types)}`).toBe(true);
        await itemA.getByRole('button', { name: /^추천\s*\d+$/ }).first().focus();
        const seq: string[] = [];
        for (let i = 0; i < 16; i += 1) {
            await page.keyboard.press('Tab');
            const a = await active(page);
            seq.push(`${a.tag === 'TEXTAREA' || a.role === 'textbox' ? '입력:' : ''}${a.name}`);
            if (a.name === SUBMIT) break;
        }
        // #190(3-9): 댓글·답글마다 작성자 프로필 버튼이 그 줄의 다른 버튼보다 먼저
        expect(seq).toEqual([
            profileName(CREATOR.nickname),
            replyName(CREATOR.nickname),
            profileName(B.nickname),
            profileName(ME.nickname),
            DEL_MINE_R,
            `입력:${replyName(CREATOR.nickname)}`,
            REPLY_SUBMIT,
            CANCEL,
            profileName(ME.nickname),
            replyName(ME.nickname),
            DEL_MINE_C,
            `입력:${boxName(A)}`,
            SUBMIT,
        ]);
        await textbox(itemA, boxName(A)).fill('가짜 키보드 댓글');
        await button(itemA, SUBMIT).focus();
        await page.keyboard.press('Enter');
        await expect.poll(async () => (await backendCalls('POST', createPath(aid(A)))).length, { timeout: 10_000 }).toBe(1);
        await commentLi(itemA, base.c3.content).getByRole('button', { name: DEL_MINE_C, exact: true }).click();
        const dtypes = await dialog(page).getByRole('button').evaluateAll((els) => els.map((e) => e.getAttribute('type')));
        expect(dtypes.length).toBe(2);
        expect(dtypes.every((t) => t === 'button'), `모달 버튼 type ${JSON.stringify(dtypes)}`).toBe(true);
    });
});
