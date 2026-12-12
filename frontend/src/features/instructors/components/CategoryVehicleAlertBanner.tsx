import type { CategoryVehicleAlert, VehicleType } from "../types";

const CTA_LABEL: Record<VehicleType, string> = {
    carro: "Cadastrar carro",
    moto: "Cadastrar moto",
};

export interface CategoryVehicleAlertBannerProps {
    alerts: CategoryVehicleAlert[];
    onQuickAddVehicle: (type: VehicleType) => void;
}

export function CategoryVehicleAlertBanner({
    alerts,
    onQuickAddVehicle,
}: CategoryVehicleAlertBannerProps) {
    if (alerts.length === 0) {
        return null;
    }

    return (
        <section
            role="alert"
            aria-label="Incompatibilidade entre categorias e veículos"
            className="rounded-[24px] border border-warn-border bg-warn-bg p-4 text-ink sm:p-5"
        >
            <div className="flex items-start gap-3">
                <span
                    aria-hidden="true"
                    className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-warn/15 text-warn"
                >
                    <svg
                        viewBox="0 0 24 24"
                        className="size-4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        <path d="M12 9v4" />
                        <path d="M12 17h.01" />
                        <path d="M10.3 3.9 1.8 18.4A2 2 0 0 0 3.5 21.4h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
                    </svg>
                </span>
                <div className="min-w-0 flex-1">
                    <h2 className="text-sm font-extrabold text-warn">
                        Atenção: incompatibilidade entre categorias e veículos
                    </h2>
                    <ul className="mt-3 space-y-2.5">
                        {alerts.map((alert) => (
                            <li
                                key={`${alert.code}-${alert.category}`}
                                className="flex flex-col gap-2.5 rounded-2xl border border-warn-border/70 bg-white/70 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                            >
                                <p className="text-sm font-medium leading-snug text-ink">
                                    {alert.message}
                                </p>
                                <button
                                    type="button"
                                    onClick={() =>
                                        onQuickAddVehicle(
                                            alert.missing_vehicle_type,
                                        )
                                    }
                                    className="inline-flex min-h-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-ink px-4 text-xs font-bold text-white transition hover:bg-dark focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/30"
                                >
                                    {CTA_LABEL[alert.missing_vehicle_type]}
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        </section>
    );
}
