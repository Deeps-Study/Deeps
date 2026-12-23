export interface StudyResponse {
    id: string;
    title: string;
    description?: string | null;
    rule?: string;
    status: 'BEFORE_START' | 'IN_PROGRESS' | 'ENDED';
    startDate: string;
    endDate: string;
    currentMemberCount: number;
    maxMemberCount: number;
    tags: string[];
    hasPassword: boolean;
    hostId?: string;
    isHost?: boolean;
    /** 탐색에 공개(#192). 스터디 상세에만 있고 옛 백엔드에는 없다 */
    exploreVisible?: boolean;
}

export function mapServerStatusToUI(
    status: StudyResponse['status'],
): 'before' | 'ing' | 'end' {
    const statusMap: Record<StudyResponse['status'], 'before' | 'ing' | 'end'> =
        {
            BEFORE_START: 'before',
            IN_PROGRESS: 'ing',
            ENDED: 'end',
        };
    return statusMap[status] ?? 'before';
}

export interface ActivityLog {
    date: string;
    deepsCreatedCount: number;
    answersSolvedCount: number;
}

export interface StudyMemberResponse {
    id: string;
    nickname: string;
    profileImageUrl: string;
    /** 닉네임 컬러 코드(#206). 옛 백엔드에는 없다 */
    nicknameColor?: string | null;
    isHost: boolean;
    totalLikesReceived: number;
    activityLogs: ActivityLog[];
    /** 대표 배지(#203). 없으면 null·필드 없음 */
    pinnedBadge?: { code: string; name: string } | null;
}
