import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError } from "../../../lib/api";
import { ApiValidationError } from "../reviews";
import type {
    InstructorVehicle,
    VehiclePayload,
    VehicleTransmission,
    VehicleType,
} from "../types";

const MIN_YEAR = 1980;
const MAX_BRAND_MODEL_LENGTH = 120;

const TYPE_TO_CATEGORY: Record<VehicleType, "A" | "B"> = {
    carro: "B",
    moto: "A",
};

type VehicleField =
    | "type"
    | "brand_model"
    | "year"
    | "transmission"
    | "dual_control";

type FieldErrors = Partial<Record<VehicleField, string>>;
type DualControlChoice = "" | "sim" | "nao";

const KNOWN_FIELDS = new Set<VehicleField>([
    "type",
    "brand_model",
    "year",
    "transmission",
    "dual_control",
]);

function isKnownField(field: string): field is VehicleField {
    return KNOWN_FIELDS.has(field as VehicleField);
}

const labelCls = "mb-1.5 block text-sm font-bold text-ink";
const fieldCls =
    "h-12 w-full rounded-xl border border-sand bg-cream/60 px-4 text-[15px] text-ink " +
    "placeholder:text-muted/80 outline-none transition focus:border-ink focus:bg-white " +
    "focus:ring-4 focus:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-60 " +
    "aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger/20";
const errorTextCls = "mt-1.5 text-xs font-semibold text-danger";

export interface VehicleFormProps {
    editingVehicle: InstructorVehicle | null;
    initialType?: VehicleType;
    autoFocusBrandModel?: boolean;
    isSubmitting?: boolean;
    onSubmit: (payload: VehiclePayload) => Promise<unknown>;
    onCancelEdit?: () => void;
    onSuccess?: (mode: "create" | "edit") => void;
}

export function VehicleForm({
    editingVehicle,
    initialType,
    autoFocusBrandModel = false,
    isSubmitting = false,
    onSubmit,
    onCancelEdit,
    onSuccess,
}: VehicleFormProps) {
    const mode: "create" | "edit" = editingVehicle ? "edit" : "create";
    const maxYear = new Date().getFullYear() + 1;

    const [type, setType] = useState<VehicleType | "">(
        editingVehicle?.type ?? initialType ?? "",
    );
    const [brandModel, setBrandModel] = useState(
        editingVehicle?.brand_model ?? "",
    );
    const [year, setYear] = useState(
        editingVehicle ? String(editingVehicle.year) : "",
    );
    const [transmission, setTransmission] = useState<VehicleTransmission | "">(
        editingVehicle?.transmission ?? "",
    );
    const [dualControl, setDualControl] = useState<DualControlChoice>(
        editingVehicle
            ? editingVehicle.dual_control
                ? "sim"
                : "nao"
            : "",
    );
    const [errors, setErrors] = useState<FieldErrors>({});
    const [formError, setFormError] = useState<string | null>(null);
    const [submittingLocal, setSubmittingLocal] = useState(false);

    const typeRef = useRef<HTMLSelectElement | null>(null);
    const brandModelRef = useRef<HTMLInputElement | null>(null);
    const yearRef = useRef<HTMLInputElement | null>(null);
    const transmissionRef = useRef<HTMLSelectElement | null>(null);
    const dualControlYesRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
        if (editingVehicle || autoFocusBrandModel) {
            brandModelRef.current?.focus();
        }
    }, [editingVehicle, autoFocusBrandModel]);

    const busy = isSubmitting || submittingLocal;
    const derivedCategory = type ? TYPE_TO_CATEGORY[type] : null;
    const brandModelLength = brandModel.length;

    function clearFieldError(field: VehicleField) {
        setErrors((current) =>
            current[field] ? { ...current, [field]: undefined } : current,
        );
        setFormError(null);
    }

    function validate(): { errors: FieldErrors; payload?: VehiclePayload } {
        const found: FieldErrors = {};

        if (type !== "carro" && type !== "moto") {
            found.type = "Informe o tipo de veículo (carro ou moto).";
        }

        const trimmedBrandModel = brandModel.trim();
        if (trimmedBrandModel.length === 0) {
            found.brand_model = "Informe a marca e o modelo do veículo.";
        } else if (trimmedBrandModel.length > MAX_BRAND_MODEL_LENGTH) {
            found.brand_model = `A marca e o modelo devem ter no máximo ${MAX_BRAND_MODEL_LENGTH} caracteres.`;
        }

        const trimmedYear = year.trim();
        const parsedYear = Number(trimmedYear);
        if (trimmedYear.length === 0) {
            found.year = "Informe o ano do veículo.";
        } else if (
            !/^\d+$/.test(trimmedYear) ||
            !Number.isInteger(parsedYear) ||
            parsedYear < MIN_YEAR ||
            parsedYear > maxYear
        ) {
            found.year = `Informe um ano válido entre ${MIN_YEAR} e ${maxYear}.`;
        }

        if (transmission !== "manual" && transmission !== "automatico") {
            found.transmission =
                "Informe o tipo de câmbio (manual ou automático).";
        }

        if (dualControl !== "sim" && dualControl !== "nao") {
            found.dual_control = "Informe se o veículo possui duplo comando.";
        }

        if (Object.keys(found).length > 0) {
            return { errors: found };
        }

        return {
            errors: {},
            payload: {
                type: type as VehicleType,
                brand_model: trimmedBrandModel,
                year: parsedYear,
                transmission: transmission as VehicleTransmission,
                dual_control: dualControl === "sim",
            },
        };
    }

    function focusFirstError(found: FieldErrors) {
        if (found.type) {
            typeRef.current?.focus();
        } else if (found.brand_model) {
            brandModelRef.current?.focus();
        } else if (found.year) {
            yearRef.current?.focus();
        } else if (found.transmission) {
            transmissionRef.current?.focus();
        } else if (found.dual_control) {
            dualControlYesRef.current?.focus();
        }
    }

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        setFormError(null);

        const result = validate();
        setErrors(result.errors);
        if (!result.payload) {
            focusFirstError(result.errors);
            return;
        }

        setSubmittingLocal(true);
        try {
            await onSubmit(result.payload);
            if (mode === "create") {
                setType("");
                setBrandModel("");
                setYear("");
                setTransmission("");
                setDualControl("");
                setErrors({});
            }
            onSuccess?.(mode);
        } catch (err) {
            if (err instanceof ApiValidationError) {
                const mapped: FieldErrors = {};
                let unmappedMessage: string | null = null;
                for (const [field, message] of Object.entries(err.fields)) {
                    if (isKnownField(field)) {
                        mapped[field] = message;
                    } else if (!unmappedMessage) {
                        unmappedMessage = message;
                    }
                }
                setErrors(mapped);
                if (unmappedMessage) {
                    setFormError(unmappedMessage);
                } else if (Object.keys(mapped).length === 0) {
                    setFormError(err.message);
                } else {
                    focusFirstError(mapped);
                }
                return;
            }
            if (err instanceof ApiError) {
                setFormError(err.message);
                return;
            }
            setFormError(
                mode === "edit"
                    ? "Não foi possível salvar as alterações do veículo. Tente novamente."
                    : "Não foi possível cadastrar o veículo. Tente novamente.",
            );
        } finally {
            setSubmittingLocal(false);
        }
    }

    const submitLabel =
        mode === "edit"
            ? busy
                ? "Salvando..."
                : "Salvar alterações"
            : busy
              ? "Cadastrando..."
              : "Cadastrar veículo";

    return (
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h2 className="text-lg font-extrabold tracking-tight text-ink">
                        {mode === "edit"
                            ? "Editar veículo"
                            : "Cadastrar veículo"}
                    </h2>
                    <p className="mt-0.5 text-xs text-soft">
                        {mode === "edit"
                            ? `Atualizando ${editingVehicle?.brand_model}.`
                            : "Todos os campos são obrigatórios."}
                    </p>
                </div>
                {derivedCategory && (
                    <span
                        aria-live="polite"
                        className="inline-flex items-center rounded-full bg-ink px-3 py-1 text-xs font-bold text-accent"
                    >
                        Categoria {derivedCategory}
                    </span>
                )}
            </div>

            <div>
                <label htmlFor="vehicle-type" className={labelCls}>
                    Tipo <span className="text-danger">*</span>
                </label>
                <select
                    ref={typeRef}
                    id="vehicle-type"
                    name="type"
                    value={type}
                    disabled={busy}
                    aria-invalid={Boolean(errors.type) || undefined}
                    aria-describedby={
                        errors.type ? "vehicle-type-error" : "vehicle-type-hint"
                    }
                    onChange={(event) => {
                        setType(event.target.value as VehicleType | "");
                        clearFieldError("type");
                    }}
                    className={fieldCls}
                >
                    <option value="">Selecione o tipo</option>
                    <option value="carro">Carro</option>
                    <option value="moto">Moto</option>
                </select>
                {!errors.type && (
                    <p id="vehicle-type-hint" className="mt-1.5 text-xs text-soft">
                        {derivedCategory
                            ? `Categoria derivada automaticamente: Categoria ${derivedCategory}.`
                            : "Carro deriva Categoria B; Moto deriva Categoria A."}
                    </p>
                )}
                {errors.type && (
                    <p
                        id="vehicle-type-error"
                        role="alert"
                        className={errorTextCls}
                    >
                        {errors.type}
                    </p>
                )}
            </div>

            <div>
                <div className="mb-1.5 flex items-baseline justify-between gap-2">
                    <label
                        htmlFor="vehicle-brand-model"
                        className="text-sm font-bold text-ink"
                    >
                        Marca/Modelo <span className="text-danger">*</span>
                    </label>
                    <span
                        className={`text-xs font-medium tabular-nums ${
                            brandModelLength > MAX_BRAND_MODEL_LENGTH
                                ? "text-danger"
                                : "text-muted"
                        }`}
                    >
                        {brandModelLength}/{MAX_BRAND_MODEL_LENGTH}
                    </span>
                </div>
                <input
                    ref={brandModelRef}
                    id="vehicle-brand-model"
                    name="brand_model"
                    type="text"
                    value={brandModel}
                    disabled={busy}
                    placeholder="Ex.: VW Polo 1.0"
                    aria-invalid={Boolean(errors.brand_model) || undefined}
                    aria-describedby={
                        errors.brand_model
                            ? "vehicle-brand-model-error"
                            : undefined
                    }
                    onChange={(event) => {
                        setBrandModel(event.target.value);
                        clearFieldError("brand_model");
                    }}
                    className={fieldCls}
                />
                {errors.brand_model && (
                    <p
                        id="vehicle-brand-model-error"
                        role="alert"
                        className={errorTextCls}
                    >
                        {errors.brand_model}
                    </p>
                )}
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
                <div>
                    <label htmlFor="vehicle-year" className={labelCls}>
                        Ano <span className="text-danger">*</span>
                    </label>
                    <input
                        ref={yearRef}
                        id="vehicle-year"
                        name="year"
                        type="number"
                        inputMode="numeric"
                        min={MIN_YEAR}
                        max={maxYear}
                        value={year}
                        disabled={busy}
                        placeholder={String(new Date().getFullYear())}
                        aria-invalid={Boolean(errors.year) || undefined}
                        aria-describedby={
                            errors.year ? "vehicle-year-error" : undefined
                        }
                        onChange={(event) => {
                            setYear(event.target.value);
                            clearFieldError("year");
                        }}
                        className={fieldCls}
                    />
                    {errors.year && (
                        <p
                            id="vehicle-year-error"
                            role="alert"
                            className={errorTextCls}
                        >
                            {errors.year}
                        </p>
                    )}
                </div>

                <div>
                    <label htmlFor="vehicle-transmission" className={labelCls}>
                        Câmbio <span className="text-danger">*</span>
                    </label>
                    <select
                        ref={transmissionRef}
                        id="vehicle-transmission"
                        name="transmission"
                        value={transmission}
                        disabled={busy}
                        aria-invalid={Boolean(errors.transmission) || undefined}
                        aria-describedby={
                            errors.transmission
                                ? "vehicle-transmission-error"
                                : undefined
                        }
                        onChange={(event) => {
                            setTransmission(
                                event.target.value as VehicleTransmission | "",
                            );
                            clearFieldError("transmission");
                        }}
                        className={fieldCls}
                    >
                        <option value="">Selecione o câmbio</option>
                        <option value="manual">Manual</option>
                        <option value="automatico">Automático</option>
                    </select>
                    {errors.transmission && (
                        <p
                            id="vehicle-transmission-error"
                            role="alert"
                            className={errorTextCls}
                        >
                            {errors.transmission}
                        </p>
                    )}
                </div>
            </div>

            <fieldset
                aria-invalid={Boolean(errors.dual_control) || undefined}
                aria-describedby={
                    errors.dual_control
                        ? "vehicle-dual-control-error"
                        : undefined
                }
            >
                <legend className={labelCls}>
                    Duplo comando <span className="text-danger">*</span>
                </legend>
                <div className="grid grid-cols-2 gap-3">
                    <label
                        className={`flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border text-sm font-bold transition ${
                            dualControl === "sim"
                                ? "border-ink bg-ink text-white"
                                : "border-sand bg-cream/60 text-ink hover:bg-chip"
                        } ${busy ? "cursor-not-allowed opacity-60" : ""}`}
                    >
                        <input
                            ref={dualControlYesRef}
                            type="radio"
                            name="dual_control"
                            value="sim"
                            checked={dualControl === "sim"}
                            disabled={busy}
                            onChange={() => {
                                setDualControl("sim");
                                clearFieldError("dual_control");
                            }}
                            className="accent-accent"
                        />
                        Sim
                    </label>
                    <label
                        className={`flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border text-sm font-bold transition ${
                            dualControl === "nao"
                                ? "border-ink bg-ink text-white"
                                : "border-sand bg-cream/60 text-ink hover:bg-chip"
                        } ${busy ? "cursor-not-allowed opacity-60" : ""}`}
                    >
                        <input
                            type="radio"
                            name="dual_control"
                            value="nao"
                            checked={dualControl === "nao"}
                            disabled={busy}
                            onChange={() => {
                                setDualControl("nao");
                                clearFieldError("dual_control");
                            }}
                            className="accent-accent"
                        />
                        Não
                    </label>
                </div>
                {errors.dual_control && (
                    <p
                        id="vehicle-dual-control-error"
                        role="alert"
                        className={errorTextCls}
                    >
                        {errors.dual_control}
                    </p>
                )}
            </fieldset>

            {formError && (
                <div
                    role="alert"
                    className="rounded-2xl border border-danger-border bg-danger-bg px-4 py-3 text-sm font-semibold text-danger"
                >
                    {formError}
                </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex min-h-12 flex-1 cursor-pointer items-center justify-center rounded-2xl bg-accent px-5 text-sm font-extrabold text-ink shadow-[0_2px_0_rgba(0,0,0,0.18)] transition hover:brightness-105 active:translate-y-px active:shadow-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/30 disabled:cursor-not-allowed disabled:opacity-60"
                >
                    {submitLabel}
                </button>
                {mode === "edit" && onCancelEdit && (
                    <button
                        type="button"
                        disabled={busy}
                        onClick={onCancelEdit}
                        className="inline-flex min-h-12 cursor-pointer items-center justify-center rounded-2xl border border-sand bg-white px-5 text-sm font-bold text-ink transition hover:bg-cream focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/20 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        Cancelar edição
                    </button>
                )}
            </div>
        </form>
    );
}
