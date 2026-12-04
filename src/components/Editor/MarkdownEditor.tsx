'use client';

import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import python from 'highlight.js/lib/languages/python';
import java from 'highlight.js/lib/languages/java';
import c from 'highlight.js/lib/languages/c';
import cpp from 'highlight.js/lib/languages/cpp';
import swift from 'highlight.js/lib/languages/swift';
import kotlin from 'highlight.js/lib/languages/kotlin';

import { createLowlight } from 'lowlight';
import 'highlight.js/styles/monokai-sublime.css';
import Placeholder from '@tiptap/extension-placeholder';
import { ImageWithSize } from './ImageWithSize';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { useState, useRef, useEffect, memo } from 'react';
import cn from 'classnames';
import { EditorToolbar } from './EditorToolbar';
import { ImageUploadExtension } from './ImageUploadExtension';
import { hastToHtml, type HastNode } from './hastToHtml';
import {
    uploadDeepsImage,
    DEEPS_IMAGE_UPLOAD_GUIDE,
} from '@/utils/uploadDeepsImage';
import { triggerAlertModal } from '@/utils/alertModalStore';
import { sanitizeHtml } from '@/utils/editor';

interface MarkdownEditorProps {
    studyId: string;
    placeholder?: string;
    className?: string;
    initialContent?: string;
    onChange?: (html: string) => void;
    /** 편집 영역(contenteditable)의 이름이 되는 라벨 요소 id */
    labelledBy?: string;
    /** 필수 입력이면 편집 영역에 aria-required */
    required?: boolean;
    /** 편집 본문에 더할 class(최소 높이 등, 예: '[&_.tiptap]:min-h-48') */
    contentClassName?: string;
}

const lowlight = createLowlight();
lowlight.register({
    javascript,
    typescript,
    python,
    java,
    c,
    cpp,
    swift,
    kotlin,
});

const WRITE_CLASSES = cn(
    'flex-1 p-4 text-sm overflow-auto prose prose-sm max-w-none',
    '[&_.tiptap]:outline-none',
    '[&_.tiptap_p]:my-[0.2em]',
    '[&_.tiptap_h1]:my-[0.5em] [&_.tiptap_h2]:my-[0.5em] [&_.tiptap_h3]:my-[0.5em]',
    '[&_.tiptap_h4]:my-[0.5em] [&_.tiptap_h5]:my-[0.5em] [&_.tiptap_h6]:my-[0.5em]',
    '[&_.tiptap>:first-child]:mt-0 [&_.tiptap>:last-child]:mb-0',
    '[&_.tiptap_img]:rounded-lg [&_.tiptap_img]:my-3 [&_.tiptap_img]:max-w-full [&_.tiptap_img]:block',
    // 본문 글자색 Figma .input slate-800(#158 8단계)
    '[--tw-prose-body:var(--color-foreground-body)]',
);

const PREVIEW_CLASSES = cn(
    'flex-1 p-4 text-sm overflow-auto prose prose-sm max-w-none',
    '[&_.tiptap_p]:my-[0.2em]',
    '[&_.tiptap_h1]:my-[0.5em] [&_.tiptap_h2]:my-[0.5em] [&_.tiptap_h3]:my-[0.5em]',
    '[&_.tiptap_h4]:my-[0.5em] [&_.tiptap_h5]:my-[0.5em] [&_.tiptap_h6]:my-[0.5em]',
    '[&_.tiptap>:first-child]:mt-0 [&_.tiptap>:last-child]:mb-0',
    '[&_.tiptap_img]:rounded-lg [&_.tiptap_img]:my-3 [&_.tiptap_img]:max-w-full [&_.tiptap_img]:block',
    // 본문 글자색 Figma .input slate-800(#158 8단계)
    '[--tw-prose-body:var(--color-foreground-body)]',
);

function MarkdownEditor({
    studyId,
    placeholder,
    className,
    initialContent,
    onChange,
    labelledBy,
    required,
    contentClassName = '[&_.tiptap]:min-h-[120px]',
}: MarkdownEditorProps) {
    const [tab, setTab] = useState<'write' | 'preview'>('write');
    const previewRef = useRef<HTMLDivElement>(null);

    const editor = useEditor({
        content: initialContent,
        editorProps: {
            attributes: {
                class: 'tiptap',
                'aria-multiline': 'true',
                ...(labelledBy ? { 'aria-labelledby': labelledBy } : {}),
                ...(required ? { 'aria-required': 'true' } : {}),
            },
            handleKeyDown: (view, event) => {
                if (event.key !== 'Backspace') return false;
                const { state } = view;
                const { $from } = state.selection;
                if (
                    $from.parent.type.name === 'heading' &&
                    $from.parent.nodeSize === 2
                ) {
                    view.dispatch(
                        state.tr.setNodeMarkup(
                            $from.before(),
                            state.schema.nodes.paragraph,
                        ),
                    );
                    return true;
                }
                return false;
            },
            handleDOMEvents: {
                drop: (view, event) => {
                    const files = Array.from(event.dataTransfer?.files ?? []);
                    const imageFile = files.find((f) =>
                        f.type.startsWith('image/'),
                    );
                    if (!imageFile) return false;

                    event.preventDefault();

                    const target = event.target as Element;
                    if (target.closest('[data-node-view-wrapper]'))
                        return false;

                    const dropPos =
                        view.posAtCoords({
                            left: event.clientX,
                            top: event.clientY,
                        })?.pos ?? view.state.doc.content.size;

                    Promise.all([
                        uploadDeepsImage(studyId, imageFile),
                        createImageBitmap(imageFile),
                    ])
                        .then(([url, bitmap]) => {
                            const node = view.state.schema.nodes.image.create({
                                src: url,
                                width: bitmap.width,
                                height: bitmap.height,
                            });
                            bitmap.close();
                            view.dispatch(view.state.tr.insert(dropPos, node));
                        })
                        .catch(() => {
                            triggerAlertModal({
                                title: '이미지 업로드에 실패했어요',
                                message: DEEPS_IMAGE_UPLOAD_GUIDE,
                            });
                        });
                    return true;
                },
            },
        },
        extensions: [
            StarterKit.configure({
                codeBlock: false,
                link: { openOnClick: false },
            }),
            CodeBlockLowlight.configure({ lowlight }),
            Placeholder.configure({ placeholder: placeholder ?? '' }),
            TaskList,
            TaskItem.configure({ nested: true }),
            ImageWithSize,
            ImageUploadExtension.configure({ studyId }),
        ],
        onUpdate: ({ editor }) => {
            onChange?.(editor.getHTML());
        },
        immediatelyRender: false,
        shouldRerenderOnTransaction: false,
    });

    useEffect(() => {
        if (tab !== 'preview' || !previewRef.current) return;
        previewRef.current
            .querySelectorAll<HTMLElement>('pre code')
            .forEach((block) => {
                const code = block.textContent ?? '';
                const lang = Array.from(block.classList)
                    .find((cls) => cls.startsWith('language-'))
                    ?.replace('language-', '');
                const result =
                    lang && lowlight.registered(lang)
                        ? lowlight.highlight(lang, code)
                        : lowlight.highlightAuto(code);
                block.innerHTML = hastToHtml(result as unknown as HastNode);
                block.classList.add('hljs');
            });
    }, [tab]);

    // 틀: 바깥 테두리, 도구 줄(Write/Preview 탭 + 도구), 본문(#158 5단계 겉모양)
    const tabClass = (selected: boolean) =>
        cn(
            'rounded-md px-1.5 py-0.5 transition-colors hover:cursor-pointer',
            selected ? 'bg-surface text-foreground' : 'hover:text-foreground',
        );

    return (
        <div
            className={cn(
                'flex flex-col overflow-hidden rounded-xl border border-border-input bg-surface',
                className,
            )}
        >
            <div className="relative flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-surface-muted bg-canvas px-3 py-2 text-xs font-bold text-foreground-muted">
                <div className="flex items-center gap-1">
                    <button
                        type="button"
                        aria-pressed={tab === 'write'}
                        onClick={() => setTab('write')}
                        className={tabClass(tab === 'write')}
                    >
                        Write
                    </button>
                    <button
                        type="button"
                        aria-pressed={tab === 'preview'}
                        onClick={() => setTab('preview')}
                        className={tabClass(tab === 'preview')}
                    >
                        Preview
                    </button>
                </div>
                {editor && (
                    <div className={tab === 'preview' ? 'invisible' : ''}>
                        <EditorToolbar editor={editor} />
                    </div>
                )}
            </div>
            <EditorContent
                editor={editor}
                className={cn(
                    WRITE_CLASSES,
                    contentClassName,
                    tab !== 'write' && 'hidden',
                )}
            />
            <div
                ref={previewRef}
                className={cn(
                    PREVIEW_CLASSES,
                    contentClassName,
                    tab !== 'preview' && 'hidden',
                )}
            >
                <div
                    className="tiptap"
                    dangerouslySetInnerHTML={{
                        __html: sanitizeHtml(editor?.getHTML() ?? ''),
                    }}
                />
            </div>
        </div>
    );
}

export default memo(MarkdownEditor);
