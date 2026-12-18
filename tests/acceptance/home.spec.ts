// 이슈 #158 2단계: 홈 화면 인수 테스트(구현 전에 완료 조건만 보고 씀)
//
// 근거: 이슈 #158 2단계 완료 조건, docs/decisions.md(2026-11-30 개편 2차 팀장 결정), 팀장 지시(2026-12-01).
// - 시작 전 스터디는 진행 중 섹션에 [시작 전] 배지. 만들기 모달은 바깥을 눌러도 닫히지 않음, 상세 모달은 닫힘.
// - (#168에서 바뀜) 스터디 설명 칸·표시, "최근 참여한 순서" 문구, 이번 주 학습 리포트 배너는 home-finish.spec.ts에서 본다.
//   이 파일의 가짜 스터디는 설명 필드가 없다(설명이 없는 기존 스터디). 만들기는 설명을 채워서 한다(fillCreateForm 기본값).
// - 날짜 상태 판정은 기존 방식(백엔드 status). 가짜 데이터는 status와 날짜를 서로 맞춰 둬서
//   날짜로 판정하는 구현이어도 같은 결과가 나온다. 날짜는 실제 오늘 기준으로 계산한다.
// - 코인·퀘스트·배지·현상금·프로필 모달·학습 리포트는 범위 밖, 자리표시도 없음(탐색 메뉴와 홈 버튼은 #192에서 생겼다: explore.spec.ts).
//
// QA가 정한 해석(팀장 확인 필요):
// - 넓은 화면은 1440px(2열), 좁은 화면은 390px(1열)만 본다. 경계 폭은 정하지 않는다(디자인 기준은 xl).
// - "+N"의 나머지 태그는 글자가 실제로 그려지는지(크기·투명도·화면 안)로 본다. aria-label만으로는 인정하지 않는다.
// - 달력은 브라우저 시계를 2030-03-15로 고정하고 그 달(3월)에서 고른다. 날짜 버튼 이름은 "16" 또는 "…16일…".
// - 기간 칸은 이름 "스터디 기간"(fieldset legend 또는 label)으로 찾는다.
// - 2~10 밖의 인원은 막거나 범위로 맞추거나 오류를 보여도 된다. 저장 요청에 2~10 밖 값이 가지 않으면 된다.
// - 기존 참여 오류 처리: 백엔드 403·400·그 밖 오류의 메시지가 보이고 이동하지 않음, 409는 스터디로 이동,
//   네트워크 오류 문구, 초대 미리보기 404·실패 문구. 보이는 방식(알림 창·입력 아래 글)은 정하지 않는다.
// - PM 결정(2026-12-01): 태그는 "# 태그"(# 뒤 한 칸). 그려지는 글자(innerText)에 # 다음 공백 문자 하나가 있는지로 본다.
//   여백(margin·gap)만으로 띄운 것은 인정하지 않는다. 접근성 이름(칩 삭제 버튼 등)은 형식을 정하지 않는다.
// - PM 결정(2026-12-01): 기간 캘린더는 시작일만 고르면 범위 표시(배경 띠·선)가 없다. 다른 날짜에 마우스를 올려도 없다.
//   "범위 표시 없음"은 시작일 말고 다른 날짜 칸의 모양(배경·테두리·그림자·글자색, ::before·::after 포함)이
//   아무것도 고르지 않았을 때와 같은 것으로 본다. 마우스를 올린 칸 자체의 hover 모양은 허용한다.
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { BROWSER_URL } from './support/env';
import { readFakes, resetFakes, type FakeState } from './support/fakes';
import { clickUntilUrl } from './support/hydration';
import {
    CALENDAR_TODAY,
    DEFAULT_DESCRIPTION,
    ENDED_DESCRIPTION,
    LIMIT_MESSAGE,
    PERIOD_HINT,
    card,
    cardArrow,
    cardHeading,
    clickUntilVisible,
    createButton,
    dayButton,
    descriptionInput,
    dialogWithHeading,
    fieldText,
    fillCreateForm,
    homeHeading,
    membersInput,
    openCreateDialog,
    passwordInput,
    periodField,
    pickRange,
    studyPageResponses,
    submitButton,
    tagInput,
    titleInput,
    typeNumber,
} from './support/home';

/** 실제 오늘(KST) 기준 날짜 'YYYY-MM-DD' */
function kstDay(offset: number): string {
    return new Date(Date.now() + offset * 86_400_000 + 9 * 3_600_000).toISOString().slice(0, 10);
}

interface FakeStudy {
    id: string;
    title: string;
    status: 'BEFORE_START' | 'IN_PROGRESS' | 'ENDED';
    startDate: string;
    endDate: string;
    currentMemberCount: number;
    maxMemberCount: number;
    tags: string[];
    hasPassword: boolean;
}

const base = { currentMemberCount: 2, maxMemberCount: 4, hasPassword: false };
const inProgress = (id: string, title: string, extra: Partial<FakeStudy> = {}): FakeStudy => ({
    ...base,
    id,
    title,
    status: 'IN_PROGRESS',
    startDate: kstDay(-30),
    endDate: kstDay(60),
    tags: ['fake'],
    ...extra,
});

const ING: FakeStudy = inProgress('study-ing', '가짜 진행 스터디', {
    tags: ['react', 'typescript', 'nextjs', 'tagfour', 'tagfive'],
    currentMemberCount: 3,
    maxMemberCount: 8,
});
const SECRET: FakeStudy = inProgress('study-secret', '가짜 비공개 스터디', {
    tags: ['cs'],
    hasPassword: true,
});
const BEFORE: FakeStudy = {
    ...base,
    id: 'study-before',
    title: '가짜 시작 전 스터디',
    status: 'BEFORE_START',
    startDate: kstDay(30),
    endDate: kstDay(120),
    tags: ['algo'],
};
const ENDED: FakeStudy = {
    ...base,
    id: 'study-ended',
    title: '가짜 종료 스터디',
    status: 'ENDED',
    startDate: kstDay(-120),
    endDate: kstDay(-30),
    tags: ['old'],
    currentMemberCount: 4,
};
const FULL: FakeStudy = inProgress('study-full', '가짜 정원 찬 스터디', { currentMemberCount: 4, maxMemberCount: 4 });

const ALL = [ING, SECRET, BEFORE, ENDED];
/** 만들기 모달 테스트용 계정(2개). #172로 개수 제한은 없어졌지만(11절) 기존 테스트는 그대로 둔다. */
const CREATABLE = [ING, ENDED];

function fakes(studies: FakeStudy[] = ALL, extra: Partial<FakeState> = {}): Partial<FakeState> {
    const pages = [...ALL, FULL, ...studies].reduce(
        (acc, s) => ({ ...acc, ...studyPageResponses({ ...s }), [`/studies/${s.id}/preview`]: s }),
        {} as Record<string, unknown>,
    );
    return {
        redis: { 'token:refresh-e2e': 'access-e2e' },
        accessTokens: ['access-e2e'],
        studies,
        user: {
            id: 'user-1',
            nickname: 'tester',
            image: null,
            accounts: [{ provider: 'google', email: 'tester@example.com' }],
            attendance: [],
        },
        ...extra,
        responses: { ...pages, ...(extra.responses ?? {}) },
    };
}

const signIn = (page: Page) =>
    page.context().addCookies([{ name: 'refresh_token', value: 'refresh-e2e', url: BROWSER_URL }]);

async function openHome(page: Page, width = 1440, path = '/') {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await signIn(page);
    await page.goto(path);
    await expect(homeHeading(page)).toBeVisible();
    await page.waitForLoadState('networkidle');
}

/** 만들기 모달용: 브라우저 시계를 2030-03-15로 고정하고 연다. */
async function openCreate(page: Page) {
    await page.clock.setFixedTime(CALENDAR_TODAY);
    await openHome(page, 1280);
    return openCreateDialog(page);
}

/** 날짜 'YYYY-MM-DD'가 "2030. 01. 05", "2030.01.05", "2030-01-05", "2030년 1월 5일" 등으로 보이는지 */
function dateRe(iso: string): string {
    const [y, m, d] = iso.split('-');
    return `${y}\\s*[.\\-/년]\\s*0?${Number(m)}\\s*[.\\-/월]\\s*0?${Number(d)}(?!\\d)`;
}
const membersRe = (s: FakeStudy) => new RegExp(`(^|\\D)${s.currentMemberCount}\\s*/\\s*${s.maxMemberCount}(\\D|$)`);

/** 홈 본문에서 섹션 제목(h2) 아래에 놓인 카드 제목(h3) 글자들. 모달 안은 뺀다. */
function titlesUnder(page: Page, section: string): Promise<string[]> {
    return page.evaluate((name) => {
        const level = (el: Element) =>
            el.getAttribute('aria-level') ? Number(el.getAttribute('aria-level')) : Number(el.tagName.slice(1));
        const shown = (el: Element) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
        };
        const all = [...document.querySelectorAll('h1, h2, h3, [role="heading"]')].filter(
            (el) => !el.closest('[role="dialog"], dialog') && shown(el),
        );
        const out: string[] = [];
        let inside = false;
        for (const el of all) {
            const lv = level(el);
            const text = (el.textContent ?? '').trim();
            if (lv <= 2) inside = lv === 2 && text.startsWith(name);
            else if (lv === 3 && inside) out.push(text);
        }
        return out;
    }, section);
}

/** 글자가 실제로 그려지는지(크기·투명도·visibility·화면 안). toBeVisible은 opacity 0도 보인다고 한다. */
function anyShown(locator: Locator): Promise<boolean> {
    return locator.evaluateAll((els) =>
        els.some((el) => {
            const r = el.getBoundingClientRect();
            if (r.width < 1 || r.height < 1) return false;
            if (r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) return false;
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

async function box(locator: Locator) {
    const b = await locator.boundingBox();
    if (!b) throw new Error('요소 위치를 읽지 못함');
    return b;
}

/** 요소 안에서 주어진 글자가 그려진 영역(글자 노드 범위). 블록 폭이 아니라 글자 자체의 위치를 본다. */
function textBox(locator: Locator, text: string) {
    return locator.first().evaluate((root, wanted) => {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            const i = (n.textContent ?? '').indexOf(wanted);
            if (i < 0) continue;
            const range = document.createRange();
            range.setStart(n, i);
            range.setEnd(n, i + wanted.length);
            const r = range.getBoundingClientRect();
            return { x: r.x, y: r.y, width: r.width, height: r.height };
        }
        throw new Error(`글자를 찾지 못함: ${wanted}`);
    }, text);
}

/** 태그 표시가 "# 태그"(# 다음 공백 한 칸)인지 그려진 글자로 본다(PM 결정 2026-12-01). */
async function expectTagText(scope: Locator, tag: string) {
    const el = scope.getByText(new RegExp(`^#\\s*${tag}$`)).filter({ visible: true }).first();
    await expect(el, `태그 ${tag}`).toBeVisible();
    const text = await el.evaluate((e) => (e as HTMLElement).innerText.trim());
    expect(text, `태그 ${tag}의 보이는 글자`).toMatch(new RegExp(`^#[ \\u00a0]${tag}$`));
}

/**
 * 달력 날짜 칸의 모양: 버튼과 위로 두 단계(달력 격자 줄 전까지)의 배경·테두리·그림자·글자색.
 * 범위 띠를 ::before·::after로 그려도 잡도록 가상 요소도 읽는다. skipButton이면 버튼 자체는 빼고 칸(조상)만 본다.
 */
function dayLook(page: Page, day: number, { skipButton = false } = {}) {
    return dayButton(page, day).evaluate((el, skip) => {
        const parts: string[] = [];
        let e: Element | null = el;
        for (let i = 0; i < 3 && e && e.parentElement; i++) {
            for (const pseudo of i === 0 && skip ? [] : [null, '::before', '::after']) {
                const s = getComputedStyle(e, pseudo);
                if (pseudo && (s.content === 'none' || s.content === 'normal')) continue;
                const sides = ['top', 'right', 'bottom', 'left'].map((side) =>
                    ['style', 'width', 'color'].map((k) => s.getPropertyValue(`border-${side}-${k}`)).join(' '),
                );
                parts.push(
                    [
                        `${i}${pseudo ?? ''}`,
                        s.backgroundColor,
                        s.backgroundImage,
                        ...sides,
                        s.boxShadow,
                        s.color,
                        s.textDecorationLine,
                    ].join(' | '),
                );
            }
            if (e.parentElement.children.length >= 7) break;
            e = e.parentElement;
        }
        return parts.join(' / ');
    }, skipButton);
}

/** 이후 열리는 모달(dialog)을 기록한다. 화면 안 이동(같은 문서) 동안 유지된다. */
async function watchDialogs(page: Page) {
    await page.evaluate(() => {
        const w = window as unknown as { __dialogSeen: boolean };
        w.__dialogSeen = false;
        const check = () => {
            if (document.querySelector('[role="dialog"], [aria-modal="true"], dialog[open]')) w.__dialogSeen = true;
        };
        new MutationObserver(check).observe(document.body, { subtree: true, childList: true, attributes: true });
    });
}
const dialogSeen = (page: Page) =>
    page.evaluate(() => Boolean((window as unknown as { __dialogSeen?: boolean }).__dialogSeen));

const postsTo = async (path: string) =>
    (await readFakes()).calls.filter((c) => c.method === 'POST' && c.path === path);

test.beforeEach(async () => {
    await resetFakes(fakes());
});

test.describe('1. 타이틀과 스터디 만들기 버튼', () => {
    test('타이틀 "오늘도 깊이 공부해볼까요?" 오른쪽에 스터디 만들기 버튼이 있다', async ({ page }) => {
        await openHome(page, 1280);
        const heading = homeHeading(page);
        const button = createButton(page);
        await expect(button).toBeVisible();
        const h = await textBox(heading, '오늘도 깊이 공부해볼까요?');
        const b = await box(button);
        expect(b.x, '버튼 왼쪽 끝이 타이틀 오른쪽 끝보다 오른쪽').toBeGreaterThanOrEqual(h.x + h.width - 1);
        expect(b.y < h.y + h.height && h.y < b.y + b.height, '타이틀과 같은 줄(세로로 겹침)').toBe(true);
    });

    test('스터디 만들기를 누르면 만들기 모달이 열린다', async ({ page }) => {
        await resetFakes(fakes(CREATABLE));
        await openHome(page, 1280);
        const dialog = await openCreateDialog(page);
        await expect(dialog.getByRole('heading', { name: '스터디 만들기' })).toBeVisible();
    });
});

test.describe('2. 진행 중·종료된 스터디 섹션', () => {
    test('진행 중 섹션에 진행 중·시작 전 스터디, 종료 섹션에 종료된 스터디가 나뉜다', async ({ page }) => {
        await openHome(page);
        await expect(page.getByRole('heading', { name: '진행 중인 스터디', level: 2 })).toBeVisible();
        await expect(page.getByRole('heading', { name: '종료된 스터디', level: 2 })).toBeVisible();
        const ing = await titlesUnder(page, '진행 중인 스터디');
        const ended = await titlesUnder(page, '종료된 스터디');
        for (const s of [ING, SECRET, BEFORE]) {
            expect(ing.some((t) => t.startsWith(s.title)), `진행 중 섹션에 ${s.title}`).toBe(true);
            expect(ended.some((t) => t.startsWith(s.title)), `종료 섹션에 ${s.title} 없음`).toBe(false);
        }
        expect(ended.some((t) => t.startsWith(ENDED.title)), '종료 섹션에 종료 스터디').toBe(true);
        expect(ing.some((t) => t.startsWith(ENDED.title)), '진행 중 섹션에 종료 스터디 없음').toBe(false);
    });

    test('시작 전 스터디 카드에만 [시작 전] 배지가 있다', async ({ page }) => {
        await openHome(page);
        await expect(card(page, BEFORE.title).getByText('시작 전', { exact: true })).toBeVisible();
        for (const s of [ING, SECRET, ENDED]) {
            await expect(card(page, s.title).getByText('시작 전', { exact: true })).toHaveCount(0);
        }
    });

    test('진행 중 섹션은 최대 4개까지 보인다', async ({ page }) => {
        const many = [1, 2, 3, 4, 5].map((i) => inProgress(`study-many-${i}`, `가짜 많은 스터디 ${i}`));
        await resetFakes(fakes([...many, BEFORE, ENDED]));
        await openHome(page);
        const ing = await titlesUnder(page, '진행 중인 스터디');
        expect(ing, '진행 중 섹션 카드 수').toHaveLength(4);
        const ended = await titlesUnder(page, '종료된 스터디');
        expect(ended.some((t) => t.startsWith(ENDED.title)), '종료 섹션은 따로 보인다').toBe(true);
    });

    test('진행 중 스터디가 4개 이하면 모두 보인다', async ({ page }) => {
        const four = [1, 2, 3].map((i) => inProgress(`study-four-${i}`, `가짜 네 개 스터디 ${i}`));
        await resetFakes(fakes([...four, BEFORE]));
        await openHome(page);
        expect(await titlesUnder(page, '진행 중인 스터디')).toHaveLength(4);
    });
});

test.describe('3. 종료된 스터디', () => {
    test('설명 "지난 학습 기록은 계속 확인할 수 있어요."가 보이고 카드 제목 옆에 [종료됨] 배지가 있다', async ({ page }) => {
        await openHome(page);
        await expect(page.getByText(ENDED_DESCRIPTION, { exact: true })).toBeVisible();
        const badge = card(page, ENDED.title).getByText('종료됨', { exact: true });
        await expect(badge).toBeVisible();
        const t = await textBox(cardHeading(page, ENDED.title), ENDED.title);
        const b = await textBox(badge, '종료됨');
        expect(b.x, '배지는 제목 오른쪽').toBeGreaterThanOrEqual(t.x + t.width - 1);
        const tc = t.y + t.height / 2;
        expect(b.y <= tc && tc <= b.y + b.height, '배지는 제목과 같은 줄').toBe(true);
        for (const s of [ING, SECRET, BEFORE]) {
            await expect(card(page, s.title).getByText('종료됨', { exact: true })).toHaveCount(0);
        }
    });

    test('종료된 스터디가 없으면 종료 섹션이 없다', async ({ page }) => {
        await resetFakes(fakes([ING, BEFORE]));
        await openHome(page);
        await expect(cardHeading(page, ING.title)).toBeVisible();
        await expect(page.getByRole('heading', { name: '종료된 스터디' })).toHaveCount(0);
        await expect(page.getByText(ENDED_DESCRIPTION)).toHaveCount(0);
    });
});

test.describe('4. 카드 배치와 내용', () => {
    test('넓은 화면(1440px)에서 2열이다', async ({ page }) => {
        await openHome(page, 1440);
        const a = await box(card(page, ING.title));
        const b = await box(card(page, SECRET.title));
        expect(Math.abs(a.y - b.y), '첫 두 카드는 같은 줄').toBeLessThanOrEqual(2);
        expect(Math.abs(a.x - b.x), '첫 두 카드는 다른 열').toBeGreaterThan(a.width / 2);
    });

    test('좁은 화면(390px)에서 1열이다', async ({ page }) => {
        await openHome(page, 390);
        const boxes = [];
        for (const s of [ING, SECRET, BEFORE]) boxes.push(await box(card(page, s.title)));
        const sorted = boxes.sort((p, q) => p.y - q.y);
        for (let i = 1; i < sorted.length; i++) {
            expect(Math.abs(sorted[i].x - sorted[0].x), '같은 열').toBeLessThanOrEqual(2);
            expect(sorted[i].y, '앞 카드 아래').toBeGreaterThanOrEqual(sorted[i - 1].y + sorted[i - 1].height - 1);
        }
    });

    test('카드에 제목·태그·기간·인원(현재/최대)이 보인다', async ({ page }) => {
        await openHome(page);
        for (const s of [SECRET, BEFORE, ENDED]) {
            const c = card(page, s.title);
            await expect(cardHeading(page, s.title)).toBeVisible();
            await expect(c.getByText(new RegExp(`#\\s*${s.tags[0]}`)).first()).toBeVisible();
            await expect(c, `${s.title} 기간`).toContainText(new RegExp(dateRe(s.startDate)));
            await expect(c, `${s.title} 기간`).toContainText(new RegExp(dateRe(s.endDate)));
            await expect(c, `${s.title} 인원`).toContainText(membersRe(s));
        }
    });

    test('카드 태그는 "# 태그"(# 뒤 한 칸)로 보인다', async ({ page }) => {
        await openHome(page);
        for (const s of [SECRET, BEFORE, ENDED]) await expectTagText(card(page, s.title), s.tags[0]);
        for (const tag of ING.tags.slice(0, 3)) await expectTagText(card(page, ING.title), tag);
    });

    // #168: 학습 리포트는 범위 안이 됐다. 기본 가짜 리포트는 대상 0개라 배너가 없다(home-finish.spec.ts 11절).
    // #188(3-8): 사이드바·서랍 메뉴에 "내 학습"이 생겼다. 홈 본문(주 메뉴 밖)에는 여전히 자리표시가 없다.
    // #192(3-10): 메뉴 "탐색"과 제목 줄의 링크 "다른 스터디 둘러보기"가 생겼다. 그 둘 밖에는 여전히 "탐색"·"둘러보기" 글이 없다.
    test('범위 밖 기능(코인·퀘스트·현상금·배지)의 자리표시가 없고, 탐색·내 학습·둘러보기는 메뉴와 링크에만 있으며, 리포트 대상 0개면 학습 리포트도 없다', async ({ page }) => {
        await openHome(page);
        const text = await page.locator('body').innerText();
        for (const word of ['코인', '퀘스트', '현상금', '학습 리포트', '배지']) {
            expect(text, word).not.toContain(word);
        }
        // 메뉴("홈"이 든 nav)와 "다른 스터디 둘러보기" 링크를 뺀 나머지에서 본다
        const outsideMenu = await page.evaluate(() => {
            const navs = Array.from(document.querySelectorAll('nav')).filter((n) =>
                Array.from(n.querySelectorAll('a')).some((a) => (a.textContent ?? '').trim() === '홈' || a.getAttribute('aria-label') === '홈'),
            ) as HTMLElement[];
            const links = Array.from(document.querySelectorAll<HTMLElement>('a[href="/explore"]')).filter(
                (a) => (a.textContent ?? '').trim() === '다른 스터디 둘러보기',
            );
            const skipped = [...navs, ...links];
            const saved = skipped.map((n) => n.style.display);
            skipped.forEach((n) => (n.style.display = 'none'));
            const t = document.body.innerText;
            skipped.forEach((n, i) => (n.style.display = saved[i]));
            return { t, navs: navs.length, links: links.length };
        });
        expect(outsideMenu.navs, '주 메뉴를 찾음(검사 전제)').toBeGreaterThan(0);
        expect(outsideMenu.links, '"다른 스터디 둘러보기" 링크는 하나').toBe(1);
        for (const word of ['내 학습', '탐색', '둘러보기']) expect(outsideMenu.t, `메뉴와 링크 밖 "${word}"`).not.toContain(word);
    });
});

test.describe('5. 태그 최대 3개와 +N', () => {
    const hidden = (page: Page) => page.getByText(/tagfour|tagfive/);

    test('태그는 3개까지 보이고 나머지는 +N이다', async ({ page }) => {
        await openHome(page);
        const c = card(page, ING.title);
        for (const tag of ING.tags.slice(0, 3)) {
            await expect(c.getByText(new RegExp(`#\\s*${tag}$`)).first()).toBeVisible();
        }
        await expect(c.getByText('+2', { exact: true })).toBeVisible();
        expect(await anyShown(hidden(page)), '나머지 태그는 처음에 보이지 않는다').toBe(false);
    });

    test('+N에 마우스를 올리면 나머지 태그가 보인다', async ({ page }) => {
        await openHome(page);
        const plus = card(page, ING.title).getByText('+2', { exact: true });
        await plus.hover();
        await expect.poll(() => anyShown(page.getByText(/tagfour/))).toBe(true);
        await expect.poll(() => anyShown(page.getByText(/tagfive/))).toBe(true);
        await page.mouse.move(2, 890);
        await expect.poll(() => anyShown(hidden(page)), '마우스를 치우면 다시 숨는다').toBe(false);
    });

    test('+N에 키보드 포커스를 두면 나머지 태그가 보인다', async ({ page }) => {
        await openHome(page);
        let reached = false;
        for (let i = 0; i < 60 && !reached; i++) {
            await page.keyboard.press('Tab');
            reached = await page.evaluate(() => (document.activeElement?.textContent ?? '').trim() === '+2');
        }
        expect(reached, 'Tab으로 +N에 갈 수 있다').toBe(true);
        await expect.poll(() => anyShown(page.getByText(/tagfour/))).toBe(true);
        await expect.poll(() => anyShown(page.getByText(/tagfive/))).toBe(true);
    });

    // #192(2026-12-17): 말풍선을 "+N" 가운데에 맞추면 좁은 화면에서 화면 밖으로 나가고 문서도 넓어졌다.
    for (const [side, tags] of [
        ['왼쪽', ['algorithm', 'typescript', 'nextjs']],
        ['오른쪽', ['react', 'redux', 'css']],
    ] as const) {
        test(`320px: "+N"이 ${side}에 있어도 말풍선이 화면 안에 있고 문서가 넘치지 않는다`, async ({ page }) => {
            const rest = [...Array.from({ length: 5 }, (_, i) => `긴태그이름긴태그이름${i}`), 'longtagname'.repeat(5)];
            const study = inProgress('study-tags', '태그가 많은 스터디 (테스트)', { tags: [...tags, ...rest] });
            await resetFakes(fakes([study]));
            await openHome(page, 320);
            const documentWidth = () => page.evaluate(() => document.documentElement.scrollWidth);
            expect(await documentWidth(), '말풍선이 숨어 있을 때 문서 폭').toBeLessThanOrEqual(320);
            const plus = card(page, study.title).getByText(`+${rest.length}`, { exact: true });
            const bubble = page.getByText(rest.map((tag) => `# ${tag}`).join(' '), { exact: true });
            const p = await box(plus);
            expect(p.x + p.width / 2 > 160 ? '오른쪽' : '왼쪽', '"+N" 자리(검사 전제)').toBe(side);
            for (const how of ['마우스', '포커스']) {
                if (how === '마우스') await plus.hover();
                else await plus.focus();
                await expect.poll(() => anyShown(bubble), `${how}: 말풍선`).toBe(true);
                const b = await box(bubble);
                expect(b.x, `${how}: 왼쪽 끝`).toBeGreaterThanOrEqual(0);
                expect(b.x + b.width, `${how}: 오른쪽 끝`).toBeLessThanOrEqual(320);
                const now = await box(plus);
                expect(b.y + b.height, `${how}: "+N"을 가리지 않고 그 위`).toBeLessThanOrEqual(now.y + 1);
                expect(await documentWidth(), `${how}: 문서 폭`).toBeLessThanOrEqual(320);
                await page.mouse.move(0, 0);
            }
        });
    }

    // #192(2026-12-17): 말풍선이 보이는 채로 폭이 바뀌면(휴대폰을 돌림) 옛 위치에 남아 화면 밖으로 나갔다.
    test('말풍선이 보이는 채로 폭을 바꿔도 화면 안에 있거나 숨고, 문서가 넘치지 않는다', async ({ page }) => {
        const rest = [...Array.from({ length: 5 }, (_, i) => `긴태그이름긴태그이름${i}`), 'longtagname'.repeat(5)];
        const study = inProgress('study-tags', '태그가 많은 스터디 (테스트)', { tags: ['algorithm', 'typescript', 'nextjs', ...rest] });
        await resetFakes(fakes([study]));
        await openHome(page, 320);
        const plus = card(page, study.title).getByText(`+${rest.length}`, { exact: true });
        const bubble = page.getByText(rest.map((tag) => `# ${tag}`).join(' '), { exact: true });
        await plus.focus();
        await expect.poll(() => anyShown(bubble), '처음 포커스').toBe(true);
        for (const width of [1024, 320, 360, 1440, 320]) {
            await page.setViewportSize({ width, height: 900 });
            await page.waitForTimeout(500);
            const view = await page.evaluate(() => [document.documentElement.clientWidth, document.documentElement.scrollWidth]);
            expect(view[1], `폭 ${width}: 문서 폭`).toBeLessThanOrEqual(view[0]);
            if (!(await anyShown(bubble))) continue;
            const b = await box(bubble);
            expect(b.x, `폭 ${width}: 왼쪽 끝`).toBeGreaterThanOrEqual(0);
            expect(b.x + b.width, `폭 ${width}: 오른쪽 끝`).toBeLessThanOrEqual(view[0]);
        }
    });
});

test.describe('6. 카드 누르기와 화살표', () => {
    test('카드를 누르면 상세 모달이 열린다', async ({ page }) => {
        await openHome(page);
        const c = card(page, SECRET.title);
        // 제목이 아닌 카드 아래쪽(인원 줄)을 누른다.
        const members = c.getByText(membersRe(SECRET)).last();
        await clickUntilVisible(members, dialogWithHeading(page, SECRET.title));
        expect(page.url()).toBe(`${BROWSER_URL}/`);
    });

    test('카드 제목을 눌러도 상세 모달이 열린다', async ({ page }) => {
        await openHome(page);
        await clickUntilVisible(cardHeading(page, ING.title), dialogWithHeading(page, ING.title));
    });

    test('카드 우측 상단 화살표는 모달 없이 스터디 페이지로 간다', async ({ page }) => {
        await openHome(page);
        const arrow = cardArrow(page, ING.title);
        await expect(arrow, '카드 안 글자 없는 화살표 버튼 하나').toHaveCount(1);
        const c = await box(card(page, ING.title));
        const a = await box(arrow);
        expect(a.x + a.width / 2, '오른쪽 절반').toBeGreaterThan(c.x + c.width / 2);
        expect(a.y + a.height / 2, '위쪽 절반').toBeLessThan(c.y + c.height / 2);
        await expect(arrow).toHaveAccessibleName(/\S/);
        await watchDialogs(page);
        await clickUntilUrl(page, arrow, `${BROWSER_URL}/study/${ING.id}`);
        expect(await dialogSeen(page), '모달이 열리지 않는다').toBe(false);
    });
});

test.describe('7. 상세 모달', () => {
    async function openDetail(page: Page, s: FakeStudy) {
        await openHome(page);
        const dialog = dialogWithHeading(page, s.title);
        await clickUntilVisible(cardHeading(page, s.title), dialog);
        return dialog;
    }

    test('제목·태그 전부·기간·참여 인원과 닫기/입장하기가 있다', async ({ page }) => {
        const dialog = await openDetail(page, ING);
        await expect(dialog.getByRole('heading', { name: ING.title })).toBeVisible();
        for (const tag of ING.tags) await expect(dialog.getByText(new RegExp(`#\\s*${tag}$`)).first()).toBeVisible();
        await expect(dialog).toContainText(new RegExp(dateRe(ING.startDate)));
        await expect(dialog).toContainText(new RegExp(dateRe(ING.endDate)));
        await expect(dialog).toContainText(membersRe(ING));
        await expect(dialog.getByRole('button', { name: '닫기', exact: true })).toBeVisible();
        await expect(dialog.getByRole('button', { name: '입장하기', exact: true })).toBeVisible();
        await expect(dialog.getByText('비공개', { exact: true }), '공개 스터디는 [비공개] 없음').toHaveCount(0);
    });

    test('태그는 "# 태그"(# 뒤 한 칸)로 보인다', async ({ page }) => {
        const dialog = await openDetail(page, ING);
        for (const tag of ING.tags) await expectTagText(dialog, tag);
    });

    test('비공개 스터디면 [비공개] 배지가 있다', async ({ page }) => {
        const dialog = await openDetail(page, SECRET);
        await expect(dialog.getByText('비공개', { exact: true })).toBeVisible();
    });

    test('입장하기는 스터디 페이지로 간다', async ({ page }) => {
        const dialog = await openDetail(page, ING);
        await clickUntilUrl(page, dialog.getByRole('button', { name: '입장하기', exact: true }), `${BROWSER_URL}/study/${ING.id}`);
    });

    test('닫기를 누르면 닫힌다', async ({ page }) => {
        const dialog = await openDetail(page, ING);
        await dialog.getByRole('button', { name: '닫기', exact: true }).click();
        await expect(dialog).toBeHidden();
        expect(page.url()).toBe(`${BROWSER_URL}/`);
    });

    test('바깥을 누르면 닫힌다', async ({ page }) => {
        const dialog = await openDetail(page, ING);
        await page.mouse.click(5, 5);
        await expect(dialog).toBeHidden();
        expect(page.url()).toBe(`${BROWSER_URL}/`);
    });
});

test.describe('8. 만들기 모달', () => {
    test.beforeEach(async () => {
        await resetFakes(fakes(CREATABLE));
    });

    // #168: 설명 칸이 생겼다(home-finish.spec.ts 1절).
    test('제목 placeholder는 "예: 프론트엔드 딥다이브"이다', async ({ page }) => {
        const dialog = await openCreate(page);
        await expect(titleInput(dialog)).toBeVisible();
    });

    test('기간은 입력 칸 1개이고 안내 문구가 보인다', async ({ page }) => {
        const dialog = await openCreate(page);
        await expect(periodField(dialog)).toBeVisible();
        await expect(dialog.locator('input[type="date"]'), 'date 입력 2개(Figma 원본) 아님').toHaveCount(0);
        const group = dialog.getByRole('group', { name: /스터디 기간/ });
        if ((await group.count()) > 0) {
            await expect(group.locator('input:not([type="hidden"]), button').filter({ visible: true })).toHaveCount(1);
        }
        await expect(dialog.getByText(PERIOD_HINT, { exact: true })).toBeVisible();
    });

    test('기간 칸을 누르면 캘린더가 열리고, 시작일→종료일을 누르면 범위가 하이라이트되고 칸에 "YYYY.MM.DD ~ YYYY.MM.DD"로 보인다', async ({ page }) => {
        const dialog = await openCreate(page);
        await expect(dayButton(page, 19)).toHaveCount(0);
        await periodField(dialog).click();
        await expect(dayButton(page, 19), '캘린더가 열린다').toBeVisible();
        await dayButton(page, 16).click();
        await dayButton(page, 22).click();
        await expect.poll(() => fieldText(periodField(dialog))).toContain('2030.03.16 ~ 2030.03.22');

        if (!(await dayButton(page, 19).isVisible())) await periodField(dialog).click();
        await expect(dayButton(page, 19)).toBeVisible();
        /** 날짜 칸의 칠: 버튼과 위로 두 단계(달력 격자 전까지)의 배경색 */
        const paint = (day: number) =>
            dayButton(page, day).evaluate((el) => {
                const colors: string[] = [];
                let e: Element | null = el;
                for (let i = 0; i < 3 && e && e.parentElement; i++) {
                    colors.push(getComputedStyle(e).backgroundColor);
                    if (e.parentElement.children.length >= 7) break;
                    e = e.parentElement;
                }
                return colors.join(' / ');
            });
        await page.mouse.move(2, 2);
        const outside = await paint(23);
        for (const day of [16, 19, 22]) {
            await expect.poll(() => paint(day), `${day}일은 범위 밖(23일)과 다르게 칠해진다`).not.toBe(outside);
        }
    });

    test('시작일만 고르면 다른 날짜에 범위 표시가 없고, 다른 날짜에 마우스를 올려도 없다', async ({ page }) => {
        const dialog = await openCreate(page);
        await periodField(dialog).click();
        await expect(dayButton(page, 19), '캘린더가 열린다').toBeVisible();
        await page.mouse.move(2, 2);
        const days = [17, 18, 19, 20, 21, 22, 23, 26];
        // 아무것도 고르지 않았을 때의 모양(기본)
        const before = new Map<number, string>();
        for (const day of [16, ...days]) before.set(day, await dayLook(page, day));

        await dayButton(page, 16).click();
        if (!(await dayButton(page, 19).isVisible())) await periodField(dialog).click();
        await expect(dayButton(page, 19), '시작일만 고르면 캘린더가 열려 있다').toBeVisible();
        await page.mouse.move(2, 2);
        await expect.poll(() => dayLook(page, 16), '시작일 칸은 표시된다').not.toBe(before.get(16));
        await page.waitForTimeout(300);
        for (const day of days) {
            expect(await dayLook(page, day), `시작일만 고른 상태: ${day}일은 기본 모양`).toBe(before.get(day));
        }

        // 종료일 후보(22일)에 마우스를 올려도 16~22 사이·바깥에 범위 띠가 생기지 않는다.
        await dayButton(page, 22).hover();
        await page.waitForTimeout(300);
        for (const day of days.filter((d) => d !== 22)) {
            expect(await dayLook(page, day), `22일에 마우스를 올린 상태: ${day}일은 기본 모양`).toBe(before.get(day));
        }
    });

    // QA 해석(팀장 확인 필요): 시작일 칸도 날짜 버튼 바깥(칸 배경)에 띠 조각을 그리지 않는다.
    // 버튼(동그라미) 자체의 선택 표시는 허용한다. 종료일을 고르기 전의 띠 조각도 "범위 표시"로 본다.
    test('시작일만 고르면 시작일 칸도 버튼 바깥에 띠 조각이 없다', async ({ page }) => {
        const dialog = await openCreate(page);
        await periodField(dialog).click();
        await expect(dayButton(page, 19), '캘린더가 열린다').toBeVisible();
        await page.mouse.move(2, 2);
        const before = await dayLook(page, 16, { skipButton: true });
        const beforeButton = await dayLook(page, 16);
        await dayButton(page, 16).click();
        if (!(await dayButton(page, 19).isVisible())) await periodField(dialog).click();
        await page.mouse.move(2, 2);
        await expect.poll(() => dayLook(page, 16), '시작일 버튼은 표시된다').not.toBe(beforeButton);
        await page.waitForTimeout(300);
        expect(await dayLook(page, 16, { skipButton: true }), '시작일 칸(버튼 바깥)은 기본 모양').toBe(before);
    });

    test('지난 날짜는 고를 수 없다', async ({ page }) => {
        const dialog = await openCreate(page);
        await periodField(dialog).click();
        const yesterday = dayButton(page, 14);
        await expect(yesterday).toBeVisible();
        if (await yesterday.isEnabled()) {
            await yesterday.click();
            await dayButton(page, 20).click();
        }
        const text = await fieldText(periodField(dialog));
        expect(text).not.toContain('2030.03.14');
    });

    test('최대 인원은 기본 10이고 키보드로 숫자를 입력할 수 있다', async ({ page }) => {
        const dialog = await openCreate(page);
        await expect(membersInput(dialog)).toHaveValue('10');
        await typeNumber(page, membersInput(dialog), '5');
        await expect(membersInput(dialog)).toHaveValue('5');
    });

    for (const value of ['11', '1', '0']) {
        test(`최대 인원 ${value}은 저장되지 않는다(2~10만 저장)`, async ({ page }) => {
            const dialog = await openCreate(page);
            await fillCreateForm(page, dialog, { title: '가짜 인원 스터디', start: 16, end: 22, tags: ['fake'] });
            await typeNumber(page, membersInput(dialog), value);
            await page.keyboard.press('Tab');
            if (await submitButton(dialog).isEnabled()) await submitButton(dialog).click();
            await page.waitForTimeout(1_000);
            for (const call of await postsTo('/studies')) {
                const n = Number((call.body as { maxMemberCount: unknown }).maxMemberCount);
                expect(n >= 2 && n <= 10, `저장된 인원 ${n}`).toBe(true);
            }
        });
    }

    test('검색 태그는 Enter로 "# 태그" 칩이 생기고 칩의 X로 지운다', async ({ page }) => {
        const dialog = await openCreate(page);
        await tagInput(dialog).fill('react');
        await tagInput(dialog).press('Enter');
        await expect(dialog.getByText('# react', { exact: true }).first()).toBeVisible();
        await expectTagText(dialog, 'react');
        await expect(tagInput(dialog)).toHaveValue('');
        // 칩의 X: 이름에 태그가 들어간 버튼(예: aria-label "#react 삭제")
        const remove = dialog.getByRole('button', { name: /react/ });
        await expect(remove.first()).toBeVisible();
        await remove.last().click();
        await expect(dialog.getByText(/^#\s*react$/)).toHaveCount(0);
    });

    test('한글 조합 중 Enter로는 칩이 생기지 않는다', async ({ page }) => {
        const dialog = await openCreate(page);
        await tagInput(dialog).focus();
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Input.imeSetComposition', { text: '리', selectionStart: 1, selectionEnd: 1 });
        await cdp.send('Input.insertText', { text: '리' });
        await cdp.send('Input.imeSetComposition', { text: 'ㅇ', selectionStart: 1, selectionEnd: 1 });
        await cdp.send('Input.imeSetComposition', { text: '액', selectionStart: 1, selectionEnd: 1 });
        // 실제 Chrome처럼 조합 중 Enter는 keyCode 229, isComposing=true로 온다.
        const enter = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 229, nativeVirtualKeyCode: 229 };
        await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...enter });
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...enter });
        await cdp.send('Input.insertText', { text: '액' });
        await cdp.detach();
        await page.waitForTimeout(300);
        await expect(dialog.getByText(/^#/), '조합 중 Enter로 생긴 칩 없음').toHaveCount(0);
        await expect(tagInput(dialog)).toHaveValue('리액');
        await page.keyboard.press('Enter');
        await expect(dialog.getByText('# 리액', { exact: true }).first()).toBeVisible();
        await expect(dialog.getByText(/^#/)).toHaveCount(1);
    });

    test('취소 / 스터디 만들기 버튼이 있고, 취소하면 닫힌다', async ({ page }) => {
        const dialog = await openCreate(page);
        await expect(submitButton(dialog)).toBeVisible();
        await dialog.getByRole('button', { name: '취소', exact: true }).click();
        await expect(dialog).toBeHidden();
    });

    test('바깥을 눌러도 닫히지 않는다', async ({ page }) => {
        const dialog = await openCreate(page);
        await titleInput(dialog).fill('가짜 입력 중');
        await page.mouse.click(5, 5);
        await page.waitForTimeout(500);
        await expect(dialog).toBeVisible();
        await expect(titleInput(dialog)).toHaveValue('가짜 입력 중');
    });

    // #168: 설명도 필수다. 설명이 빈 경우는 home-finish.spec.ts 1절에서 본다.
    test('필수 항목(제목·설명·기간·태그)을 모두 넣어야 스터디 만들기가 활성이다', async ({ page }) => {
        const dialog = await openCreate(page);
        const submit = submitButton(dialog);
        await expect(submit, '처음').toBeDisabled();
        await titleInput(dialog).fill('가짜 필수 스터디');
        await expect(submit, '제목만').toBeDisabled();
        await descriptionInput(dialog).fill(DEFAULT_DESCRIPTION);
        await expect(submit, '제목·설명').toBeDisabled();
        await pickRange(page, dialog, 16, 22);
        await expect.poll(() => fieldText(periodField(dialog))).toContain('2030.03.16 ~ 2030.03.22');
        await expect(submit, '제목·설명·기간').toBeDisabled();
        await tagInput(dialog).fill('fake');
        await tagInput(dialog).press('Enter');
        await expect(submit, '제목·설명·기간·태그').toBeEnabled();
        await titleInput(dialog).fill('');
        await expect(submit, '제목을 지우면').toBeDisabled();
    });

    test('만들면 그 스터디 페이지로 가고, 입력한 값(인원·비밀번호 포함)이 저장된다', async ({ page }) => {
        const created = { ...SECRET, id: `created-${CREATABLE.length + 1}`, title: '가짜 새 스터디' };
        await resetFakes(fakes(CREATABLE, { responses: studyPageResponses(created) }));
        const dialog = await openCreate(page);
        await fillCreateForm(page, dialog, {
            title: '가짜 새 스터디',
            start: 16,
            end: 22,
            members: '5',
            password: 'fake-pass-1',
            tags: ['react', 'cs'],
        });
        await submitButton(dialog).click();
        await expect(page).toHaveURL(`${BROWSER_URL}/study/${created.id}`);
        const posts = await postsTo('/studies');
        expect(posts).toHaveLength(1);
        const body = posts[0].body as Record<string, unknown>;
        expect(body).toMatchObject({
            title: '가짜 새 스터디',
            startDate: expect.stringMatching(/^2030-03-16/),
            endDate: expect.stringMatching(/^2030-03-22/),
            tags: ['react', 'cs'],
            password: 'fake-pass-1',
            description: DEFAULT_DESCRIPTION,
        });
        expect(Number(body.maxMemberCount)).toBe(5);
    });

    test('비밀번호를 넣지 않으면 공개 스터디로, 인원은 기본 10으로 저장된다', async ({ page }) => {
        const created = { ...ING, id: `created-${CREATABLE.length + 1}`, title: '가짜 공개 새 스터디' };
        await resetFakes(fakes(CREATABLE, { responses: studyPageResponses(created) }));
        const dialog = await openCreate(page);
        await expect(passwordInput(dialog)).toHaveValue('');
        await fillCreateForm(page, dialog, { title: '가짜 공개 새 스터디', start: 16, end: 22, tags: ['fake'] });
        await submitButton(dialog).click();
        await expect(page).toHaveURL(`${BROWSER_URL}/study/${created.id}`);
        const [post] = await postsTo('/studies');
        const body = post.body as Record<string, unknown>;
        expect(body.password ?? '', '비밀번호 없음').toBe('');
        expect(Number(body.maxMemberCount)).toBe(10);
    });
});

test.describe('9. 초대 링크 참여 모달', () => {
    const invite = (s: FakeStudy) => `/?joinStudy=${s.id}`;
    const joinDialog = (page: Page, s: FakeStudy) => dialogWithHeading(page, s.title);

    test('제목·태그·기간·인원과 닫기 / 스터디 입장하기가 있고, 공개 스터디는 비밀번호 칸이 없다', async ({ page }) => {
        await openHome(page, 1280, invite(ING));
        const dialog = joinDialog(page, ING);
        await expect(dialog).toBeVisible();
        for (const tag of ING.tags) await expect(dialog.getByText(new RegExp(`#\\s*${tag}$`)).first()).toBeVisible();
        await expect(dialog).toContainText(new RegExp(dateRe(ING.startDate)));
        await expect(dialog).toContainText(new RegExp(dateRe(ING.endDate)));
        await expect(dialog).toContainText(membersRe(ING));
        await expect(dialog.getByRole('button', { name: '닫기', exact: true })).toBeVisible();
        await expect(dialog.getByRole('button', { name: '스터디 입장하기', exact: true })).toBeEnabled();
        await expect(dialog.getByText('비공개', { exact: true })).toHaveCount(0);
        await expect(dialog.getByLabel('스터디 비밀번호 입력')).toHaveCount(0);
    });

    test('태그는 "# 태그"(# 뒤 한 칸)로 보인다', async ({ page }) => {
        await openHome(page, 1280, invite(ING));
        const dialog = joinDialog(page, ING);
        await expect(dialog).toBeVisible();
        for (const tag of ING.tags) await expectTagText(dialog, tag);
    });

    test('비공개면 [비공개]와 "스터디 비밀번호 입력" 칸이 있고, 넣은 비밀번호로 참여해 스터디 페이지로 간다', async ({ page }) => {
        await openHome(page, 1280, invite(SECRET));
        const dialog = joinDialog(page, SECRET);
        await expect(dialog.getByText('비공개', { exact: true })).toBeVisible();
        const password = dialog.getByLabel('스터디 비밀번호 입력');
        await expect(password).toBeVisible();
        await password.fill('fake-join-pass');
        await expect(password).toHaveValue('fake-join-pass');
        await clickUntilUrl(page, dialog.getByRole('button', { name: '스터디 입장하기', exact: true }), `${BROWSER_URL}/study/${SECRET.id}`);
        const posts = await postsTo(`/studies/${SECRET.id}/members`);
        expect(posts.length).toBeGreaterThanOrEqual(1);
        for (const post of posts) expect(post.body).toMatchObject({ password: 'fake-join-pass' });
    });

    test('스터디 입장하기로 참여하면 스터디 페이지로 간다', async ({ page }) => {
        await openHome(page, 1280, invite(ING));
        const dialog = joinDialog(page, ING);
        await clickUntilUrl(page, dialog.getByRole('button', { name: '스터디 입장하기', exact: true }), `${BROWSER_URL}/study/${ING.id}`);
        expect((await postsTo(`/studies/${ING.id}/members`)).length).toBeGreaterThanOrEqual(1);
    });

    test('닫기를 누르면 쿼리 없는 /이고 모달이 닫힌다', async ({ page }) => {
        await openHome(page, 1280, invite(ING));
        const dialog = joinDialog(page, ING);
        await dialog.getByRole('button', { name: '닫기', exact: true }).click();
        await expect(dialog).toBeHidden();
        await expect(page).toHaveURL(`${BROWSER_URL}/`);
    });

    test('정원이 찬 스터디는 [모집 완료]로 참여할 수 없다', async ({ page }) => {
        await openHome(page, 1280, invite(FULL));
        const dialog = joinDialog(page, FULL);
        await expect(dialog.getByText('모집 완료').first()).toBeVisible();
        const enter = dialog.getByRole('button', { name: /입장|모집 완료/ });
        for (let i = 0; i < (await enter.count()); i++) await expect(enter.nth(i)).toBeDisabled();
        expect(await postsTo(`/studies/${FULL.id}/members`)).toHaveLength(0);
    });
});

test.describe('10. 기존 참여 오류 처리는 그대로 동작한다', () => {
    const enterButton = (page: Page) =>
        dialogWithHeading(page, ING.title).getByRole('button', { name: '스터디 입장하기', exact: true });
    const openFailing = async (page: Page, failure: number) => {
        await resetFakes(fakes(ALL, { failures: { [`/studies/${ING.id}/members`]: failure } }));
        await openHome(page, 1280, `/?joinStudy=${ING.id}`);
        await expect(enterButton(page)).toBeVisible();
    };

    for (const [status, what] of [
        [403, '비밀번호 오류'],
        [400, '참여 불가'],
        [500, '참여 실패'],
    ] as const) {
        test(`${status}(${what}): 백엔드 메시지가 보이고 이동하지 않는다`, async ({ page }) => {
            await openFailing(page, status);
            await clickUntilVisible(enterButton(page), page.getByText(/fake error/).filter({ visible: true }).first());
            expect(new URL(page.url()).pathname).toBe('/');
        });
    }

    test('409(이미 참여): 스터디 페이지로 간다', async ({ page }) => {
        await openFailing(page, 409);
        await clickUntilUrl(page, enterButton(page), `${BROWSER_URL}/study/${ING.id}`);
    });

    test('네트워크 오류: 통신 오류 문구가 보이고 이동하지 않는다', async ({ page }) => {
        await openHome(page, 1280, `/?joinStudy=${ING.id}`);
        await page.route(
            (url) => url.pathname.startsWith('/api/studies/'),
            (route) => (route.request().method() === 'POST' ? route.abort() : route.continue()),
        );
        await clickUntilVisible(
            dialogWithHeading(page, ING.title).getByRole('button', { name: '스터디 입장하기', exact: true }),
            page.getByText(/서버와의 통신이 원활하지 않습니다/).filter({ visible: true }).first(),
        );
        expect(new URL(page.url()).pathname).toBe('/');
    });

    test('없는 스터디 초대 링크: 초대 링크 오류 문구가 보인다', async ({ page }) => {
        await resetFakes(fakes(ALL, { failures: { '/studies/study-none/preview': 404 } }));
        await openHome(page, 1280, '/?joinStudy=study-none');
        await expect(page.getByText('존재하지 않거나 삭제된 스터디의 초대 링크입니다.').filter({ visible: true }).first()).toBeVisible();
    });

    test('초대 정보를 불러오지 못하면 오류 문구가 보인다', async ({ page }) => {
        await resetFakes(fakes(ALL, { failures: { '/studies/study-none/preview': 500 } }));
        await openHome(page, 1280, '/?joinStudy=study-none');
        await expect(page.getByText('초대 스터디 정보를 불러올 수 없습니다.').filter({ visible: true }).first()).toBeVisible();
    });
});

// 이슈 #172: 스터디 참여·만들기 개수 제한(최대 3개)과 그 안내를 없앴다(가짜 백엔드도 제한하지 않는다).
test.describe('11. 스터디 수 제한이 없다(#172)', () => {
    test('스터디가 3개여도 만들기 모달이 열리고 만들 수 있다, 제한 안내 없음', async ({ page }) => {
        await resetFakes(fakes([ING, SECRET, BEFORE]));
        await page.clock.setFixedTime(CALENDAR_TODAY);
        await openHome(page, 1280);
        const dialog = await openCreateDialog(page);
        await expect(page.getByText(LIMIT_MESSAGE)).toHaveCount(0);
        await fillCreateForm(page, dialog, { title: '가짜 네 번째 스터디', start: 16, end: 22, tags: ['fake'] });
        await expect(submitButton(dialog)).toBeEnabled();
        await submitButton(dialog).click();
        await expect.poll(async () => (await postsTo('/studies')).length, '만들기 요청').toBe(1);
        await expect(page.getByText(LIMIT_MESSAGE)).toHaveCount(0);
    });

    test('스터디가 3개여도 초대 링크로 네 번째 스터디에 참여한다, 제한 안내 없음', async ({ page }) => {
        const fourth = inProgress('study-fourth', '가짜 네 번째 참여 스터디');
        await resetFakes(
            fakes([ING, SECRET, BEFORE], {
                responses: { ...studyPageResponses({ ...fourth }), [`/studies/${fourth.id}/preview`]: fourth },
            }),
        );
        await openHome(page, 1280, `/?joinStudy=${fourth.id}`);
        const dialog = dialogWithHeading(page, fourth.title);
        await expect(dialog).toBeVisible();
        await expect(page.getByText(LIMIT_MESSAGE)).toHaveCount(0);
        await clickUntilUrl(page, dialog.getByRole('button', { name: '스터디 입장하기', exact: true }), `${BROWSER_URL}/study/${fourth.id}`);
        expect((await postsTo(`/studies/${fourth.id}/members`)).length).toBeGreaterThanOrEqual(1);
        await expect(page.getByText(LIMIT_MESSAGE)).toHaveCount(0);
    });
});
