'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import cn from 'classnames';
import type { StudyResponse, StudyMemberResponse } from '@/types/study';
import type { DeepsItemResponse } from '@/types/deeps';
import { MonthlyQuestCard } from '@/components/coinParts';
import { LockIcon } from '@/components/icons';
import { useNow } from '@/hooks/useNow';
import { triggerAlertModal } from '@/utils/alertModalStore';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import { triggerToast } from '@/utils/toastStore';
import StudyHeader from './StudyHeader';
import RulesModal from './RulesModal';
import ExitStudyModal from './ExitStudyModal';
import StudyRanking from './StudyRanking';
import StudySettings, { type StudyInfoChanges } from './StudySettings';
import StudyMembers from './StudyMembers';
import { StudySolutions } from './StudySolutions';
import {
    OngoingQuizzes,
    PastQuizzes,
    SubmissionBanner,
} from './StudyQuizzes';

interface StudyClientProps {
    studyId: string;
    initialStudyDetail: StudyResponse | null;
    detailStatus: number;
    initialMembers: StudyMemberResponse[];
    /** 멤버 목록을 불러오지 못했는지(설정 탭 멤버 관리에 안내) */
    membersFailed?: boolean;
    initialDeepsList: DeepsItemResponse[];
}

/** 탭 이름이 곧 주소의 tab 값이다. 개요는 쿼리가 없다. */
type Tab = '개요' | '문제' | '풀이' | '설정';

const LEFT_TOAST = '스터디를 탈퇴했습니다.';

async function failureMessage(res: Response, fallback: string) {
    const data = await res.json().catch(() => null);
    return typeof data?.message === 'string' && data.message
        ? data.message
        : fallback;
}

export default function StudyClient({
    studyId,
    initialStudyDetail,
    detailStatus,
    initialMembers,
    membersFailed = false,
    initialDeepsList,
}: StudyClientProps) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const now = useNow();

    const [studyDetail, setStudyDetail] = useState<StudyResponse | null>(
        initialStudyDetail,
    );
    const [members, setMembers] =
        useState<StudyMemberResponse[]>(initialMembers);
    const deepsList = initialDeepsList;
    const [modal, setModal] = useState<'rules' | 'exit' | null>(null);

    // 나간 뒤 홈 화면이 그려질 때(이 화면이 사라질 때) 토스트를 띄운다.
    // 이동 전에 띄우면 느린 환경에서 홈이 뜨기 전에 사라질 수 있다.
    const leftRef = useRef(false);
    useEffect(() => {
        const left = leftRef;
        return () => {
            if (left.current) triggerToast(LEFT_TOAST);
        };
    }, []);

    // 접근 권한이 없거나 없는 스터디면 안내 후 홈으로 간다.
    useEffect(() => {
        if (detailStatus === 200) return;

        if (detailStatus === 403) {
            triggerAlertModal({
                title: '접근 제한',
                message: '해당 스터디의 멤버만 접근할 수 있습니다.',
                onConfirm: () => router.replace('/'),
            });
            return;
        }

        if (detailStatus === 404) {
            triggerAlertModal({
                title: '조회 실패',
                message: '존재하지 않거나 삭제된 스터디입니다.',
                onConfirm: () => router.replace('/'),
            });
            return;
        }

        triggerAlertModal({
            title: '오류 발생',
            message: '스터디 정보를 불러오는 중 문제가 발생했습니다.',
        });
    }, [detailStatus, router]);

    if (!studyDetail) {
        return (
            <div className="flex h-96 w-full items-center justify-center text-sm text-foreground-muted">
                스터디 정보를 불러오지 못했어요.
            </div>
        );
    }

    const isHost = Boolean(studyDetail.isHost);
    const rawTab = searchParams.get('tab');
    // 설정 탭은 방장에게만. 방장이 아니면 ?tab=설정을 열어도 개요다.
    const tab: Tab =
        rawTab === '문제' || rawTab === '풀이'
            ? rawTab
            : rawTab === '설정' && isHost
              ? '설정'
              : '개요';
    // #183: 풀이 탭은 모든 멤버에게
    const tabs: Tab[] = isHost
        ? ['개요', '문제', '풀이', '설정']
        : ['개요', '문제', '풀이'];

    const candidates = isHost
        ? members.filter((m) => !m.isHost && m.id !== studyDetail.hostId)
        : [];

    const goBack = () => {
        // 새 탭에서 바로 연 경우처럼 돌아갈 기록이 없으면 홈으로 간다.
        if (window.history.length > 1) router.back();
        else router.push('/');
    };

    const share = async () => {
        const inviteUrl = `${window.location.origin}/?joinStudy=${studyId}`;
        try {
            await navigator.clipboard.writeText(inviteUrl);
            triggerToast('스터디 초대 링크가 클립보드에 복사되었습니다.');
        } catch {
            triggerToast('초대 링크를 복사하지 못했어요. 다시 시도해 주세요.');
        }
    };

    const saveRule = async (rule: string) => {
        const res = await fetch(`/api/studies/${studyId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rule }),
        });
        if (res.status === 401) {
            triggerSessionExpired();
            throw new Error('로그인이 필요해요.');
        }
        if (!res.ok) {
            throw new Error(
                await failureMessage(
                    res,
                    '규칙을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.',
                ),
            );
        }
        setStudyDetail((prev) => (prev ? { ...prev, rule } : prev));
    };

    const exitStudy = async (nextHostId?: string) => {
        const res = await fetch(`/api/studies/${studyId}/members/me`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: nextHostId ? JSON.stringify({ nextHostId }) : undefined,
        });
        if (res.status === 401) {
            triggerSessionExpired();
            throw new Error('로그인이 필요해요.');
        }
        if (!res.ok) {
            throw new Error(
                await failureMessage(
                    res,
                    '스터디를 나가지 못했어요. 잠시 후 다시 시도해 주세요.',
                ),
            );
        }
        leftRef.current = true;
        router.push('/');
    };

    /** 설정 탭 요청. 401이면 세션 만료 처리, 실패하면 보일 문구를 던진다. */
    const send = async (
        url: string,
        init: RequestInit,
        fallback: string,
    ): Promise<Response> => {
        const res = await fetch(url, {
            ...init,
            headers: { 'Content-Type': 'application/json' },
        });
        if (res.status === 401) {
            triggerSessionExpired();
            throw new Error('로그인이 필요해요.');
        }
        if (!res.ok) throw new Error(await failureMessage(res, fallback));
        return res;
    };

    const saveInfo = async (changes: StudyInfoChanges) => {
        await send(
            `/api/studies/${studyId}`,
            { method: 'PATCH', body: JSON.stringify(changes) },
            '스터디 정보를 수정하지 못했어요. 잠시 후 다시 시도해 주세요.',
        );
        setStudyDetail((prev) => (prev ? { ...prev, ...changes } : prev));
        triggerToast('변경사항을 저장했어요.');
    };

    const delegateHost = async (member: StudyMemberResponse) => {
        await send(
            `/api/studies/${studyId}/host`,
            { method: 'PATCH', body: JSON.stringify({ nextHostId: member.id }) },
            '방장 권한을 위임하지 못했어요. 잠시 후 다시 시도해 주세요.',
        );
        // 이제 방장이 아니므로 설정 탭이 사라지고 개요로 간다.
        setStudyDetail((prev) =>
            prev ? { ...prev, isHost: false, hostId: member.id } : prev,
        );
        setMembers((prev) =>
            prev.map((m) => ({ ...m, isHost: m.id === member.id })),
        );
        router.replace(`/study/${studyId}`, { scroll: false });
        triggerToast('방장 권한을 위임했어요.');
    };

    const kickMember = async (member: StudyMemberResponse) => {
        await send(
            `/api/studies/${studyId}/members/${encodeURIComponent(member.id)}`,
            { method: 'DELETE' },
            '멤버를 내보내지 못했어요. 잠시 후 다시 시도해 주세요.',
        );
        setMembers((prev) => prev.filter((m) => m.id !== member.id));
        setStudyDetail((prev) =>
            prev
                ? {
                      ...prev,
                      currentMemberCount: Math.max(
                          1,
                          prev.currentMemberCount - 1,
                      ),
                  }
                : prev,
        );
        triggerToast(`${member.nickname}님을 내보냈어요.`);
    };

    const tabHref = (name: Tab) =>
        name === '개요'
            ? `/study/${studyId}`
            : { pathname: `/study/${studyId}`, query: { tab: name } };

    return (
        <div className="mx-auto w-full max-w-[1400px] px-4 py-8 md:px-8 md:py-10">
            <StudyHeader
                study={studyDetail}
                onBack={goBack}
                onRules={() => setModal('rules')}
                onShare={share}
                onExit={() => setModal('exit')}
            />

            <nav
                aria-label="스터디 메뉴"
                className="mb-6 flex gap-1 overflow-x-auto border-b border-border"
            >
                {tabs.map((name) => {
                    const selected = tab === name;
                    return (
                        <Link
                            key={name}
                            href={tabHref(name)}
                            scroll={false}
                            aria-current={selected ? 'page' : undefined}
                            className={cn(
                                // 640px 미만은 좌우 16px: 폭 320px에서도 방장 탭 넷이 한 줄(#183)
                                'relative flex shrink-0 items-center gap-1.5 px-4 py-3.5 text-sm font-extrabold sm:px-5',
                                selected
                                    ? 'text-primary-strong after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary'
                                    : 'text-foreground-subtle hover:text-foreground-label',
                            )}
                        >
                            {name}
                            {name === '설정' && <LockIcon className="size-3.5" />}
                        </Link>
                    );
                })}
            </nav>

            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
                <div className="min-w-0">
                    {tab === '개요' && (
                        <div className="space-y-6">
                            <SubmissionBanner
                                studyId={studyId}
                                status={studyDetail.status}
                                quizzes={deepsList}
                                now={now}
                            />
                            <OngoingQuizzes
                                studyId={studyId}
                                quizzes={deepsList}
                                now={now}
                            />
                        </div>
                    )}
                    {tab === '문제' && (
                        <div className="space-y-5">
                            <OngoingQuizzes
                                studyId={studyId}
                                quizzes={deepsList}
                                now={now}
                            />
                            <PastQuizzes
                                studyId={studyId}
                                study={studyDetail}
                                quizzes={deepsList}
                                now={now}
                            />
                        </div>
                    )}
                    {tab === '풀이' && <StudySolutions studyId={studyId} />}
                    {tab === '설정' && (
                        <div className="space-y-5">
                            <StudySettings
                                study={studyDetail}
                                onSave={saveInfo}
                            />
                            <StudyMembers
                                members={members}
                                hostId={studyDetail.hostId}
                                loadFailed={membersFailed}
                                onDelegate={delegateHost}
                                onKick={kickMember}
                            />
                        </div>
                    )}
                </div>
                <aside className="space-y-4">
                    <MonthlyQuestCard />
                    <StudyRanking members={members} />
                </aside>
            </div>

            {modal === 'rules' && (
                <RulesModal
                    rule={studyDetail.rule}
                    isHost={isHost}
                    onClose={() => setModal(null)}
                    onSave={saveRule}
                />
            )}

            {modal === 'exit' && (
                <ExitStudyModal
                    isHost={isHost}
                    memberCount={studyDetail.currentMemberCount ?? members.length}
                    candidates={candidates}
                    onClose={() => setModal(null)}
                    onConfirm={exitStudy}
                />
            )}
        </div>
    );
}
