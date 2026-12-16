'use client';

import Link from 'next/link';
import { tabLinkClass } from '@/components/studyParts';
import { TAB_ANSWERED, TAB_CREATED, type LearningKind } from './learningModel';
import { NARROW_WRAP } from './learningParts';
import { MyLearningList } from './MyLearningList';

/* #188(3-8) 내 학습 화면 틀: h1·설명, 탭 둘, 탭 목록(docs/stage3-8-design.md 1절). */
export function MyLearningClient({ kind }: { kind: LearningKind }) {
    const tabs: { name: string; kind: LearningKind }[] = [
        { name: TAB_ANSWERED, kind: 'answered' },
        { name: TAB_CREATED, kind: 'created' },
    ];
    return (
        <div className={NARROW_WRAP}>
            <div className="mb-6">
                <h1 className="text-3xl font-black tracking-tight text-foreground-strong md:text-[34px]">
                    내 학습
                </h1>
                <p className="mt-2 text-sm leading-6 break-keep text-foreground-muted">
                    스터디를 나가도 내가 풀거나 낸 문제를 다시 볼 수 있어요.
                </p>
            </div>
            <nav
                aria-label="내 학습 메뉴"
                className="mb-6 flex gap-1 overflow-x-auto border-b border-border"
            >
                {tabs.map((t) => {
                    const selected = t.kind === kind;
                    return (
                        <Link
                            key={t.kind}
                            href={
                                t.kind === 'answered'
                                    ? { pathname: '/my-learning' }
                                    : { pathname: '/my-learning', query: { tab: t.name } }
                            }
                            scroll={false}
                            aria-current={selected ? 'page' : undefined}
                            className={tabLinkClass(selected)}
                        >
                            {t.name}
                        </Link>
                    );
                })}
            </nav>
            <MyLearningList key={kind} kind={kind} />
        </div>
    );
}
