import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CategoryVehicleAlert } from "../types";
import { CategoryVehicleAlertBanner } from "./CategoryVehicleAlertBanner";

const ALERT_B: CategoryVehicleAlert = {
    code: "missing_vehicle_for_category",
    category: "B",
    missing_vehicle_type: "carro",
    message:
        "Você declarou a categoria B, mas ainda não cadastrou nenhum veículo do tipo carro.",
};

const ALERT_A: CategoryVehicleAlert = {
    code: "missing_vehicle_for_category",
    category: "A",
    missing_vehicle_type: "moto",
    message:
        "Você declarou a categoria A, mas ainda não cadastrou nenhum veículo do tipo moto.",
};

afterEach(() => {
    cleanup();
});

describe("CategoryVehicleAlertBanner (11.2 · Alerta categoria x veículos)", () => {
    it("não renderiza nada quando não há alertas", () => {
        const { container } = render(
            <CategoryVehicleAlertBanner
                alerts={[]}
                onQuickAddVehicle={vi.fn()}
            />,
        );

        expect(container.firstChild).toBeNull();
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("renderiza role=alert com título, mensagens para A e B e dispara callbacks dos CTAs", () => {
        const onQuickAddVehicle = vi.fn();

        render(
            <CategoryVehicleAlertBanner
                alerts={[ALERT_A, ALERT_B]}
                onQuickAddVehicle={onQuickAddVehicle}
            />,
        );

        expect(screen.getByRole("alert")).toBeTruthy();
        expect(
            screen.getByRole("heading", {
                name: "Atenção: incompatibilidade entre categorias e veículos",
            }),
        ).toBeTruthy();
        expect(screen.getByText(ALERT_A.message)).toBeTruthy();
        expect(screen.getByText(ALERT_B.message)).toBeTruthy();

        fireEvent.click(
            screen.getByRole("button", { name: "Cadastrar carro" }),
        );
        expect(onQuickAddVehicle).toHaveBeenCalledWith("carro");

        fireEvent.click(screen.getByRole("button", { name: "Cadastrar moto" }));
        expect(onQuickAddVehicle).toHaveBeenCalledWith("moto");
        expect(onQuickAddVehicle).toHaveBeenCalledTimes(2);
    });
});
