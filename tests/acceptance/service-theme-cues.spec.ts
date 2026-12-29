// 이슈 #207(3-12b) 보강: Midnight Coder에서 색만으로 구분되던 세 자리(designer 5-5절)에 밑줄 단서가 있고, Mint·Sky에서는 없다.
// 계산된 text-decoration-line으로 본다(Tailwind 4 in-data-[theme=…] 변형이 실제로 컴파일되는지의 증거).
// 세 자리: 출제자 댓글의 이름(AnswerComments), 내 답변 카드의 O/X 정답 글자(quizTypeParts OxResult, 20px), 멤버 답변의 O/X 정답 글자(MemberAnswers, 36px).
// 글자 크기는 클래스 이름 대신 그려진 크기(text-xl 20px, text-4xl 36px)로 자리를 가린다. 문제 풀이 화면이 닫힌(공개된) OX 문제다.
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { BROWSER_URL } from './support/env';
import { resetFakes, type FakeAnswer, type FakeComment, type FakeState } from './support/fakes';
import { F, quizTypeRaw } from './support/quiz-shape.mjs';
import { fakeComment, uuid } from './support/comment-shape.mjs';
import { member as memberBody } from './support/study';

type Who = { id: string; nickname: string };
const ME: Who = { id: 'user-1', nickname: '서연 (테스트)' };
const HOST: Who = { id: 'user-2', nickname: '민지 (테스트)' };
const A: Who = { id: 'user-3', nickname: '준호 (테스트)' };
const B: Who = { id: 'user-4', nickname: '하린 (테스트)' };
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const S = 'study-1';
const Q = 'deeps-1';
const iso = (ms: number) => new Date(Date.now() + ms).toISOString();
const kstDate = (ms: number) => new Date(Date.now() + ms + 9 * HOUR).toISOString().slice(0, 10);
const C1 = '출제자 댓글 (테스트)';

function fakes(theme: string, asCreator = false): Partial<FakeState> {
    const study = {
        id: S, title: '단서 스터디 (테스트)', description: '설명 (테스트)', rule: '', status: 'IN_PROGRESS',
        startDate: kstDate(-30 * DAY), endDate: kstDate(30 * DAY), currentMemberCount: 4, maxMemberCount: 30,
        tags: ['테스트'], hasPassword: false, hostId: HOST.id, isHost: false,
    };
    const members = [ME, HOST, A, B].map((w, i) => memberBody({ id: w.id, nickname: w.nickname, isHost: w.id === HOST.id, likes: 40 - i }));
    const detail = {
        id: Q, title: 'OX 문제 (테스트)', description: '<p>문제 본문 (테스트)</p>', durationSeconds: 3 * DAY,
        createdAt: iso(-HOUR - 3 * DAY), expiredAt: iso(-HOUR), hint: null, myAnswerStatus: 'SUBMITTED', isCreatedByMe: asCreator,
        hasAnswers: true, creator: { nickname: (asCreator ? ME : HOST).nickname, profileImageUrl: '' }, explanation: '<p>해설 (테스트)</p>',
        ...quizTypeRaw({ type: 'OX', choices: [], correct: [], ox: true, guide: null, template: null }),
    };
    const listItem = {
        id: Q, title: detail.title, creator: { nickname: (asCreator ? ME : HOST).nickname, profileImageUrl: '' }, createdAt: detail.createdAt, expiredAt: detail.expiredAt,
        isSubmitted: true, isCreator: asCreator, submittedCount: 3, type: 'OX', myResult: null,
    };
    const answer = (who: Who, ox: boolean, minutesAgo: number): FakeAnswer => ({
        answerId: `a-${who.id}`, authorId: who.id, author: { nickname: who.nickname, image: '' }, content: '<p>답변 (테스트)</p>', likedBy: [],
        createdAt: iso(-minutesAgo * MIN), [F.selectedChoiceIndexes]: [], [F.selectedOx]: ox,
    });
    let seq = 0;
    const comment = (on: Who, author: Who, content: string, minutesAgo: number): FakeComment =>
        fakeComment({ id: uuid(++seq), answerId: `a-${on.id}`, author: { ...author, image: '' }, parentId: null, content, createdAt: iso(-minutesAgo * MIN) }) as FakeComment;
    return {
        redis: { 'token:refresh-e2e': 'access-e2e' }, accessTokens: ['access-e2e'], studies: [study],
        user: { id: ME.id, nickname: ME.nickname, image: null, accounts: [{ provider: 'google', email: 'a@example.com' }], attendance: [], coinBalance: 24, nicknameColor: null, serviceTheme: theme },
        usersBackend: true, takenNicknames: [ME.nickname], coins: true, coinTransactions: [], cosmeticsApi: true,
        cosmetics: { color: { selected: null, owned: [] }, theme: { selected: theme, owned: ['MINT_TERMINAL', theme] } },
        responses: {
            [`/studies/${S}`]: study, [`/studies/${S}/preview`]: study, [`/studies/${S}/members`]: members,
            [`/studies/${S}/deeps`]: [listItem], [`/studies/${S}/deeps/${Q}`]: detail,
        },
        answersBackend: true, deepsBackend: true, quizTypes: true, lateHints: true, hints: { [Q]: [] }, lateChoices: {},
        answers: { [Q]: [answer(ME, false, 200), answer(A, true, 180), answer(B, false, 170)] },
        answerComments: true,
        comments: { [Q]: [comment(A, HOST, C1, 50), comment(A, B, '하린 댓글 (테스트)', 45), comment(ME, A, '준호 댓글 (테스트)', 40)] },
        deepsCreatorIds: { [Q]: (asCreator ? ME : HOST).id },
    };
}

async function open(page: Page, theme: string, asCreator = false) {
    await resetFakes(fakes(theme, asCreator));
    await page.setViewportSize({ width: 1280, height: 1100 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.context().addCookies([{ name: 'refresh_token', value: 'refresh-e2e', url: BROWSER_URL }]);
    await page.goto(`/study/${S}/quiz/${Q}`);
    await expect(page.getByRole('heading', { name: 'OX 문제 (테스트)' }).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(C1, { exact: true }).first()).toBeVisible({ timeout: 15_000 });
}

/** 글이 정확히 letter인 가장 안쪽 요소들의 크기와 밑줄(자신 또는 가까운 조상 4단계) */
const oxLetters = (page: Page) =>
    page.evaluate(() => {
        const out: { letter: string; size: number; weight: number; underline: boolean }[] = [];
        for (const el of Array.from(document.querySelectorAll('span,p,div'))) {
            const t = (el.textContent ?? '').trim();
            if ((t !== 'O' && t !== 'X') || el.children.length > 0) continue;
            const s = getComputedStyle(el);
            if (s.display === 'none' || s.visibility === 'hidden') continue;
            const size = parseFloat(s.fontSize);
            if (size < 19) continue;
            let underline = false;
            for (let e: Element | null = el, i = 0; e && i < 5; e = e.parentElement, i++) if (getComputedStyle(e).textDecorationLine.includes('underline')) underline = true;
            out.push({ letter: t, size: Math.round(size), weight: Number(s.fontWeight), underline });
        }
        return out;
    });
/** 닉네임 글(정확히 같은 가장 안쪽 보이는 요소)이 밑줄인지 */
const nameUnderline = async (page: Page, nickname: string) => {
    const els: Locator = page.locator(`xpath=//li//*[normalize-space(.)="${nickname}"][not(*[normalize-space(.)="${nickname}"])]`).filter({ visible: true });
    return els.evaluateAll((list) =>
        list.map((el) => {
            for (let e: Element | null = el, i = 0; e && i < 3; e = e.parentElement, i++) if (getComputedStyle(e).textDecorationLine.includes('underline')) return true;
            return false;
        }),
    );
};

for (const [theme, midnight] of [['MIDNIGHT_CODER', true], ['MINT_TERMINAL', false], ['SKY_BREEZE', false]] as [string, boolean][]) {
    test.describe(`${theme}: 색만으로 구분되던 세 자리의 밑줄 단서`, () => {
        test('출제자 댓글 이름', async ({ page }) => {
            await open(page, theme);
            const creatorUnderlines = await nameUnderline(page, HOST.nickname);
            // 닉네임이 댓글 아래 목록에 나오는 곳 중 출제자 댓글 하나 이상
            expect(creatorUnderlines.length, '출제자 이름이 보임').toBeGreaterThanOrEqual(1);
            expect(creatorUnderlines.some(Boolean), `출제자 댓글 이름 밑줄 ${midnight ? '있어야' : '없어야'}`).toBe(midnight);
            for (const other of [B, A]) {
                const u = await nameUnderline(page, other.nickname);
                expect(u.length, `${other.nickname} 보임`).toBeGreaterThanOrEqual(1);
                expect(u.some(Boolean), `일반 이름 ${other.nickname}은 밑줄 없음`).toBe(false);
            }
        });

        test('O/X 정답 글자: 내 답변 카드·결과(20px)와 출제자의 제출 현황 카드(36px)', async ({ page }) => {
            await open(page, theme, true);
            await expect.poll(async () => (await oxLetters(page)).some((l) => l.size >= 30), { message: '멤버 답변의 O/X 글자(36px)', timeout: 15_000 }).toBe(true);
            const letters = await oxLetters(page);
            for (const size of [20, 36]) {
                const at = letters.filter((l) => Math.abs(l.size - size) <= 1);
                expect(at.length, `${size}px O/X 글자`).toBeGreaterThanOrEqual(2);
                const correct = at.filter((l) => l.letter === 'O');
                const wrong = at.filter((l) => l.letter === 'X');
                expect(correct.length, `${size}px 정답 O`).toBeGreaterThanOrEqual(1);
                expect(wrong.length, `${size}px 오답 X`).toBeGreaterThanOrEqual(1);
                for (const l of correct) expect(l.underline, `${size}px 정답 O 밑줄 ${midnight ? '있어야' : '없어야'}`).toBe(midnight);
                for (const l of wrong) expect(l.underline, `${size}px 오답 X는 밑줄 없음`).toBe(false);
            }
        });
    });
}
