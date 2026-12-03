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

/** 글 사이를 띄우는 블록 요소(인라인 요소 경계는 붙여 쓴다) */
const BLOCK_TAGS = new Set([
    'ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'DD', 'DETAILS', 'DIV', 'DL',
    'DT', 'FIGCAPTION', 'FIGURE', 'FOOTER', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
    'HEADER', 'HR', 'LI', 'MAIN', 'NAV', 'OL', 'P', 'PRE', 'SECTION', 'SUMMARY',
    'TABLE', 'TBODY', 'TD', 'TFOOT', 'TH', 'THEAD', 'TR', 'UL',
]);

/** 미리보기용: 정리(sanitize)한 HTML의 글과 이미지 주소(문서 순서).
 * 인라인 서식 경계는 이어 붙이고, 블록 요소·br 경계만 공백 하나로 띄운다. */
export function htmlPreview(html: string): { text: string; images: string[] } {
    const fragment = DOMPurify.sanitize(html, { RETURN_DOM_FRAGMENT: true });
    let text = '';
    const images: string[] = [];
    const walk = (node: Node) => {
        if (node.nodeType === 3) {
            text += node.textContent ?? '';
            return;
        }
        const tag = node.nodeName;
        if (tag === 'BR') {
            text += ' ';
            return;
        }
        if (tag === 'IMG') {
            const src = (node as Element).getAttribute('src');
            if (src) images.push(src);
            return;
        }
        const block = BLOCK_TAGS.has(tag);
        if (block) text += ' ';
        node.childNodes.forEach(walk);
        if (block) text += ' ';
    };
    walk(fragment);
    return { text: text.replace(/\s+/g, ' ').trim(), images };
}
