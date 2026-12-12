import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
    PasswordResetError,
    requestPasswordReset,
} from "../passwordResetApi";
import { AuthShell } from "../components/AuthShell";
import { AuthSuccessCard } from "../components/AuthSuccessCard";
import { SubmitButton } from "../components/SubmitButton";
import { TextField } from "../components/TextField";
import { cardCls } from "../components/styles";

export default function ForgotPasswordPage() {
    const [email, setEmail] = useState("");
    const [emailError, setEmailError] = useState<string>();
    const [formError, setFormError] = useState<string>();
    const [successMessage, setSuccessMessage] = useState<string>();

    const mutation = useMutation({
        mutationFn: requestPasswordReset,
        onSuccess: (data) => setSuccessMessage(data.message),
        onError: (error) => {
            if (error instanceof PasswordResetError) {
                setEmailError(error.fieldErrors.email);
                setFormError(
                    error.fieldErrors.email ? undefined : error.message,
                );
            } else {
                setFormError("Algo deu errado. Tente novamente.");
            }
        },
    });

    function updateEmail(value: string) {
        setEmail(value);
        setEmailError(undefined);
        setFormError(undefined);
    }

    function onSubmit(event: FormEvent) {
        event.preventDefault();
        const normalizedEmail = email.trim();
        if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
            setEmailError("Informe um e-mail válido.");
            setFormError(undefined);
            document.getElementById("email")?.focus();
            return;
        }
        setEmailError(undefined);
        setFormError(undefined);
        mutation.mutate(normalizedEmail);
    }

    return (
        <AuthShell role="aluno" title="Recuperar senha">
            {successMessage ? (
                <AuthSuccessCard
                    title="Verifique seu e-mail"
                    message={`${successMessage} Confira também a caixa de spam; o link tem validade limitada.`}
                    linkTo="/entrar"
                    linkLabel="Voltar para entrar"
                />
            ) : (
                <section className={cardCls}>
                    <h2 className="text-2xl font-extrabold tracking-tight">
                        Recuperar senha
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-soft">
                        Informe seu e-mail para receber um link seguro de
                        redefinição.
                    </p>

                    <form onSubmit={onSubmit} noValidate className="mt-6 space-y-5">
                        <TextField
                            id="email"
                            label="E-mail"
                            type="email"
                            autoComplete="email"
                            inputMode="email"
                            placeholder="nome@email.com"
                            value={email}
                            onChange={(event) => updateEmail(event.target.value)}
                            error={emailError}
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
                            loadingLabel="Enviando..."
                        >
                            Enviar link de recuperação
                        </SubmitButton>
                    </form>

                    <p className="mt-6 text-center text-sm text-soft">
                        Lembrou sua senha?{" "}
                        <Link
                            to="/entrar"
                            className="font-bold text-ink hover:underline"
                        >
                            Entrar
                        </Link>
                    </p>
                </section>
            )}
        </AuthShell>
    );
}
