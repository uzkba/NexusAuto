import type { RouteObject } from "react-router-dom";
import RegisterPage from "./pages/RegisterPage";

export const authRoutes: RouteObject[] = [{ path: "/cadastro", element: <RegisterPage /> }];