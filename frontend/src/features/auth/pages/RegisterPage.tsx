import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { registerUser, RegisterError, type Role } from "../api";
import { AuthShell } from "../components/AuthShell";
import { PasswordField } from "../components/PasswordField";
import { RegisterSuccess } from "../components/RegisterSuccess";
import { RoleToggle } from "../components/RoleToggle";
import { SubmitButton } from "../components/SubmitButton";
import { TermsCheckbox } from "../components/TermsCheckbox";
import { TextField } from "../components/TextField";
import { cardCls } from "../components/styles";

const LOGIN_PATH = "/entrar"; // trocar quando a rota de login (07.3) existir

interface FormState {
    name: string;
    email: string;
    password: string;
    role: Role;
    accepted_terms: boolean;
}
type Errors = Partial<Record<keyof FormState, string>>;

const FOCUS_ORDER: { key: keyof FormState; id: string }[] = [
    { key: "name", id: "name" },
    { key: "email", id: "email" },
    { key: "password", id: "password" },
    { key: "accepted_terms", id: "terms" },
];

function validate(f: FormState): Errors {
    const e: Errors = {};
    if (f.name.trim().length < 2) e.name = "Informe seu nome.";
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim()))
        e.email = "Informe um e-mail válido.";
    if (f.password.length < 8) e.password = "Use ao menos 8 caracteres.";
    else if (!/[A-Za-z]/.test(f.password) || !/\d/.test(f.password))
        e.password = "A senha deve ter letras e números.";
    if (!f.accepted_terms)
        e.accepted_terms = "É necessário aceitar os termos de uso.";
    return e;
}

export default function RegisterPage() {
    const [form, setForm] = useState<FormState>({
        name: "",
        email: "",
        password: "",
        role: "aluno",
        accepted_terms: false,
    });
    const [errors, setErrors] = useState<Errors>({});
    const [emailTaken, setEmailTaken] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const [created, setCreated] = useState(false);

    const mutation = useMutation({
        mutationFn: registerUser,
        onSuccess: () => setCreated(true),
        onError: (err) => {
            if (err instanceof RegisterError) {
                const hasFieldErrors = Object.keys(err.fieldErrors).length > 0;
                setErrors(err.fieldErrors as Errors);
                setEmailTaken(err.code === "email_already_registered");
                setFormError(hasFieldErrors ? null : err.message);
            } else {
                setFormError("Algo deu errado. Tente novamente.");
            }
        },
    });

    function update<K extends keyof FormState>(key: K, value: FormState[K]) {
        setForm((f) => ({ ...f, [key]: value }));
        setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
        setFormError(null);
        if (key === "email") setEmailTaken(false);
    }

    function onSubmit(ev: FormEvent) {
        ev.preventDefault();
        setFormError(null);
        const found = validate(form);
        setErrors(found);
        const first = FOCUS_ORDER.find((f) => found[f.key]);
        if (first) {
            document.getElementById(first.id)?.focus();
            return;
        }
        mutation.mutate({
            ...form,
            name: form.name.trim(),
            email: form.email.trim(),
        });
    }

    return (
        <AuthShell role={form.role}>
            {created ? (
                <RegisterSuccess
                    email={form.email.trim()}
                    loginPath={LOGIN_PATH}
                />
            ) : (
                <section className={cardCls}>
                    <div className="mb-5 flex items-baseline justify-between">
                        <h2 className="text-2xl font-extrabold tracking-tight">
                            Criar conta
                        </h2>
                        <span className="text-xs font-bold text-muted">
                            Etapa 1 de 2
                        </span>
                    </div>

                    <form onSubmit={onSubmit} noValidate className="space-y-5">
                        <RoleToggle
                            value={form.role}
                            onChange={(r) => update("role", r)}
                        />

                        <TextField
                            id="name"
                            label="Nome completo"
                            autoComplete="name"
                            placeholder="Maria Silva"
                            value={form.name}
                            onChange={(e) => update("name", e.target.value)}
                            error={errors.name}
                        />

                        <TextField
                            id="email"
                            label="E-mail"
                            type="email"
                            autoComplete="email"
                            inputMode="email"
                            placeholder="nome@email.com"
                            value={form.email}
                            onChange={(e) => update("email", e.target.value)}
                            error={errors.email}
                            errorAction={
                                emailTaken ? (
                                    <Link
                                        to={LOGIN_PATH}
                                        className="font-bold underline underline-offset-2"
                                    >
                                        Entrar
                                    </Link>
                                ) : undefined
                            }
                        />

                        <PasswordField
                            id="password"
                            autoComplete="new-password"
                            placeholder="Mínimo de 8 caracteres"
                            value={form.password}
                            onChange={(e) => update("password", e.target.value)}
                            error={errors.password}
                        />

                        <TermsCheckbox
                            checked={form.accepted_terms}
                            onChange={(v) => update("accepted_terms", v)}
                            error={errors.accepted_terms}
                        />

                        {formError && (
                            <div
                                role="alert"
                                className="rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-sm font-medium text-danger"
                            >
                                {formError}
                            </div>
                        )}

                        <SubmitButton loading={mutation.isPending}>
                            Continuar
                        </SubmitButton>
                    </form>

                    <p className="mt-6 text-center text-sm text-soft">
                        Já tenho conta ·{" "}
                        <Link
                            to={LOGIN_PATH}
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
