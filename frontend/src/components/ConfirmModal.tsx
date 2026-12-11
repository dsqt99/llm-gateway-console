import React from "react";
import { useI18n } from "../i18n";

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
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 backdrop-blur-[2px] p-4">
      <div className="bg-white dark:bg-[#151821] rounded-2xl border border-zinc-200 dark:border-[#252A38] shadow-2xl max-w-md w-full p-5 cascade-in">
        <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">{title}</h3>
        <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1.5 leading-relaxed">{message}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-sm font-medium rounded-lg border border-zinc-200 dark:border-[#252A38] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-[#1C202B] transition-colors"
          >
            {t("cancel")}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-sm font-medium rounded-lg text-white transition-transform active:scale-[0.98] ${
              danger ? "bg-[#BE123C] hover:bg-[#9F1239]" : "bg-brand hover:bg-brand-hover"
            }`}
          >
            {confirmLabel || t("confirm")}
          </button>
        </div>
      </div>
    </div>
  );
};
