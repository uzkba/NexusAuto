import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { errorCls, hintCls, inputCls, labelCls } from "./styles";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "className"> & {
    label: string;
    error?: string;
    hint?: string;
    trailing?: ReactNode;
    errorAction?: ReactNode;
};

function AlertIcon() {
    return (
        <svg
            viewBox="0 0 20 20"
            className="mt-px h-3.5 w-3.5 shrink-0"
            fill="currentColor"
            aria-hidden
        >
            <path d="M10 1.8a8.2 8.2 0 1 0 0 16.4 8.2 8.2 0 0 0 0-16.4Zm-.9 4.3h1.8v5.2H9.1V6.1Zm0 6.7h1.8v1.8H9.1v-1.8Z" />
        </svg>
    );
}

export function TextField({
    label,
    error,
    hint,
    trailing,
    errorAction,
    id,
    ...props
}: Props) {
    const auto = useId();
    const fieldId = id ?? auto;
    const describedBy = error
        ? `${fieldId}-error`
        : hint
            ? `${fieldId}-hint`
            : undefined;

    return (
        <div>
            <label htmlFor={fieldId} className={labelCls}>
                {label}
            </label>
            <div className="relative">
                <input
                    id={fieldId}
                    {...props}
                    aria-invalid={!!error}
                    aria-describedby={describedBy}
                    className={`${inputCls} ${trailing ? "pr-12" : ""}`}
                />
                {trailing && (
                    <div className="absolute inset-y-0 right-1 flex items-center">
                        {trailing}
                    </div>
                )}
            </div>
            {error ? (
                <p id={`${fieldId}-error`} role="alert" className={errorCls}>
                    <AlertIcon />
                    <span>
                        {error} {errorAction}
                    </span>
                </p>
            ) : hint ? (
                <p id={`${fieldId}-hint`} className={hintCls}>
                    {hint}
                </p>
            ) : null}
        </div>
    );
}
