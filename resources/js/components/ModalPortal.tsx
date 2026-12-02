import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';

/** Renders modals at <body> so `fixed` overlays are always centered in the viewport,
 * even when a parent card uses backdrop-filter/transform. */
export default function ModalPortal({ children }: { children: ReactNode }) {
    if (typeof document === 'undefined') return <>{children}</>;
    return createPortal(children, document.body);
}
