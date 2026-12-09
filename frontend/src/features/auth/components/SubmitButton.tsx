import type { ReactNode } from "react";
import { primaryBtnCls } from "./styles";

export function SubmitButton({
    loading,
    children,
}: {
    loading: boolean;
    children: ReactNode;
}) {
    return (
        <button type="submit" disabled={loading} className={primaryBtnCls}>
            {loading && (
                <svg
                    className="h-5 w-5 animate-spin"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden
                >
                    <circle
                        cx="12"
                        cy="12"
                        r="9"
                        stroke="currentColor"
                        strokeWidth="3"
                        opacity="0.25"
                    />
                    <path
                        d="M21 12a9 9 0 0 0-9-9"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                    />
                </svg>
            )}
            {loading ? "Criando conta..." : children}
        </button>
    );
}
