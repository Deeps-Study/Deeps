'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { applyCoinReward, type RewardToast } from '@/utils/coinStore';
import { triggerToast } from '@/utils/toastStore';
import {
    CreateQuizForm,
    QUIZ_CREATED_TOAST,
    type CreateBlock,
} from './DeepsForm';

export default function CreateQuizClient({
    studyId,
    block,
    studyEndDate,
}: {
    studyId: string;
    block: CreateBlock;
    studyEndDate?: string;
}) {
    const router = useRouter();
    const studyHref = `/study/${encodeURIComponent(studyId)}`;

    // 출제에 성공하면 스터디 페이지가 그려질 때(이 화면이 사라질 때) 토스트를 띄운다.
    // 이동 전에 띄우면 느린 환경에서 스터디 페이지가 뜨기 전에 사라질 수 있다.
    // 응답에 출제 보상이 있으면(#176) 보상 글(퀘스트 단계를 채웠으면 두 문장, 4초)로 바꾼다.
    const createdRef = useRef<RewardToast | null>(null);
    useEffect(() => {
        const created = createdRef;
        return () => {
            if (created.current) {
                triggerToast(created.current.message, {
                    long: created.current.long,
                });
            }
        };
    }, []);

    const goBack = () => {
        // 새 탭에서 바로 연 경우처럼 돌아갈 기록이 없으면 그 스터디로 간다.
        if (window.history.length > 1) router.back();
        else router.push(studyHref);
    };

    return (
        <CreateQuizForm
            studyId={studyId}
            block={block}
            studyEndDate={studyEndDate}
            onBack={goBack}
            onRetry={() => router.refresh()}
            onCreated={(data) => {
                // 헤더 잔액·퀘스트 진행 수는 바로 바꾼다.
                createdRef.current = applyCoinReward('CREATE', data) ?? {
                    message: QUIZ_CREATED_TOAST,
                    long: false,
                };
                router.replace(studyHref);
            }}
        />
    );
}
