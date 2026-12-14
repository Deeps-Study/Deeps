import cn from 'classnames';
import { cardClass } from '@/app/study/components/StudyQuizzes';
import { CoinBadge } from '@/components/coinParts';
import { Avatar } from '@/components/studyParts';

interface ProfileCardProps {
    nickname: string;
    imageUrl: string | null;
    /** 연동 계정 첫 번째의 이메일. 없으면 줄을 두지 않는다. */
    email?: string;
    /** 보유 코인(#176). null이면 배지를 두지 않는다. */
    coinBalance?: number | null;
}

export function ProfileCard({
    nickname,
    imageUrl,
    email,
    coinBalance = null,
}: ProfileCardProps) {
    return (
        <section className={cn(cardClass, 'p-6 text-center')}>
            <div className="relative mx-auto w-fit">
                <Avatar nickname={nickname} imageUrl={imageUrl} size="lg" />
            </div>
            <h2 className="mt-4 text-lg font-black break-all text-foreground-body">
                {nickname}
            </h2>
            {email && (
                <p className="mt-1 text-xs break-all text-foreground-subtle">
                    {email}
                </p>
            )}
            {coinBalance !== null && (
                <div className="mt-5">
                    {/* 화면 읽기 도구에는 "보유 N 코인"으로 읽힌다 */}
                    <span className="sr-only">보유 </span>
                    <CoinBadge balance={coinBalance} size="lg" />
                </div>
            )}
        </section>
    );
}
