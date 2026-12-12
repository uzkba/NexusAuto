import type { RouteObject } from "react-router-dom";
import AdminDenunciasPage from "./pages/AdminDenunciasPage";

export const adminAvaliacoesRoutes: RouteObject[] = [
    { path: "/admin/denuncias", element: <AdminDenunciasPage /> },
];
