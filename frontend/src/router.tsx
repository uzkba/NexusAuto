import { createBrowserRouter, Navigate } from "react-router-dom";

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
            ...adminCredenciamentosRoutes,
            ...instructorsRoutes,
            ...studentsRoutes,
            ...authRoutes,
            { path: "*", element: <NotFoundPage /> },
        ],
    },
]);