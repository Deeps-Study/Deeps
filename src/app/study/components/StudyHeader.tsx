'use client';

import type { StudyResponse } from '@/types/study';
import {
    ArrowLeftIcon,
    CalendarDaysIcon,
    ClipboardCheckIcon,
    CopyIcon,
    LogOutIcon,
} from '@/components/icons';
import {
    formatPeriod,
    ghostDangerButtonClass,
    secondaryButtonClass,
    tagClass,
} from '@/components/studyParts';

/* 스터디 페이지 상단: 이전 화면, 제목·설명·태그·기간, 규칙 보기·스터디 공유·나가기 */
export default function StudyHeader({
    study,
    onBack,
    onRules,
    onShare,
    onExit,
}: {
    study: StudyResponse;
    onBack: () => void;
    onRules: () => void;
    onShare: () => void;
    onExit: () => void;
}) {
    return (
        <div className="mb-6">
            <div className="mb-4">
                <button
                    type="button"
                    onClick={onBack}
                    className="-m-2 inline-flex items-center gap-1 p-2 text-xs font-bold text-foreground-muted hover:cursor-pointer hover:text-foreground"
                >
                    <ArrowLeftIcon className="size-4" />
                    이전 화면
                </button>
            </div>
            <div className="flex flex-col justify-between gap-5 xl:flex-row xl:items-start">
                <div className="min-w-0">
                    <h1 className="text-3xl font-black tracking-tight break-words text-foreground-strong">
                        {study.title}
                    </h1>
                    {study.description && (
                        <p className="mt-2 max-w-2xl text-sm leading-6 whitespace-pre-line text-foreground-muted">
                            {study.description}
                        </p>
                    )}
                    {study.tags.length > 0 && (
                        <ul className="mt-3 flex flex-wrap gap-2" aria-label="태그">
                            {study.tags.map((tag, index) => (
                                <li key={`${tag}-${index}`} className={tagClass}>
                                    {`# ${tag}`}
                                </li>
                            ))}
                        </ul>
                    )}
                    <p className="mt-3 flex items-center gap-1.5 text-sm text-foreground-muted">
                        <CalendarDaysIcon className="size-4" />
                        {formatPeriod(study)}
                    </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={onRules}
                        className={secondaryButtonClass}
                    >
                        <ClipboardCheckIcon className="size-4" />
                        규칙 보기
                    </button>
                    <button
                        type="button"
                        onClick={onShare}
                        className={secondaryButtonClass}
                    >
                        <CopyIcon className="size-4" />
                        스터디 공유
                    </button>
                    <button
                        type="button"
                        onClick={onExit}
                        className={ghostDangerButtonClass}
                    >
                        <LogOutIcon className="size-4" />
                        나가기
                    </button>
                </div>
            </div>
        </div>
    );
}
