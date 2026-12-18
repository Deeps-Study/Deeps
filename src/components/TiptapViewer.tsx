'use client';

import { useMemo, useSyncExternalStore } from 'react';
import 'highlight.js/styles/monokai-sublime.css';

import cn from 'classnames';
import hljs from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import python from 'highlight.js/lib/languages/python';
import java from 'highlight.js/lib/languages/java';
import c from 'highlight.js/lib/languages/c';
import cpp from 'highlight.js/lib/languages/cpp';
import swift from 'highlight.js/lib/languages/swift';
import kotlin from 'highlight.js/lib/languages/kotlin';
import { sanitizeHtml } from '@/utils/editor';

hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('python', python);
hljs.registerLanguage('java', java);
hljs.registerLanguage('c', c);
hljs.registerLanguage('cpp', cpp);
hljs.registerLanguage('swift', swift);
hljs.registerLanguage('kotlin', kotlin);

const subscribe = () => () => {};

interface TiptapViewerProps {
    html: string;
    className?: string;
}

export function TiptapViewer({ html, className }: TiptapViewerProps) {
    // 서버 렌더와 hydration 첫 렌더에서는 false다.
    const isHydrated = useSyncExternalStore(
        subscribe,
        () => true,
        () => false,
    );

    const processedHtml = useMemo(() => {
        const sanitizedHtml = sanitizeHtml(html);
        if (!isHydrated) return sanitizedHtml;

        const div = document.createElement('div');
        div.innerHTML = sanitizedHtml;
        div.querySelectorAll<HTMLElement>('pre code').forEach((block) => {
            hljs.highlightElement(block);
        });
        return div.innerHTML;
    }, [html, isHydrated]);

    return (
        <div
            className={cn(
                'prose prose-sm max-w-none',
                // 주소처럼 빈칸 없는 긴 글도 줄을 바꾼다(#188). 코드 블록은 white-space: pre라 그대로 가로 스크롤
                'break-words',
                // 글 색은 감싼 요소의 색을 따른다(자리별 디자인 값, #158 6단계).
                '[--tw-prose-body:currentColor]',
                // 코드 블록(#158 6단계 질문 5, 8단계 Figma .prose-box pre): 문제 화면의 모든 보기에 같은 모양
                '[&_pre]:mt-5 [&_pre]:rounded-2xl [&_pre]:bg-inverse! [&_pre]:p-5 [&_pre]:font-mono [&_pre]:text-xs/6 [&_pre]:text-primary-border!',
                '[&_.tiptap_p]:my-[0.2em]',
                '[&_.tiptap_h1]:my-[0.5em] [&_.tiptap_h2]:my-[0.5em] [&_.tiptap_h3]:my-[0.5em]',
                '[&_.tiptap_h4]:my-[0.5em] [&_.tiptap_h5]:my-[0.5em] [&_.tiptap_h6]:my-[0.5em]',
                '[&_.tiptap>:first-child]:mt-0 [&_.tiptap>:last-child]:mb-0',
                '[&_.tiptap_img]:rounded-lg [&_.tiptap_img]:my-3 [&_.tiptap_img]:max-w-full [&_.tiptap_img]:block',
                className,
            )}
        >
            <div
                className="tiptap"
                dangerouslySetInnerHTML={{ __html: processedHtml }}
            />
        </div>
    );
}
