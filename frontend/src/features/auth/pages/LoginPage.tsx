import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AuthError } from "../api";
import { AuthShell } from "../components/AuthShell";
import { PasswordField } from "../components/PasswordField";
import { SubmitButton } from "../components/SubmitButton";
import { TextField } from "../components/TextField";
import { cardCls, primaryBtnCls } from "../components/styles";
import { useAuth } from "../session";

type Errors = Partial<Record<"email" | "password", string>>;

const ROLE_LABEL = {
    aluno: "Aluno",
    instrutor: "Instrutor",
    admin: "Administrador",
} as const;

export default function LoginPage() {
    const { user, login, logout } = useAuth();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [errors, setErrors] = useState<Errors>({});
    const [formError, setFormError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isLoggingOut, setIsLoggingOut] = useState(false);

    function updateEmail(value: string) {
        setEmail(value);
        setErrors((current) => ({ ...current, email: undefined }));
        setFormError(null);
    }

    function updatePassword(value: string) {
        setPassword(value);
        setErrors((current) => ({ ...current, password: undefined }));
        setFormError(null);
    }

    async function onSubmit(event: FormEvent) {
        event.preventDefault();
        const found: Errors = {};
        if (!/^\S+@\S+\.\S+$/.test(email.trim()))
            found.email = "Informe um e-mail válido.";
        if (!password) found.password = "Informe sua senha.";
        setErrors(found);
        setFormError(null);

        if (found.email) {
            document.getElementById("login-email")?.focus();
            return;
        }
        if (found.password) {
            document.getElementById("login-password")?.focus();
            return;
        }

        setIsSubmitting(true);
        try {
            await login({ email: email.trim(), password });
            setPassword("");
        } catch (error) {
            setFormError(
                error instanceof AuthError
                    ? error.message
                    : "Não foi possível entrar. Tente novamente.",
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    async function onLogout() {
        setIsLoggingOut(true);
        setFormError(null);
        try {
            await logout();
        } catch {
            setFormError(
                "Sua sessão foi encerrada neste dispositivo, mas não foi possível confirmar no servidor.",
            );
        } finally {
            setIsLoggingOut(false);
        }
    }

    const role = user?.role === "instrutor" ? "instrutor" : "aluno";

    return (
        <AuthShell role={role} title="Entrar">
            {user ? (
                <section className={cardCls} aria-live="polite">
                    <p className="text-sm font-bold text-soft">Sessão ativa</p>
                    <h2 className="mt-1 text-2xl font-extrabold tracking-tight">
                        Olá, {user.name}!
                    </h2>
                    <p className="mt-2 text-sm text-soft">{user.email}</p>
                    <p className="mt-1 text-sm text-soft">
                        Perfil: {ROLE_LABEL[user.role]}
                    </p>

                    {user.role === "instrutor" && (
                        <Link
                            to="/instrutor/veiculos"
                            className={`${primaryBtnCls} mt-6`}
                        >
                            Gerenciar veículos
                        </Link>
                    )}
                    <Link
                        to="/instrutores"
                        className={
                            user.role === "instrutor"
                                ? "mt-3 flex h-12 w-full items-center justify-center rounded-2xl border border-sand bg-white text-sm font-extrabold text-ink transition hover:bg-cream focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/30"
                                : `${primaryBtnCls} mt-6`
                        }
                    >
                        Buscar instrutores
                    </Link>
                    <button
                        type="button"
                        onClick={onLogout}
                        disabled={isLoggingOut}
                        className="mt-3 flex h-12 w-full items-center justify-center rounded-2xl border border-sand bg-white text-sm font-extrabold text-ink transition hover:bg-cream focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/30 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                        {isLoggingOut ? "Saindo..." : "Sair"}
                    </button>
                </section>
            ) : (
                <section className={cardCls}>
                    <div className="mb-5">
                        <h2 className="text-2xl font-extrabold tracking-tight">
                            Entrar
                        </h2>
                        <p className="mt-1 text-sm text-soft">
                            Acesse sua conta para continuar.
                        </p>
                    </div>

                    <form onSubmit={onSubmit} noValidate className="space-y-5">
                        <TextField
                            id="login-email"
                            label="E-mail"
                            type="email"
                            autoComplete="email"
                            inputMode="email"
                            placeholder="nome@email.com"
                            value={email}
                            onChange={(event) => updateEmail(event.target.value)}
                            error={errors.email}
                        />

                        <PasswordField
                            id="login-password"
                            autoComplete="current-password"
                            placeholder="Sua senha"
                            value={password}
                            onChange={(event) =>
                                updatePassword(event.target.value)
                            }
                            error={errors.password}
                            showRules={false}
                        />

                        {formError && (
                            <div
                                role="alert"
                                className="rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-sm font-medium text-danger"
                            >
                                {formError}
                            </div>
                        )}

                        <SubmitButton
                            loading={isSubmitting}
                            loadingLabel="Entrando..."
                        >
                            Entrar
                        </SubmitButton>
                    </form>

                    <p className="mt-6 text-center text-sm text-soft">
                        Ainda não tenho conta ·{" "}
                        <Link
                            to="/cadastro"
                            className="font-bold text-ink hover:underline"
                        >
                            Criar conta
                        </Link>
                    </p>
                </section>
            )}
        </AuthShell>
    );
}
