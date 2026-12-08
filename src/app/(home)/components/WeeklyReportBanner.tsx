'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRightIcon } from '@/components/icons';

/*
 * 홈 이번 주 학습 리포트 배너(Figma 원본 `/`, #168).
 * - 대상 문제가 0개거나 요청이 실패·지연되면 배너를 두지 않는다(오류 표시 없음).
 * - 모두 완료면 "이어서 학습하기"를 숨긴다.
 */

interface WeeklyReport {
    totalCount: number;
    completedCount: number;
    nextStudyId: string | null;
}

const isCount = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** 응답이 { totalCount, completedCount, nextStudyId }가 아니면 null(배너 없음) */
function parseWeeklyReport(data: unknown): WeeklyReport | null {
    const body = data as Partial<Record<keyof WeeklyReport, unknown>> | null;
    if (!body || !isCount(body.totalCount) || !isCount(body.completedCount)) {
        return null;
    }
    const nextStudyId =
        typeof body.nextStudyId === 'string' && body.nextStudyId
            ? body.nextStudyId
            : null;
    return {
        totalCount: body.totalCount,
        completedCount: Math.min(body.completedCount, body.totalCount),
        nextStudyId,
    };
}

function guide(remaining: number): string {
    if (remaining <= 0) return '이번 주 문제를 모두 끝냈어요.';
    if (remaining === 1) return '마지막 한 문제도 놓치지 마세요.';
    return `남은 ${remaining}문제도 마감 전에 풀어 보세요.`;
}

export default function WeeklyReportBanner() {
    const [report, setReport] = useState<WeeklyReport | null>(null);

    useEffect(() => {
        let isStale = false;
        (async () => {
            let next: WeeklyReport | null = null;
            try {
                const res = await fetch('/api/users/me/weekly-report');
                if (res.ok) next = parseWeeklyReport(await res.json());
            } catch {
                next = null;
            }
            if (!isStale) setReport(next);
        })();
        return () => {
            isStale = true;
        };
    }, []);

    if (!report || report.totalCount === 0) return null;

    const { totalCount, completedCount, nextStudyId } = report;
    const remaining = totalCount - completedCount;

    return (
        <section
            aria-label="이번 주 학습 리포트"
            className="relative mb-8 overflow-hidden rounded-[26px] bg-inverse px-7 py-7 text-surface"
        >
            <div className="relative z-10 max-w-lg">
                <span className="mb-4 inline-flex rounded-full bg-surface/10 px-3 py-1 text-xs font-bold text-primary-soft">
                    이번 주 학습 리포트
                </span>
                <h2 className="text-2xl leading-snug font-black break-keep">
                    {`${totalCount}개 문제 중 ${completedCount}개를 완료했어요.`}
                    <br />
                    {guide(remaining)}
                </h2>
                {remaining > 0 && nextStudyId && (
                    <Link
                        href={`/study/${nextStudyId}`}
                        className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-primary-soft hover:underline"
                    >
                        이어서 학습하기
                        <ArrowRightIcon className="size-4" />
                    </Link>
                )}
            </div>
            <div
                aria-hidden="true"
                className="absolute -right-8 -bottom-14 size-56 rounded-full border-[35px] border-primary/20"
            />
        </section>
    );
}
