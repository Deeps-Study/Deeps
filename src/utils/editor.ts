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

/** 미리보기용: 정리(sanitize)한 HTML의 글(공백 하나로 합침)과 이미지 주소(문서 순서) */
export function htmlPreview(html: string): { text: string; images: string[] } {
    const fragment = DOMPurify.sanitize(html, { RETURN_DOM_FRAGMENT: true });
    const texts: string[] = [];
    const images: string[] = [];
    const walk = (node: Node) => {
        if (node.nodeType === 3) texts.push(node.textContent ?? '');
        if (node.nodeName === 'IMG') {
            const src = (node as Element).getAttribute('src');
            if (src) images.push(src);
        }
        node.childNodes.forEach(walk);
    };
    walk(fragment);
    return { text: texts.join(' ').replace(/\s+/g, ' ').trim(), images };
}
