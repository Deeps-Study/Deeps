'use client';

import { useState } from 'react';
import Link from 'next/link';
import { NARROW_WRAP } from '@/app/my-learning/learningParts';
import { tabLinkClass } from '@/components/studyParts';
import { INBOX_PATH, INBOX_TEXT } from '@/constants/feedback';
import type { InboxCounts, InboxView } from './inboxModel';
import { InboxList } from './InboxList';

const TABS: { view: InboxView; name: string; href: string }[] = [
    { view: 'all', name: INBOX_TEXT.tabAll, href: INBOX_PATH },
    {
        view: 'unread',
        name: INBOX_TEXT.tabUnread,
        href: `${INBOX_PATH}?view=unread`,
    },
];

/* #224 의견함 화면 틀: h1·안 읽은 수, 탭 둘, 목록(docs/onboarding-feedback-design.md 3-1절). */
export function InboxClient({ view }: { view: InboxView }) {
    // 읽기 전이거나 읽지 못했으면 null(수를 지어내지 않는다)
    const [counts, setCounts] = useState<InboxCounts | null>(null);
    // 보고 있는 탭을 다시 누르면 목록을 새로 읽는다("안 읽음"에서 확인한 카드가 빠진다)
    const [reloads, setReloads] = useState(0);

    return (
        <div className={NARROW_WRAP}>
            <h1 className="text-3xl font-black tracking-tight text-foreground-strong md:text-[34px]">
                {INBOX_TEXT.title}
            </h1>
            <p className="mt-2 min-h-6 text-sm leading-6 text-foreground-muted">
                {counts &&
                    (counts.total === 0
                        ? INBOX_TEXT.none
                        : INBOX_TEXT.unread(counts.unchecked))}
            </p>
            <nav
                aria-label={INBOX_TEXT.tabsNav}
                className="mt-6 mb-6 flex gap-1 overflow-x-auto border-b border-border"
            >
                {TABS.map((tab) => {
                    const selected = tab.view === view;
                    return (
                        <Link
                            key={tab.view}
                            href={tab.href}
                            scroll={false}
                            aria-current={selected ? 'page' : undefined}
                            onNavigate={() => {
                                if (selected) setReloads((n) => n + 1);
                            }}
                            className={tabLinkClass(selected)}
                        >
                            {tab.name}
                        </Link>
                    );
                })}
            </nav>
            <InboxList
                key={`${view}-${reloads}`}
                view={view}
                onCounts={setCounts}
                onUnchecked={(unchecked) =>
                    setCounts((prev) => prev && { ...prev, unchecked })
                }
            />
        </div>
    );
}
