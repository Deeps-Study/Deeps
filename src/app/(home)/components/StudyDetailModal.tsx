'use client';

import { useId } from 'react';
import { useRouter } from 'next/navigation';
import Dialog from '@/components/Dialog';
import { StudyResponse } from '@/types/study';
import {
    AllTags,
    PrivateBadge,
    StudyDescription,
    StudyFacts,
    primaryButtonClass,
    secondaryButtonClass,
} from '@/components/studyParts';

interface StudyDetailModalProps {
    study: StudyResponse;
    onClose: () => void;
}

/* 카드를 누르면 열리는 상세 모달(Figma 원본). 바깥 클릭·Esc로 닫힌다. */
function StudyDetailModal({ study, onClose }: StudyDetailModalProps) {
    const router = useRouter();
    const titleId = useId();

    return (
        <Dialog labelledBy={titleId} onClose={onClose} className="max-w-xl">
            <div className="flex items-start gap-3">
                <h2
                    id={titleId}
                    className="min-w-0 flex-1 text-2xl font-black wrap-anywhere text-foreground-strong"
                >
                    {study.title}
                </h2>
                {study.hasPassword && (
                    <span className="mt-1.5">
                        <PrivateBadge />
                    </span>
                )}
            </div>

            <StudyDescription description={study.description} />
            <AllTags tags={study.tags} />
            <StudyFacts study={study} />

            <div className="mt-6 flex gap-2">
                <button
                    type="button"
                    onClick={onClose}
                    className={`${secondaryButtonClass} flex-1`}
                >
                    닫기
                </button>
                <button
                    type="button"
                    onClick={() => router.push(`/study/${study.id}`)}
                    className={`${primaryButtonClass} flex-1`}
                >
                    입장하기
                </button>
            </div>
        </Dialog>
    );
}

export default StudyDetailModal;
