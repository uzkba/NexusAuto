import { Link } from "react-router-dom";
import { cardCls, primaryBtnCls } from "./styles";

export function RegisterSuccess({
    email,
    loginPath,
}: {
    email: string;
    loginPath: string;
}) {
    return (
        <section className={`${cardCls} text-center`} aria-live="polite">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-ok">
                <svg
                    viewBox="0 0 16 16"
                    className="h-6 w-6 text-white"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden
                >
                    <path d="M3 8.5l3.2 3L13 4.5" />
                </svg>
            </div>
            <h2 className="mt-5 text-2xl font-extrabold tracking-tight">
                Conta criada!
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-soft">
                A conta de{" "}
                <strong className="font-bold text-ink">{email}</strong> está
                pronta. Agora é só entrar.
            </p>
            <Link to={loginPath} className={`${primaryBtnCls} mt-6`}>
                Entrar
            </Link>
        </section>
    );
}
