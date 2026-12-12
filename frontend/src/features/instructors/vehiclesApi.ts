import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../../lib/api";
import { parseErrorResponse } from "./reviews";
import type {
    InstructorVehicle,
    InstructorVehiclesResponse,
    VehiclePayload,
} from "./types";

export const INSTRUCTOR_VEHICLES_QUERY_KEY = ["instrutor-me-veiculos"] as const;

export async function listMyVehicles(
    signal?: AbortSignal,
): Promise<InstructorVehiclesResponse> {
    const res = await apiFetch("/instrutores/me/veiculos", {
        signal,
        headers: { Accept: "application/json" },
    });
    if (!res.ok) throw await parseErrorResponse(res);
    return (await res.json()) as InstructorVehiclesResponse;
}

export async function createVehicle(
    payload: VehiclePayload,
): Promise<InstructorVehicle> {
    const res = await apiFetch("/instrutores/me/veiculos", {
        method: "POST",
        headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
    });
    if (!res.ok) throw await parseErrorResponse(res);
    return (await res.json()) as InstructorVehicle;
}

export async function updateVehicle(
    vehicleId: number,
    payload: VehiclePayload,
): Promise<InstructorVehicle> {
    const res = await apiFetch(`/instrutores/me/veiculos/${vehicleId}`, {
        method: "PUT",
        headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
    });
    if (!res.ok) throw await parseErrorResponse(res);
    return (await res.json()) as InstructorVehicle;
}

export async function deleteVehicle(vehicleId: number): Promise<void> {
    const res = await apiFetch(`/instrutores/me/veiculos/${vehicleId}`, {
        method: "DELETE",
        headers: { Accept: "application/json" },
    });
    if (!res.ok) throw await parseErrorResponse(res);
}

export function useMyVehicles(enabled = true) {
    return useQuery({
        queryKey: INSTRUCTOR_VEHICLES_QUERY_KEY,
        queryFn: ({ signal }) => listMyVehicles(signal),
        enabled,
        retry: false,
    });
}

function invalidateInstructorVehicleQueries(
    queryClient: ReturnType<typeof useQueryClient>,
    instructorId?: string,
) {
    void queryClient.invalidateQueries({
        queryKey: INSTRUCTOR_VEHICLES_QUERY_KEY,
    });
    if (instructorId) {
        void queryClient.invalidateQueries({
            queryKey: ["instrutor", instructorId],
            exact: true,
        });
    }
}

export function useCreateVehicle(instructorId?: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (payload: VehiclePayload) => createVehicle(payload),
        onSuccess: () => {
            invalidateInstructorVehicleQueries(queryClient, instructorId);
        },
    });
}

export function useUpdateVehicle(instructorId?: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({
            vehicleId,
            payload,
        }: {
            vehicleId: number;
            payload: VehiclePayload;
        }) => updateVehicle(vehicleId, payload),
        onSuccess: () => {
            invalidateInstructorVehicleQueries(queryClient, instructorId);
        },
    });
}

export function useDeleteVehicle(instructorId?: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (vehicleId: number) => deleteVehicle(vehicleId),
        onSuccess: () => {
            invalidateInstructorVehicleQueries(queryClient, instructorId);
        },
    });
}
