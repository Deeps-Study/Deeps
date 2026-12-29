'use client';

import { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import cn from 'classnames';
import Dialog from './Dialog';
import { XIcon } from './icons';
import { BadgeIcon } from './BadgeIcon';
import { NicknameText } from './NicknameText';
import { iconButtonClass } from './studyParts';

/** 대표 배지(#203): 프로필 모달에 이름만 보인다 */
export interface PinnedBadge {
    code: string;
    name: string;
}

/* 아바타와 프로필 모달(#190). 사람의 아바타·닉네임을 누르는 자리는 모두 ProfileButton을 쓴다. */

const avatarSize = {
    sm: { className: 'size-7 text-[10px]', px: 28 },
    lg: { className: 'size-16 text-xl', px: 64 }, // 마이페이지 프로필 Card
    xl: { className: 'size-24 text-3xl', px: 96 }, // 프로필 모달
} as const;
type AvatarSize = keyof typeof avatarSize;

/** next/image로 최적화하는 주소(next.config.ts images.remotePatterns와 같음) */
const SOCIAL_IMAGE = 'https://lh3.googleusercontent.com/';

/** 이미지 한 장. 읽지 못하면 첫 글자. 주소가 바뀌면 key로 새로 시작한다. */
function AvatarImage({
    src,
    size,
    initial,
}: {
    src: string;
    size: AvatarSize;
    initial: string;
}) {
    const [failed, setFailed] = useState(false);
    if (failed) return initial;
    if (src.startsWith(SOCIAL_IMAGE)) {
        return (
            <Image
                src={src}
                alt=""
                fill
                sizes={`${avatarSize[size].px}px`}
                onError={() => setFailed(true)}
                className="object-cover"
            />
        );
    }
    return (
        // 올린 이미지는 저장소 주소라 Next 이미지 최적화를 거치지 않는다.
        // eslint-disable-next-line @next/next/no-img-element
        <img
            ref={(img) => {
                // 하이드레이션 전에 실패한 이미지는 onError가 불리지 않는다.
                if (img?.complete && img.naturalWidth === 0) setFailed(true);
            }}
            src={src}
            alt=""
            onError={() => setFailed(true)}
            className="absolute inset-0 size-full object-cover"
        />
    );
}

/** 프로필 이미지가 없거나 읽지 못하면 닉네임 첫 글자. 장식이라 aria-hidden(이름은 옆 글자로 읽는다). */
export function Avatar({
    nickname,
    imageUrl,
    size = 'sm',
}: {
    nickname: string;
    imageUrl?: string | null;
    size?: AvatarSize;
}) {
    const initial = nickname.slice(0, 1);
    return (
        <span
            aria-hidden="true"
            className={cn(
                'relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-primary-subtle font-black text-primary-strong ring-2 ring-surface',
                avatarSize[size].className,
            )}
        >
            {imageUrl ? (
                <AvatarImage
                    key={imageUrl}
                    src={imageUrl}
                    size={size}
                    initial={initial}
                />
            ) : (
                initial
            )}
        </span>
    );
}

const focusRing =
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';

/** 프로필 모달: 이미지와 닉네임만 보인다. 화면이 이미 받은 값을 쓰고 요청을 보내지 않는다. */
function ProfileDialog({
    nickname,
    nicknameColor,
    imageUrl,
    pinnedBadge,
    onClose,
}: {
    nickname: string;
    nicknameColor?: string | null;
    imageUrl?: string | null;
    pinnedBadge?: PinnedBadge | null;
    onClose: () => void;
}) {
    const titleId = useId();
    return (
        <Dialog
            labelledBy={titleId}
            onClose={onClose}
            className="relative max-w-xs"
        >
            <div className="flex flex-col items-center py-2 text-center">
                <Avatar nickname={nickname} imageUrl={imageUrl} size="xl" />
                <h2
                    id={titleId}
                    className="mt-4 max-w-full text-xl font-black break-all text-foreground-body"
                >
                    <NicknameText nickname={nickname} color={nicknameColor} />
                </h2>
                {pinnedBadge && typeof pinnedBadge.name === 'string' && pinnedBadge.name && (
                    <span className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full bg-primary-subtle px-3 py-1 text-xs font-bold text-primary-strong">
                        <BadgeIcon
                            code={pinnedBadge.code}
                            className="size-3.5"
                        />
                        <span className="sr-only">대표 배지: </span>
                        <span className="min-w-0 truncate">
                            {pinnedBadge.name}
                        </span>
                    </span>
                )}
            </div>
            {/* iconButtonClass에 relative가 있어 자리는 감싼 상자로 잡는다 */}
            <div className="absolute top-4 right-4">
                <button
                    type="button"
                    aria-label="닫기"
                    onClick={onClose}
                    className={cn(iconButtonClass, focusRing)}
                >
                    <XIcon className="size-5" />
                </button>
            </div>
        </Dialog>
    );
}

/*
 * 버튼 모양
 * - row: 아바타 + 닉네임 한 줄(누르는 높이 36px)
 * - chip: 객관식 "선택한 멤버" 칩(칩 높이가 이미 36px)
 * - name: 글 줄 안의 닉네임만(문제 화면 "출제자")
 */
const profileButtonClass = {
    row: 'group/profile relative inline-flex max-w-full min-w-0 items-center gap-2 rounded-lg text-left text-xs font-bold before:absolute before:inset-x-0 before:-inset-y-1',
    chip: 'group/profile inline-flex min-w-0 items-center gap-1.5 rounded-full py-1 pl-1 text-left text-xs font-bold',
    name: 'relative rounded-sm font-bold break-all underline-offset-2 before:absolute before:-inset-x-1 before:-inset-y-2 hover:underline',
} as const;

/**
 * 누르면 그 사람의 프로필 모달이 열리는 버튼(아바타와 닉네임이 한 버튼).
 * 링크·버튼·라벨 안에 넣지 않는다. 닉네임이 빈 글이면 버튼 없이 아바타만 그린다.
 */
export function ProfileButton({
    nickname,
    nicknameColor,
    imageUrl,
    pinnedBadge,
    variant = 'row',
    className = 'text-foreground-body',
}: {
    nickname: string;
    /** 닉네임 컬러 코드(#206). 버튼의 닉네임과 프로필 모달 제목에 입힌다 */
    nicknameColor?: string | null;
    imageUrl?: string | null;
    /** 프로필 모달에 보일 대표 배지(없으면 지금 모양 그대로) */
    pinnedBadge?: PinnedBadge | null;
    variant?: keyof typeof profileButtonClass;
    /** 글자색과 자리별 여백 */
    className?: string;
}) {
    const [open, setOpen] = useState(false);
    const withAvatar = variant !== 'name';

    if (!nickname) {
        return withAvatar ? (
            <Avatar nickname={nickname} imageUrl={imageUrl} />
        ) : null;
    }

    return (
        <>
            <button
                type="button"
                aria-label={`${nickname} 프로필 보기`}
                aria-haspopup="dialog"
                onClick={(event) => {
                    // Safari는 눌러도 포커스를 주지 않아 Dialog가 돌려줄 곳을 잃는다.
                    event.currentTarget.focus();
                    setOpen(true);
                }}
                className={cn(
                    profileButtonClass[variant],
                    'hover:cursor-pointer',
                    focusRing,
                    className,
                )}
            >
                {withAvatar ? (
                    <>
                        <Avatar nickname={nickname} imageUrl={imageUrl} />
                        <span className="min-w-0 truncate underline-offset-2 group-hover/profile:underline">
                            <NicknameText
                                nickname={nickname}
                                color={nicknameColor}
                            />
                        </span>
                    </>
                ) : (
                    <NicknameText nickname={nickname} color={nicknameColor} />
                )}
            </button>
            {/* 문제 화면 aside(sticky) 안에서도 헤더 아래로 깔리지 않게 body에 그린다 */}
            {open &&
                createPortal(
                    <ProfileDialog
                        nickname={nickname}
                        nicknameColor={nicknameColor}
                        imageUrl={imageUrl}
                        pinnedBadge={pinnedBadge}
                        onClose={() => setOpen(false)}
                    />,
                    document.body,
                )}
        </>
    );
}
