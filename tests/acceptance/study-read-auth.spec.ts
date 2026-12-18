// 이슈 #182: 스터디 읽기 API 권한 확인 정리(프론트 영향 확인) 인수 테스트(구현 전에 완료 조건만 보고 씀)
//
// 근거: 이슈 #182 완료 조건 1~5, 백엔드 짝 deeps-server#56(문제 목록·멤버 목록 읽기에 공용 멤버 확인:
// 401 / 없는·종료 스터디 404 "존재하지 않는 스터디입니다." / 멤버 아님 403 "스터디 멤버만 이용할 수 있습니다." / 멤버 200 그대로).
// 가짜 백엔드: studyReadAuth를 켜면 두 목록도 studyAccess로 확인한다(support/fake-servers.mjs). 스터디 상세는 표가 있으면 늘 확인한다.
// 완료 조건 4(BFF 상태 전달)는 auth-matrix.spec.ts의 "#182" 묶음, 6(전체 검사·CI)은 팀장이 본다.
//
// QA가 정한 해석(팀장 확인 필요):
// - "지금과 같다"(조건 1·5)는 기존 시험(study-page·study-settings·home 9절)이 보는 것 가운데 대표 항목을
//   새 백엔드 흉내(studyReadAuth 켬)에서 다시 본다. 세부 모양은 기존 시험이 계속 본다.
// - "잠깐도 그려지지 않는다"(조건 2)는 문서가 처음 만들어질 때부터 홈에 갈 때까지 화면 DOM에
//   다른 멤버 닉네임·문제 제목 글자가 한 번도 들어오지 않는 것으로 본다(script·style·template 안 글자는 뺀다. 숨긴 요소도 센다).
// - "접근 제한"·"조회 실패" 안내는 그 글자가 보이는 것으로 보고, 안내 창의 버튼을 누르거나 저절로 홈(/)에 가면 된다.
// - 옛 백엔드(목록에 멤버 확인 없음, 상세만 403)에서도 목록이 그려지지 않는지 한 번 본다(구현 순서와 관계없이 지켜야 하는 것).
import type { Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { readFakes, resetFakes } from './support/fakes';
import { HOME_TITLE, dialogWithHeading } from './support/home';
import { clickUntilUrl } from './support/hydration';
import {
    ALL_QUIZZES,
    HOME_URL,
    NOW,
    ONGOING,
    PAST,
    S,
    STUDY_PATH,
    STUDY_TAGS,
    STUDY_TITLE,
    STUDY_URL,
    dateRe,
    dialogs,
    openStudy,
    quizRow,
    sectionOf,
    signIn,
    studyFakes,
    tab,
    type StudyFakeOptions,
} from './support/study';

const TAB_Q = (name: string) => `?tab=${encodeURIComponent(name)}`;
const RANKING_DESC = '내 답변에 받은 추천 수 기준';
/** 나(tester) 말고 목록에만 나오는 글자 */
const OTHER_MEMBERS = ['방장멤버', '세번째멤버'];
const LIST_WORDS = [...OTHER_MEMBERS, ...ALL_QUIZZES.filter((q) => q.creator !== 'tester').map((q) => q.title)];

type Access = 'nonMember' | 'missing' | 'archived';

const fakes = (access?: Access, options: StudyFakeOptions = {}, readAuth = true) =>
    studyFakes({
        ...options,
        extra: {
            studyReadAuth: readAuth,
            studyAccess: access ? { [S]: access } : {},
            // 멤버가 아니면 내 스터디 목록에도 없다.
            ...(access ? { studies: [] } : {}),
            ...options.extra,
        },
    });

/** 문서가 만들어질 때부터 화면 DOM에 들어온 목록 글자를 모은다(이동해도 이어서). */
async function watchListWords(page: Page) {
    const seen = new Set<string>();
    await page.exposeFunction('__qaSeenListWord', (word: string) => seen.add(word));
    await page.addInitScript((words: string[]) => {
        const report = (window as unknown as { __qaSeenListWord: (w: string) => void }).__qaSeenListWord;
        const skip = (node: Node | null) =>
            !!(node && (node.nodeType === 1 ? (node as Element) : node.parentElement)?.closest('script,style,template,noscript'));
        const checkText = (text: Node) => {
            if (skip(text)) return;
            const value = text.nodeValue ?? '';
            for (const w of words) if (value.includes(w)) report(w);
        };
        const check = (node: Node) => {
            if (node.nodeType === 3) return checkText(node);
            if (node.nodeType !== 1 || skip(node)) return;
            const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
            for (let t = walker.nextNode(); t; t = walker.nextNode()) checkText(t);
        };
        new MutationObserver((records) => {
            for (const r of records) {
                if (r.type === 'characterData') checkText(r.target);
                r.addedNodes.forEach(check);
            }
        }).observe(document, { subtree: true, childList: true, characterData: true });
    }, LIST_WORDS);
    return seen;
}

/** 안내(notice)가 보인 뒤 홈으로 간다. 안내 창이면 그 안의 버튼을 누른다(study-page 16절과 같은 방식). */
async function expectNoticeThenHome(page: Page, notice: RegExp) {
    let noticed = false;
    await expect(async () => {
        if (await page.getByText(notice).filter({ visible: true }).first().isVisible()) noticed = true;
        const dialog = dialogs(page).filter({ visible: true }).first();
        const ok = page.getByRole('button', { name: /^(확인|홈으로.*)$/ }).filter({ visible: true }).first();
        if (noticed && page.url() !== HOME_URL) {
            if (await dialog.isVisible()) {
                await dialog.getByRole('button').last().click({ timeout: 2_000 }).catch(() => undefined);
            } else if (await ok.isVisible()) {
                await ok.click({ timeout: 2_000 }).catch(() => undefined);
            }
        }
        expect(noticed, `안내 ${notice} 가 보였다`).toBe(true);
        await expect(page).toHaveURL(HOME_URL, { timeout: 2_000 });
    }).toPass({ timeout: 20_000 });
    await expect(page.getByRole('heading', { name: HOME_TITLE })).toBeVisible();
}

async function openDenied(page: Page, search = '') {
    const seen = await watchListWords(page);
    await page.clock.setFixedTime(NOW);
    await signIn(page);
    await page.goto(`${STUDY_PATH}${search}`);
    return seen;
}

// ─────────────────────────────────────────────────────────────
test.describe('1. 멤버(방장 포함)에게는 지금과 같다(새 백엔드 흉내)', () => {
    test('방장: 개요 문제·추천 랭킹, 문제 탭, 설정 탭 멤버 관리', async ({ page }) => {
        await resetFakes(fakes(undefined, { isHost: true }));
        await openStudy(page);
        await expect(quizRow(page.locator('body'), ONGOING.a)).toBeVisible();
        const ranking = sectionOf(page, '추천 랭킹', '세번째멤버');
        await expect(ranking.getByText(RANKING_DESC, { exact: true })).toBeVisible();
        for (const name of OTHER_MEMBERS) await expect(ranking.getByText(name, { exact: true }).first()).toBeVisible();

        await clickUntilUrl(page, tab(page, '문제').first(), `${STUDY_URL}${TAB_Q('문제')}`);
        await expect(page.getByText(PAST.one.title, { exact: true }).filter({ visible: true }).first()).toBeVisible();

        await clickUntilUrl(page, tab(page, '설정').first(), `${STUDY_URL}${TAB_Q('설정')}`);
        const card = sectionOf(page, '멤버 관리', 'tester');
        await expect(card.getByRole('listitem')).toHaveCount(3);
        for (const name of OTHER_MEMBERS) {
            await expect(card.getByRole('button', { name: `${name} 내보내기`, exact: true })).toBeVisible();
        }
        await expect(page.getByText(/접근 제한|조회 실패|불러오지 못했/)).toHaveCount(0);
    });

    test('일반 멤버: 개요 문제·추천 랭킹, 문제 탭', async ({ page }) => {
        await resetFakes(fakes());
        await openStudy(page);
        await expect(quizRow(page.locator('body'), ONGOING.b)).toBeVisible();
        await expect(sectionOf(page, '추천 랭킹', '방장멤버').getByText(RANKING_DESC, { exact: true })).toBeVisible();
        await clickUntilUrl(page, tab(page, '문제').first(), `${STUDY_URL}${TAB_Q('문제')}`);
        await expect(page.getByText(PAST.two.title, { exact: true }).filter({ visible: true }).first()).toBeVisible();
        await expect(tab(page, '설정')).toHaveCount(0);
        await expect(page.getByText(/접근 제한|조회 실패|불러오지 못했/)).toHaveCount(0);
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('2. 멤버가 아니면 "접근 제한" 안내 뒤 홈, 목록은 잠깐도 그려지지 않는다', () => {
    for (const search of ['', TAB_Q('문제')]) {
        test(`새 백엔드(목록도 403) ${search ? '문제 탭' : '개요'}`, async ({ page }) => {
            await resetFakes(fakes('nonMember'));
            const seen = await openDenied(page, search);
            await expectNoticeThenHome(page, /접근 제한/);
            expect([...seen], '그려진 목록 글자').toEqual([]);
        });
    }

    test('옛 백엔드(상세만 403, 목록은 응답)에서도 목록이 그려지지 않는다', async ({ page }) => {
        await resetFakes(fakes('nonMember', {}, false));
        const seen = await openDenied(page);
        await expectNoticeThenHome(page, /접근 제한/);
        expect([...seen], '그려진 목록 글자').toEqual([]);
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('3. 없는·종료된 스터디는 "조회 실패" 안내 뒤 홈', () => {
    for (const access of ['missing', 'archived'] as const) {
        test(access === 'missing' ? '없는 스터디' : '종료(아카이브)된 스터디', async ({ page }) => {
            await resetFakes(fakes(access));
            const seen = await openDenied(page);
            await expectNoticeThenHome(page, /조회 실패/);
            expect([...seen], '그려진 목록 글자').toEqual([]);
        });
    }
});

// ─────────────────────────────────────────────────────────────
test.describe('5. 초대 링크 참여 모달(미리보기)은 지금과 같다', () => {
    test('멤버가 아니어도 미리보기가 보이고, 입장하면 스터디 화면에 목록이 보인다', async ({ page }) => {
        const DESC = '가짜 미리보기 설명';
        await resetFakes(fakes('nonMember', { description: DESC }));
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.clock.setFixedTime(NOW);
        await signIn(page);
        await page.goto(`/?joinStudy=${S}`);
        const dialog = dialogWithHeading(page, STUDY_TITLE);
        await expect(dialog).toBeVisible();
        await expect(dialog.getByText(DESC, { exact: true })).toBeVisible();
        for (const t of STUDY_TAGS) await expect(dialog.getByText(new RegExp(`#\\s*${t}$`)).first()).toBeVisible();
        await expect(dialog).toContainText(dateRe('2030-03-01'));
        await expect(dialog).toContainText(dateRe('2030-06-30'));
        await expect(dialog).toContainText(/(^|\D)3\s*\/\s*10(\D|$)/);
        await expect(page.getByText(/접근 제한|조회 실패/)).toHaveCount(0);

        await clickUntilUrl(page, dialog.getByRole('button', { name: '스터디 입장하기', exact: true }), STUDY_URL);
        const joins = (await readFakes()).calls.filter((c) => c.method === 'POST' && c.path === `/studies/${S}/members`);
        expect(joins.length).toBeGreaterThanOrEqual(1);
        await expect(quizRow(page.locator('body'), ONGOING.a)).toBeVisible();
        await expect(page.getByText(/접근 제한|조회 실패/)).toHaveCount(0);
        expect(page.url()).toBe(STUDY_URL);
    });
});
