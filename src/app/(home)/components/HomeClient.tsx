'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import StudyCard from './StudyCard';
import StudyDetailModal from './StudyDetailModal';
import StudyJoinModal from './StudyJoinModal';
import WeeklyReportBanner from './WeeklyReportBanner';
import { ChevronRightIcon, PlusIcon } from '@/components/icons';
import { primaryButtonClass, secondaryButtonClass } from '@/components/studyParts';
import { useCreateStudyModal } from '../CreateStudyModalContext';
import { StudyResponse, mapServerStatusToUI } from '@/types/study';
import { triggerAlertModal } from '@/utils/alertModalStore';

interface HomeClientProps {
    initialStudies: StudyResponse[];
    studiesStatus: number;
    initialPreviewStudy: StudyResponse | null;
    previewStatus?: number;
    joinStudyId?: string;
}

/** 진행 중 섹션에 보이는 최대 카드 수 */
const MAX_ACTIVE_CARDS = 4;

function SectionHeader({
    id,
    title,
    description,
    action,
}: {
    id: string;
    title: string;
    description?: string;
    /** 제목 줄 오른쪽(640px 미만은 설명 아래)에 둘 것 */
    action?: React.ReactNode;
}) {
    return (
        <div className="mb-4 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
                <h2 id={id} className="text-xl font-black text-foreground">
                    {title}
                </h2>
                {description && (
                    <p className="mt-1 text-sm text-foreground-muted">
                        {description}
                    </p>
                )}
            </div>
            {action}
        </div>
    );
}

export default function HomeClient({
    initialStudies,
    studiesStatus,
    initialPreviewStudy,
    previewStatus,
    joinStudyId,
}: HomeClientProps) {
    const { requestCreate } = useCreateStudyModal();
    const router = useRouter();
    const pathname = usePathname();

    const [selectedStudy, setSelectedStudy] = useState<StudyResponse | null>(
        null,
    );
    const [previewStudy, setPreviewStudy] = useState<StudyResponse | null>(
        initialPreviewStudy,
    );

    // 1. 내 스터디 조회 에러 모달 핸들링
    useEffect(() => {
        if (studiesStatus === 200) return;

        switch (studiesStatus) {
            case 403:
                triggerAlertModal({
                    title: '접근 권한 없음',
                    message: '스터디 목록을 조회할 권한이 없습니다.',
                });
                break;
            case 401:
                triggerAlertModal({
                    title: '토큰 없음',
                    message: '스터디 목록을 조회할 권한이 없습니다.',
                });
                break;
            case 404:
                triggerAlertModal({
                    title: '조회 실패',
                    message: '요청하신 스터디 정보를 찾을 수 없습니다.',
                });
                break;
            case 500:
                triggerAlertModal({
                    title: '서버 오류',
                    message:
                        '서버 내부 문제로 스터디 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.',
                });
                break;
            default:
                triggerAlertModal({
                    title: '오류 발생',
                    message: '스터디 목록을 불러오는 중 문제가 발생했습니다.',
                });
                break;
        }
    }, [studiesStatus]);

    // 2. 초대 스터디 미리보기 에러 모달 핸들링
    useEffect(() => {
        if (!joinStudyId || !previewStatus || previewStatus === 200) return;

        if (previewStatus === 404) {
            triggerAlertModal({
                title: '초대 링크 오류',
                message: '존재하지 않거나 삭제된 스터디의 초대 링크입니다.',
            });
        } else {
            triggerAlertModal({
                title: '초대 정보 오류',
                message: '초대 스터디 정보를 불러올 수 없습니다.',
            });
        }
    }, [joinStudyId, previewStatus]);

    const handleCloseJoin = () => {
        setPreviewStudy(null);
        router.replace(pathname, { scroll: false });
    };

    // 날짜 상태는 백엔드 status(기존 방식). 시작 전은 진행 중 섹션에 함께 둔다.
    // 순서는 백엔드가 준 최근 참여 순서 그대로다(다시 정렬하지 않는다, #168).
    const activeStudies = initialStudies
        .filter((study) => mapServerStatusToUI(study.status) !== 'end')
        .slice(0, MAX_ACTIVE_CARDS);
    const endedStudies = initialStudies.filter(
        (study) => mapServerStatusToUI(study.status) === 'end',
    );

    return (
        <div className="mx-auto w-full max-w-[1280px] px-4 py-8 md:px-8 md:py-10">
            <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <h1 className="text-3xl font-black tracking-tight text-foreground-strong md:text-[34px]">
                    오늘도 깊이 공부해볼까요?
                </h1>
                <button
                    type="button"
                    data-guide-target="create"
                    onClick={requestCreate}
                    className={`${primaryButtonClass} shrink-0 self-start sm:self-auto`}
                >
                    <PlusIcon />
                    스터디 만들기
                </button>
            </div>

            <WeeklyReportBanner />

            <section aria-labelledby="home-active-studies">
                <SectionHeader
                    id="home-active-studies"
                    title="진행 중인 스터디"
                    description="최근 참여한 순서로 보여드려요."
                    action={
                        <Link
                            href="/explore"
                            data-guide-target="explore-home"
                            className={`${secondaryButtonClass} shrink-0`}
                        >
                            다른 스터디 둘러보기
                            <ChevronRightIcon className="size-4" />
                        </Link>
                    }
                />
                {activeStudies.length > 0 ? (
                    <div className="grid gap-4 xl:grid-cols-2">
                        {activeStudies.map((study) => (
                            <StudyCard
                                key={study.id}
                                study={study}
                                onOpen={() => setSelectedStudy(study)}
                            />
                        ))}
                    </div>
                ) : (
                    studiesStatus === 200 && (
                        <div className="rounded-2xl border border-dashed border-border p-8 text-center">
                            <p className="font-bold text-foreground-muted">
                                진행 중인 스터디가 없어요.
                            </p>
                        </div>
                    )
                )}
            </section>

            {endedStudies.length > 0 && (
                <section aria-labelledby="home-ended-studies" className="mt-10">
                    <SectionHeader
                        id="home-ended-studies"
                        title="종료된 스터디"
                        description="지난 학습 기록은 계속 확인할 수 있어요."
                    />
                    <div className="grid gap-4 xl:grid-cols-2">
                        {endedStudies.map((study) => (
                            <StudyCard
                                key={study.id}
                                study={study}
                                onOpen={() => setSelectedStudy(study)}
                            />
                        ))}
                    </div>
                </section>
            )}

            {selectedStudy && (
                <StudyDetailModal
                    study={selectedStudy}
                    onClose={() => setSelectedStudy(null)}
                />
            )}

            {previewStudy && joinStudyId && (
                <StudyJoinModal study={previewStudy} onClose={handleCloseJoin} />
            )}
        </div>
    );
}
