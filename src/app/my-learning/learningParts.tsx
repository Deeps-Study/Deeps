import cn from 'classnames';
import { LogOutIcon } from '@/components/icons';

/* #188(3-8) 내 학습 화면 조각(docs/stage3-8-design.md). */

/** 목록·읽기 전용 화면 틀: 920px 한 단(원본 .page-wrap.narrow) */
export const NARROW_WRAP = 'mx-auto w-full max-w-[920px] px-4 py-8 md:px-8 md:py-10';

const labelBase =
    'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] leading-4 font-bold';

const labelTone: Record<string, string> = {
    '진행 중': 'border-primary-soft bg-surface text-primary-strong',
    '시작 전': 'border-dashed border-border-strong bg-surface text-foreground-secondary',
    종료됨: 'border-border-strong bg-surface text-foreground-secondary',
    '나간 스터디': 'border-transparent bg-surface-muted text-foreground-secondary',
};

/**
 * 스터디 상태 라벨(디자인 3절): 결과 알약 배지와 구분되는 테두리 있는 각진 라벨.
 * "시작 전"은 점선, "나간 스터디"는 채운 바탕 + 나가기 아이콘.
 */
export function StudyStateLabel({ label }: { label: string }) {
    return (
        <span className={cn(labelBase, labelTone[label])}>
            {label === '나간 스터디' && <LogOutIcon className="size-3" />}
            {label}
        </span>
    );
}
