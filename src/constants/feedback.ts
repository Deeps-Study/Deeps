/*
 * 의견 보내기·의견함 문구와 종류 한곳(#224, docs/onboarding-feedback-design.md 2·3절 초안).
 * 문구는 PM 화면 확인에서 바뀔 수 있다. 이 파일의 글만 고치면 화면이 따라 바뀐다.
 */

/** 의견함 주소(관리자 전용) */
export const INBOX_PATH = '/admin/feedback';

export const FEEDBACK_MAX = 2000;

export type FeedbackKind = 'BUG' | 'SUGGESTION' | 'OTHER';

export const FEEDBACK_KINDS: readonly {
    code: FeedbackKind;
    label: string;
    placeholder: string;
}[] = [
    {
        code: 'BUG',
        label: '버그',
        placeholder: '어느 화면에서 무엇을 했을 때 어떻게 됐는지 적어 주세요.',
    },
    {
        code: 'SUGGESTION',
        label: '제안',
        placeholder: '있었으면 하는 기능이나 바뀌었으면 하는 점을 적어 주세요.',
    },
    {
        code: 'OTHER',
        label: '기타',
        placeholder: '하고 싶은 말을 자유롭게 적어 주세요.',
    },
];

/** BFF 기본 문구이자 화면의 실패 문구 */
export const FEEDBACK_FAILED = {
    send: '의견을 보내지 못했어요. 잠시 후 다시 시도해 주세요.',
    list: '의견을 불러오지 못했어요.',
    more: '더 불러오지 못했어요. 다시 시도해 주세요.',
    check: '확인 표시를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.',
} as const;

/** 의견 보내기 창 */
export const FEEDBACK_TEXT = {
    title: '의견 보내기',
    description:
        '불편한 점이나 바라는 기능을 알려 주세요. 보낸 의견은 운영자만 읽고, 따로 답장은 드리지 못해요.',
    caution: '개인정보(연락처 등)는 적지 말아 주세요.',
    kind: '종류',
    content: '내용',
    /** 종류를 고르기 전의 자리표시 */
    placeholder: '하고 싶은 말을 자유롭게 적어 주세요.',
    maxSr: `최대 ${FEEDBACK_MAX}자`,
    fullSr: `${FEEDBACK_MAX}자까지 쓸 수 있어요.`,
    sentFrom: '지금 보고 있는 화면 주소가 함께 전달돼요:',
    noKind: '종류를 골라 주세요.',
    noContent: '내용을 입력해 주세요.',
    cancel: '취소',
    send: '보내기',
    sending: '보내는 중…',
    sent: '의견을 보냈어요. 고마워요!',
} as const;

/** 의견함 화면 */
export const INBOX_TEXT = {
    title: '의견함',
    unread: (n: number) => `안 읽은 의견 ${n}개`,
    none: '받은 의견이 없어요.',
    tabsNav: '의견함 보기',
    tabAll: '전체',
    tabUnread: '안 읽음',
    list: '의견 목록',
    loading: '의견을 불러오는 중',
    busy: '불러오는 중…',
    emptyAll: '아직 받은 의견이 없어요.',
    emptyUnread: '모든 의견을 확인했어요.',
    fresh: '새 의견',
    author: '보낸 사람',
    page: '보낸 화면',
    goneAuthor: '탈퇴한 사용자',
    noNickname: '닉네임 없음',
    showAll: '전체 보기',
    fold: '접기',
    check: '확인함',
    more: '더 보기',
    retry: '다시 시도',
} as const;
