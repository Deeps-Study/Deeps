// 이슈 #168(개편 3차 3-1): 홈 스터디 설명·최근 참여 순서 안내·이번 주 학습 리포트 인수 테스트(구현 전에 완료 조건만 보고 씀)
//
// 근거: 이슈 #168 완료 조건 1~13, docs/decisions.md 2026-12-08(팀장: 배너 둘째 줄 파생 문구, 이어서 학습하기는 마감이 가장 가까운
// 미제출 문제의 스터디, 설정 설명 필수 A), docs/redesign2-design.md 2단계 홈·4단계 설정, docs/figma/figma-make-dom.txt "/".
// - 설명 필드 이름은 백엔드 develop(study.service.ts)의 `description`(string | null). /studies/me·/studies/:id·/studies/:id/preview에
//   들어 있고, 생성(POST /studies)·수정(PATCH /studies/:id) 본문도 `description`이다.
// - 이번 주 학습 리포트 API는 아직 없다. 경로와 응답 모양은 support/fake-servers.mjs의 WEEKLY_REPORT_PATH·weeklyReportBody
//   한 곳에서만 정했다(임시, 팀장 확인 필요). 이 파일은 가짜 상태 weeklyReport의 세 값(total·completed·nextStudyId)만 쓴다.
// - 조건 14~16(백엔드)은 백엔드 단위 테스트, 조건 17은 auth-screens.spec.ts 4-6절이 덮는다.
//
// QA가 정한 해석(팀장 확인 필요):
// 1. 설명 칸은 이름에 "설명"이 든 textbox다. 필수 표시는 그 칸의 label(또는 aria-labelledby) 보이는 글에 "*"가 있는 것이다.
//    "만들 수 없다"는 버튼이 비활성이거나, 눌러도 POST /studies가 가지 않는 것이다(둘 중 무엇이든).
// 2. 카드 설명의 "원본 위치"는 카드 제목 아래, 첫 태그 위, 제목과 같은 왼쪽 줄(±8px)이다. "설명 줄 없이"는 제목과 첫 태그 사이에
//    그려진 글자가 없고, 그 간격이 설명 있는 카드보다 한 줄(12px) 이상 좁은 것이다. 상세·참여 모달도 제목과 첫 태그 사이로 본다.
// 3. 설정 설명 칸은 설정 Card 안에서 이름에 "설명"이 든 textbox다. "스터디 화면 머리"는 탭(개요) 위에 보이는 글이다.
//    설명을 바꾸지 않은 저장은 기존 규칙(바뀐 필드만)대로 본문에 description이 없어도 된다(study-settings.spec.ts 11절).
// 4. "깨지지 않는다"(조건 5)는 화면에 "undefined"·"null" 글자가 없고 페이지 오류(pageerror)가 없으며 다른 정보가 그대로 보이는 것이다.
// 5. 진행 중 순서(조건 7)는 백엔드 목록에서 종료된 스터디만 뺀 순서 그대로다. 시작 전 스터디도 그 자리에 있다(따로 모으지 않음).
// 6. 배너 "원본 모양"(조건 8)은 Figma 원본 기준으로 본다: 제목 줄 아래·진행 중 섹션 위, 바탕은 inverse(#0F172A, slate-900),
//    모서리가 둥글고(16px 이상), 위에 "이번 주 학습 리포트" 표시, 요약 글은 흰색, "이어서 학습하기"는 바탕과 대비 4.5 이상.
//    링크 글자색 자체(emerald-300)는 토큰 결정이 없어 보지 않는다.
// 7. 리포트가 "늦으면"(조건 12)은 응답을 30초 붙잡은 동안 홈 제목·카드가 10초 안에 보이고 배너·오류 모달이 없는 것이다.
//    늦게 온 응답으로 배너가 나중에 나타나는지는 정하지 않는다. 실패는 500·404(백엔드 미배포)·연결 끊김을 본다.
// 8. 320px "넘치지 않는다"(조건 13)는 문서 가로 스크롤이 없고, 배너·카드·모달의 보이는 글자와 입력·버튼·링크가
//    화면 폭과 그 상자 안에 있는 것이다. 장식(글자 없는 도형)은 보지 않는다. 공백 없는 긴 설명은 따로 본다(QA 추가 경계).
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { contrastRatio, hexColor, sameColor } from './support/color';
import { BROWSER_URL } from './support/env';
import { readFakes, resetFakes, type FakeState, type WeeklyReport } from './support/fakes';
import {
    CALENDAR_TODAY,
    card,
    cardHeading,
    clickUntilVisible,
    descriptionInput,
    dialogWithHeading,
    fillCreateForm,
    homeHeading,
    openCreateDialog,
    studyPageResponses,
    submitButton,
} from './support/home';
import { NO_DESCRIPTION, S, openStudy, sectionOf, studyFakes, tab } from './support/study';

// ─── 문구(완료 조건 그대로) ─────────────────────────────────────
const RECENT_ORDER = '최근 참여한 순서로 보여드려요.';
const REPORT_LABEL = '이번 주 학습 리포트';
const summary = (total: number, done: number) => `${total}개 문제 중 ${done}개를 완료했어요.`;
const LAST_ONE = '마지막 한 문제도 놓치지 마세요.';
const remaining = (n: number) => `남은 ${n}문제도 마감 전에 풀어 보세요.`;
const ALL_DONE = '이번 주 문제를 모두 끝냈어요.';
const CONTINUE = '이어서 학습하기';
const SAVED_TOAST = '변경사항을 저장했어요.';
const INVERSE = hexColor('#0F172A');
const WHITE = hexColor('#FFFFFF');

// ─── 가짜 데이터 ───────────────────────────────────────────────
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
    description?: string | null;
    lastParticipatedAt?: string | null;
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
const beforeStart = (id: string, title: string, extra: Partial<FakeStudy> = {}): FakeStudy => ({
    ...inProgress(id, title),
    status: 'BEFORE_START',
    startDate: kstDay(10),
    endDate: kstDay(90),
    ...extra,
});
const ended = (id: string, title: string, extra: Partial<FakeStudy> = {}): FakeStudy => ({
    ...inProgress(id, title),
    status: 'ENDED',
    startDate: kstDay(-120),
    endDate: kstDay(-30),
    ...extra,
});

// 카드 찾기 도우미(card)는 제목에서 위로 "/"가 처음 든 조상을 카드로 본다. 설명에 "/"를 넣지 않는다.
const DESC = '매주 핵심 개념을 문제로 만들고 함께 깊이 파고드는 가짜 스터디예요';
const ENDED_DESC = '지난 분기에 함께 공부했던 가짜 종료 스터디 설명';
const LONG_DESC =
    '운영체제부터 네트워크까지 질문하고 설명하며 완성하는 가짜 기초 스터디입니다. 매주 월요일에 문제를 내고 ' +
    '일요일까지 답을 모아 서로의 풀이를 비교합니다. 꾸준히 참여하면 면접 준비에도 큰 도움이 될 거예요.';
const UNBROKEN_DESC = `가짜긴글자${'abcdefghij'.repeat(8)}`;

const WITH: FakeStudy = inProgress('study-desc', '가짜 설명 있는 스터디', { tags: ['react', 'ts'], description: DESC });
const NULL_DESC: FakeStudy = inProgress('study-null', '가짜 설명 빈값 스터디', { tags: ['cs'], description: null });
const NO_FIELD: FakeStudy = inProgress('study-nofield', '가짜 설명 필드 없는 스터디', { tags: ['algo'] });
const ENDED_WITH: FakeStudy = ended('study-ended-desc', '가짜 종료된 설명 스터디', { tags: ['old'], description: ENDED_DESC });
const LIST = [WITH, NULL_DESC, NO_FIELD, ENDED_WITH];

function homeFakes(studies: FakeStudy[] = LIST, extra: Partial<FakeState> = {}): Partial<FakeState> {
    const pages = [...LIST, ...studies].reduce(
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

const report = (total: number, completed: number, nextStudyId: string | null): { weeklyReport: WeeklyReport } => ({
    weeklyReport: { total, completed, nextStudyId },
});

// ─── 공용 도우미 ───────────────────────────────────────────────
const signIn = (page: Page) =>
    page.context().addCookies([{ name: 'refresh_token', value: 'refresh-e2e', url: BROWSER_URL }]);

/** 페이지 오류를 모은다(조건 5 "깨지지 않는다"). */
function watchErrors(page: Page): string[] {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    return errors;
}

/** 문서가 열릴 때부터 모달(dialog·alertdialog)이 한 번이라도 열렸는지 기록한다. goto 전에 부른다. */
async function watchDialogs(page: Page) {
    await page.addInitScript(() => {
        const w = window as unknown as { __dialogSeen: boolean };
        w.__dialogSeen = false;
        const check = () => {
            if (document.querySelector('[role="dialog"], [role="alertdialog"], [aria-modal="true"], dialog[open]')) {
                w.__dialogSeen = true;
            }
        };
        new MutationObserver(check).observe(document, { subtree: true, childList: true, attributes: true });
    });
}
const dialogSeen = (page: Page) =>
    page.evaluate(() => Boolean((window as unknown as { __dialogSeen?: boolean }).__dialogSeen));

async function openHome(page: Page, width = 1440, path = '/') {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await signIn(page);
    await page.goto(path);
    await expect(homeHeading(page)).toBeVisible();
    await page.waitForLoadState('networkidle');
}

async function box(locator: Locator) {
    const b = await locator.first().boundingBox();
    if (!b) throw new Error('요소 위치를 읽지 못함');
    return b;
}

/** 요소 안에서 주어진 글자가 그려진 영역(글자 노드 범위) */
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
            if (r.width < 1 || r.height < 1) continue;
            return { x: r.x, y: r.y, width: r.width, height: r.height };
        }
        throw new Error(`글자를 찾지 못함: ${wanted}`);
    }, text);
}

/** 글이 든 글자 노드의 부모 요소 글자색 */
function textColor(scope: Locator, wanted: string) {
    return scope.first().evaluate((root, wanted) => {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            if ((n.textContent ?? '').includes(wanted) && n.parentElement) return getComputedStyle(n.parentElement).color;
        }
        throw new Error(`글을 찾지 못함: ${wanted}`);
    }, wanted);
}

/** 글에서 위로 올라가 처음 만나는 불투명 배경 요소의 배경색과 모서리 반지름 */
function opaqueBackground(scope: Locator, wanted: string) {
    return scope.first().evaluate((root, wanted) => {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let start: Element | null = null;
        for (let n = walker.nextNode(); n && !start; n = walker.nextNode()) {
            if ((n.textContent ?? '').includes(wanted)) start = n.parentElement;
        }
        if (!start) throw new Error(`글을 찾지 못함: ${wanted}`);
        // 캔버스로 sRGB 알파를 읽는다(oklab·color() 표기 모두).
        const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        if (!ctx) throw new Error('캔버스를 만들지 못함');
        const alphaOf = (color: string) => {
            ctx.clearRect(0, 0, 1, 1);
            ctx.fillStyle = color;
            ctx.fillRect(0, 0, 1, 1);
            return ctx.getImageData(0, 0, 1, 1).data[3] / 255;
        };
        for (let e: Element | null = start; e; e = e.parentElement) {
            const s = getComputedStyle(e);
            if (alphaOf(s.backgroundColor) >= 0.99) {
                return { color: s.backgroundColor, radius: parseFloat(s.borderTopLeftRadius) || 0 };
            }
        }
        return { color: 'rgb(255, 255, 255)', radius: 0 };
    }, wanted);
}

/** 위 요소의 아래 끝과 아래 요소의 위 끝 사이에 그려진 글자들(크기·visibility·투명도로 실제 보이는 것만) */
async function textsBetween(scope: Locator, top: Locator, bottom: Locator): Promise<string[]> {
    const a = await box(top);
    const b = await box(bottom);
    return scope.first().evaluate(
        (root, [y1, y2]) => {
            const shown = (el: Element | null) => {
                let opacity = 1;
                for (let e = el; e; e = e.parentElement) {
                    const s = getComputedStyle(e);
                    if (s.visibility === 'hidden' || s.display === 'none') return false;
                    opacity *= Number(s.opacity);
                }
                return opacity > 0.1;
            };
            const out: string[] = [];
            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            for (let n = walker.nextNode(); n; n = walker.nextNode()) {
                const t = (n.textContent ?? '').trim();
                if (!t || !shown(n.parentElement)) continue;
                const range = document.createRange();
                range.selectNodeContents(n);
                for (const r of range.getClientRects()) {
                    if (r.width < 2 || r.height < 2) continue;
                    const cy = r.top + r.height / 2;
                    if (cy > y1 && cy < y2) {
                        out.push(t);
                        break;
                    }
                }
            }
            return out;
        },
        [a.y + a.height, b.y] as const,
    );
}

/**
 * 가로로 넘친 것: 상자가 화면 폭 밖이거나, 보이는 글자 줄·입력·버튼·링크가 상자나 화면 폭 밖에 있는 것.
 * 글자 없는 장식(배너의 원 등)은 보지 않는다.
 */
function horizontalOverflow(scope: Locator): Promise<string[]> {
    return scope.first().evaluate((root) => {
        const vw = document.documentElement.clientWidth;
        const outer = root.getBoundingClientRect();
        const left = Math.max(0, outer.left) - 0.5;
        const right = Math.min(vw, outer.right) + 0.5;
        const out: string[] = [];
        if (outer.left < -0.5 || outer.right > vw + 0.5) out.push(`상자 ${outer.left.toFixed(1)}~${outer.right.toFixed(1)} (폭 ${vw})`);
        const shown = (el: Element | null) => {
            let opacity = 1;
            for (let e = el; e; e = e.parentElement) {
                const s = getComputedStyle(e);
                if (s.visibility === 'hidden' || s.display === 'none') return false;
                opacity *= Number(s.opacity);
            }
            return opacity > 0.1;
        };
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            const t = (n.textContent ?? '').trim();
            if (!t || !shown(n.parentElement)) continue;
            const range = document.createRange();
            range.selectNodeContents(n);
            for (const r of range.getClientRects()) {
                if (r.width < 2 || r.height < 2) continue;
                if (r.left < left || r.right > right) {
                    out.push(`글 "${t.slice(0, 16)}" ${r.left.toFixed(1)}~${r.right.toFixed(1)}`);
                    break;
                }
            }
        }
        for (const el of root.querySelectorAll('input, textarea, button, a, select')) {
            const r = el.getBoundingClientRect();
            if (r.width < 2 || r.height < 2 || !shown(el)) continue;
            if (r.left < left || r.right > right) {
                out.push(`${el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().slice(0, 16)}" ${r.left.toFixed(1)}~${r.right.toFixed(1)}`);
            }
        }
        return out;
    });
}

const pageScrollsSideways = (page: Page) =>
    page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 0.5);

/** 화면의 보이는 글(innerText) */
const visibleText = (scope: Locator) => scope.first().evaluate((el) => (el as HTMLElement).innerText);

const firstTag = (scope: Locator, tag: string) =>
    scope.getByText(new RegExp(`^#\\s*${tag}$`)).filter({ visible: true }).first();

// 배너: "이번 주 학습 리포트" 표시에서 위로 올라가 요약("완료했어요")이 처음 함께 든 조상
const reportLabel = (page: Page) => page.getByText(REPORT_LABEL, { exact: true }).filter({ visible: true });
const reportBanner = (page: Page) =>
    reportLabel(page).first().locator('xpath=ancestor::*[contains(normalize-space(.), "완료했어요")][1]');
const continueLink = (scope: Page | Locator) =>
    scope.getByRole('link', { name: new RegExp(CONTINUE) }).filter({ visible: true });
const ingHeading = (page: Page) => page.getByRole('heading', { name: '진행 중인 스터디', level: 2 });

async function expectNoBanner(page: Page) {
    await expect(reportLabel(page), '배너 표시 없음').toHaveCount(0);
    await expect(page.getByText(/개를 완료했어요/).filter({ visible: true }), '요약 없음').toHaveCount(0);
    await expect(continueLink(page), '이어서 학습하기 없음').toHaveCount(0);
}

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

// 구현 전 코드에서는 요소가 없어 실패한다. 동작 대기 시간만 줄인다(검사 내용은 같다).
test.use({ actionTimeout: 5_000 });

const postsTo = async (path: string) =>
    (await readFakes()).calls.filter((c) => c.method === 'POST' && c.path === path);

test.beforeEach(async () => {
    await resetFakes(homeFakes());
});

// ─────────────────────────────────────────────────────────────
test.describe('1. 만들기 모달의 설명 칸(필수)', () => {
    const CREATABLE = [WITH, ENDED_WITH];
    const created = { ...WITH, id: `created-${CREATABLE.length + 1}`, title: '가짜 설명 새 스터디' };

    async function openCreate(page: Page) {
        await resetFakes(homeFakes(CREATABLE, { responses: studyPageResponses(created) }));
        await page.clock.setFixedTime(CALENDAR_TODAY);
        await openHome(page, 1280);
        return openCreateDialog(page);
    }

    test('"설명" 입력 칸이 있고 라벨에 필수 표시(*)가 보인다', async ({ page }) => {
        const dialog = await openCreate(page);
        const input = descriptionInput(dialog);
        await expect(input, '이름에 "설명"이 든 입력 칸 하나').toHaveCount(1);
        await expect(input).toBeVisible();
        await expect(input).toBeEditable();
        const label = await input.evaluate((el) => {
            const parts: string[] = [];
            for (const l of (el as HTMLInputElement).labels ?? []) parts.push(l.innerText);
            for (const id of (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean)) {
                parts.push((document.getElementById(id) as HTMLElement | null)?.innerText ?? '');
            }
            return parts.join(' ');
        });
        expect(label, '보이는 라벨').toContain('설명');
        expect(label, '필수 표시').toContain('*');
    });

    for (const [what, value] of [
        ['비어 있으면', ''],
        ['공백만 있으면', '   '],
        ['줄바꿈·공백만 있으면', ' \n  '],
    ] as const) {
        test(`설명이 ${what} 만들 수 없다(다른 필수 항목을 다 채워도)`, async ({ page }) => {
            const dialog = await openCreate(page);
            await fillCreateForm(page, dialog, { title: '가짜 설명 새 스터디', start: 16, end: 22, tags: ['fake'], description: value });
            const submit = submitButton(dialog);
            if (await submit.isEnabled()) await submit.click();
            await page.waitForTimeout(800);
            expect(await postsTo('/studies'), '만들기 요청 없음').toHaveLength(0);
            await expect(dialog, '모달이 그대로').toBeVisible();
        });
    }

    test('설명을 넣으면 만들 수 있고, 요청 본문에 입력한 설명이 들어간다', async ({ page }) => {
        const dialog = await openCreate(page);
        await fillCreateForm(page, dialog, { title: '가짜 설명 새 스터디', start: 16, end: 22, tags: ['fake'], description: DESC });
        await expect(submitButton(dialog)).toBeEnabled();
        await submitButton(dialog).click();
        await expect(page).toHaveURL(`${BROWSER_URL}/study/${created.id}`);
        const posts = await postsTo('/studies');
        expect(posts).toHaveLength(1);
        expect((posts[0].body as Record<string, unknown>).description).toBe(DESC);
    });

    test('설명을 채웠다가 지우면 다시 만들 수 없다', async ({ page }) => {
        const dialog = await openCreate(page);
        await fillCreateForm(page, dialog, { title: '가짜 설명 새 스터디', start: 16, end: 22, tags: ['fake'] });
        await expect(submitButton(dialog), '모두 채움').toBeEnabled();
        await descriptionInput(dialog).fill('');
        const submit = submitButton(dialog);
        if (await submit.isEnabled()) await submit.click();
        await page.waitForTimeout(800);
        expect(await postsTo('/studies')).toHaveLength(0);
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('2. 홈 카드의 설명', () => {
    test('설명이 카드 제목 아래·첫 태그 위, 제목과 같은 왼쪽 줄에 보인다', async ({ page }) => {
        await openHome(page);
        const c = card(page, WITH.title);
        await expect(c.getByText(DESC, { exact: true })).toBeVisible();
        const title = await textBox(cardHeading(page, WITH.title), WITH.title);
        const desc = await textBox(c, DESC);
        const tag = await box(firstTag(c, WITH.tags[0]));
        expect(desc.y, '제목 아래').toBeGreaterThanOrEqual(title.y + title.height - 1);
        expect(desc.y + desc.height, '첫 태그 위').toBeLessThanOrEqual(tag.y + 1);
        expect(Math.abs(desc.x - title.x), '제목과 같은 왼쪽 줄').toBeLessThanOrEqual(8);
    });

    test('종료된 스터디 카드에도 설명이 보인다', async ({ page }) => {
        await openHome(page);
        await expect(card(page, ENDED_WITH.title).getByText(ENDED_DESC, { exact: true })).toBeVisible();
    });

    for (const s of [NULL_DESC, NO_FIELD]) {
        const what = s === NULL_DESC ? '설명이 null' : '설명 필드가 없는';
        test(`${what} 스터디 카드는 설명 줄이 없다(제목과 태그 사이가 비고 간격이 좁다)`, async ({ page }) => {
            await openHome(page);
            const c = card(page, s.title);
            await expect(cardHeading(page, s.title)).toBeVisible();
            const between = await textsBetween(c, cardHeading(page, s.title), firstTag(c, s.tags[0]));
            expect(between, '제목과 첫 태그 사이 글자').toEqual([]);
            const gap = async (t: FakeStudy) =>
                (await box(firstTag(card(page, t.title), t.tags[0]))).y -
                ((await box(cardHeading(page, t.title))).y + (await box(cardHeading(page, t.title))).height);
            const without = await gap(s);
            const withDesc = await gap(WITH);
            expect(without, `설명 없는 카드 간격 ${without} < 설명 있는 카드 ${withDesc} - 12`).toBeLessThan(withDesc - 12);
            expect(await visibleText(c), '"null"·"undefined" 글자 없음').not.toMatch(/\bnull\b|\bundefined\b/);
        });
    }
});

// ─────────────────────────────────────────────────────────────
test.describe('3. 상세 모달·초대 참여 모달의 설명', () => {
    async function openDetail(page: Page, s: FakeStudy) {
        await openHome(page);
        const dialog = dialogWithHeading(page, s.title);
        await clickUntilVisible(cardHeading(page, s.title), dialog);
        return dialog;
    }
    async function openJoin(page: Page, s: FakeStudy) {
        await openHome(page, 1280, `/?joinStudy=${s.id}`);
        const dialog = dialogWithHeading(page, s.title);
        await expect(dialog).toBeVisible();
        return dialog;
    }

    for (const [name, open] of [
        ['상세 모달', openDetail],
        ['초대 참여 모달', openJoin],
    ] as const) {
        test(`${name}: 설명이 제목 아래·태그 위에 보인다`, async ({ page }) => {
            const dialog = await open(page, WITH);
            await expect(dialog.getByText(DESC, { exact: true })).toBeVisible();
            const heading = dialog.getByRole('heading', { name: WITH.title });
            const h = await box(heading);
            const d = await textBox(dialog, DESC);
            const t = await box(firstTag(dialog, WITH.tags[0]));
            expect(d.y, '제목 아래').toBeGreaterThanOrEqual(h.y + h.height - 1);
            expect(d.y + d.height, '태그 위').toBeLessThanOrEqual(t.y + 1);
        });

        for (const s of [NULL_DESC, NO_FIELD]) {
            const what = s === NULL_DESC ? '설명이 null' : '설명 필드가 없으면';
            test(`${name}: ${what} 설명 줄이 없고 나머지 정보는 그대로다`, async ({ page }) => {
                const errors = watchErrors(page);
                const dialog = await open(page, s);
                const heading = dialog.getByRole('heading', { name: s.title });
                expect(await textsBetween(dialog, heading, firstTag(dialog, s.tags[0])), '제목과 태그 사이 글자').toEqual([]);
                await expect(dialog).toContainText(/\d+\s*\/\s*\d+/);
                expect(await visibleText(dialog), '"null"·"undefined" 글자 없음').not.toMatch(/\bnull\b|\bundefined\b/);
                expect(errors, '페이지 오류 없음').toEqual([]);
            });
        }
    }
});

// ─────────────────────────────────────────────────────────────
test.describe('4. 방장 설정 탭의 설명(필수)', () => {
    const SETTINGS_Q = `?tab=${encodeURIComponent('설정')}`;
    const ORIGINAL = '가짜 원래 스터디 설명';
    const CHANGED = '가짜 새로 바꾼 스터디 설명';
    const infoCard = (page: Page) => sectionOf(page, '설정', '변경사항 저장');
    const saveButton = (page: Page) => infoCard(page).getByRole('button', { name: '변경사항 저장', exact: true });
    const titleField = (page: Page) => infoCard(page).getByRole('textbox', { name: /스터디 제목/ });
    const descField = (page: Page) => infoCard(page).getByRole('textbox', { name: /설명/ });
    /** 입력 칸 밖에 보이는 글(스터디 화면 머리 등) */
    const shownText = (page: Page, text: string) =>
        page.getByText(text, { exact: true }).filter({ visible: true }).and(page.locator(':not(textarea):not(input)'));

    async function openSettings(page: Page, description: string | null | typeof NO_DESCRIPTION = ORIGINAL) {
        await resetFakes(studyFakes({ isHost: true, description }));
        await openStudy(page, SETTINGS_Q);
        await expect(infoCard(page)).toBeVisible();
        await expect
            .poll(() => titleField(page).evaluate((el) => Object.keys(el).some((k) => k.startsWith('__react'))), {
                message: '하이드레이션',
                timeout: 20_000,
            })
            .toBe(true);
    }

    test('설명 칸에 지금 설명이 채워져 있고, 스터디 화면 머리(탭 위)에 설명이 보인다', async ({ page }) => {
        await openSettings(page);
        await expect(descField(page)).toHaveCount(1);
        await expect(descField(page)).toHaveValue(ORIGINAL);
        const head = shownText(page, ORIGINAL);
        await expect(head, '머리의 설명').toBeVisible();
        expect((await box(head)).y, '탭(개요) 위').toBeLessThan((await box(tab(page, '개요'))).y);
    });

    for (const [what, value] of [
        ['비우면', ''],
        ['공백만 넣으면', '   '],
    ] as const) {
        test(`설명을 ${what} 저장할 수 없다(제목을 바꿔도)`, async ({ page }) => {
            await openSettings(page);
            await titleField(page).fill('가짜 바뀐 제목');
            await expect(saveButton(page), '제목 바꿈').toBeEnabled();
            await descField(page).fill(value);
            const save = saveButton(page);
            if (await save.isEnabled()) await save.click();
            await page.waitForTimeout(800);
            const patches = (await readFakes()).calls.filter((c) => c.method === 'PATCH' && c.path === `/studies/${S}`);
            expect(patches, '수정 요청 없음').toHaveLength(0);
        });
    }

    test('설명을 바꿔 저장하면 수정 요청에 설명이 들어가고, 머리의 설명이 새 값으로 바뀐다', async ({ page }) => {
        await openSettings(page);
        await descField(page).fill(CHANGED);
        await expect(saveButton(page)).toBeEnabled();
        await saveButton(page).click();
        await expect(page.getByText(SAVED_TOAST, { exact: true }).filter({ visible: true }).first()).toBeVisible();
        const patches = (await readFakes()).calls.filter((c) => c.method === 'PATCH' && c.path === `/studies/${S}`);
        expect(patches).toHaveLength(1);
        expect((patches[0].body as Record<string, unknown>).description).toBe(CHANGED);
        await expect(shownText(page, CHANGED), '머리의 새 설명').toBeVisible();
        expect((await box(shownText(page, CHANGED))).y, '탭(개요) 위').toBeLessThan((await box(tab(page, '개요'))).y);
        await expect(shownText(page, ORIGINAL), '옛 설명 없음').toHaveCount(0);
        await expect(descField(page)).toHaveValue(CHANGED);
    });

    for (const [what, description] of [
        ['null', null],
        ['필드 없음', NO_DESCRIPTION],
    ] as const) {
        test(`설명이 ${what}인 기존 스터디: 칸이 비어 있고, 설명을 채워야 저장할 수 있다`, async ({ page }) => {
            const errors = watchErrors(page);
            await openSettings(page, description);
            await expect(descField(page)).toHaveValue('');
            await titleField(page).fill('가짜 바뀐 제목');
            await page.waitForTimeout(300);
            await expect(saveButton(page), '설명이 비면 저장 불가').toBeDisabled();
            await descField(page).fill(CHANGED);
            await expect(saveButton(page), '설명을 채우면 저장 가능').toBeEnabled();
            expect(await visibleText(page.locator('body')), '"null"·"undefined" 글자 없음').not.toMatch(/\bnull\b|\bundefined\b/);
            expect(errors, '페이지 오류 없음').toEqual([]);
        });
    }
});

// ─────────────────────────────────────────────────────────────
test.describe('5. 응답에 설명 필드가 없어도 깨지지 않는다', () => {
    test('홈: 설명 필드가 없는 스터디도 제목·태그·기간·인원이 보이고 "undefined"·"null" 글자와 페이지 오류가 없다', async ({ page }) => {
        const errors = watchErrors(page);
        await resetFakes(homeFakes([NO_FIELD, NULL_DESC]));
        await openHome(page);
        for (const s of [NO_FIELD, NULL_DESC]) {
            await expect(cardHeading(page, s.title)).toBeVisible();
            await expect(firstTag(card(page, s.title), s.tags[0])).toBeVisible();
            await expect(card(page, s.title)).toContainText(/\d+\s*\/\s*\d+/);
        }
        expect(await visibleText(page.locator('body'))).not.toMatch(/\bnull\b|\bundefined\b/);
        expect(errors).toEqual([]);
    });
    // 상세·참여 모달은 3절, 설정은 4절의 "필드 없음" 시험이 본다.
});

// ─────────────────────────────────────────────────────────────
test.describe('6. 진행 중 섹션 안내 문구', () => {
    test('"진행 중인 스터디" 제목 아래, 첫 카드 위에 "최근 참여한 순서로 보여드려요."가 보인다', async ({ page }) => {
        await openHome(page);
        const note = page.getByText(RECENT_ORDER, { exact: true }).filter({ visible: true });
        await expect(note).toHaveCount(1);
        const h = await box(ingHeading(page));
        const n = await box(note);
        const first = await box(cardHeading(page, WITH.title));
        expect(n.y, '제목 아래').toBeGreaterThanOrEqual(h.y + h.height - 1);
        expect(n.y + n.height, '첫 카드 제목 위').toBeLessThanOrEqual(first.y);
        expect(Math.abs(n.x - h.x), '제목과 같은 왼쪽 줄').toBeLessThanOrEqual(8);
    });

    test('종료 섹션에는 그 문구가 없다', async ({ page }) => {
        await openHome(page);
        const ended = await box(page.getByRole('heading', { name: '종료된 스터디', level: 2 }));
        const n = await box(page.getByText(RECENT_ORDER, { exact: true }).filter({ visible: true }));
        expect(n.y, '종료 섹션 위').toBeLessThan(ended.y);
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('7. 진행 중 카드는 백엔드 순서 그대로 최대 4개', () => {
    // 제목 가나다·날짜·상태 어느 기준으로 정렬해도 이 순서가 나오지 않게 섞었다. 최근 참여 시각은 백엔드처럼 내림차순.
    const at = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
    const ORDERED = [
        inProgress('study-o1', '가짜 순서 다 스터디', { startDate: kstDay(-5), endDate: kstDay(20), lastParticipatedAt: at(1) }),
        beforeStart('study-o2', '가짜 순서 가 스터디', { lastParticipatedAt: at(2) }),
        ended('study-o3', '가짜 순서 끝난 스터디', { lastParticipatedAt: at(3) }),
        inProgress('study-o4', '가짜 순서 마 스터디', { startDate: kstDay(-50), endDate: kstDay(5), lastParticipatedAt: at(4) }),
        inProgress('study-o5', '가짜 순서 나 스터디', { startDate: kstDay(-1), endDate: kstDay(80), lastParticipatedAt: at(5) }),
        inProgress('study-o6', '가짜 순서 라 스터디', { startDate: kstDay(-10), endDate: kstDay(3), lastParticipatedAt: at(6) }),
    ];

    test('종료 스터디를 뺀 백엔드 순서 그대로 앞에서 4개가 보인다', async ({ page }) => {
        await resetFakes(homeFakes(ORDERED));
        await openHome(page);
        const ing = await titlesUnder(page, '진행 중인 스터디');
        const expected = ['가짜 순서 다 스터디', '가짜 순서 가 스터디', '가짜 순서 마 스터디', '가짜 순서 나 스터디'];
        expect(ing, '진행 중 카드 수').toHaveLength(4);
        ing.forEach((t, i) => expect(t.startsWith(expected[i]), `${i + 1}번째: ${t}`).toBe(true));
    });

    test('백엔드 순서를 뒤집으면 화면 순서도 뒤집힌다', async ({ page }) => {
        const reversed = ORDERED.filter((s) => s.status !== 'ENDED').slice(0, 4).reverse();
        await resetFakes(homeFakes(reversed));
        await openHome(page);
        const ing = await titlesUnder(page, '진행 중인 스터디');
        expect(ing).toHaveLength(4);
        ing.forEach((t, i) => expect(t.startsWith(reversed[i].title), `${i + 1}번째: ${t}`).toBe(true));
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('8·9. 이번 주 학습 리포트 배너', () => {
    test('대상이 있으면 원본 모양: 제목 줄 아래·진행 중 섹션 위, inverse 바탕, 둥근 모서리, 표시·흰 요약·대비 있는 링크', async ({ page }) => {
        await resetFakes(homeFakes(LIST, report(3, 2, NULL_DESC.id)));
        await openHome(page);
        const banner = reportBanner(page);
        await expect(reportLabel(page)).toBeVisible();
        await expect(banner.getByText(summary(3, 2)).filter({ visible: true }).first()).toBeVisible();

        const h1 = await box(homeHeading(page));
        const b = await box(banner);
        const ing = await box(ingHeading(page));
        expect(b.y, '제목 줄 아래').toBeGreaterThanOrEqual(h1.y + h1.height);
        expect(b.y + b.height, '진행 중 섹션 위').toBeLessThanOrEqual(ing.y);

        const bg = await opaqueBackground(banner, summary(3, 2));
        expect(sameColor(bg.color, INVERSE), `바탕 ${bg.color}`).toBe(true);
        expect(bg.radius, '둥근 모서리').toBeGreaterThanOrEqual(16);
        expect(sameColor(await textColor(banner, summary(3, 2)), WHITE), '요약 글 흰색').toBe(true);

        const label = await textBox(banner, REPORT_LABEL);
        const sum = await textBox(banner, summary(3, 2));
        const link = await box(continueLink(banner));
        expect(label.y + label.height, '표시가 요약 위').toBeLessThanOrEqual(sum.y + 1);
        expect(link.y, '링크가 요약 아래').toBeGreaterThanOrEqual(sum.y + sum.height - 1);
        const linkColor = await textColor(banner, CONTINUE);
        expect(contrastRatio(linkColor, bg.color), `링크 ${linkColor} 대비`).toBeGreaterThanOrEqual(4.5);
    });

    const cases: { name: string; r: [number, number]; second: string; link: boolean }[] = [
        { name: '3개 중 2개 완료(남은 1개)', r: [3, 2], second: LAST_ONE, link: true },
        { name: '1개 중 0개 완료(남은 1개)', r: [1, 0], second: LAST_ONE, link: true },
        { name: '5개 중 2개 완료(남은 3개)', r: [5, 2], second: remaining(3), link: true },
        { name: '2개 중 0개 완료(남은 2개)', r: [2, 0], second: remaining(2), link: true },
        { name: '3개 중 3개 완료(모두 완료)', r: [3, 3], second: ALL_DONE, link: false },
    ];
    for (const c of cases) {
        test(`${c.name}: "${summary(...c.r)}" + "${c.second}"${c.link ? '' : ', 이어서 학습하기 없음'}`, async ({ page }) => {
            const [total, done] = c.r;
            await resetFakes(homeFakes(LIST, report(total, done, c.link ? NULL_DESC.id : null)));
            await openHome(page);
            const banner = reportBanner(page);
            await expect(reportLabel(page)).toBeVisible();
            const text = (await visibleText(banner)).replace(/\s+/g, ' ');
            expect(text).toContain(summary(total, done));
            expect(text).toContain(c.second);
            expect(text.indexOf(summary(total, done)), '요약이 먼저').toBeLessThan(text.indexOf(c.second));
            for (const other of [LAST_ONE, ALL_DONE, '문제도 마감 전에 풀어 보세요.']) {
                if (!c.second.includes(other)) expect(text, `다른 안내 "${other}" 없음`).not.toContain(other);
            }
            if (c.link) await expect(continueLink(banner)).toHaveCount(1);
            else await expect(continueLink(page), '모두 완료면 이어서 학습하기 없음').toHaveCount(0);
        });
    }
});

// ─────────────────────────────────────────────────────────────
test.describe('10. 이어서 학습하기', () => {
    // 이어갈 스터디는 목록의 첫 스터디가 아닌 것으로 둔다(첫 카드로 가는 구현을 가려낸다).
    const TARGET = NULL_DESC;

    test('링크이고, 누르면 이어갈 스터디 화면으로 간다', async ({ page }) => {
        await resetFakes(homeFakes(LIST, report(3, 1, TARGET.id)));
        await openHome(page);
        const link = continueLink(reportBanner(page));
        await expect(link).toHaveCount(1);
        await expect(link).toHaveAttribute('href', new RegExp(`/study/${TARGET.id}$`));
        await link.click();
        await expect(page).toHaveURL(`${BROWSER_URL}/study/${TARGET.id}`);
    });

    test('Tab으로 가서 Enter로 이어갈 스터디 화면으로 간다', async ({ page }) => {
        await resetFakes(homeFakes(LIST, report(3, 1, TARGET.id)));
        await openHome(page);
        await expect(continueLink(page)).toHaveCount(1);
        let reached = false;
        for (let i = 0; i < 60 && !reached; i++) {
            await page.keyboard.press('Tab');
            reached = await page.evaluate(
                (name) => (document.activeElement as HTMLElement | null)?.innerText?.includes(name) ?? false,
                CONTINUE,
            );
        }
        expect(reached, 'Tab으로 이어서 학습하기에 갈 수 있다').toBe(true);
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(`${BROWSER_URL}/study/${TARGET.id}`);
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('11. 대상 문제가 0개면 배너가 없다', () => {
    test('대상 0개(완료 0개, 이어갈 스터디 없음)', async ({ page }) => {
        await resetFakes(homeFakes(LIST, report(0, 0, null)));
        await openHome(page);
        await expect(cardHeading(page, WITH.title)).toBeVisible();
        await page.waitForTimeout(500);
        await expectNoBanner(page);
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('12. 리포트 요청이 실패하거나 늦어도 홈은 그대로', () => {
    for (const failure of [500, 404, 'drop'] as const) {
        test(`리포트 ${failure === 'drop' ? '연결 끊김' : failure}: 배너만 없고 섹션·카드는 보이며 오류 모달이 없다`, async ({ page }) => {
            const errors = watchErrors(page);
            await resetFakes(homeFakes(LIST, { ...report(3, 2, WITH.id), weeklyReportFailure: failure }));
            await watchDialogs(page);
            await openHome(page);
            await expect(ingHeading(page)).toBeVisible();
            for (const s of LIST) await expect(cardHeading(page, s.title)).toBeVisible();
            await page.waitForTimeout(500);
            await expectNoBanner(page);
            expect(await visibleText(page.locator('body')), '리포트 오류 문구 없음').not.toContain('리포트');
            expect(await dialogSeen(page), '오류 모달 없음').toBe(false);
            expect(errors, '페이지 오류 없음').toEqual([]);
        });
    }

    test('리포트가 30초 늦어도 홈 제목·카드가 10초 안에 보이고, 기다리는 동안 배너·오류 모달이 없다', async ({ page }) => {
        await resetFakes(homeFakes(LIST, { ...report(3, 2, WITH.id), weeklyReportDelay: 30_000 }));
        await watchDialogs(page);
        await page.setViewportSize({ width: 1440, height: 900 });
        await signIn(page);
        await page.goto('/', { waitUntil: 'commit', timeout: 10_000 });
        await expect(homeHeading(page)).toBeVisible({ timeout: 10_000 });
        for (const s of LIST) await expect(cardHeading(page, s.title)).toBeVisible({ timeout: 10_000 });
        await expectNoBanner(page);
        expect(await dialogSeen(page), '오류 모달 없음').toBe(false);
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('13. 폭 320px에서 가로로 넘치지 않는다', () => {
    const LONG: FakeStudy = { ...WITH, description: LONG_DESC, tags: ['react', 'typescript', 'nextjs', 'tagfour'] };
    const UNBROKEN: FakeStudy = { ...NULL_DESC, description: UNBROKEN_DESC };

    test('홈: 배너와 카드', async ({ page }) => {
        await resetFakes(homeFakes([LONG, NULL_DESC, NO_FIELD, ENDED_WITH], report(13, 12, LONG.id)));
        await openHome(page, 320);
        await expect(reportLabel(page)).toBeVisible();
        expect(await pageScrollsSideways(page), '문서 가로 스크롤 없음').toBe(false);
        expect(await horizontalOverflow(reportBanner(page)), '배너').toEqual([]);
        for (const s of [LONG, NULL_DESC, NO_FIELD, ENDED_WITH]) {
            expect(await horizontalOverflow(card(page, s.title)), `카드 ${s.title}`).toEqual([]);
        }
    });

    test('상세 모달(긴 설명)', async ({ page }) => {
        await resetFakes(homeFakes([LONG, NULL_DESC], report(3, 2, LONG.id)));
        await openHome(page, 320);
        const dialog = dialogWithHeading(page, LONG.title);
        await clickUntilVisible(cardHeading(page, LONG.title), dialog);
        await expect(dialog.getByText(LONG_DESC, { exact: true })).toBeVisible();
        expect(await pageScrollsSideways(page), '문서 가로 스크롤 없음').toBe(false);
        expect(await horizontalOverflow(dialog), '상세 모달').toEqual([]);
    });

    test('초대 참여 모달(긴 설명)', async ({ page }) => {
        await resetFakes(homeFakes([NULL_DESC], { responses: { [`/studies/${LONG.id}/preview`]: LONG } }));
        await openHome(page, 320, `/?joinStudy=${LONG.id}`);
        const dialog = dialogWithHeading(page, LONG.title);
        await expect(dialog.getByText(LONG_DESC, { exact: true })).toBeVisible();
        expect(await pageScrollsSideways(page), '문서 가로 스크롤 없음').toBe(false);
        expect(await horizontalOverflow(dialog), '참여 모달').toEqual([]);
    });

    test('만들기 모달(긴 설명 입력)', async ({ page }) => {
        await resetFakes(homeFakes([NULL_DESC]));
        await page.clock.setFixedTime(CALENDAR_TODAY);
        await openHome(page, 320);
        const dialog = await openCreateDialog(page);
        await descriptionInput(dialog).fill(LONG_DESC);
        expect(await pageScrollsSideways(page), '문서 가로 스크롤 없음').toBe(false);
        expect(await horizontalOverflow(dialog), '만들기 모달').toEqual([]);
    });

    test('공백 없는 긴 설명도 카드·상세 모달 밖으로 넘치지 않는다(QA 추가 경계)', async ({ page }) => {
        await resetFakes(homeFakes([UNBROKEN, WITH]));
        await openHome(page, 320);
        expect(await pageScrollsSideways(page), '문서 가로 스크롤 없음').toBe(false);
        expect(await horizontalOverflow(card(page, UNBROKEN.title)), '카드').toEqual([]);
        const dialog = dialogWithHeading(page, UNBROKEN.title);
        await clickUntilVisible(cardHeading(page, UNBROKEN.title), dialog);
        expect(await horizontalOverflow(dialog), '상세 모달').toEqual([]);
    });
});

