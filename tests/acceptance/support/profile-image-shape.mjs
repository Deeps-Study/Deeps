// 이슈 #190(3-9) 프로필 이미지 올리기·지우기의 백엔드 요청·응답 모양. 근거: deeps-server#62(API 표, 권한·검증 표). 모양이 바뀌면 이 파일만 고친다.
// 가짜 백엔드(fake-servers.mjs)와 인수 테스트가 함께 쓴다.
//
// - PUT /users/me/image(multipart, 칸 image 파일 하나) → 200 { image: string }. DELETE /users/me/image → 200 { image: null }(비어 있어도).
// - GET /users/me에 imageEditable: true. 닉네임 저장(PATCH /users/me/nickname) 응답에는 없다(백엔드 setNickname은 저장된 사용자를 그대로 준다).
// - multipart 본문은 호출 기록(calls[].body)에 원문 대신 { multipart: [{ name, filename, type, size, head, sha256 }] }로 남긴다.
//   읽을 수 없는 multipart면 { multipart: null }, 글 칸은 filename이 null이다.
import { createHash } from 'node:crypto';

export const IMAGE_PATH = '/users/me/image';
export const IMAGE_FIELD = 'image';
/** 4MB */
export const IMAGE_LIMIT = 4 * 1024 * 1024;
/** 올린 이미지의 주소 앞부분(n번째 올리기 → new-n.webp). 저장소 주소라 next.config의 이미지 허용 주소가 아니다 */
export const IMAGE_HOST = 'images.example.test';
export const uploadedUrl = (n) => `https://${IMAGE_HOST}/profile/new-${n}.webp`;

/** 백엔드 400·500 문구(#62 표) */
export const IMAGE_MSG = {
    noFile: '이미지 파일 하나를 보내 주세요.',
    tooBig: '이미지는 4MB 이하만 올릴 수 있어요.',
    type: 'JPG, PNG, WEBP 이미지만 올릴 수 있어요.',
    broken: '이미지를 읽을 수 없어요. 다른 이미지를 골라 주세요.',
    pixels: '이미지가 너무 커요. 더 작은 이미지를 골라 주세요.',
    storage: '이미지 업로드에 실패했습니다.',
};

/** multipart 본문 요약 */
export async function multipartSummary(raw, contentType) {
    try {
        const form = await new Response(raw, { headers: { 'Content-Type': contentType } }).formData();
        const parts = [];
        for (const [name, value] of form.entries()) {
            const isFile = typeof value !== 'string';
            const bytes = isFile ? Buffer.from(await value.arrayBuffer()) : Buffer.from(value);
            parts.push({
                name,
                filename: isFile ? value.name : null,
                type: isFile ? value.type : null,
                size: bytes.length,
                head: bytes.subarray(0, 12).toString('hex'),
                sha256: createHash('sha256').update(bytes).digest('hex'),
            });
        }
        return { multipart: parts };
    } catch {
        return { multipart: null };
    }
}

/** 파일 내용(앞 12바이트)으로 본 형식 */
const isAllowed = (head) =>
    head.startsWith('89504e470d0a1a0a') || head.startsWith('ffd8ff') || (head.startsWith('52494646') && head.slice(16, 24) === '57454250');

/** 올리기 본문 검사. 틀리면 400 문구, 맞으면 null */
export function checkImageBody(body) {
    const parts = body && Array.isArray(body.multipart) ? body.multipart : [];
    const files = parts.filter((p) => p.filename !== null);
    if (files.length !== 1 || files[0].name !== IMAGE_FIELD) return IMAGE_MSG.noFile;
    if (files[0].size > IMAGE_LIMIT) return IMAGE_MSG.tooBig;
    if (!isAllowed(files[0].head)) return IMAGE_MSG.type;
    return null;
}
