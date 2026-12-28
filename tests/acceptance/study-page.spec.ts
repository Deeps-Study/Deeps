// 이슈 #158 3단계: 스터디 페이지(상단·모달·개요·문제 탭) 인수 테스트(구현 전에 완료 조건만 보고 씀)
//
// 근거: 이슈 #158 3단계 완료 조건, docs/decisions.md(2026-11-30 개편 2차 팀장 결정, 2026-12-01 3단계 시작),
// 팀장 지시(2026-12-01). 백엔드 응답 모양은 백엔드 study.service.ts.
// - 설정 탭은 방장에게만. 방장이 아니면 ?tab=설정을 열어도 개요. 탭 쿼리 값은 한글.
// - 배지 [미제출]/[제출 완료]/[내가 낸 문제], 지난 문제 [제출함]/[미풀이]/[내가 낸 문제]. 대괄호는 표기일 뿐 글자로 요구하지 않는다.
// - 규칙은 rule 문자열을 줄 단위로 나눈 번호 목록, 저장도 줄바꿈으로 합친다.
// - 일반 멤버 나가기 안내 문구는 강제하지 않는다(잔디 문구만 없어야 함). 취소/나가기와 이동·토스트만 본다.
// - 설정 탭 내용은 4단계. 여기서는 방장에게 보이고 눌러 들어갈 수 있는지만 본다.
// - 남은 시간·마감 판정은 브라우저 시계를 2030-03-15 10:00 KST로 고정해서 본다.
// - 이동 클릭은 clickUntilUrl(앱 준비 전 클릭이 사라지는 경우, support/hydration.ts)로 한다.
//
// QA가 정한 해석(팀장 확인 필요):
// - 제출 현황 배너의 N은 진행 중(마감 전) 문제 중 내가 내지 않았고 제출하지 않은 것의 수다. 지난 미풀이 문제는 세지 않는다.
// - 지난 문제의 월 선택 기본값은 이번 달(브라우저 시계, 2030년 3월). 가짜 데이터에서 "지난 문제가 있는 가장 최근 달"과 같아
//   어느 쪽으로 구현해도 같다. 선택 칸은 네이티브 select이거나 role=combobox(이름에 "월")이면 된다.
// - 마감 날짜는 "3월 12일", "03.12", "2030. 03. 12" 등 월·일이 보이면 된다.
// - 탭은 링크 또는 role=tab이고, 선택된 탭은 aria-current="page" 또는 aria-selected="true"다.
// - 모달은 role=dialog 또는 alertdialog. 규칙 모달의 X는 이름이 "닫기"(또는 close)인 버튼.
// - 규칙 번호 목록은 보이는 글자에 "01 규칙…02 규칙…" 순서로 있는지로 본다(목록 태그는 정하지 않음). 방장이 아니면 "규칙 수정하기"가 없다.
// - 규칙 수정: 입력 칸은 모달 안 textbox, 쓰레기통은 이름에 "삭제"가 든 버튼. "다시 열어도 같다"는 모달을 닫았다 열기와 새로고침 뒤 둘 다 본다.
// - 토스트 "약 2.6초"는 누른 뒤 1.8초에 아직 보이고 4.2초 안에 사라지는 것으로 본다(투명도까지 본다).
// - 방장 혼자 나가기의 확인 버튼은 "스터디 종료"다. 혼자 나가기도 DELETE /members/me
//   (백엔드가 마지막 멤버면 스터디를 지우지 않고 보관, 2026-12-01 결정)이고, DELETE /studies/:id(스터디 삭제)는 부르지 않는다.
// - 나가기 모달의 제목·본문은 보이는 글자(innerText, 공백 하나로 모음)에 그대로 들어 있는지로 본다(줄바꿈 위치는 정하지 않음).
// - 진행 중이 아닌 스터디의 "이유 안내"는 시작 전이면 "시작", 종료면 "종료"가 든 글이 보이는 것으로 본다.
// - "안내 후 홈"은 안내(대화상자 또는 권한·없음 문구)가 보이고, 그 안의 버튼을 누르거나 저절로 홈(/)에 가는 것으로 본다.
// - 상단 오른쪽 버튼은 1440px에서 제목 글자보다 오른쪽이고 탭 줄보다 위에 있는 것으로 본다.
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { BROWSER_URL } from './support/env';
import { readFakes, resetFakes } from './support/fakes';
import { clickUntilUrl } from './support/hydration';
import { HOME_TITLE } from './support/home';
import {
    HOME_URL,
    NOW,
    ONGOING,
    PAST,
    RANKING_MEMBERS,
    RANKING_ORDER,
    S,
    STUDY_PATH,
    STUDY_TAGS,
    STUDY_TITLE,
    STUDY_URL,
    anyShown,
    control,
    creatorLine,
    dateRe,
    dialogWith,
    dialogs,
    exactText,
    isTabSelected,
    members,
    openStudy,
    pageButton,
    quizRow,
    sectionOf,
    signIn,
    studyFakes,
    studyHeading,
    tab,
    tabQuery,
    type FakeQuiz,
    type StudyFakeOptions,
} from './support/study';

const RULE_EMPTY_1 = '아직 등록된 규칙이 없어요.';
const RULE_EMPTY_2 = '방장만 스터디 규칙을 추가할 수 있습니다.';
const SHARE_TOAST = '스터디 초대 링크가 클립보드에 복사되었습니다.';
const HANDOVER_TITLE = '새 방장을 선택해주세요';
const HANDOVER_DESC = '스터디를 나가려면 다른 멤버에게 방장 권한을 위임해야 합니다.';
const HANDOVER_AGREE = '새로운 방장에게 권한을 위임하고 스터디를 나가는 것에 동의합니다.';
const HANDOVER_SUBMIT = '권한 위임 및 나가기';
const LEFT_TOAST = '스터디를 탈퇴했습니다.';
const LAST_MEMBER_TITLE = '스터디를 종료하시겠습니까?';
const LAST_MEMBER =
    '현재 스터디의 마지막 멤버입니다. 나가면 스터디가 종료되어 다시 들어올 수 없어요. 지금까지 풀거나 낸 문제는 ‘내 학습’에서 볼 수 있지만, 그 밖의 문제는 확인할 수 없어요. 계속하시겠습니까?';
const LAST_MEMBER_CONFIRM = '스터디 종료';
const LEAVE_TITLE = '정말 스터디를 나가시겠습니까?';
const LEAVE_DESC = '지금까지 풀거나 낸 문제는 ‘내 학습’에 보관되지만, 그 밖의 문제는 더 이상 볼 수 없어요.';
/** 예전 문구(2026-12-01 이전). 다시 보이면 안 된다. */
const OLD_LEAVE_TEXTS = [
    '나가실 경우 스터디가 완전히 종료(삭제)됩니다',
    '스터디 종료 및 나가기',
    '나가면 이 스터디의 문제와 답변을 더 이상 볼 수 없어요',
];
const BANNER_LEFT = (n: number) => `아직 제출하지 않은 문제가 ${n}개 있어요`;
const BANNER_LEFT_DESC = '마감 전에 답변을 제출하고 연속 참여를 이어가세요.';
const BANNER_DONE = '모든 문제를 풀었어요.';
const ONGOING_HEADING = '진행 중인 문제';
const ONGOING_DESC = '마감 전까지 답변을 제출하거나 수정할 수 있어요.';
const PAST_HEADING = '지난 문제';
const PAST_DESC = (y: number, m: number) => `마감된 문제와 풀이 기록을 확인하세요 · ${y}년 ${m}월`;
const RANKING_DESC = '내 답변에 받은 추천 수 기준';
const CREATE_QUIZ = '문제 출제하기';

async function setup(page: Page, options: StudyFakeOptions = {}, search = '') {
    await resetFakes(studyFakes(options));
    await openStudy(page, search);
}

const deletes = async () => (await readFakes()).calls.filter((c) => c.method === 'DELETE');

async function expectHome(page: Page) {
    await expect(page).toHaveURL(HOME_URL);
    await expect(page.getByRole('heading', { name: HOME_TITLE })).toBeVisible();
}

/** 보이는 글자(innerText)를 공백 하나로 모은다. */
const visibleText = (locator: Locator) =>
    locator.first().evaluate((el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim());

const bannerHeading = (page: Page) =>
    page.getByText(/아직 제출하지 않은 문제가 \d+개 있어요|모든 문제를 풀었어요\./).filter({ visible: true });

const pastHeading = (page: Page) =>
    page.getByRole('heading', { name: PAST_HEADING, exact: true }).filter({ visible: true });

async function box(locator: Locator) {
    const b = await locator.boundingBox();
    if (!b) throw new Error('요소 위치를 읽지 못함');
    return b;
}

/** 요소 안 글자가 그려진 영역(글자 노드 범위) */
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

/** 앞 경로들만 지나서 마지막에 target에 도착했는지(framenavigated 기록) */
function watchPaths(page: Page) {
    const visited: string[] = [];
    page.on('framenavigated', (frame) => {
        if (frame === page.mainFrame()) visited.push(new URL(frame.url()).pathname);
    });
    return visited;
}

// ─────────────────────────────────────────────────────────────
test.describe('1. 상단 왼쪽: 이전 화면 버튼, 제목·태그·기간', () => {
    test('제목(h1)·태그(# 태그)·기간이 보인다', async ({ page }) => {
        await setup(page);
        await expect(studyHeading(page)).toBeVisible();
        for (const tag of STUDY_TAGS) {
            const el = page.getByText(new RegExp(`^#\\s*${tag}$`)).filter({ visible: true }).first();
            await expect(el, `태그 ${tag}`).toBeVisible();
            // PM 결정(2026-12-01): 태그는 "# 태그"(# 뒤 한 칸)
            expect(await el.evaluate((e) => (e as HTMLElement).innerText.trim())).toMatch(new RegExp(`^#[ \\u00a0]${tag}$`));
        }
        // 보이는 글자(innerText)로 본다. textContent에는 페이지 데이터 스크립트의 원본 날짜가 섞인다.
        await expect.poll(() => visibleText(page.locator('body')), '시작일').toMatch(dateRe('2030-03-01'));
        await expect.poll(() => visibleText(page.locator('body')), '종료일').toMatch(dateRe('2030-06-30'));
    });

    test('이전 화면은 제목 위 왼쪽에 있다(1440px)', async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await setup(page);
        const back = control(page, '이전 화면').first();
        await expect(back).toBeVisible();
        const b = await textBox(back, '이전 화면');
        const t = await textBox(studyHeading(page), STUDY_TITLE);
        expect(b.y + b.height, '제목 위').toBeLessThanOrEqual(t.y + 1);
        expect(Math.abs(b.x - t.x), '제목과 같은 왼쪽(아이콘 폭 허용)').toBeLessThanOrEqual(24);
    });

    test('이전 화면은 브라우저 뒤로 가기다(마이페이지 → 스터디 → 이전 화면 = 마이페이지)', async ({ page }) => {
        await resetFakes(studyFakes());
        await page.clock.setFixedTime(NOW);
        await signIn(page);
        await page.goto('/mypage');
        await expect(page.getByRole('button', { name: '로그아웃' })).toBeVisible();
        await page.goto(STUDY_PATH);
        await expect(studyHeading(page)).toBeVisible();
        await clickUntilUrl(page, control(page, '이전 화면').first(), `${BROWSER_URL}/mypage`);
        // 뒤로 가기였으면 앞으로 가기로 다시 스터디에 간다.
        await page.goForward();
        await expect(page).toHaveURL(STUDY_URL);
    });

    test('기록이 없으면(새 탭에서 바로 열기) 이전 화면은 홈으로 간다', async ({ page, context }) => {
        // page.goto로 연 페이지는 처음의 about:blank가 기록에 남아 history.length가 2다.
        // 새 탭에서 링크를 연 것처럼 window.open(noopener, noreferrer)으로 열면 1이다.
        await resetFakes(studyFakes());
        await signIn(page);
        await context.clock.setFixedTime(NOW);
        const [tabPage] = await Promise.all([
            context.waitForEvent('page'),
            page.evaluate((url) => void window.open(url, '_blank', 'noopener,noreferrer'), STUDY_URL),
        ]);
        await expect(studyHeading(tabPage)).toBeVisible();
        expect(await tabPage.evaluate(() => history.length), '기록 없음').toBe(1);
        await clickUntilUrl(tabPage, control(tabPage, '이전 화면').first(), HOME_URL);
        await expectHome(tabPage);
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('2. 상단 오른쪽: 규칙 보기, 스터디 공유, 나가기', () => {
    test('세 버튼이 본문에 있고, 1440px에서 제목보다 오른쪽·탭 줄보다 위에 있다', async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await setup(page);
        const t = await textBox(studyHeading(page), STUDY_TITLE);
        const tabs = await box(tab(page, '개요').first());
        for (const name of ['규칙 보기', '스터디 공유', '나가기']) {
            const button = pageButton(page, name);
            await expect(button, name).toBeVisible();
            const inChrome = await button.evaluate((el) => Boolean(el.closest('header, [role="banner"], nav, aside')));
            expect(inChrome, `${name}: 헤더·메뉴 밖`).toBe(false);
            const b = await box(button);
            expect(b.x, `${name}: 제목 글자보다 오른쪽`).toBeGreaterThan(t.x + t.width);
            expect(b.y + b.height, `${name}: 탭 줄보다 위`).toBeLessThanOrEqual(tabs.y + 1);
        }
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('3. 규칙 보기 모달', () => {
    const ruleDialog = (page: Page) => dialogWith(page, '스터디 참여 규칙').or(dialogWith(page, RULE_EMPTY_1)).first();

    async function openRules(page: Page) {
        await expect(async () => {
            if (!(await ruleDialog(page).isVisible())) await pageButton(page, '규칙 보기').click({ timeout: 3_000 });
            await expect(ruleDialog(page)).toBeVisible({ timeout: 3_000 });
        }).toPass({ timeout: 20_000 });
        return ruleDialog(page);
    }

    test('규칙을 01·02 번호 목록으로 보인다(줄 단위)', async ({ page }) => {
        await setup(page, { rule: '매주 한 문제 출제\n마감 전 답변 제출' });
        const dialog = await openRules(page);
        expect(await visibleText(dialog)).toMatch(/01\s*매주 한 문제 출제.*02\s*마감 전 답변 제출/);
        await expect(dialog).not.toContainText(RULE_EMPTY_1);
    });

    for (const isHost of [false, true]) {
        test(`규칙이 없으면 빈 안내 두 줄이 보인다(${isHost ? '방장' : '멤버'})`, async ({ page }) => {
            await setup(page, { isHost, rule: '' });
            const dialog = await openRules(page);
            await expect(dialog.getByText(RULE_EMPTY_1, { exact: true })).toBeVisible();
            await expect(dialog.getByText(RULE_EMPTY_2, { exact: true })).toBeVisible();
            await expect(dialog.getByRole('button', { name: '규칙 수정하기' })).toHaveCount(isHost ? 1 : 0);
        });
    }

    test('X(닫기)로 닫힌다', async ({ page }) => {
        await setup(page, { rule: '하나' });
        const dialog = await openRules(page);
        await dialog.getByRole('button', { name: /닫기|close/i }).first().click();
        await expect(dialogs(page).filter({ visible: true })).toHaveCount(0);
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('4. 방장의 규칙 수정', () => {
    const ruleDialog = (page: Page) => dialogs(page).filter({ hasText: /스터디 참여 규칙|규칙/ }).filter({ visible: true }).first();
    const boxes = (dialog: Locator) => dialog.getByRole('textbox');

    async function openEditor(page: Page) {
        await expect(async () => {
            if (!(await ruleDialog(page).isVisible())) await pageButton(page, '규칙 보기').click({ timeout: 3_000 });
            await expect(ruleDialog(page)).toBeVisible({ timeout: 3_000 });
        }).toPass({ timeout: 20_000 });
        const dialog = ruleDialog(page);
        await dialog.getByRole('button', { name: '규칙 수정하기' }).click();
        return dialog;
    }

    test('규칙 수정하기를 누르면 규칙마다 입력 칸이 생긴다', async ({ page }) => {
        await setup(page, { isHost: true, rule: '규칙 하나\n규칙 둘' });
        const dialog = await openEditor(page);
        await expect(boxes(dialog)).toHaveCount(2);
        await expect(boxes(dialog).nth(0)).toHaveValue('규칙 하나');
        await expect(boxes(dialog).nth(1)).toHaveValue('규칙 둘');
        await expect(dialog.getByRole('button', { name: /규칙 추가/ })).toBeVisible();
        await expect(dialog.getByRole('button', { name: '규칙 저장하기' })).toBeVisible();
    });

    test('입력 칸은 내용에 따라 높이가 늘고 안에서 스크롤되지 않는다', async ({ page }) => {
        await setup(page, { isHost: true, rule: '짧은 규칙' });
        const dialog = await openEditor(page);
        const input = boxes(dialog).first();
        const before = (await box(input)).height;
        await input.fill(Array.from({ length: 6 }, (_, i) => `여러 줄 규칙 ${i + 1}번째 줄입니다`).join('\n'));
        await expect.poll(async () => (await box(input)).height, '높이가 늘어남').toBeGreaterThan(before + 40);
        await expect
            .poll(() => input.evaluate((el) => el.scrollHeight - el.clientHeight), '내용이 칸 안에 다 보임')
            .toBeLessThanOrEqual(1);
    });

    test('규칙 추가로 칸이 생기고 쓰레기통으로 지운다. 저장하면 빈 규칙을 빼고 줄바꿈으로 합쳐 저장하고 보기 모드로 돌아간다', async ({ page }) => {
        await setup(page, { isHost: true, rule: '규칙 하나\n규칙 둘\n규칙 셋' });
        const dialog = await openEditor(page);
        await expect(boxes(dialog)).toHaveCount(3);

        // 두 번째 규칙을 쓰레기통으로 지운다.
        await dialog.getByRole('button', { name: /삭제/ }).nth(1).click();
        await expect(boxes(dialog)).toHaveCount(2);
        await expect(boxes(dialog).nth(0)).toHaveValue('규칙 하나');
        await expect(boxes(dialog).nth(1)).toHaveValue('규칙 셋');

        // 규칙 추가 두 번: 하나는 채우고 하나는 비운다.
        await dialog.getByRole('button', { name: /규칙 추가/ }).click();
        await expect(boxes(dialog)).toHaveCount(3);
        await boxes(dialog).nth(2).fill('규칙 넷');
        await dialog.getByRole('button', { name: /규칙 추가/ }).click();
        await expect(boxes(dialog)).toHaveCount(4);
        await expect(boxes(dialog).nth(3)).toHaveValue('');

        await dialog.getByRole('button', { name: '규칙 저장하기' }).click();
        await expect(boxes(dialog), '보기 모드(입력 칸 없음)').toHaveCount(0);
        await expect.poll(async () => visibleText(dialog)).toMatch(/01\s*규칙 하나.*02\s*규칙 셋.*03\s*규칙 넷/);
        expect(await visibleText(dialog)).not.toMatch(/04/);

        const patches = (await readFakes()).calls.filter((c) => c.method === 'PATCH');
        expect(patches.map((c) => c.path)).toEqual([`/studies/${S}`]);
        expect(patches[0].body).toMatchObject({ rule: '규칙 하나\n규칙 셋\n규칙 넷' });
    });

    test('저장 뒤 모달을 닫았다 열어도, 새로고침해도 개수와 순서가 같다', async ({ page }) => {
        await setup(page, { isHost: true, rule: '규칙 하나\n규칙 둘' });
        const dialog = await openEditor(page);
        await dialog.getByRole('button', { name: /규칙 추가/ }).click();
        await boxes(dialog).nth(2).fill('규칙 셋');
        await dialog.getByRole('button', { name: '규칙 저장하기' }).click();
        await expect(boxes(dialog)).toHaveCount(0);

        const expected = /^(?!.*04).*01\s*규칙 하나.*02\s*규칙 둘.*03\s*규칙 셋/;
        await dialog.getByRole('button', { name: /닫기|close/i }).first().click();
        await expect(dialogs(page).filter({ visible: true })).toHaveCount(0);
        await pageButton(page, '규칙 보기').click();
        await expect.poll(() => visibleText(ruleDialog(page)), '다시 열기').toMatch(expected);

        await page.reload();
        await expect(studyHeading(page)).toBeVisible();
        await expect(async () => {
            if (!(await ruleDialog(page).isVisible())) await pageButton(page, '규칙 보기').click({ timeout: 3_000 });
            await expect(ruleDialog(page)).toBeVisible({ timeout: 3_000 });
        }).toPass({ timeout: 20_000 });
        await expect.poll(() => visibleText(ruleDialog(page)), '새로고침 뒤').toMatch(expected);
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('5. 스터디 공유', () => {
    test('초대 링크가 복사되고 토스트가 약 2.6초 보인다', async ({ page, context }) => {
        await context.grantPermissions(['clipboard-read', 'clipboard-write']);
        await setup(page);
        const toast = page.getByText(SHARE_TOAST, { exact: true });
        const share = pageButton(page, '스터디 공유');
        let start = 0;
        await expect(async () => {
            if (!(await anyShown(toast))) {
                start = Date.now();
                await share.click({ timeout: 3_000 });
            }
            await expect.poll(() => anyShown(toast), { timeout: 2_000 }).toBe(true);
        }).toPass({ timeout: 20_000 });

        const copied = await page.evaluate(() => navigator.clipboard.readText());
        expect(copied).toBe(`${BROWSER_URL}/?joinStudy=${S}`);

        await page.waitForTimeout(Math.max(0, start + 1_800 - Date.now()));
        expect(await anyShown(toast), '1.8초에 아직 보인다').toBe(true);
        await expect.poll(() => anyShown(toast), { timeout: 4_200 - (Date.now() - start), intervals: [100] }).toBe(false);
        expect(Date.now() - start, '4.2초 안에 사라진다').toBeLessThanOrEqual(4_400);
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('6. 방장 나가기(다른 멤버 있음): 새 방장 선택', () => {
    async function openHandover(page: Page) {
        const dialog = dialogWith(page, HANDOVER_TITLE);
        await expect(async () => {
            if (!(await dialog.isVisible())) await pageButton(page, '나가기').click({ timeout: 3_000 });
            await expect(dialog).toBeVisible({ timeout: 3_000 });
        }).toPass({ timeout: 20_000 });
        return dialog;
    }

    test('타이틀·설명·멤버 라디오(나 제외)·동의 체크·취소/권한 위임 및 나가기가 있다', async ({ page }) => {
        await setup(page, { isHost: true });
        const dialog = await openHandover(page);
        await expect(dialog.getByRole('heading', { name: HANDOVER_TITLE })).toBeVisible();
        await expect(dialog.getByText(HANDOVER_DESC, { exact: true })).toBeVisible();
        const radios = dialog.getByRole('radio');
        await expect(radios).toHaveCount(2);
        await expect(dialog.getByRole('radio', { name: '방장멤버' })).toHaveCount(1);
        await expect(dialog.getByRole('radio', { name: '세번째멤버' })).toHaveCount(1);
        await expect(dialog.getByRole('radio', { name: 'tester' })).toHaveCount(0);
        await expect(dialog.getByRole('checkbox', { name: HANDOVER_AGREE })).toBeVisible();
        await expect(dialog.getByRole('button', { name: '취소', exact: true })).toBeVisible();
        await expect(dialog.getByRole('button', { name: HANDOVER_SUBMIT, exact: true })).toBeVisible();
    });

    test('멤버 선택과 동의를 둘 다 해야 활성이고, 누르면 그 멤버에게 위임하고 홈으로 간다', async ({ page }) => {
        await setup(page, { isHost: true });
        const dialog = await openHandover(page);
        const submit = dialog.getByRole('button', { name: HANDOVER_SUBMIT, exact: true });
        const agree = dialog.getByRole('checkbox', { name: HANDOVER_AGREE });
        await expect(submit, '처음').toBeDisabled();
        await agree.check();
        await expect(submit, '동의만').toBeDisabled();
        await agree.uncheck();
        await dialog.getByRole('radio', { name: '세번째멤버' }).check();
        await expect(submit, '멤버만').toBeDisabled();
        await agree.check();
        await expect(submit, '둘 다').toBeEnabled();
        await submit.click();
        await expectHome(page);
        const calls = await deletes();
        expect(calls.map((c) => c.path)).toEqual([`/studies/${S}/members/me`]);
        expect(calls[0].body).toMatchObject({ nextHostId: 'user-3' });
    });

    test('취소하면 닫히고 나가지 않는다', async ({ page }) => {
        await setup(page, { isHost: true });
        const dialog = await openHandover(page);
        await dialog.getByRole('button', { name: '취소', exact: true }).click();
        await expect(dialog).toHaveCount(0);
        await expect(page).toHaveURL(STUDY_URL);
        expect(await deletes()).toEqual([]);
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('7. 일반 멤버 나가기', () => {
    const leaveDialog = (page: Page) =>
        dialogs(page)
            .filter({ has: page.getByRole('button', { name: '나가기', exact: true }) })
            .filter({ visible: true })
            .first();

    async function openLeave(page: Page) {
        await expect(async () => {
            if (!(await leaveDialog(page).isVisible())) await pageButton(page, '나가기').click({ timeout: 3_000 });
            await expect(leaveDialog(page)).toBeVisible({ timeout: 3_000 });
        }).toPass({ timeout: 20_000 });
        return leaveDialog(page);
    }

    test('확인 모달에 취소/나가기가 있고, 잔디 문구·방장 선택이 없다', async ({ page }) => {
        await setup(page, { isHost: false });
        const dialog = await openLeave(page);
        await expect(dialog.getByRole('button', { name: '취소', exact: true })).toBeVisible();
        await expect(dialog.getByRole('button', { name: '나가기', exact: true })).toBeVisible();
        await expect(dialog).not.toContainText('잔디');
        await expect(dialog.getByRole('radio')).toHaveCount(0);
    });

    test('확인 모달 제목은 "정말 스터디를 나가시겠습니까?", 본문은 \'내 학습\' 보관 안내다', async ({ page }) => {
        await setup(page, { isHost: false });
        const dialog = await openLeave(page);
        await expect.poll(() => visibleText(dialog), '제목').toContain(LEAVE_TITLE);
        await expect.poll(() => visibleText(dialog), '본문').toContain(LEAVE_DESC);
        const text = await visibleText(dialog);
        for (const old of OLD_LEAVE_TEXTS) expect(text, `예전 문구: ${old}`).not.toContain(old);
        expect(text, '마지막 멤버 안내가 아님').not.toContain('마지막 멤버');
    });

    test('취소하면 닫히고 나가지 않는다', async ({ page }) => {
        await setup(page, { isHost: false });
        const dialog = await openLeave(page);
        await dialog.getByRole('button', { name: '취소', exact: true }).click();
        await expect(dialog).toHaveCount(0);
        await expect(page).toHaveURL(STUDY_URL);
        expect(await deletes()).toEqual([]);
    });

    test('나가면 홈으로 가고 토스트 "스터디를 탈퇴했습니다."가 보인다', async ({ page }) => {
        await setup(page, { isHost: false });
        const dialog = await openLeave(page);
        await dialog.getByRole('button', { name: '나가기', exact: true }).click();
        await expect(page).toHaveURL(HOME_URL);
        await expect(page.getByText(LEFT_TOAST, { exact: true })).toBeVisible();
        const calls = await deletes();
        expect(calls.map((c) => c.path)).toEqual([`/studies/${S}/members/me`]);
        expect((calls[0].body as { nextHostId?: unknown } | null)?.nextHostId ?? null, '위임 대상 없음').toBeNull();
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('8. 방장 혼자 나가기', () => {
    const lastMemberDialog = (page: Page) => dialogWith(page, '마지막 멤버').first();

    async function openLastMember(page: Page) {
        const dialog = lastMemberDialog(page);
        await expect(async () => {
            if (!(await dialog.isVisible())) await pageButton(page, '나가기').click({ timeout: 3_000 });
            await expect(dialog).toBeVisible({ timeout: 3_000 });
        }).toPass({ timeout: 20_000 });
        return dialog;
    }

    test('마지막 멤버 확인 모달: 제목 "스터디를 종료하시겠습니까?", 보관 안내 본문, "스터디 종료" 버튼', async ({ page }) => {
        await setup(page, { isHost: true, memberList: members({ isHost: true, alone: true }) });
        const dialog = await openLastMember(page);
        await expect.poll(() => visibleText(dialog), '제목').toContain(LAST_MEMBER_TITLE);
        await expect.poll(() => visibleText(dialog), '본문').toContain(LAST_MEMBER);
        const text = await visibleText(dialog);
        for (const old of OLD_LEAVE_TEXTS) expect(text, `예전 문구: ${old}`).not.toContain(old);
        expect(text, '일반 멤버 제목이 아님').not.toContain('나가시겠습니까?');
        await expect(dialog.getByRole('button', { name: LAST_MEMBER_CONFIRM, exact: true })).toBeVisible();
        await expect(dialog.getByRole('button', { name: '취소', exact: true })).toBeVisible();
        await expect(dialog.getByText(HANDOVER_TITLE)).toHaveCount(0);
        await expect(dialog.getByRole('radio')).toHaveCount(0);
    });

    test('"스터디 종료"를 누르면 DELETE /members/me만 부르고 홈으로 가 토스트가 보인다', async ({ page }) => {
        await setup(page, { isHost: true, memberList: members({ isHost: true, alone: true }) });
        const dialog = await openLastMember(page);
        await dialog.getByRole('button', { name: LAST_MEMBER_CONFIRM, exact: true }).click();
        await expectHome(page);
        await expect(page.getByText(LEFT_TOAST, { exact: true })).toBeVisible();
        const calls = await deletes();
        expect(calls.map((c) => c.path), 'DELETE /studies/:id는 부르지 않는다').toEqual([`/studies/${S}/members/me`]);
        expect((calls[0].body as { nextHostId?: unknown } | null)?.nextHostId ?? null, '위임 대상 없음').toBeNull();
    });

    test('취소하면 닫히고 나가지 않는다', async ({ page }) => {
        await setup(page, { isHost: true, memberList: members({ isHost: true, alone: true }) });
        const dialog = await openLastMember(page);
        await dialog.getByRole('button', { name: '취소', exact: true }).click();
        await expect(dialog).toHaveCount(0);
        expect(await deletes()).toEqual([]);
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('9. 탭: 개요(쿼리 없음) / 문제(?tab=문제) / 설정(?tab=설정)', () => {
    test('처음에는 개요가 선택되고 쿼리가 없다', async ({ page }) => {
        await setup(page, { isHost: true });
        expect(tabQuery(page)).toBeNull();
        for (const name of ['개요', '문제', '설정']) await expect(tab(page, name), name).toHaveCount(1);
        expect(await isTabSelected(tab(page, '개요'))).toBe(true);
        expect(await isTabSelected(tab(page, '문제'))).toBe(false);
        await expect(bannerHeading(page)).toBeVisible();
    });

    test('문제 탭은 ?tab=문제이고, 새로고침·뒤로 가기 뒤에도 같은 탭이다', async ({ page }) => {
        await setup(page);
        await expect(async () => {
            if (tabQuery(page) !== '문제') await tab(page, '문제').click({ timeout: 3_000 });
            expect(tabQuery(page)).toBe('문제');
        }).toPass({ timeout: 20_000 });
        expect(new URL(page.url()).pathname).toBe(STUDY_PATH);
        await expect(pastHeading(page)).toBeVisible();
        await expect(bannerHeading(page)).toHaveCount(0);
        await expect.poll(() => isTabSelected(tab(page, '문제'))).toBe(true);

        await page.reload();
        expect(tabQuery(page)).toBe('문제');
        await expect(pastHeading(page), '새로고침 뒤 문제 탭').toBeVisible();
        await expect.poll(() => isTabSelected(tab(page, '문제'))).toBe(true);

        await tab(page, '개요').click();
        await expect(page).toHaveURL(STUDY_URL);
        await expect(bannerHeading(page)).toBeVisible();
        await expect(pastHeading(page)).toHaveCount(0);

        await page.goBack();
        await expect.poll(() => tabQuery(page), '뒤로 가기').toBe('문제');
        await expect(pastHeading(page), '뒤로 가기 뒤 문제 탭').toBeVisible();
        await expect.poll(() => isTabSelected(tab(page, '문제'))).toBe(true);

        await page.goForward();
        await expect(page).toHaveURL(STUDY_URL);
        await expect(bannerHeading(page), '앞으로 가기 뒤 개요').toBeVisible();
    });

    test('주소로 ?tab=문제를 직접 열면 문제 탭이다', async ({ page }) => {
        await setup(page, {}, `?tab=${encodeURIComponent('문제')}`);
        await expect(pastHeading(page)).toBeVisible();
        await expect(bannerHeading(page)).toHaveCount(0);
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('10. 설정 탭은 방장에게만', () => {
    test('방장: 설정 탭이 보이고 누르면 ?tab=설정, 새로고침해도 설정 탭이다', async ({ page }) => {
        await setup(page, { isHost: true });
        await expect(tab(page, '설정')).toHaveCount(1);
        await expect(async () => {
            if (tabQuery(page) !== '설정') await tab(page, '설정').click({ timeout: 3_000 });
            expect(tabQuery(page)).toBe('설정');
        }).toPass({ timeout: 20_000 });
        await expect.poll(() => isTabSelected(tab(page, '설정'))).toBe(true);
        await expect(bannerHeading(page)).toHaveCount(0);
        await page.reload();
        expect(tabQuery(page)).toBe('설정');
        await expect.poll(() => isTabSelected(tab(page, '설정'))).toBe(true);
    });

    test('멤버: 설정 탭이 없다', async ({ page }) => {
        await setup(page, { isHost: false });
        await expect(tab(page, '개요')).toHaveCount(1);
        await expect(tab(page, '설정')).toHaveCount(0);
    });

    test('멤버가 ?tab=설정을 직접 열면 개요가 보인다', async ({ page }) => {
        await setup(page, { isHost: false }, `?tab=${encodeURIComponent('설정')}`);
        await expect(bannerHeading(page)).toBeVisible();
        await expect(sectionOf(page, ONGOING_HEADING, ONGOING.a.title)).toBeVisible();
        await expect(tab(page, '설정')).toHaveCount(0);
        await expect.poll(() => isTabSelected(tab(page, '개요'))).toBe(true);
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('11. 개요 제출 현황 배너', () => {
    test('미제출이 있으면 개수와 설명이 보인다(내가 낸 문제·지난 문제는 세지 않음)', async ({ page }) => {
        await setup(page);
        await expect(page.getByText(BANNER_LEFT(2), { exact: true })).toBeVisible();
        await expect(page.getByText(BANNER_LEFT_DESC, { exact: true })).toBeVisible();
        await expect(page.getByText(BANNER_DONE)).toHaveCount(0);
    });

    test('진행 중 문제를 모두 냈으면 "모든 문제를 풀었어요."(내가 낸 문제만 남아도)', async ({ page }) => {
        await setup(page, { quizzes: [ONGOING.c, ONGOING.d, PAST.two] });
        await expect(page.getByText(BANNER_DONE, { exact: true })).toBeVisible();
        await expect(page.getByText(/아직 제출하지 않은 문제가/)).toHaveCount(0);
    });

    test('미제출 하나와 내가 낸 문제 하나면 1개다', async ({ page }) => {
        await setup(page, { quizzes: [ONGOING.a, ONGOING.d] });
        await expect(page.getByText(BANNER_LEFT(1), { exact: true })).toBeVisible();
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('12. 문제 출제하기는 진행 중 스터디에서만', () => {
    const createControl = (page: Page) => control(page, CREATE_QUIZ).first();

    test('진행 중이면 출제 화면으로 간다', async ({ page }) => {
        await setup(page, { status: 'IN_PROGRESS' });
        await clickUntilUrl(page, createControl(page), `${STUDY_URL}/create-quiz`);
    });

    for (const [status, reason] of [
        ['BEFORE_START', /시작/],
        ['ENDED', /종료/],
    ] as const) {
        test(`${status === 'ENDED' ? '종료' : '시작 전'}이면 이동하지 않고 이유를 안내한다`, async ({ page }) => {
            await setup(page, { status });
            const target = createControl(page);
            await expect(target).toBeVisible();
            const visited = watchPaths(page);
            if (await target.isEnabled()) {
                for (let i = 0; i < 3; i++) {
                    await target.click();
                    await page.waitForTimeout(700);
                }
            }
            await expect(page.locator('body').getByText(reason).filter({ visible: true }).first()).toBeVisible();
            await page.waitForTimeout(500);
            expect(new URL(page.url()).pathname).toBe(STUDY_PATH);
            expect(visited.filter((p) => p.endsWith('/create-quiz'))).toEqual([]);
        });
    }
});

// ─────────────────────────────────────────────────────────────
async function expectOngoingRows(page: Page) {
    const section = sectionOf(page, ONGOING_HEADING, ONGOING.a.title);
    await expect(section).toBeVisible();
    await expect(section.getByText(ONGOING_DESC, { exact: true })).toBeVisible();
    // #215(3-12f): 내가 낸 문제 행은 상태 칸이 "제출 N명"(가짜 submittedCount 0)이고 출제자 자리가 "내가 출제한 문제"다. 다른 행에는 "내가 출제"가 없다.
    const cases: [FakeQuiz, string, string, string[]][] = [
        [ONGOING.a, '02:18:42', '미제출', ['제출 완료', '내가 낸 문제', '내가 출제']],
        [ONGOING.b, '1일 06:18', '미제출', ['제출 완료', '내가 낸 문제', '내가 출제']],
        [ONGOING.c, '2일 11:03', '제출 완료', ['미제출', '내가 낸 문제', '내가 출제']],
        [ONGOING.d, '03:00:00', '제출 0명', ['미제출', '제출 완료', '내가 낸 문제', '출제자 tester']],
    ];
    for (const [q, time, badge, not] of cases) {
        const row = quizRow(section, q);
        await expect(row, `${q.title} 행`).toBeVisible();
        await expect(row, `${q.title} 출제자`).toContainText(creatorLine(q));
        await expect(row, `${q.title} 남은 시간`).toContainText(time);
        await expect(row.getByText(exactText(badge)).first(), `${q.title} 배지`).toBeVisible();
        for (const other of not) await expect(row, `${q.title}에 ${other} 없음`).not.toContainText(other);
    }
    for (const q of Object.values(PAST)) expect(await visibleText(section), '진행 중에 지난 문제 없음').not.toContain(q.title);
}

test.describe('13. 진행 중인 문제 목록(개요)', () => {
    test('설명, 각 행의 제목·출제자·남은 시간·상태가 보인다', async ({ page }) => {
        await setup(page);
        await expectOngoingRows(page);
    });

    test('행을 누르면 문제 페이지로 바로 간다', async ({ page }) => {
        await setup(page);
        const visited = watchPaths(page);
        const section = sectionOf(page, ONGOING_HEADING, ONGOING.a.title);
        const target = `${STUDY_PATH}/quiz/${ONGOING.a.id}`;
        await clickUntilUrl(page, section.getByText(ONGOING.a.title, { exact: true }).first(), `${BROWSER_URL}${target}`);
        await page.waitForTimeout(500);
        expect(new URL(page.url()).pathname).toBe(target);
        expect(visited.filter((p) => p !== STUDY_PATH && p !== target), '다른 곳을 거치지 않음').toEqual([]);
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('14. 문제 탭: 진행 중 + 지난 문제(월 선택)', () => {
    const openProblems = (page: Page) => setup(page, {}, `?tab=${encodeURIComponent('문제')}`);
    const pastSection = (page: Page, contains: string) => sectionOf(page, PAST_HEADING, contains);

    async function chooseMonth(page: Page, scope: Locator, month: number) {
        const picker = scope.getByRole('combobox', { name: /월/ }).first();
        await expect(picker, '월 선택').toBeVisible();
        const isSelect = await picker.evaluate((el) => el.tagName === 'SELECT');
        const want = new RegExp(`(^|\\D)0?${month}\\s*월|\\.\\s*0?${month}$|-0?${month}$`);
        if (isSelect) {
            const options = await picker.evaluate((el) =>
                [...(el as HTMLSelectElement).options].map((o) => ({ value: o.value, label: o.label.trim() })),
            );
            const option = options.find((o) => want.test(o.label) || want.test(o.value));
            if (!option) throw new Error(`${month}월 항목이 없음: ${JSON.stringify(options)}`);
            await picker.selectOption(option.value);
        } else {
            await picker.click();
            await page.getByRole('option', { name: want }).first().click();
        }
    }

    test('진행 중 문제는 개요와 같고 배너는 없다', async ({ page }) => {
        await openProblems(page);
        await expectOngoingRows(page);
        await expect(bannerHeading(page)).toHaveCount(0);
    });

    test('지난 문제: 설명(이번 달)과 각 행의 출제자·마감 날짜·상태', async ({ page }) => {
        await openProblems(page);
        const section = pastSection(page, PAST.one.title);
        await expect(section).toBeVisible();
        await expect(section.getByText(PAST_DESC(2030, 3), { exact: true })).toBeVisible();
        const cases: [FakeQuiz, RegExp, string, string[]][] = [
            [PAST.one, /(^|\D)0?3\s*[.\-/월]\s*12(\D|$)/, '제출함', ['미풀이', '내가 낸 문제', '내가 출제']],
            [PAST.two, /(^|\D)0?3\s*[.\-/월]\s*0?5(\D|$)/, '미풀이', ['제출함', '내가 낸 문제', '내가 출제']],
            // #215(3-12f): 내 문제 행은 "제출 N명"(가짜 submittedCount 0)·"내가 출제한 문제"
            [PAST.three, /(^|\D)0?3\s*[.\-/월]\s*0?8(\D|$)/, '제출 0명', ['제출함', '미풀이', '내가 낸 문제', '출제자 tester']],
        ];
        for (const [q, date, badge, not] of cases) {
            const row = quizRow(section, q);
            await expect(row, `${q.title} 행`).toBeVisible();
            await expect(row, `${q.title} 출제자`).toContainText(creatorLine(q));
            await expect(row, `${q.title} 마감 날짜`).toContainText(date);
            await expect(row.getByText(exactText(badge)).first(), `${q.title} 배지`).toBeVisible();
            for (const other of not) await expect(row, `${q.title}에 ${other} 없음`).not.toContainText(other);
        }
        expect(await visibleText(section), '다른 달 문제 없음').not.toContain(PAST.four.title);
        for (const q of Object.values(ONGOING)) expect(await visibleText(section), '지난 문제에 진행 중 없음').not.toContain(q.title);
    });

    test('월을 바꾸면 그 달의 지난 문제와 설명이 보인다', async ({ page }) => {
        await openProblems(page);
        const march = pastSection(page, PAST.one.title);
        await expect(march).toBeVisible();
        await chooseMonth(page, march, 2);
        const feb = pastSection(page, PAST.four.title);
        await expect(feb.getByText(PAST_DESC(2030, 2), { exact: true })).toBeVisible();
        const row = quizRow(feb, PAST.four);
        await expect(row).toContainText(/(^|\D)0?2\s*[.\-/월]\s*20(\D|$)/);
        await expect(row.getByText(exactText('제출함')).first()).toBeVisible();
        await expect.poll(() => visibleText(feb), '3월 문제 없음').not.toMatch(new RegExp([PAST.one, PAST.two, PAST.three].map((q) => q.title).join('|')));
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('15. 추천 랭킹', () => {
    test('설명과 추천 수 기준 1~5위가 순서대로 보이고 6위는 없다', async ({ page }) => {
        await setup(page, { memberList: RANKING_MEMBERS });
        const section = sectionOf(page, '추천 랭킹', RANKING_ORDER[0]);
        await expect(section).toBeVisible();
        await expect(section.getByText(RANKING_DESC, { exact: true })).toBeVisible();
        const text = await visibleText(section);
        const positions = RANKING_ORDER.map((name) => text.indexOf(name));
        expect(positions.every((p) => p >= 0), `5명 모두: ${text}`).toBe(true);
        expect([...positions].sort((a, b) => a - b), '추천 수 순서').toEqual(positions);
        expect(text, '6위 없음').not.toContain('육등이');
    });

    test('문제 탭에서도 보인다', async ({ page }) => {
        await resetFakes(studyFakes({ memberList: RANKING_MEMBERS }));
        await openStudy(page, `?tab=${encodeURIComponent('문제')}`);
        await expect(page.getByText(RANKING_DESC, { exact: true })).toBeVisible();
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('16. 접근 권한이 없거나 없는 스터디면 안내 후 홈으로 간다', () => {
    const NOTICE = /권한|접근|존재하지|찾을 수|없는 스터디|조회 실패|참여하고 있지/;

    for (const status of [403, 404]) {
        test(`백엔드 ${status}`, async ({ page }) => {
            await resetFakes(studyFakes({ extra: { failures: { [`/studies/${S}`]: status } } }));
            await signIn(page);
            await page.goto(STUDY_PATH);
            let noticed = false;
            await expect(async () => {
                const notice = page.getByText(NOTICE).filter({ visible: true }).first();
                if (await notice.isVisible()) noticed = true;
                // 안내 창(role=dialog가 아니어도)의 확인·홈 버튼이 있으면 누른다.
                // 안내 글을 본 뒤에만 누른다(느린 환경에서 글을 읽기 전에 눌러 닫아 버리는 경쟁 방지).
                const dialog = dialogs(page).filter({ visible: true }).first();
                const ok = page.getByRole('button', { name: /^(확인|홈으로.*)$/ }).filter({ visible: true }).first();
                if (noticed && page.url() !== HOME_URL) {
                    if (await dialog.isVisible()) {
                        await dialog.getByRole('button').last().click({ timeout: 2_000 }).catch(() => undefined);
                    } else if (await ok.isVisible()) {
                        await ok.click({ timeout: 2_000 }).catch(() => undefined);
                    }
                }
                expect(noticed, '안내가 보였다').toBe(true);
                await expect(page).toHaveURL(HOME_URL, { timeout: 2_000 });
            }).toPass({ timeout: 20_000 });
            await expect(page.getByRole('heading', { name: HOME_TITLE })).toBeVisible();
        });
    }
});

// ─────────────────────────────────────────────────────────────
test.describe('17. 없애는 것은 자리표시도 없다(개요·문제 탭, 방장)', () => {
    for (const search of ['', `?tab=${encodeURIComponent('문제')}`]) {
        test(search ? '문제 탭' : '개요', async ({ page }) => {
            await setup(page, { isHost: true }, search);
            await expect(sectionOf(page, ONGOING_HEADING, ONGOING.a.title)).toBeVisible();
            // 보이는 글자(innerText)로 본다.
            const text = await visibleText(page.locator('body'));
            for (const word of ['스터디 삭제', '이번주 출석', '이번 주 출석', '잔디', '내보내기', '방장 위임하기', '프로필 보기']) {
                expect(text, word).not.toContain(word);
            }
            expect(text).not.toMatch(/코인|퀘스트|현상금/);
            // #183(3-7)부터 풀이 탭이 있다(study-solutions.spec.ts 1절). 여기서는 더 보지 않는다.
            // #190(3-9): 프로필 버튼은 추천 랭킹의 멤버(3명)에만 있다. 문제 행에는 없다(profile.spec.ts).
            const ranking = sectionOf(page, '추천 랭킹', '세번째멤버');
            await expect(ranking.getByRole('button', { name: /프로필 보기$/ })).toHaveCount(3);
            await expect(page.getByRole('button', { name: /프로필 보기/ })).toHaveCount(3);
        });
    }
});
