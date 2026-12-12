import { useState, type ComponentProps } from "react";
import { TextField } from "./TextField";

const RULES = [
    { label: "8 ou mais caracteres", ok: (v: string) => v.length >= 8 },
    {
        label: "Letras e números",
        ok: (v: string) => /[A-Za-z]/.test(v) && /\d/.test(v),
    },
];

type Props = Omit<
    ComponentProps<typeof TextField>,
    "type" | "label" | "trailing" | "hint"
> & {
    value: string;
    showRules?: boolean;
    label?: string;
};

function EyeIcon({ off }: { off: boolean }) {
    return (
        <svg
            viewBox="0 0 24 24"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
        >
            <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
            <circle cx="12" cy="12" r="3" />
            {off && <path d="M4 4l16 16" />}
        </svg>
    );
}

export function PasswordField({
    value,
    label = "Senha",
    showRules = true,
    ...props
}: Props) {
    const [visible, setVisible] = useState(false);

    return (
        <div>
            <TextField
                {...props}
                value={value}
                label={label}
                type={visible ? "text" : "password"}
                trailing={
                    <button
                        type="button"
                        onClick={() => setVisible((v) => !v)}
                        aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
                        aria-pressed={visible}
                        className="flex h-10 w-10 items-center justify-center rounded-lg text-muted transition hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40"
                    >
                        <EyeIcon off={visible} />
                    </button>
                }
            />
            {showRules && (
                <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                    {RULES.map((r) => {
                        const ok = r.ok(value);
                        return (
                            <li
                                key={r.label}
                                className={`flex items-center gap-1.5 text-xs font-medium transition-colors ${
                                    ok ? "text-ok" : "text-muted"
                                }`}
                            >
                                <svg
                                    viewBox="0 0 16 16"
                                    className="h-3.5 w-3.5"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    aria-hidden
                                >
                                    {ok ? (
                                        <path d="M3 8.5l3.2 3L13 4.5" />
                                    ) : (
                                        <circle
                                            cx="8"
                                            cy="8"
                                            r="2"
                                            fill="currentColor"
                                            stroke="none"
                                        />
                                    )}
                                </svg>
                                <span className="sr-only">
                                    {ok ? "Atendido: " : "Pendente: "}
                                </span>
                                {r.label}
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}
