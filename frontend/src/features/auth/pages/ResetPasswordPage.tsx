import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { PasswordResetError, resetPassword } from "../passwordResetApi";
import { AuthShell } from "../components/AuthShell";
import { AuthSuccessCard } from "../components/AuthSuccessCard";
import { PasswordField } from "../components/PasswordField";
import { SubmitButton } from "../components/SubmitButton";
import { TextField } from "../components/TextField";
import { cardCls } from "../components/styles";

interface FormErrors {
    password?: string;
    confirmation?: string;
}

export default function ResetPasswordPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const token = searchParams.get("token") ?? "";
    const [password, setPassword] = useState("");
    const [confirmation, setConfirmation] = useState("");
    const [errors, setErrors] = useState<FormErrors>({});
    const [formError, setFormError] = useState<string>();
    const [succeeded, setSucceeded] = useState(false);

    const mutation = useMutation({
        mutationFn: ({ token, password }: { token: string; password: string }) =>
            resetPassword(token, password),
        onSuccess: () => {
            setSucceeded(true);
            setSearchParams({}, { replace: true });
        },
        onError: (error) => {
            if (error instanceof PasswordResetError) {
                setErrors({ password: error.fieldErrors.password });
                setFormError(
                    error.fieldErrors.password ? undefined : error.message,
                );
            } else {
                setFormError("Algo deu errado. Tente novamente.");
            }
        },
    });

    function updatePassword(value: string) {
        setPassword(value);
        setErrors((current) => ({ ...current, password: undefined }));
        setFormError(undefined);
    }

    function updateConfirmation(value: string) {
        setConfirmation(value);
        setErrors((current) => ({ ...current, confirmation: undefined }));
        setFormError(undefined);
    }

    function onSubmit(event: FormEvent) {
        event.preventDefault();
        const found: FormErrors = {};
        if (password.length < 8) {
            found.password = "Use ao menos 8 caracteres.";
        } else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
            found.password = "A senha deve ter letras e números.";
        }
        if (confirmation !== password) {
            found.confirmation = "As senhas não coincidem.";
        }
        setErrors(found);
        setFormError(undefined);
        if (found.password) {
            document.getElementById("password")?.focus();
            return;
        }
        if (found.confirmation) {
            document.getElementById("password-confirmation")?.focus();
            return;
        }
        mutation.mutate({ token, password });
    }

    let content;
    if (succeeded) {
        content = (
            <AuthSuccessCard
                title="Senha redefinida!"
                message="Sua nova senha foi salva. Use-a para entrar na sua conta."
                linkTo="/entrar"
                linkLabel="Entrar"
            />
        );
    } else if (!token) {
        content = (
            <section className={`${cardCls} text-center`}>
                <h2 className="text-2xl font-extrabold tracking-tight">
                    Link inválido ou expirado
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-soft">
                    Este link não contém um token válido. Solicite uma nova
                    recuperação de senha.
                </p>
                <Link
                    to="/recuperar-senha"
                    className="mt-6 inline-flex font-bold text-ink underline underline-offset-4"
                >
                    Solicitar novo link
                </Link>
            </section>
        );
    } else {
        content = (
            <section className={cardCls}>
                <h2 className="text-2xl font-extrabold tracking-tight">
                    Redefinir senha
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-soft">
                    Crie uma nova senha com pelo menos 8 caracteres, letras e
                    números.
                </p>

                <form onSubmit={onSubmit} noValidate className="mt-6 space-y-5">
                    <PasswordField
                        id="password"
                        label="Nova senha"
                        autoComplete="new-password"
                        placeholder="Mínimo de 8 caracteres"
                        value={password}
                        onChange={(event) => updatePassword(event.target.value)}
                        error={errors.password}
                    />

                    <TextField
                        id="password-confirmation"
                        label="Confirme a nova senha"
                        type="password"
                        autoComplete="new-password"
                        placeholder="Digite a senha novamente"
                        value={confirmation}
                        onChange={(event) =>
                            updateConfirmation(event.target.value)
                        }
                        error={errors.confirmation}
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
                        loading={mutation.isPending}
                        loadingLabel="Redefinindo..."
                    >
                        Redefinir senha
                    </SubmitButton>
                </form>
            </section>
        );
    }

    return (
        <AuthShell role="aluno" title="Redefinir senha">
            {content}
        </AuthShell>
    );
}
