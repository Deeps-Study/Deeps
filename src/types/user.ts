export interface UserProfileModel {
    nickname: string;
    profileImageUrl?: string;
    /** 닉네임 컬러 코드(#206). 없거나 모르는 코드면 색 없음 */
    nicknameColor?: string | null;
}

export interface LinkedAccount {
    provider: string;
    email: string;
}

export interface AttendanceDay {
    date: string;
    attended: boolean;
}

/** GET /api/users/me/activity의 하루(KST 날짜, 출제·답변 첫 제출 수) */
export interface ActivityDay {
    date: string;
    count: number;
}

export interface CurrentUserModel {
    id: string;
    nickname: string | null;
    image: string | null;
    /** 닉네임 컬러 코드(#206). 옛 백엔드에는 없다 */
    nicknameColor?: string | null;
    /** 서비스 테마 코드(#207). 옛 백엔드에는 없다 */
    serviceTheme?: string | null;
    accounts: LinkedAccount[];
    attendance: AttendanceDay[];
    /** 보유 코인(#176). 옛 백엔드에는 없다 */
    coinBalance?: number | null;
    /** 프로필 이미지를 바꿀 수 있는지(#190). 옛 백엔드에는 없다 */
    imageEditable?: boolean;
    /** "탐색에 공개"를 받을 수 있는지(#192). 옛 백엔드에는 없다 */
    exploreSupported?: boolean;
    /** 의견함을 볼 수 있는 관리자인지(#224). 옛 백엔드에는 없다 */
    isAdmin?: boolean;
}
