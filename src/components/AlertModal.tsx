'use client';

import { useEffect, useId, useRef, useState } from 'react';
import cn from 'classnames';
import Dialog from './Dialog';
import { primaryButtonClass } from './studyParts';
import { registerAlertModal } from '@/utils/alertModalStore';

export default function AlertModal() {
    const [isOpen, setIsOpen] = useState(false);
    const [title, setTitle] = useState('');
    const [message, setMessage] = useState('');
    const [onConfirm, setOnConfirm] = useState<() => void>(() => () => {});

    const titleId = useId();
    const messageId = useId();
    const openerRef = useRef<Element | null>(null);
    const confirmRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        registerAlertModal((payload) => {
            openerRef.current = document.activeElement;
            setTitle(payload.title);
            setMessage(payload.message);
            setOnConfirm(() => payload.onConfirm ?? (() => {}));
            setIsOpen(true);
        });
    }, []);

    /*
     * 열린 동안 포커스는 "확인"에만 둔다(누를 것이 하나). 뒤에 열린 Dialog는 Tab을 안에 가두므로 여기로 데려와야 한다.
     * 그사이 다른 곳이 포커스를 가져가려 하면(Dialog가 닫히며 돌려주는 포커스 등) 되돌리고, 닫힐 때 그곳으로 돌려준다.
     */
    useEffect(() => {
        const confirm = confirmRef.current;
        if (!isOpen || !confirm) return;
        let returnTo: Element | null = openerRef.current;
        confirm.focus();

        const onFocusIn = (event: FocusEvent) => {
            if (event.target === confirm) return;
            returnTo = event.target as Element;
            confirm.focus();
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Tab') return;
            event.preventDefault();
            confirm.focus();
        };
        document.addEventListener('focusin', onFocusIn);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('focusin', onFocusIn);
            document.removeEventListener('keydown', onKeyDown);
            if (returnTo instanceof HTMLElement && returnTo.isConnected)
                returnTo.focus();
        };
    }, [isOpen]);

    function handleConfirm() {
        setIsOpen(false);
        onConfirm();
    }

    if (!isOpen) return null;

    return (
        <Dialog
            role="alertdialog"
            labelledBy={titleId}
            describedBy={messageId}
            onClose={handleConfirm}
            layerClassName="z-[55]"
            className="max-w-sm"
        >
            <h2
                id={titleId}
                className="min-w-0 text-xl font-black text-foreground-strong wrap-anywhere"
            >
                {title}
            </h2>
            <p
                id={messageId}
                className="mt-3 max-h-[60vh] min-w-0 overflow-y-auto text-sm leading-6 whitespace-pre-line text-foreground-secondary wrap-anywhere"
            >
                {message}
            </p>
            <button
                ref={confirmRef}
                type="button"
                onClick={handleConfirm}
                className={cn(primaryButtonClass, 'mt-6 min-h-11 w-full')}
            >
                확인
            </button>
        </Dialog>
    );
}
