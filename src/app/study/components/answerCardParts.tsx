import cn from 'classnames';
import type { AnswerResult, DeepsType } from '@/types/deeps';
import { ResultBadge, StatusBadge } from '@/components/studyParts';
import { htmlPreview } from '@/utils/editor';
import { skeletonBlock } from '../[studyId]/quiz/[quizId]/components/quizParts';
import { cardClass } from './StudyQuizzes';

/*
 * 답변·문제 카드 조각: 3-7 풀이 탭 카드(StudySolutions)와 3-8 내 학습 카드(MyLearningList)가 함께 쓴다.
 * 배지(공개 전 "제출 완료" / 결과), 메타 줄("{유형} · {M}월 {D}일 제출" + "· 마감 후 풀이"), 미리보기 상자, 카드 링크 모양, Skeleton.
 * 답변 글은 모두 React 글 노드로 넣는다(HTML을 그리지 않음).
 */

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

export const TYPE_LABEL: Record<DeepsType, string> = {
    SUBJECTIVE: '주관식',
    CODE: '코드',
    MULTIPLE_CHOICE: '객관식',
    OX: 'O/X',
};

// Tailwind 4의 outline-none은 focus-visible:outline-2의 선 모양까지 없애므로 쓰지 않는다.
export const cardLinkClass =
    'group -m-2 block rounded-xl p-2 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus';
export const dashedBoxClass = 'rounded-2xl border border-dashed border-border';

/** 시각의 KST 날짜 "M월 D일"(KST 올해가 아니면 "YYYY년 M월 D일"). 날짜가 아니면 null */
export function kstShortDate(iso: string | null, now: number): string | null {
    if (!iso) return null;
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return null;
    const d = new Date(ms + KST_OFFSET_MS);
    const thisYear = new Date(now + KST_OFFSET_MS).getUTCFullYear();
    const md = `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
    return d.getUTCFullYear() === thisYear ? md : `${d.getUTCFullYear()}년 ${md}`;
}

/** 시각의 KST "HH:mm". 날짜가 아니면 null */
export function kstTime(iso: string | null): string | null {
    if (!iso) return null;
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return null;
    const d = new Date(ms + KST_OFFSET_MS);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export interface AnswerPreview {
    text: string;
    code: boolean;
}

/** 미리보기 글(유형별). 보일 것이 없으면 null */
export function previewOf(item: {
    type: DeepsType | null;
    content: string;
}): AnswerPreview | null {
    const type = item.type ?? 'SUBJECTIVE';
    if (type === 'CODE') {
        // 원문 그대로, 앞뒤 빈 줄만 뺀다(HTML로 해석하지 않음)
        const text = item.content
            .replace(/^(?:[ \t]*\r?\n)+/, '')
            .replace(/(?:\r?\n[ \t]*)+$/, '');
        return text.trim() ? { text, code: true } : null;
    }
    if (type === 'MULTIPLE_CHOICE') {
        const text = item.content
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean)
            .join(', ');
        return text ? { text, code: false } : null;
    }
    if (type === 'OX') {
        const text = item.content.trim();
        return text ? { text, code: false } : null;
    }
    const { text, images } = htmlPreview(item.content);
    if (text) return { text, code: false };
    if (images.length > 0) return { text: `이미지 ${images.length}장`, code: false };
    return null;
}

/** 메타 덩어리 사이 "·"(보조기기에서는 쉼표) */
export function Dot() {
    return (
        <>
            <span aria-hidden="true">· </span>
            <span className="sr-only">, </span>
        </>
    );
}

/** 답변 상태 배지: 공개 뒤 결과가 있으면 정답/오답/채점 대기, 아니면 "제출 완료" */
export function AnswerBadge({
    revealed,
    result,
}: {
    revealed: boolean;
    result: AnswerResult | null;
}) {
    const shown = revealed ? result : null;
    return shown ? (
        <ResultBadge result={shown} />
    ) : (
        <StatusBadge tone="success">제출 완료</StatusBadge>
    );
}

/** 카드 제목(h3, 두 줄 말줄임, 카드 링크 hover 때 녹색) */
export function CardTitle({ id, title }: { id: string; title: string }) {
    return (
        <h3
            id={id}
            className="mt-3 line-clamp-2 text-base font-black break-words text-foreground-body group-hover:text-primary-strong"
        >
            {title}
        </h3>
    );
}

/** 메타 줄 "{유형} · {날짜} {verb}"(+ "· 마감 후 풀이"). 날짜가 없으면 날짜 덩어리를 뺀다 */
export function CardMeta({
    id,
    type,
    at,
    verb,
    lateSolved,
    now,
}: {
    id: string;
    type: DeepsType | null;
    at: string | null;
    verb: '제출' | '출제';
    lateSolved: boolean;
    now: number;
}) {
    const date = kstShortDate(at, now);
    return (
        <p id={id} className="mt-1 flex flex-wrap gap-x-1 text-xs text-foreground-muted">
            <span className="whitespace-nowrap">{TYPE_LABEL[type ?? 'SUBJECTIVE']}</span>
            {date && at && (
                <span className="whitespace-nowrap">
                    <Dot />
                    <time dateTime={at}>{date}</time> {verb}
                </span>
            )}
            {lateSolved && (
                <span className="whitespace-nowrap">
                    <Dot />
                    마감 후 풀이
                </span>
            )}
        </p>
    );
}

/** 회색 "내 답변" 미리보기 상자 */
export function PreviewBox({ id, preview }: { id: string; preview: AnswerPreview }) {
    return (
        <div id={id} className="mt-4 rounded-xl bg-canvas p-4">
            <span className="mb-1 block text-xs font-bold text-foreground-muted">
                내 답변
            </span>
            <span
                className={cn(
                    'line-clamp-2 text-foreground-secondary',
                    preview.code
                        ? 'font-mono text-xs leading-5 break-all whitespace-pre-wrap'
                        : 'text-sm leading-6 break-words',
                )}
            >
                {preview.text}
            </span>
        </div>
    );
}

/** 카드 모양 Skeleton 3개. studyRow면 맨 위 스터디 줄 칸, preview면 미리보기 칸을 더한다 */
export function CardSkeletons({
    studyRow = false,
    preview = true,
    className = 'mt-5',
}: {
    studyRow?: boolean;
    preview?: boolean;
    className?: string;
}) {
    return (
        <ul aria-hidden="true" className={cn(className, 'space-y-3')}>
            {[0, 1, 2].map((i) => (
                <li key={i} className={cn(cardClass, 'p-5')}>
                    {studyRow && <div className={cn(skeletonBlock, 'mb-3 h-3 w-40')} />}
                    <div className={cn(skeletonBlock, 'h-6 w-16 rounded-full')} />
                    <div className={cn(skeletonBlock, 'mt-3 h-5 w-2/3')} />
                    <div className={cn(skeletonBlock, 'mt-2 h-3 w-32')} />
                    {preview && (
                        <div className={cn(skeletonBlock, 'mt-4 h-20 w-full rounded-xl')} />
                    )}
                </li>
            ))}
        </ul>
    );
}
