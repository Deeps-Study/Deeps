import {
    CrownIcon,
    FlameIcon,
    LightbulbIcon,
    MessageCircleIcon,
    RocketIcon,
    SkullIcon,
    StarIcon,
    TargetIcon,
    TrophyIcon,
} from './icons';

/** 배지 코드별 아이콘(#203, 원본 그대로). 장식이다. */
const BADGE_ICONS: Record<
    string,
    (props: { className?: string }) => React.ReactNode
> = {
    FIRST_STEP: RocketIcon,
    KNOWLEDGE_SHARER: LightbulbIcon,
    PASSION_START: FlameIcon,
    MASTER_OF_PERSISTENCE: FlameIcon,
    QUIZ_MASTER: TrophyIcon,
    SHARPSHOOTER: TargetIcon,
    BEST_TUTOR: StarIcon,
    FEEDBACK_FAIRY: MessageCircleIcon,
    IMPREGNABLE: SkullIcon,
    POLYMATH: CrownIcon,
};

/** 모르는 코드면 그리지 않는다 */
export function BadgeIcon({
    code,
    className,
}: {
    code: string;
    className?: string;
}) {
    const Icon = BADGE_ICONS[code];
    return Icon ? <Icon className={className} /> : null;
}
