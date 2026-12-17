import React, { useEffect } from "react";
import { useI18n } from "../i18n";
import { Portal } from "./Portal";

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  message,
  confirmLabel,
  danger = false,
  onConfirm,
  onCancel,
}) => {
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <Portal>
      <div
        onClick={onCancel}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 dark:bg-black/70 backdrop-blur-[2px] p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="surface-card max-w-md w-full overflow-hidden shadow-2xl cascade-in"
        >
          <div className="p-5">
            <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-[#F5F5F4]">
              {title}
            </h3>
            <p className="text-[13px] text-[#575753] dark:text-[#A1A1AA] mt-1.5 leading-relaxed">
              {message}
            </p>
          </div>
          <div className="px-5 py-3 bg-[#FAFAFA] dark:bg-white/[0.02] border-t border-[#EAEAE6] dark:border-white/[0.06] flex justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="btn-secondary px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-[13px]"
            >
              {t("cancel")}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className={
                danger
                  ? "inline-flex items-center justify-center px-4 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-[13px] font-medium rounded-lg bg-[#BE123C] hover:bg-[#9F1239] text-white transition-all duration-200 active:scale-[0.98]"
                  : "btn-primary px-4 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-[13px]"
              }
            >
              {confirmLabel || t("confirm")}
            </button>
          </div>
        </div>
      </div>
    </Portal>
  );
};
