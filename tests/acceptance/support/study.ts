import type { Locator, Page } from '@playwright/test';
import { expect } from './browser';
import { BROWSER_URL } from './env';
import type { FakeState } from './fakes';

/**
 * 이슈 #158 3단계 스터디 페이지의 가짜 데이터와 찾기 도우미.
 * 응답 모양은 백엔드 study.service.ts(getStudyDetail·getStudyMembers·getStudyDeeps)를 따른다.
 */
export const S = 'study-1';
export const STUDY_PATH = `/study/${S}`;
export const STUDY_URL = `${BROWSER_URL}${STUDY_PATH}`;
export const HOME_URL = `${BROWSER_URL}/`;

/** 브라우저 시계(고정). 2030-03-15(금) 10:00 KST */
export const NOW = new Date('2030-03-15T10:00:00+09:00');
const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const at = (ms: number) => new Date(NOW.getTime() + ms).toISOString();

export type StudyStatus = 'BEFORE_START' | 'IN_PROGRESS' | 'ENDED';

const PERIODS: Record<StudyStatus, [string, string]> = {
    BEFORE_START: ['2030-04-01', '2030-06-30'],
    IN_PROGRESS: ['2030-03-01', '2030-06-30'],
    ENDED: ['2030-01-01', '2030-02-28'],
};

export const STUDY_TITLE = '가짜 프론트엔드 딥다이브';
export const STUDY_TAGS = ['React', 'TypeScript'];

/** 설명 칸을 응답에서 아예 빼려면 studyDetail({ description: NO_DESCRIPTION })(#168 조건 5) */
export const NO_DESCRIPTION = Symbol('설명 필드 없음');

export function studyDetail({
    isHost = false,
    status = 'IN_PROGRESS' as StudyStatus,
    rule = '',
    memberCount = 3,
    description = '' as string | null | typeof NO_DESCRIPTION,
} = {}) {
    const [startDate, endDate] = PERIODS[status];
    return {
        id: S,
        title: STUDY_TITLE,
        ...(description === NO_DESCRIPTION ? {} : { description }),
        rule,
        status,
        startDate,
        endDate,
        currentMemberCount: memberCount,
        maxMemberCount: 10,
        tags: STUDY_TAGS,
        hasPassword: false,
        hostId: isHost ? 'user-1' : 'user-2',
        isHost,
    };
}

export interface FakeMember {
    id: string;
    nickname: string;
    isHost: boolean;
    likes: number;
}

export function member(m: FakeMember) {
    return {
        id: m.id,
        nickname: m.nickname,
        profileImageUrl: '',
        isHost: m.isHost,
        totalLikesReceived: m.likes,
        activityLogs: [],
    };
}

/** 나(user-1, tester)와 다른 멤버들. 추천 수는 서로 달라 순위가 겹치지 않는다. */
export function members({ isHost = false, alone = false } = {}): FakeMember[] {
    const me: FakeMember = { id: 'user-1', nickname: 'tester', isHost, likes: 17 };
    if (alone) return [me];
    return [
        me,
        { id: 'user-2', nickname: '방장멤버', isHost: !isHost, likes: 27 },
        { id: 'user-3', nickname: '세번째멤버', isHost: false, likes: 32 },
    ];
}

/** 추천 랭킹용 6명(내가 4위). 순위: 일등이 32, 이등이 27, 삼등이 22, tester 17, 오등이 12, 육등이 3 */
export const RANKING_MEMBERS: FakeMember[] = [
    { id: 'user-6', nickname: '육등이', isHost: false, likes: 3 },
    { id: 'user-1', nickname: 'tester', isHost: false, likes: 17 },
    { id: 'user-3', nickname: '이등이', isHost: false, likes: 27 },
    { id: 'user-5', nickname: '오등이', isHost: false, likes: 12 },
    { id: 'user-2', nickname: '일등이', isHost: true, likes: 32 },
    { id: 'user-4', nickname: '삼등이', isHost: false, likes: 22 },
];
export const RANKING_ORDER = ['일등이', '이등이', '삼등이', 'tester', '오등이'];

export interface FakeQuiz {
    id: string;
    title: string;
    creator: string;
    expiredAt: string;
    isSubmitted: boolean;
    isCreator: boolean;
}

function listItem(q: FakeQuiz) {
    return {
        id: q.id,
        title: q.title,
        creator: { nickname: q.creator, profileImageUrl: '' },
        createdAt: new Date(new Date(q.expiredAt).getTime() - 3 * DAY).toISOString(),
        expiredAt: q.expiredAt,
        isSubmitted: q.isSubmitted,
        isCreator: q.isCreator,
        submittedCount: q.isSubmitted ? 1 : 0,
    };
}

/** 진행 중(브라우저 시계 기준 마감 전) */
export const ONGOING = {
    /** 미제출, 남은 시간 02:18:42 */
    a: { id: 'q-a', title: '가짜 진행 문제 가', creator: '출제자가', expiredAt: at(2 * HOUR + 18 * MIN + 42 * SEC), isSubmitted: false, isCreator: false },
    /** 미제출, 남은 시간 1일 06:18 */
    b: { id: 'q-b', title: '가짜 진행 문제 나', creator: '출제자나', expiredAt: at(DAY + 6 * HOUR + 18 * MIN), isSubmitted: false, isCreator: false },
    /** 제출 완료, 남은 시간 2일 11:03 */
    c: { id: 'q-c', title: '가짜 진행 문제 다', creator: '출제자다', expiredAt: at(2 * DAY + 11 * HOUR + 3 * MIN), isSubmitted: true, isCreator: false },
    /** 내가 낸 문제, 남은 시간 03:00:00 */
    d: { id: 'q-d', title: '가짜 진행 문제 라', creator: 'tester', expiredAt: at(3 * HOUR), isSubmitted: false, isCreator: true },
} satisfies Record<string, FakeQuiz>;

/** 지난 문제(마감됨). 3월 셋, 2월 하나 */
export const PAST = {
    /** 3월 12일, 제출함 */
    one: { id: 'p-1', title: '가짜 지난 문제 일', creator: '출제자일', expiredAt: '2030-03-12T09:00:00.000Z', isSubmitted: true, isCreator: false },
    /** 3월 5일, 미풀이 */
    two: { id: 'p-2', title: '가짜 지난 문제 이', creator: '출제자이', expiredAt: '2030-03-05T09:00:00.000Z', isSubmitted: false, isCreator: false },
    /** 3월 8일, 내가 낸 문제 */
    three: { id: 'p-3', title: '가짜 지난 문제 삼', creator: 'tester', expiredAt: '2030-03-08T09:00:00.000Z', isSubmitted: false, isCreator: true },
    /** 2월 20일, 제출함 */
    four: { id: 'p-4', title: '가짜 지난 문제 사', creator: '출제자사', expiredAt: '2030-02-20T09:00:00.000Z', isSubmitted: true, isCreator: false },
} satisfies Record<string, FakeQuiz>;

export const ALL_QUIZZES: FakeQuiz[] = [...Object.values(ONGOING), ...Object.values(PAST)];

/** 문제 화면이 열리도록(행을 눌러 이동한 뒤) 문제 상세 응답 */
function quizDetail(q: FakeQuiz) {
    return {
        id: q.id,
        title: q.title,
        description: '<p>가짜 문제 본문</p>',
        durationSeconds: 3 * 24 * 60 * 60,
        createdAt: listItem(q).createdAt,
        expiredAt: q.expiredAt,
        hint: '가짜 힌트',
        myAnswerStatus: 'NOT_SUBMITTED',
        isCreatedByMe: q.isCreator,
        hasAnswers: false,
        creator: { nickname: q.creator },
        explanation: null,
    };
}

export interface StudyFakeOptions {
    isHost?: boolean;
    status?: StudyStatus;
    rule?: string;
    /** 스터디 설명(#168). 기본 ''. NO_DESCRIPTION이면 응답에 필드가 없다. */
    description?: string | null | typeof NO_DESCRIPTION;
    memberList?: FakeMember[];
    quizzes?: FakeQuiz[];
    extra?: Partial<FakeState>;
}

export function studyFakes({
    isHost = false,
    status = 'IN_PROGRESS',
    rule = '',
    description = '',
    memberList,
    quizzes = ALL_QUIZZES,
    extra = {},
}: StudyFakeOptions = {}): Partial<FakeState> {
    const list = memberList ?? members({ isHost });
    const detail = studyDetail({ isHost, status, rule, memberCount: list.length, description });
    const quizResponses: Record<string, unknown> = {};
    for (const q of quizzes) {
        quizResponses[`/studies/${S}/deeps/${q.id}`] = quizDetail(q);
        quizResponses[`/studies/${S}/deeps/${q.id}/answers`] = [];
    }
    const failures: FakeState['failures'] = {};
    for (const q of quizzes) failures[`/studies/${S}/deeps/${q.id}/answers/me`] = 404;
    return {
        redis: { 'token:refresh-e2e': 'access-e2e' },
        accessTokens: ['access-e2e'],
        studies: [detail],
        user: {
            id: 'user-1',
            nickname: 'tester',
            image: null,
            accounts: [{ provider: 'google', email: 'tester@example.com' }],
            attendance: [],
        },
        responses: {
            [`/studies/${S}`]: detail,
            [`/studies/${S}/preview`]: detail,
            [`/studies/${S}/members`]: list.map(member),
            [`/studies/${S}/deeps`]: quizzes.map(listItem),
            ...quizResponses,
        },
        failures,
        mergePatch: true,
        ...extra,
    };
}

export const signIn = (page: Page) =>
    page.context().addCookies([{ name: 'refresh_token', value: 'refresh-e2e', url: BROWSER_URL }]);

export const studyHeading = (page: Page) => page.getByRole('heading', { name: STUDY_TITLE, level: 1 });

/** 스터디 페이지를 연다. 브라우저 시계는 NOW로 고정한다. */
export async function openStudy(page: Page, search = '') {
    await page.clock.setFixedTime(NOW);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await signIn(page);
    await page.goto(`${STUDY_PATH}${search}`);
    await expect(studyHeading(page)).toBeVisible();
}

/** 버튼 또는 링크(이름 정확히) */
export const control = (scope: Page | Locator, name: string | RegExp) =>
    scope
        .getByRole('button', { name, exact: typeof name === 'string' })
        .or(scope.getByRole('link', { name, exact: typeof name === 'string' }))
        .filter({ visible: true });

/** 모달 밖(본문)의 버튼 */
export const pageButton = (page: Page, name: string) =>
    page
        .getByRole('button', { name, exact: true })
        .filter({ visible: true })
        .and(page.locator(':not([role="dialog"] *):not([role="alertdialog"] *):not(dialog *)'))
        .first();

export const dialogs = (page: Page) => page.getByRole('dialog').or(page.getByRole('alertdialog'));
export const dialogWith = (page: Page, text: string | RegExp) =>
    dialogs(page).filter({ hasText: text }).filter({ visible: true });

/** 탭(링크 또는 role=tab). 이름은 정확히(자물쇠 아이콘은 aria-hidden) */
export const tab = (page: Page, name: string) => {
    const exact = new RegExp(`^\\s*${name}\\s*$`);
    return page
        .getByRole('link', { name: exact })
        .or(page.getByRole('tab', { name: exact }))
        .filter({ visible: true });
};

/** 탭이 선택 표시(aria-current="page" 또는 aria-selected="true")를 가졌는지 */
export const isTabSelected = (locator: Locator) =>
    locator
        .first()
        .evaluate((el) => el.getAttribute('aria-current') === 'page' || el.getAttribute('aria-selected') === 'true');

/** 주소의 tab 쿼리(없으면 null) */
export const tabQuery = (page: Page) => new URL(page.url()).searchParams.get('tab');

/** 글자가 실제로 그려지는지(크기·투명도·visibility). toBeVisible은 opacity 0도 보인다고 한다. */
export function anyShown(locator: Locator): Promise<boolean> {
    return locator.evaluateAll((els) =>
        els.some((el) => {
            const r = el.getBoundingClientRect();
            if (r.width < 1 || r.height < 1) return false;
            let opacity = 1;
            for (let e: Element | null = el; e; e = e.parentElement) {
                const s = getComputedStyle(e);
                if (s.visibility === 'hidden' || s.display === 'none') return false;
                opacity *= Number(s.opacity);
            }
            return opacity > 0.1;
        }),
    );
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const exactText = (text: string) => new RegExp(`^\\s*${escape(text)}\\s*$`);

/** 제목(heading)에서 위로 올라가며 contains 글자가 처음 들어오는 조상(카드·섹션) */
export const sectionOf = (page: Page, heading: string, contains: string) =>
    page
        .getByRole('heading', { name: heading, exact: true })
        .filter({ visible: true })
        .first()
        .locator(`xpath=ancestor::*[contains(normalize-space(.), "${contains}")][1]`);

const BADGES = ['미제출', '제출 완료', '내가 낸 문제', '제출함', '미풀이'];

/** #215(3-12f): 내가 출제한 문제 행의 보조 문구("출제자 {닉네임}" 대신), 제목 옆 배지, 상태 칸 "제출 N명" */
export const MINE_NOTE = '내가 출제한 문제';
export const MINE_BADGE = '내가 출제';
export const submittedLabel = (n: number) => `제출 ${n}명`;
/** 행의 출제자 자리 글: 내 문제는 "내가 출제한 문제", 아니면 출제자 닉네임 */
export const creatorLine = (q: FakeQuiz) => (q.isCreator ? MINE_NOTE : q.creator);

/**
 * 문제 행: 제목 글자에서 위로 올라가며 출제자 자리 글과 상태 배지 글자가 처음 함께 들어오는 조상.
 * 배지가 없으면 여러 행을 담은 큰 조상이 잡혀 "다른 배지 없음" 검사에서 걸린다.
 * #215: 내 문제 행은 출제자 자리가 "내가 출제한 문제"(옛 화면은 닉네임)이고 상태가 "제출 N명"(옛 화면은 "내가 낸 문제")이다.
 * 제목 옆 "내가 출제" 배지만 든 작은 조상이 잡히지 않게 "내가 출제한 문제"(보조 문구)를 찾는다.
 */
export const quizRow = (scope: Locator, q: FakeQuiz) =>
    scope
        .getByText(q.title, { exact: true })
        .first()
        .locator(
            `xpath=ancestor::*[(contains(normalize-space(.), "${q.creator}")${q.isCreator ? ` or contains(normalize-space(.), "${MINE_NOTE}")` : ''}) and (${BADGES.map(
                (b) => `contains(normalize-space(.), "${b}")`,
            ).join(' or ')} or (contains(normalize-space(.), "제출 ") and contains(normalize-space(.), "명")))][1]`,
        );

/** 'YYYY-MM-DD'가 "2030. 03. 01", "2030.03.01", "2030-03-01", "2030년 3월 1일" 등으로 보이는지 */
export function dateRe(iso: string): RegExp {
    const [y, m, d] = iso.split('-');
    return new RegExp(`${y}\\s*[.\\-/년]\\s*0?${Number(m)}\\s*[.\\-/월]\\s*0?${Number(d)}(?!\\d)`);
}
