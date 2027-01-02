import { useEffect, useRef } from 'react';

const activeModalStack: symbol[] = [];
let originalBodyOverflow: string | null = null;

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(', ');

export function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
    if (el.tabIndex < 0) return false;
    if (el.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
    return true;
  });
}

export function getNextTrapFocusIndex(
  currentIndex: number,
  total: number,
  shiftKey: boolean
): number | null {
  if (total <= 0) return null;
  if (shiftKey) {
    return currentIndex <= 0 ? total - 1 : null;
  }
  return currentIndex === -1 || currentIndex >= total - 1 ? 0 : null;
}

/**
 * Menangani penutupan modal teratas via tombol Escape, menjebak fokus Tab/Shift+Tab
 * di dalam dialogRef, mengunci scroll body selama ada modal aktif, dan mengembalikan
 * fokus ke elemen sebelumnya saat ditutup.
 */
export function useModalDialog(
  isOpen: boolean,
  onClose: () => void,
  disabled = false
) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const disabledRef = useRef(disabled);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    disabledRef.current = disabled;
  }, [disabled]);

  useEffect(() => {
    if (!isOpen) return;

    const modalId = Symbol('modal');
    activeModalStack.push(modalId);

    if (activeModalStack.length === 1 && typeof document !== 'undefined' && document.body) {
      originalBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }

    const previouslyFocused =
      typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    // Pindahkan fokus ke elemen interaktif pertama di dalam modal bila fokus masih di luar
    const container = dialogRef.current;
    if (container && typeof document !== 'undefined' && !container.contains(document.activeElement)) {
      const focusables = getFocusableElements(container);
      if (focusables.length > 0 && typeof focusables[0].focus === 'function') {
        try {
          focusables[0].focus();
        } catch {
          // Abaikan jika elemen tidak dapat menerima fokus
        }
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (activeModalStack[activeModalStack.length - 1] !== modalId) return;

      if (event.key === 'Escape') {
        if (disabledRef.current) return;
        event.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (event.key === 'Tab') {
        const currentContainer = dialogRef.current;
        if (!currentContainer) return;
        const focusables = getFocusableElements(currentContainer);
        if (focusables.length === 0) {
          event.preventDefault();
          return;
        }
        const activeEl =
          typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
        const currentIndex = activeEl ? focusables.indexOf(activeEl) : -1;
        const nextIndex = getNextTrapFocusIndex(currentIndex, focusables.length, event.shiftKey);
        if (nextIndex !== null) {
          event.preventDefault();
          focusables[nextIndex].focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      const idx = activeModalStack.indexOf(modalId);
      if (idx !== -1) {
        activeModalStack.splice(idx, 1);
      }
      if (activeModalStack.length === 0 && typeof document !== 'undefined' && document.body) {
        document.body.style.overflow = originalBodyOverflow ?? '';
        originalBodyOverflow = null;
      }
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        try {
          if (previouslyFocused.isConnected) {
            previouslyFocused.focus();
          }
        } catch {
          // Abaikan jika elemen sudah dilepas atau tidak dapat difokus
        }
      }
    };
  }, [isOpen]);

  return dialogRef;
}
