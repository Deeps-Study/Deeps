/* 홈에서 쓰는 lucide 모양 아이콘(새 의존성 없이 SVG로 그린다). 모두 장식이라 aria-hidden. */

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

export const XIcon = (props: IconProps) => (
    <Svg {...props}>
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
