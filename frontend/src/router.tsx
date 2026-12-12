import { createBrowserRouter, Navigate } from "react-router-dom";

import { adminAvaliacoesRoutes } from "./features/admin_avaliacoes/routes";
import { adminCredenciamentosRoutes } from "./features/adminCredenciamentos/routes";
import { instructorsRoutes } from "./features/instructors/routes";
import { studentsRoutes } from "./features/students/routes";
import NotFoundPage from "./pages/NotFoundPage";
import RouteError from "./pages/RouteError";
import { authRoutes } from "./features/auth/routes";

export const router = createBrowserRouter([
    {
        errorElement: <RouteError />,
        children: [
            { path: "/", element: <Navigate to="/instrutores" replace /> },
            ...adminAvaliacoesRoutes,
            ...adminCredenciamentosRoutes,
            ...instructorsRoutes,
            ...studentsRoutes,
            ...authRoutes,
            { path: "*", element: <NotFoundPage /> },
        ],
    },
]);