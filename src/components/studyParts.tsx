import cn from 'classnames';
import type { AnswerResult, DeepsType } from '@/types/deeps';
import type { StudyResponse } from '@/types/study';
import { LockIcon } from './icons';

/* 홈(카드·상세·참여 모달)과 스터디 페이지가 함께 쓰는 작은 조각. */

/** 'YYYY-MM-DD'(또는 ISO) → 'YYYY. MM. DD' */
export function formatDate(value: string): string {
    const [y, m, d] = value.slice(0, 10).split('-');
    if (!y || !m || !d) return value;
    return `${y}. ${m}. ${d}`;
}

export function formatPeriod(study: Pick<StudyResponse, 'startDate' | 'endDate'>) {
    return `${formatDate(study.startDate)} — ${formatDate(study.endDate)}`;
}

// #188: 글 대비 4.5 이상(foreground-muted는 약 4.3)
export const tagClass =
    'inline-flex items-center gap-1 rounded-lg bg-surface-muted px-2 py-1 text-[11px] font-extrabold text-foreground-secondary';

type StatusTone = 'neutral' | 'success' | 'danger' | 'waiting';

const toneClass: Record<StatusTone, string> = {
    // #188 결정 8: 글 대비 4.5 이상(foreground-muted는 약 4.3)
    neutral: 'bg-surface-muted text-foreground-secondary',
    success: 'bg-primary-subtle text-primary-strong',
    danger: 'bg-error-subtle text-error-hover',
    waiting: 'bg-hint-subtle text-hint-strong ring-1 ring-inset ring-hint-border',
};

export function StatusBadge({
    tone = 'neutral',
    className,
    children,
}: {
    tone?: StatusTone;
    className?: string;
    children: React.ReactNode;
}) {
    return (
        <span
            className={cn(
                'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-extrabold',
                toneClass[tone],
                className,
            )}
        >
            {children}
        </span>
    );
}

const RESULT_LABEL: Record<AnswerResult, string> = {
    CORRECT: '정답',
    INCORRECT: '오답',
    PENDING: '채점 대기',
};

/** 결과 값이면 그 값, 아니면 null(모르는 값·공개 전) */
export function resultOf(value: unknown): AnswerResult | null {
    return value === 'CORRECT' || value === 'INCORRECT' || value === 'PENDING'
        ? value
        : null;
}

/** 채점 결과 배지(#170): 정답 / 오답 / 채점 대기. auto면 "자동 채점 · " 앞붙임 */
export function ResultBadge({
    result,
    auto = false,
    className,
}: {
    result: AnswerResult;
    auto?: boolean;
    className?: string;
}) {
    const tone: StatusTone =
        result === 'CORRECT'
            ? 'success'
            : result === 'INCORRECT'
              ? 'danger'
              : 'waiting';
    return (
        <StatusBadge tone={tone} className={className}>
            {/* 결과 배지에는 아이콘이 없다(PM 피드백 E, #175 조건 1. 목록 행 아이콘은 그대로) */}
            {auto && result !== 'PENDING'
                ? `자동 채점 · ${RESULT_LABEL[result]}`
                : RESULT_LABEL[result]}
        </StatusBadge>
    );
}

const TYPE_TAG: Record<DeepsType, string> = {
    MULTIPLE_CHOICE: '객관식',
    OX: 'O/X',
    SUBJECTIVE: '주관식',
    CODE: '코드',
};

/** 유형 값이면 그 값, 아니면 null(옛 응답) */
export function deepsTypeOf(value: unknown): DeepsType | null {
    return value === 'MULTIPLE_CHOICE' ||
        value === 'OX' ||
        value === 'SUBJECTIVE' ||
        value === 'CODE'
        ? value
        : null;
}

/** 문제 유형 태그(#170). 유형을 모르면 그리지 않는다. */
export function TypeTag({
    type,
    className,
}: {
    type: DeepsType | null | undefined;
    className?: string;
}) {
    if (!type) return null;
    return <span className={cn(tagClass, className)}>{TYPE_TAG[type]}</span>;
}

/** [복수 정답] 강조 태그(#170, 디자인 0-2) */
export const multiTagClass =
    'inline-flex items-center rounded-lg bg-primary-subtle px-2 py-1 text-[11px] font-extrabold text-primary-strong';

export function PrivateBadge() {
    return (
        <StatusBadge>
            <LockIcon className="size-3" />
            비공개
        </StatusBadge>
    );
}

/** 상세·참여 모달의 기간·인원 상자 */
export function StudyFacts({ study }: { study: StudyResponse }) {
    return (
        <dl className="mt-6 grid grid-cols-2 gap-4 rounded-2xl bg-canvas p-4 text-sm">
            <div>
                <dt className="block text-xs text-foreground-subtle">
                    스터디 기간
                </dt>
                <dd className="mt-1 block font-bold">{formatPeriod(study)}</dd>
            </div>
            <div>
                <dt className="block text-xs text-foreground-subtle">
                    참여 인원
                </dt>
                <dd className="mt-1 block font-bold">
                    {study.currentMemberCount}/{study.maxMemberCount}명
                </dd>
            </div>
        </dl>
    );
}

/** 상세·참여 모달의 스터디 설명(제목 아래, 태그 위). 설명이 없으면 줄이 없다. */
export function StudyDescription({
    description,
}: {
    description?: string | null;
}) {
    if (!description) return null;
    return (
        <p className="mt-3 text-sm leading-6 whitespace-pre-line wrap-anywhere text-foreground-muted">
            {description}
        </p>
    );
}

export function AllTags({ tags }: { tags: string[] }) {
    if (tags.length === 0) return null;
    return (
        <ul className="mt-4 flex flex-wrap gap-2" aria-label="태그">
            {tags.map((tag, index) => (
                <li
                    key={`${tag}-${index}`}
                    className={cn(tagClass, 'max-w-full wrap-anywhere')}
                >
                    {`# ${tag}`}
                </li>
            ))}
        </ul>
    );
}

/** 카드에 바로 보이는 태그 수. 나머지는 "+N"(RestTags) */
export const MAX_VISIBLE_TAGS = 3;

/** "+N" 가운데 위에 둔 말풍선이 태그 줄 밖으로 나가면(좁은 화면에서 잘림) 그만큼 옆으로 민다 */
function placeBubble(plus: HTMLElement) {
    const bubble = plus.nextElementSibling;
    const row = plus.closest('ul');
    if (!(bubble instanceof HTMLElement) || !row) return;
    bubble.style.marginLeft = '0px';
    const b = bubble.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    const shift = Math.max(r.left - b.left, Math.min(0, r.right - b.right));
    bubble.style.marginLeft = `${shift}px`;
}

const refitting = new WeakSet<HTMLElement>();

/** 말풍선을 맞추고, 보이는 동안 창 폭이 바뀌면 다시 맞춘다(숨으면 그만 듣는다) */
function fitBubble(plus: HTMLElement) {
    placeBubble(plus);
    if (refitting.has(plus)) return;
    refitting.add(plus);
    const onResize = () => {
        if (plus.isConnected && plus.matches(':hover, :focus')) {
            placeBubble(plus);
            return;
        }
        refitting.delete(plus);
        window.removeEventListener('resize', onResize);
    };
    window.addEventListener('resize', onResize);
}

/**
 * 홈·탐색 카드 태그 목록의 "+N". 마우스를 올리거나 포커스를 두면 나머지 태그가 말풍선으로 보인다.
 * 안 보일 때는 display: none이라 문서 폭을 넓히지 않는다.
 */
export function RestTags({
    tags,
    onClick,
}: {
    tags: string[];
    onClick?: React.MouseEventHandler<HTMLElement>;
}) {
    if (tags.length === 0) return null;
    return (
        <li className="relative">
            <span
                tabIndex={0}
                aria-label={`나머지 태그: ${tags.join(', ')}`}
                onMouseEnter={(event) => fitBubble(event.currentTarget)}
                onFocus={(event) => fitBubble(event.currentTarget)}
                onClick={onClick}
                className={cn(tagClass, 'peer relative z-10 cursor-pointer')}
            >
                +{tags.length}
            </span>
            <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-[calc(100%+7px)] left-1/2 z-20 hidden w-max max-w-56 -translate-x-1/2 rounded-lg bg-inverse px-2.5 py-1.5 text-[10px] font-bold wrap-anywhere text-surface shadow-lg transition-opacity peer-hover:block peer-focus:block starting:opacity-0"
            >
                {tags.map((tag) => `# ${tag}`).join(' ')}
            </span>
        </li>
    );
}

/**
 * 화면 안 탭 링크(스터디 탭·내 학습 탭, 원본 .tab). 선택은 녹색 글 + 밑줄, 선택 안 됨은 foreground-muted(#188 결정 4: 대비 4.5).
 * 640px 미만은 좌우 16px: 폭 320px에서도 방장 탭 넷이 한 줄(#183).
 * 포커스 윤곽선은 안쪽으로 그려 overflow-x-auto인 탭 줄에 잘리지 않게 한다.
 */
export function tabLinkClass(selected: boolean) {
    return cn(
        'relative flex shrink-0 items-center gap-1.5 rounded-t-lg px-4 py-3.5 text-sm font-extrabold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus sm:px-5',
        selected
            ? 'text-primary-strong after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-tab-indicator'
            : 'text-foreground-muted hover:text-foreground-label',
    );
}

export const primaryButtonClass =
    'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-extrabold text-on-primary shadow-[0_5px_14px_var(--color-primary-glow)] transition hover:bg-primary-hover hover:cursor-pointer disabled:cursor-default disabled:bg-border disabled:text-foreground-muted disabled:shadow-none';

/**
 * 꺼진 주 버튼(aria-disabled) 모양: 대비 보정(디자인 1-5).
 * 잔액을 늦게 알아 꺼질 때 색이 천천히 바뀌는 동안 대비가 낮아지지 않게 전환 효과를 뺀다.
 */
export const primaryOffClass =
    'aria-disabled:transition-none aria-disabled:cursor-default aria-disabled:bg-border aria-disabled:text-foreground-secondary aria-disabled:shadow-none aria-disabled:hover:bg-border';

export const secondaryButtonClass =
    'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-extrabold text-foreground-secondary transition hover:cursor-pointer hover:border-border-strong hover:bg-canvas disabled:cursor-default disabled:bg-canvas disabled:text-foreground-muted';

export const dangerButtonClass =
    'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-error px-4 py-2.5 text-sm font-extrabold text-surface transition hover:cursor-pointer hover:bg-error-hover disabled:cursor-default disabled:bg-border disabled:text-foreground-muted';

export const ghostDangerButtonClass =
    'inline-flex min-h-10 items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold text-foreground-subtle transition hover:cursor-pointer hover:bg-error-subtle hover:text-error';

/** 고르는 누름 버튼(aria-pressed): 문제 유형·의견 종류(#224) */
export const pressClass =
    'rounded-xl border border-border bg-surface px-3 text-foreground-muted transition hover:cursor-pointer hover:border-border-strong hover:text-foreground-body aria-pressed:border-primary aria-pressed:bg-primary-subtle aria-pressed:text-primary-strong aria-pressed:ring-2 aria-pressed:ring-primary-border';

export const iconButtonClass =
    'relative grid size-9 shrink-0 place-items-center rounded-xl text-foreground-muted transition hover:cursor-pointer hover:bg-surface-muted hover:text-foreground';
