import type { RouteObject } from "react-router-dom";
import AdminCredenciamentosPage from "./pages/AdminCredenciamentosPage";

export const adminCredenciamentosRoutes: RouteObject[] = [
    { path: "/admin/credenciamentos", element: <AdminCredenciamentosPage /> },
];
