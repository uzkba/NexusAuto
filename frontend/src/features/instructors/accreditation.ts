import { useMutation } from "@tanstack/react-query";
import { BASE_URL } from "../../lib/api";
import { parseErrorResponse } from "./reviews";

export interface AccreditationUploadOut {
    id: number;
    status: "pendente" | "aprovado" | "rejeitado";
}

export async function uploadAccreditationFile(
    file: File,
): Promise<AccreditationUploadOut> {
    const body = new FormData();
    body.append("file", file);

    const res = await fetch(
        `${BASE_URL}/instrutores/me/credenciamento/arquivo`,
        {
            method: "POST",
            // Sem Content-Type: o browser define o multipart com o boundary.
            headers: { Accept: "application/json" },
            body,
        },
    );
    if (!res.ok) throw await parseErrorResponse(res);
    return (await res.json()) as AccreditationUploadOut;
}

export function useUploadAccreditationFile() {
    return useMutation({ mutationFn: uploadAccreditationFile });
}