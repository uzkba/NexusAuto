import { useId, useState } from "react";
import type { ChangeEvent } from "react";
import { ApiError } from "../../../lib/api";
import {
    useUploadAccreditationFile,
    type AccreditationUploadOut,
} from "../accreditation";
import { ApiValidationError } from "../reviews";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ["application/pdf", "image/jpeg", "image/png"];

const STATUS_LABEL: Record<AccreditationUploadOut["status"], string> = {
    pendente: "Pendente",
    aprovado: "Aprovado",
    rejeitado: "Rejeitado",
};

function validateFile(file: File): string | null {
    if (file.size === 0) return "O arquivo está vazio.";
    if (file.size > MAX_BYTES) {
        return "O arquivo excede o tamanho máximo de 5MB.";
    }
    // file.type vem do navegador e pode ser vazio: nesse caso o backend decide.
    if (file.type && !ALLOWED_TYPES.includes(file.type)) {
        return "Formato inválido. Envie PDF, JPG ou PNG.";
    }
    return null;
}

export interface AccreditationFileUploadProps {
    onUploaded?: (result: AccreditationUploadOut) => void;
}

export function AccreditationFileUpload({
    onUploaded,
}: AccreditationFileUploadProps) {
    const inputId = useId();
    const [error, setError] = useState<string | null>(null);
    const [sent, setSent] = useState<AccreditationUploadOut | null>(null);
    const upload = useUploadAccreditationFile();
    const busy = upload.isPending;

    function handleChange(e: ChangeEvent<HTMLInputElement>) {
        const input = e.currentTarget;
        const file = input.files?.[0];
        input.value = ""; // permite escolher o mesmo arquivo de novo
        if (!file) return;

        const invalid = validateFile(file);
        if (invalid) {
            setError(invalid);
            return;
        }
        setError(null);

        upload.mutate(file, {
            onSuccess: (result) => {
                setSent(result);
                onUploaded?.(result);
            },
            onError: (err) => {
                if (err instanceof ApiValidationError) {
                    setError(err.fields.file ?? err.message);
                } else if (err instanceof ApiError) {
                    setError(err.message);
                } else {
                    setError(
                        "Não foi possível enviar o documento. Tente novamente.",
                    );
                }
            },
        });
    }

    return (
        <div>
            <label
                htmlFor={inputId}
                className="mb-2 block text-sm font-semibold text-ink"
            >
                Documento de credenciamento do Detran{" "}
                <span className="text-muted">*</span>
            </label>
            <input
                id={inputId}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                disabled={busy}
                onChange={handleChange}
                aria-invalid={Boolean(error) || undefined}
                aria-describedby={`${inputId}-hint${error ? ` ${inputId}-error` : ""}`}
                className="block w-full text-sm text-ink file:mr-4 file:cursor-pointer file:rounded-2xl file:border-0 file:bg-chip file:px-5 file:py-3 file:text-sm file:font-semibold file:text-ink hover:file:bg-sand disabled:cursor-not-allowed disabled:opacity-60"
            />
            <p id={`${inputId}-hint`} className="mt-1.5 text-xs text-muted">
                PDF, JPG ou PNG, até 5MB.
            </p>

            {busy && (
                <p role="status" className="mt-2 text-sm text-muted">
                    Enviando...
                </p>
            )}
            {error && (
                <p
                    id={`${inputId}-error`}
                    role="alert"
                    className="mt-2 text-sm font-medium text-red-700"
                >
                    {error}
                </p>
            )}
            {sent && !error && !busy && (
                <p role="status" className="mt-2 text-sm font-medium text-ink">
                    Documento enviado. Situação: {STATUS_LABEL[sent.status]}.
                </p>
            )}
        </div>
    );
}