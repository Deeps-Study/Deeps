'use client';

import { useEffect, useState } from 'react';
import { CreatorDeepsDetail } from './CreatorDeepsDetail';
import { SolverDeepsDetail } from './SolverDeepsDetail';
import { DeepsDescription } from './DeepsDescription';
import { HintSection } from './HintSection';
import { OtherAnswerCard } from './OtherAnswerCard';
import type { DeepsDetailModel } from '@/types/deeps';
import type { MyAnswerModel, OtherAnswerModel } from '@/types/deepsAnswerModel';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import { DeepsDetailSkeleton } from './DeepsDetailSkeleton';
import { DeepsDetailHeader as EditHeader } from '@/app/study/[studyId]/create-quiz/components/DeepsDetailHeader';
import { DeepsForm } from '@/app/study/[studyId]/create-quiz/components/DeepsForm';

interface DeepsDetailContainerProps {
    studyId: string;
    deepsId: string;
}

const REVEAL_LEAD_MS = 30_000;

export function DeepsDetailContainer({
    studyId,
    deepsId,
}: DeepsDetailContainerProps) {
    const [deeps, setDeeps] = useState<DeepsDetailModel | null>(null);
    const [initialAnswer, setInitialAnswer] = useState<string | null>(null);
    const [isExpired, setIsExpired] = useState(false);
    const [otherAnswers, setOtherAnswers] = useState<OtherAnswerModel[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [showSkeleton, setShowSkeleton] = useState(false);
    // 수정 화면은 주소를 바꾸지 않고 같은 자리에서 연다(이슈 #158).
    const [isEditing, setIsEditing] = useState(false);
    // 저장 뒤 문제를 다시 읽기 위한 값
    const [reloadCount, setReloadCount] = useState(0);

    useEffect(() => {
        if (!isLoading) return;

        const timer = setTimeout(() => {
            setShowSkeleton(true);
        }, 200);

        return () => {
            clearTimeout(timer);
            setShowSkeleton(false);
        };
    }, [isLoading]);

    const isSkeletonVisible = isLoading && showSkeleton;

    useEffect(() => {
        let isStale = false;
        async function fetchDetail() {
            setIsLoading(true);
            try {
                const res = await fetch(
                    `/api/studies/${studyId}/deeps/${deepsId}`,
                );
                if (res.status === 401) {
                    triggerSessionExpired();
                    return;
                }
                if (!res.ok) return;
                const data: DeepsDetailModel = await res.json();
                if (isStale) return;
                setDeeps(data);
                setIsExpired(Date.now() >= new Date(data.expiredAt).getTime());

                if (data.myAnswerStatus === 'SUBMITTED') {
                    const answerRes = await fetch(
                        `/api/studies/${studyId}/deeps/${deepsId}/answers/me`,
                    );
                    if (answerRes.ok) {
                        const answerData: MyAnswerModel =
                            await answerRes.json();
                        if (!isStale) setInitialAnswer(answerData.content);
                    }
                }
            } finally {
                if (!isStale) setIsLoading(false);
            }
        }
        fetchDetail();
        return () => {
            isStale = true;
        };
    }, [deepsId, studyId, reloadCount]);

    useEffect(() => {
        if (!deeps?.isCreatedByMe) return;
        let isStale = false;
        fetch(`/api/studies/${studyId}/deeps/${deepsId}/answers`)
            .then((res) => (res.ok ? res.json() : null))
            .then((data: OtherAnswerModel[] | null) => {
                if (!isStale && data) setOtherAnswers(data);
            });
        return () => {
            isStale = true;
        };
    }, [deeps?.isCreatedByMe, studyId, deepsId]);

    useEffect(() => {
        if (!deeps || deeps.isCreatedByMe) return;
        let isStale = false;
        const expiredAtMs = new Date(deeps.expiredAt).getTime();
        const delay = Math.max(0, expiredAtMs - REVEAL_LEAD_MS - Date.now());

        const timer = setTimeout(async () => {
            const [detailRes, answersRes] = await Promise.all([
                fetch(
                    `/api/studies/${studyId}/deeps/${deepsId}?awaitReveal=true`,
                ),
                fetch(`/api/studies/${studyId}/deeps/${deepsId}/answers`),
            ]);
            if (isStale) return;
            if (detailRes.ok) {
                const data: DeepsDetailModel = await detailRes.json();
                if (!isStale) setDeeps(data);
            }
            if (answersRes.ok) {
                const data: OtherAnswerModel[] = await answersRes.json();
                if (!isStale) setOtherAnswers(data);
            }
            if (!isStale) setIsExpired(true);
        }, delay);

        return () => {
            isStale = true;
            clearTimeout(timer);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [deeps?.expiredAt, studyId, deepsId]);

    function handleExpire() {
        setIsExpired(true);
    }

    function handleSaved() {
        setIsEditing(false);
        setReloadCount((n) => n + 1);
    }

    if (isEditing) {
        return (
            <div className="flex flex-col h-screen bg-white">
                <EditHeader
                    title="딥스 수정하기"
                    backHref={`/study/${studyId}/quiz/${deepsId}`}
                    onBack={() => setIsEditing(false)}
                />
                <DeepsForm
                    studyId={studyId}
                    deepsId={deepsId}
                    onSaved={handleSaved}
                    onCancel={() => setIsEditing(false)}
                />
            </div>
        );
    }

    if (isLoading || !deeps) {
        if (isSkeletonVisible) {
            return <DeepsDetailSkeleton />;
        }
        return null; // 200ms 미만의 빠른 응답 시 아무것도 그리지 않고 대기 (깜빡임 완벽 방지)
    }

    const leftContent = (
        <>
            <DeepsDescription
                author={deeps.creator?.nickname ?? '알 수 없음'}
                image={deeps.creator?.profileImageUrl}
                description={deeps.description}
            />
            <HintSection
                isExpired={isExpired}
                isCreatedByMe={deeps.isCreatedByMe}
                hint={deeps.hint}
                explanation={deeps.explanation}
            />
        </>
    );

    const otherAnswerCards = (
        <>
            {otherAnswers.map((answer) => (
                <OtherAnswerCard
                    key={answer.answerId}
                    studyId={studyId}
                    deepsId={deepsId}
                    answer={answer}
                    isExpired={isExpired}
                />
            ))}
        </>
    );

    return deeps.isCreatedByMe ? (
        <CreatorDeepsDetail
            deeps={deeps}
            isExpired={isExpired}
            onExpire={handleExpire}
            studyId={studyId}
            onEdit={() => setIsEditing(true)}
            leftContent={leftContent}
            otherAnswerCards={otherAnswerCards}
        />
    ) : (
        <SolverDeepsDetail
            deeps={deeps}
            isExpired={isExpired}
            onExpire={handleExpire}
            studyId={studyId}
            deepsId={deepsId}
            initialAnswer={initialAnswer}
            leftContent={leftContent}
            otherAnswerCards={otherAnswerCards}
        />
    );
}
