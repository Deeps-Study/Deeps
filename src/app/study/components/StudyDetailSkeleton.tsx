const block = 'animate-pulse rounded-lg bg-surface-muted motion-reduce:animate-none';

/* 스터디 페이지 불러오는 중: 상단·탭·본문·추천 랭킹과 같은 틀 */
export default function StudyDetailSkeleton() {
    return (
        <div
            aria-busy="true"
            className="mx-auto w-full max-w-[1400px] px-4 py-8 md:px-8 md:py-10"
        >
            <span className="sr-only">불러오는 중</span>
            <div className="mb-6">
                <div className={`${block} mb-4 h-4 w-20`} />
                <div className={`${block} h-9 w-2/3 max-w-md`} />
                <div className="mt-3 flex gap-2">
                    <div className={`${block} h-6 w-16`} />
                    <div className={`${block} h-6 w-20`} />
                </div>
                <div className={`${block} mt-3 h-5 w-52`} />
            </div>
            <div className="mb-6 flex gap-1 border-b border-border pb-3">
                <div className={`${block} h-6 w-14`} />
                <div className={`${block} h-6 w-14`} />
            </div>
            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
                <div className="space-y-6">
                    <div className={`${block} h-24 w-full rounded-2xl`} />
                    <div className={`${block} h-64 w-full rounded-2xl`} />
                </div>
                <div className={`${block} h-56 w-full rounded-2xl`} />
            </div>
        </div>
    );
}
