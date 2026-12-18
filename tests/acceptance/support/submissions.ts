// 이슈 #175 조건 4: 객관식·O/X 출제자 "제출 현황" 새 모양(보기 중심) 찾기·검사 도우미.
// 원본: docs/figma/submissions-v2.txt(PM Figma Make). quiz-types.spec.ts·quiz-grading.spec.ts가 함께 쓴다.
//
// QA 해석
// - O/X 카드: 글이 정확히 "O"(또는 "X")인 보이는 요소에서 위로 "선택한 멤버"가 처음 함께 들어오는 조상.
// - 객관식 보기 카드: 보기 글(정확히)에서 위로 anchor(그 보기를 고른 멤버 닉네임, 없으면 "아직 선택한 멤버가 없어요.")가
//   처음 함께 들어오는 조상.
// - 정답 표시(마감 뒤만): 카드의 바탕 또는 테두리 계산값이 녹색 쪽(g가 r보다 크고 b 이상)이고, 카드 안에 글이 정확히
//   "정답"인 배지가 있으며 그 안에 svg가 없다. 마감 전에는 모든 카드가 같은 색이고 "정답" 글이 없다.
// - 비율은 제출 인원 기준 반올림 정수 "N명 · P%"(가운뎃점 앞뒤 공백 하나)로 본다.
import { expect, type Locator, type Page } from '@playwright/test';

export const SUBMISSIONS_DESC = '보기별로 선택한 멤버를 확인할 수 있어요.';
export const PICKERS_LABEL = '선택한 멤버';
export const NO_PICKERS = '아직 선택한 멤버가 없어요.';
export const submittedText = (n: number) => `${n}명 제출`;
export const oxStat = (count: number, total: number) => `${count}명 · ${total ? Math.round((count * 100) / total) : 0}%`;

const exact = (scope: Locator, t: string) => scope.getByText(t, { exact: true }).filter({ visible: true });

/** 제출 현황 Card(제목에서 위로 처음 만나는 section 또는 .card) */
export const submissionsCard = (page: Page) =>
    page
        .getByRole('heading', { name: '제출 현황', exact: true })
        .filter({ visible: true })
        .first()
        .locator(`xpath=ancestor::*[self::section or contains(concat(' ', normalize-space(@class), ' '), ' card ')][1]`);

/** O/X 카드 */
export const oxCard = (card: Locator, letter: 'O' | 'X') =>
    exact(card, letter).first().locator(`xpath=ancestor::*[contains(normalize-space(.), "${PICKERS_LABEL}")][1]`);

/** 객관식 보기 카드 */
export const choiceCard = (card: Locator, choice: string, anchor: string) =>
    exact(card, choice).first().locator(`xpath=ancestor::*[contains(normalize-space(.), "${anchor}")][1]`);

/** 머리: 설명과 "N명 제출" */
export async function expectSubmissionsHead(card: Locator, total: number) {
    await expect(exact(card, SUBMISSIONS_DESC), '설명').toHaveCount(1);
    await expect(exact(card, submittedText(total)), `"${submittedText(total)}"`).toHaveCount(1);
}

/**
 * 닉네임 요소: 직접 든 글 조각이 정확히 그 닉네임인 보이는 요소.
 * 칩처럼 아바타 글자와 닉네임이 한 요소 안에 섞여 있어도(<span><span>김</span>김딥스</span>) 찾는다.
 */
export const memberName = (scope: Locator, nickname: string) =>
    scope.locator(`xpath=.//*[text()[normalize-space(.)="${nickname}"]]`).filter({ visible: true });

/** 카드 안 멤버(닉네임)와 다른 멤버 없음 */
async function expectMembers(box: Locator, name: string, members: string[], others: string[]) {
    for (const m of members) await expect(memberName(box, m), `${name}에 ${m}`).toHaveCount(1);
    for (const o of others) await expect(memberName(box, o), `${name}에 ${o} 없음`).toHaveCount(0);
}

/** 객관식 보기 카드: "N명", 고른 멤버 칩, 없으면 빈 글. 카드를 돌려준다 */
export async function expectChoiceCard(card: Locator, choice: string, members: string[], others: string[] = []) {
    const box = choiceCard(card, choice, members[0] ?? NO_PICKERS);
    await expect(box, `보기 카드 ${choice}`).toBeVisible();
    await expect(exact(box, `${members.length}명`), `${choice} ${members.length}명`).toHaveCount(1);
    await expectMembers(box, choice, members, others);
    await expect(exact(box, NO_PICKERS), `${choice} 빈 글`).toHaveCount(members.length ? 0 : 1);
    return box;
}

/** O/X 카드: 큰 글자, "N명 · P%", "선택한 멤버" 목록. 카드를 돌려준다 */
export async function expectOxCard(card: Locator, letter: 'O' | 'X', members: string[], total: number, others: string[] = []) {
    const box = oxCard(card, letter);
    await expect(box, `${letter} 카드`).toBeVisible();
    await expect(exact(box, oxStat(members.length, total)), `${letter} ${oxStat(members.length, total)}`).toHaveCount(1);
    await expect(exact(box, PICKERS_LABEL), `${letter} "선택한 멤버"`).toHaveCount(1);
    await expectMembers(box, letter, members, others);
    const size = await exact(box, letter).first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(size, `${letter} 큰 글자(px)`).toBeGreaterThanOrEqual(28);
    return box;
}

/** 카드 바탕·테두리 색 */
export const cardTone = (box: Locator) =>
    box.first().evaluate((el) => {
        const st = getComputedStyle(el);
        return { bg: st.backgroundColor, border: st.borderTopColor };
    });

const rgb = (s: string) => (s.match(/[\d.]+/g) ?? []).map(Number);
/** 녹색 쪽 색인지(투명은 아님) */
export const isGreenish = (color: string) => {
    const [r, g, b, a = 1] = rgb(color);
    return a > 0 && g > r + 4 && g >= b;
};

/** 정답 표시: 녹색 바탕 또는 테두리, 아이콘 없는 "정답" 배지 */
export async function expectCorrectMark(box: Locator, name: string, correct: boolean) {
    const tone = await cardTone(box);
    const green = isGreenish(tone.bg) || isGreenish(tone.border);
    expect(green, `${name} 녹색 표시 ${JSON.stringify(tone)}`).toBe(correct);
    const badge = exact(box, '정답');
    await expect(badge, `${name} "정답" 배지`).toHaveCount(correct ? 1 : 0);
    if (correct) expect(await badge.first().evaluate((el) => el.querySelector('svg') !== null), `${name} "정답" 배지 아이콘 없음`).toBe(false);
}

/** 옛 모양이 아니다: 펼치기·자동 채점 배지·li 항목 버튼이 없다 */
export async function expectNotListShape(card: Locator) {
    await expect(card.locator('[aria-expanded]'), '펼치기 없음').toHaveCount(0);
    const t = await card.first().evaluate((el) => (el as HTMLElement).innerText);
    expect(t, '"자동 채점" 없음').not.toContain('자동 채점');
    expect(t, '"펼쳐 보기" 없음').not.toContain('펼쳐 보기');
}
