'use client';

import { useState } from 'react';
import Icon from '@/ui/Icon/Icon';

interface LinkPopoverProps {
    initialUrl: string;
    onApply: (url: string) => void;
    onClose: () => void;
}

export function LinkPopover({
    initialUrl,
    onApply,
    onClose,
}: LinkPopoverProps) {
    const [url, setUrl] = useState(initialUrl);

    function handleKeyDown(e: React.KeyboardEvent) {
        if (e.key === 'Enter') {
            e.preventDefault();
            onApply(url);
        }
        if (e.key === 'Escape') onClose();
    }

    return (
        <>
            <div className="fixed inset-0 z-40" onClick={onClose} />
            {/* 폭이 좁은 편집기(풀이자 aside 등)에서도 바깥 상자(overflow-hidden)에 잘리지 않게 상자 폭을 넘지 않는다 */}
            <div className="absolute top-full right-0 mt-1 z-50 flex w-65 max-w-full items-center gap-2 bg-surface border border-border-input rounded-lg px-3 py-2 shadow-sm">
                <Icon name="link" className="w-4 h-4 text-foreground-muted shrink-0" />
                <input
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="링크를 입력하세요"
                    className="min-w-0 flex-1 text-sm font-medium text-foreground-body placeholder:text-foreground-placeholder outline-none"
                    autoFocus
                />
                <button
                    type="button"
                    onClick={() => onApply(url)}
                    className="text-xs font-bold text-primary-strong whitespace-nowrap shrink-0 transition-colors hover:text-primary-hover hover:cursor-pointer"
                >
                    확인
                </button>
            </div>
        </>
    );
}
