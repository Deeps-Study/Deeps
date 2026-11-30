import Link from 'next/link';
import Icon from '@/ui/Icon/Icon';

interface DeepsDetailHeaderProps {
    title: string;
    backHref: string;
    /** 있으면 같은 주소 안에서 화면만 바꾼다(수정 화면 → 문제 화면). 새 탭 열기는 그대로 둔다. */
    onBack?: () => void;
}

export function DeepsDetailHeader({
    title,
    backHref,
    onBack,
}: DeepsDetailHeaderProps) {
    return (
        <header className="bg-white border-b border-gray-100 flex items-center h-16.5 px-8 shrink-0">
            <Link
                href={backHref}
                onClick={
                    onBack &&
                    ((e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
                            return;
                        e.preventDefault();
                        onBack();
                    })
                }
                className="flex items-center gap-2"
            >
                <Icon name="leftArrow" className="w-6 h-6 text-main-100" />
                <span className="text-2xl font-bold text-main-100">
                    {title}
                </span>
            </Link>
        </header>
    );
}
