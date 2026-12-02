import DOMPurify from 'isomorphic-dompurify';

export function isHtmlEmpty(html: string) {
    return (
        html
            .replace(/<[^>]*>/g, '')
            .replace(/&nbsp;/g, '')
            .trim().length === 0
    );
}

/** 편집기 내용이 있는지: 공백이 아닌 글자나 이미지가 하나라도 있어야 한다(빈 문단만 남으면 없음). */
export function hasEditorContent(html: string) {
    return /<img\b/i.test(html) || !isHtmlEmpty(html);
}

export function sanitizeHtml(html: string): string {
    return DOMPurify.sanitize(html).replace(/<p><\/p>/g, '<p><br></p>');
}
