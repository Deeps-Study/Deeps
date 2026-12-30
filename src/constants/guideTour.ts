/*
 * 초기 안내(둘러보기) 문구·대상 한곳(#223, docs/onboarding-feedback-design.md 1-2·1-4·1-7절 초안).
 * 문구는 PM 화면 확인에서 바뀔 수 있다. 이 파일의 글만 고치면 화면이 따라 바뀐다.
 * - 넓은 폭 = 1024px 이상(사이드바), 좁은 폭 = 1023px 이하(헤더 메뉴 버튼 + 서랍). 단계 수는 폭과 상관없이 6.
 * - target: 화면 요소의 data-guide-target 값. 요소가 없거나 크기가 0이면 그 단계는 구멍 없이 가운데 말풍선.
 * - where: 화면 낭독기용 "가리키는 곳" 문장(1-7절). 화면에는 보이지 않는다.
 */

/** 본 기록(기기 하나에 하나). 안내가 크게 바뀌면 값을 올려 다시 보여 준다. */
export const GUIDE_SEEN_KEY = 'deeps:guide-seen';
export const GUIDE_SEEN_VALUE = '1';

/** 다시 보기 주소의 검색어(`/?guide=1`). 시작한 뒤 주소에서 지운다. */
export const GUIDE_QUERY_KEY = 'guide';

export type GuideTargetKey =
    | 'create'
    | 'explore-menu'
    | 'learning-menu'
    | 'explore-home'
    | 'menu-button'
    | 'coin'
    | 'profile'
    | 'help';

/** 말풍선 자리: 대상 아래(시작·끝 맞춤) 또는 대상 오른쪽 */
export type GuidePlacement = 'bottom-start' | 'bottom-end' | 'right';

export interface GuideTarget {
    target: GuideTargetKey;
    where: string;
    placement: GuidePlacement;
}

export interface GuideStep {
    title: string;
    body: string;
    /** 좁은 폭에서만 본문 끝에 붙는 문장 */
    narrowExtra?: string;
    wide: GuideTarget;
    narrow: GuideTarget;
}

export const GUIDE_STEPS: readonly GuideStep[] = [
    {
        title: '스터디를 만들어 보세요',
        body: '주제와 기간을 정하면 스터디가 생겨요. 초대 링크로 함께할 사람을 부를 수 있어요.',
        // 640px 이상은 버튼 오른쪽 끝, 미만은 왼쪽 끝에 맞춘다(GuideTour가 바꾼다)
        wide: { target: 'create', where: "화면 위쪽 '스터디 만들기' 버튼", placement: 'bottom-end' },
        narrow: { target: 'create', where: "화면 위쪽 '스터디 만들기' 버튼", placement: 'bottom-end' },
    },
    {
        title: '다른 스터디 둘러보기',
        body: '공개된 스터디를 찾아보고, 마음에 들면 바로 참여할 수 있어요.',
        wide: { target: 'explore-menu', where: "왼쪽 메뉴의 '탐색'", placement: 'right' },
        narrow: {
            target: 'explore-home',
            where: "'진행 중인 스터디' 옆 '다른 스터디 둘러보기' 버튼",
            placement: 'bottom-start',
        },
    },
    {
        title: '내가 푼 문제 다시 보기',
        body: '내 학습에서 내가 풀거나 낸 문제를 한곳에서 볼 수 있어요. 스터디를 나가도 남아 있어요.',
        narrowExtra: '탐색과 내 학습은 이 메뉴 안에 있어요.',
        wide: { target: 'learning-menu', where: "왼쪽 메뉴의 '내 학습'", placement: 'right' },
        narrow: { target: 'menu-button', where: "화면 왼쪽 위 '메뉴 열기' 버튼", placement: 'bottom-start' },
    },
    {
        title: '코인 모으기',
        body: '문제를 내거나 풀면 코인이 쌓여요. 이번 달 퀘스트를 채우면 더 받아요. 코인은 힌트, 마감 뒤 풀기, 현상금, 꾸미기에 써요.',
        wide: { target: 'coin', where: '화면 오른쪽 위 보유 코인', placement: 'bottom-end' },
        narrow: { target: 'coin', where: '화면 오른쪽 위 보유 코인', placement: 'bottom-end' },
    },
    {
        title: '내 정보와 꾸미기',
        body: '프로필을 누르면 마이페이지예요. 학습 잔디와 배지, 코인 내역을 보고 닉네임 색과 테마를 바꿀 수 있어요.',
        wide: { target: 'profile', where: '화면 오른쪽 위 프로필', placement: 'bottom-end' },
        narrow: { target: 'profile', where: '화면 오른쪽 위 프로필', placement: 'bottom-end' },
    },
    {
        title: '언제든 다시 볼 수 있어요',
        body: "이 안내는 '사용 안내'에서 다시 볼 수 있어요. 불편한 점이나 바라는 기능은 '의견 보내기'로 알려 주세요.",
        wide: { target: 'help', where: "왼쪽 메뉴 아래 '사용 안내'와 '의견 보내기'", placement: 'right' },
        narrow: { target: 'menu-button', where: "화면 왼쪽 위 '메뉴 열기' 버튼", placement: 'bottom-start' },
    },
];

export const GUIDE_TEXT = {
    wherePrefix: '가리키는 곳:',
    progress: (n: number, total: number) => `${n} / ${total}`,
    progressSr: (n: number, total: number) => `${total}단계 중 ${n}단계`,
    skip: '건너뛰기',
    prev: '이전',
    next: '다음',
    start: '시작하기',
    /** 사이드바·서랍 "도움" 묶음 */
    helpNav: '도움',
    helpItem: '사용 안내',
} as const;
