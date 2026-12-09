import { Link } from "react-router-dom";
import { errorCls } from "./styles";

interface Props {
    checked: boolean;
    onChange: (checked: boolean) => void;
    error?: string;
}

export function TermsCheckbox({ checked, onChange, error }: Props) {
    return (
        <div>
            <label className="flex cursor-pointer items-start gap-3">
                <span className="relative mt-0.5 h-6 w-6 shrink-0">
                    <input
                        id="terms"
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => onChange(e.target.checked)}
                        aria-invalid={!!error}
                        aria-describedby={error ? "terms-error" : undefined}
                        className="peer absolute inset-0 h-6 w-6 cursor-pointer appearance-none rounded-md border border-sand bg-cream/50 transition checked:border-dark checked:bg-dark focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/50 aria-invalid:border-danger"
                    />
                    <svg
                        viewBox="0 0 16 16"
                        className="pointer-events-none absolute inset-0 m-auto h-3.5 w-3.5 text-accent opacity-0 transition peer-checked:opacity-100"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden
                    >
                        <path d="M3 8.5l3.2 3L13 4.5" />
                    </svg>
                </span>
                <span className="text-sm leading-relaxed text-ink/80">
                    Li e aceito os{" "}
                    <Link
                        to="/termos"
                        target="_blank"
                        rel="noreferrer"
                        className="font-bold text-ink underline underline-offset-2"
                    >
                        termos de uso
                    </Link>{" "}
                    e o tratamento dos meus dados (LGPD).
                </span>
            </label>
            {error && (
                <p id="terms-error" role="alert" className={errorCls}>
                    {error}
                </p>
            )}
        </div>
    );
}
