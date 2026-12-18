'use client';

import { useState } from 'react';
import { type Editor, useEditorState } from '@tiptap/react';
import cn from 'classnames';
import Icon from '@/ui/Icon/Icon';
import { LinkPopover } from './LinkPopover';

interface EditorToolbarProps {
    editor: Editor;
}

/*
 * 편집기 도구 줄. 도구는 그대로이고 겉모양만 #158 5단계 틀에 맞췄다.
 * 도구 버튼마다 aria-label, 켜고 끄는 도구는 aria-pressed.
 */

function Group({ children }: { children: React.ReactNode }) {
    return <div className="flex items-center gap-0.5">{children}</div>;
}

function Sep() {
    return <div aria-hidden="true" className="mx-1 h-4 w-px bg-border" />;
}

const toolClass = (on: boolean) =>
    cn(
        'flex h-6 min-w-6 items-center justify-center rounded-md px-1 transition-colors hover:cursor-pointer',
        on
            ? 'bg-primary-subtle text-primary-strong'
            : 'text-foreground-muted hover:text-foreground',
    );

function hasImageUpload(editor: Editor) {
    let found = false;
    editor.state.doc.descendants((node) => {
        if (node.type.name === 'imageUpload') found = true;
        return !found;
    });
    return found;
}

const iconClass = 'h-4 w-4 stroke-[1.5] stroke-current';

export function EditorToolbar({ editor }: EditorToolbarProps) {
    const [showLink, setShowLink] = useState(false);
    const [linkUrl, setLinkUrl] = useState('');

    const activeMap = useEditorState({
        editor,
        selector: ({ editor: e }) => ({
            heading: e.isActive('heading', { level: 2 }),
            bold: e.isActive('bold'),
            italic: e.isActive('italic'),
            codeBlock: e.isActive('codeBlock'),
            link: e.isActive('link'),
            blockquote: e.isActive('blockquote'),
            orderedList: e.isActive('orderedList'),
            bulletList: e.isActive('bulletList'),
            taskList: e.isActive('taskList'),
            imageUpload: hasImageUpload(e),
        }),
    });

    function openLink() {
        if (showLink) {
            setShowLink(false);
            return;
        }
        setLinkUrl(editor.getAttributes('link').href ?? '');
        setShowLink(true);
    }

    function findImageUploadPos(): number {
        let pos = -1;
        editor.state.doc.descendants((node, nodePos) => {
            if (node.type.name === 'imageUpload' && pos === -1) pos = nodePos;
        });
        return pos;
    }

    function handleAttach() {
        const pos = findImageUploadPos();
        if (pos !== -1) {
            editor
                .chain()
                .focus()
                .deleteRange({ from: pos, to: pos + 1 })
                .run();
        } else {
            // 업로드 상자를 넣고 바로 파일 선택 창을 연다(상자에 끌어놓기도 그대로 된다).
            editor
                .chain()
                .focus()
                .insertImageUpload({ openPicker: true })
                .run();
        }
    }

    function applyLink(url: string) {
        if (url === '') {
            editor.chain().focus().extendMarkRange('link').unsetLink().run();
        } else {
            editor
                .chain()
                .focus()
                .extendMarkRange('link')
                .setLink({ href: url })
                .run();
        }
        setShowLink(false);
        setLinkUrl('');
    }

    const attachActive = activeMap.imageUpload;

    return (
        <div className="flex flex-wrap items-center">
            <Group>
                <button
                    type="button"
                    aria-label="제목"
                    aria-pressed={activeMap.heading}
                    onClick={() =>
                        editor.chain().focus().toggleHeading({ level: 2 }).run()
                    }
                    className={toolClass(activeMap.heading)}
                >
                    H
                </button>
                <button
                    type="button"
                    aria-label="굵게"
                    aria-pressed={activeMap.bold}
                    onClick={() => editor.chain().focus().toggleBold().run()}
                    className={toolClass(activeMap.bold)}
                >
                    B
                </button>
                <button
                    type="button"
                    aria-label="기울임"
                    aria-pressed={activeMap.italic}
                    onClick={() => editor.chain().focus().toggleItalic().run()}
                    className={cn(toolClass(activeMap.italic), 'italic')}
                >
                    I
                </button>
                <button
                    type="button"
                    aria-label="코드 블록"
                    aria-pressed={activeMap.codeBlock}
                    onClick={() =>
                        editor.chain().focus().toggleCodeBlock().run()
                    }
                    className={toolClass(activeMap.codeBlock)}
                >
                    <Icon name="code" className={iconClass} />
                </button>
                <button
                    type="button"
                    aria-label="링크"
                    aria-expanded={showLink}
                    onClick={openLink}
                    className={toolClass(activeMap.link)}
                >
                    <Icon name="link" className={iconClass} />
                </button>
                <button
                    type="button"
                    aria-label="인용"
                    aria-pressed={activeMap.blockquote}
                    onClick={() =>
                        editor.chain().focus().toggleBlockquote().run()
                    }
                    className={toolClass(activeMap.blockquote)}
                >
                    <Icon name="quote" className={iconClass} />
                </button>
            </Group>
            <Sep />
            <Group>
                <button
                    type="button"
                    aria-label="번호 목록"
                    aria-pressed={activeMap.orderedList}
                    onClick={() =>
                        editor.chain().focus().toggleOrderedList().run()
                    }
                    className={toolClass(activeMap.orderedList)}
                >
                    <Icon name="listOrdered" className={iconClass} />
                </button>
                <button
                    type="button"
                    aria-label="글머리 목록"
                    aria-pressed={activeMap.bulletList}
                    onClick={() =>
                        editor.chain().focus().toggleBulletList().run()
                    }
                    className={toolClass(activeMap.bulletList)}
                >
                    <Icon name="list" className={iconClass} />
                </button>
                <button
                    type="button"
                    aria-label="할 일 목록"
                    aria-pressed={activeMap.taskList}
                    onClick={() =>
                        editor.chain().focus().toggleTaskList().run()
                    }
                    className={toolClass(activeMap.taskList)}
                >
                    <Icon name="listTodo" className={iconClass} />
                </button>
            </Group>
            <Sep />
            <Group>
                <button
                    type="button"
                    aria-label="이미지 첨부"
                    aria-pressed={attachActive}
                    onClick={handleAttach}
                    className={toolClass(attachActive)}
                >
                    <Icon name="attach" className={iconClass} />
                </button>
            </Group>
            {showLink && (
                <LinkPopover
                    initialUrl={linkUrl}
                    onApply={applyLink}
                    onClose={() => setShowLink(false)}
                />
            )}
        </div>
    );
}
