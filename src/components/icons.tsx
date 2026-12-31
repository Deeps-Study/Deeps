/* 홈·스터디 화면에서 쓰는 lucide 모양 아이콘(새 의존성 없이 SVG로 그린다). 모두 장식이라 aria-hidden. */

interface IconProps {
    className?: string;
}

function Svg({
    className = 'size-4',
    children,
}: IconProps & { children: React.ReactNode }) {
    return (
        <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`shrink-0 ${className}`}
        >
            {children}
        </svg>
    );
}

export const PlusIcon = (props: IconProps) => (
    <Svg {...props}>
        <path d="M5 12h14" />
        <path d="M12 5v14" />
    </Svg>
);

export const ArrowRightIcon = (props: IconProps) => (
    <Svg {...props}>
        <path d="M5 12h14" />
        <path d="m12 5 7 7-7 7" />
    </Svg>
);

export const CalendarDaysIcon = (props: IconProps) => (
    <Svg {...props}>
        <path d="M8 2v4" />
        <path d="M16 2v4" />
        <rect width="18" height="18" x="3" y="4" rx="2" />
        <path d="M3 10h18" />
        <path d="M8 14h.01" />
        <path d="M12 14h.01" />
        <path d="M16 14h.01" />
        <path d="M8 18h.01" />
        <path d="M12 18h.01" />
        <path d="M16 18h.01" />
    </Svg>
);

export const UsersIcon = (props: IconProps) => (
    <Svg {...props}>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </Svg>
);

export const LockIcon = (props: IconProps) => (
    <Svg {...props}>
        <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </Svg>
);

// 목록 결과 아이콘은 lucide 이름 class(lucide-x·lucide-check)로도 구분한다(#170).
export const XIcon = ({ className = 'size-4' }: IconProps) => (
    <Svg className={`lucide-x ${className}`}>
        <path d="M18 6 6 18" />
        <path d="m6 6 12 12" />
    </Svg>
);

export const ChevronLeftIcon = (props: IconProps) => (
    <Svg {...props}>
        <path d="m15 18-6-6 6-6" />
    </Svg>
);

export const ChevronRightIcon = (props: IconProps) => (
    <Svg {...props}>
        <path d="m9 18 6-6-6-6" />
    </Svg>
);

export const ChevronDownIcon = (props: IconProps) => (
    <Svg {...props}>
        <path d="m6 9 6 6 6-6" />
    </Svg>
);

export const ArrowLeftIcon = (props: IconProps) => (
    <Svg {...props}>
        <path d="m12 19-7-7 7-7" />
        <path d="M19 12H5" />
    </Svg>
);

export const ClipboardCheckIcon = (props: IconProps) => (
    <Svg {...props}>
        <rect width="8" height="4" x="8" y="2" rx="1" ry="1" />
        <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
        <path d="m9 14 2 2 4-4" />
    </Svg>
);

export const CopyIcon = (props: IconProps) => (
    <Svg {...props}>
        <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
        <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
    </Svg>
);

export const LogOutIcon = (props: IconProps) => (
    <Svg {...props}>
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <path d="m16 17 5-5-5-5" />
        <path d="M21 12H9" />
    </Svg>
);

export const CheckIcon = ({ className = 'size-4' }: IconProps) => (
    <Svg className={`lucide-check ${className}`}>
        <path d="M20 6 9 17l-5-5" />
    </Svg>
);

export const Trash2Icon = (props: IconProps) => (
    <Svg {...props}>
        <path d="M3 6h18" />
        <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
        <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
        <path d="M10 11v6" />
        <path d="M14 11v6" />
    </Svg>
);

export const Clock3Icon = (props: IconProps) => (
    <Svg {...props}>
        <circle cx="12" cy="12" r="10" />
        <path d="M12 6v6h4" />
    </Svg>
);

export const PencilLineIcon = (props: IconProps) => (
    <Svg {...props}>
        <path d="M12 20h9" />
        <path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z" />
        <path d="m15 5 3 3" />
    </Svg>
);

export const ThumbsUpIcon = (props: IconProps) => (
    <Svg {...props}>
        <path d="M7 10v12" />
        <path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
    </Svg>
);

// #183 풀이 탭 "댓글 N개 보기"(lucide message-square)
export const MessageSquareIcon = (props: IconProps) => (
    <Svg {...props}>
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </Svg>
);

// #224 의견함(lucide-inbox)
export const InboxIcon = (props: IconProps) => (
    <Svg {...props}>
        <path d="M22 12h-6l-2 3h-4l-2-3H2" />
        <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
    </Svg>
);

export const LightbulbIcon = (props: IconProps) => (
    <Svg {...props}>
        <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
        <path d="M9 18h6" />
        <path d="M10 22h4" />
    </Svg>
);

// #176 코인 배지·사이드바 퀘스트 안내(lucide-coins)
export const CoinsIcon = (props: IconProps) => (
    <Svg {...props}>
        <circle cx="8" cy="8" r="6" />
        <path d="M18.09 10.37A6 6 0 1 1 10.34 18" />
        <path d="M7 6h1v4" />
        <path d="m16.71 13.88.7.71-2.82 2.82" />
    </Svg>
);

// #176 월간 퀘스트 도움말(lucide-circle-help)
export const CircleHelpIcon = (props: IconProps) => (
    <Svg {...props}>
        <circle cx="12" cy="12" r="10" />
        <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
        <path d="M12 17h.01" />
    </Svg>
);

// #190 프로필 이미지 바꾸기(lucide-image-plus)
export const ImagePlusIcon = (props: IconProps) => (
    <Svg {...props}>
        <path d="M16 5h6" />
        <path d="M19 2v6" />
        <path d="M21 11.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7.5" />
        <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
        <circle cx="9" cy="9" r="2" />
    </Svg>
);

// #192 탐색 메뉴·검색칸(lucide-search)
export const SearchIcon = (props: IconProps) => (
    <Svg {...props}>
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
    </Svg>
);

// #190 올리는 중(lucide-loader-circle)
export const LoaderCircleIcon = (props: IconProps) => (
    <Svg {...props}>
        <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </Svg>
);

/* #203 연속 학습·배지(lucide 모양) */
export const FlameIcon = (props: IconProps) => (
    <Svg {...props}>
        <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
    </Svg>
);

export const PinIcon = (props: IconProps) => (
    <Svg {...props}>
        <path d="M12 17v5" />
        <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
    </Svg>
);

export const RocketIcon = (props: IconProps) => (
    <Svg {...props}>
        <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" />
        <path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" />
        <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0" />
        <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" />
    </Svg>
);

export const TrophyIcon = (props: IconProps) => (
    <Svg {...props}>
        <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
        <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
        <path d="M4 22h16" />
        <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
        <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
        <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
    </Svg>
);

export const TargetIcon = (props: IconProps) => (
    <Svg {...props}>
        <circle cx="12" cy="12" r="10" />
        <circle cx="12" cy="12" r="6" />
        <circle cx="12" cy="12" r="2" />
    </Svg>
);

export const StarIcon = (props: IconProps) => (
    <Svg {...props}>
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </Svg>
);

export const MessageCircleIcon = (props: IconProps) => (
    <Svg {...props}>
        <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
    </Svg>
);

export const SkullIcon = (props: IconProps) => (
    <Svg {...props}>
        <path d="m12.5 17-.5-1-.5 1h1z" />
        <path d="M15 22a1 1 0 0 0 1-1v-1a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20v1a1 1 0 0 0 1 1z" />
        <circle cx="15" cy="12" r="1" />
        <circle cx="9" cy="12" r="1" />
    </Svg>
);

export const CrownIcon = (props: IconProps) => (
    <Svg {...props}>
        <path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z" />
        <path d="M5 21h14" />
    </Svg>
);
