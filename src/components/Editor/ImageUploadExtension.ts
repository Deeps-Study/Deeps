import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { ImageUploadView } from './ImageUploadView';
import { requestPicker } from './imageUploadPicker';

declare module '@tiptap/core' {
    interface Commands<ReturnType> {
        imageUpload: {
            /** openPicker면 상자를 넣은 뒤 파일 선택 창을 바로 연다(도구 줄 이미지 첨부). */
            insertImageUpload: (options?: {
                openPicker?: boolean;
            }) => ReturnType;
        };
    }
}

interface ImageUploadOptions {
    studyId: string;
}

export const ImageUploadExtension = Node.create<ImageUploadOptions>({
    name: 'imageUpload',
    group: 'block',
    atom: true,

    addOptions() {
        return { studyId: '' };
    },

    parseHTML() {
        return [{ tag: 'div[data-type="image-upload"]' }];
    },

    renderHTML({ HTMLAttributes }) {
        return [
            'div',
            mergeAttributes(HTMLAttributes, { 'data-type': 'image-upload' }),
        ];
    },

    addNodeView() {
        return ReactNodeViewRenderer(ImageUploadView);
    },

    addCommands() {
        return {
            insertImageUpload:
                (options) =>
                ({ commands }) => {
                    requestPicker(Boolean(options?.openPicker));
                    return commands.insertContent({ type: this.name });
                },
        };
    },
});
