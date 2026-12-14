import { useMemo } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { CssBaseline, ThemeProvider, useMediaQuery } from "@mui/material";
import { buildTheme } from "./theme.js";
import Layout from "./components/Layout.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Batches from "./pages/Batches.jsx";
import Register from "./pages/Register.jsx";
import Cargo from "./pages/Cargo.jsx";
import ColdChain from "./pages/ColdChain.jsx";
import Notifications from "./pages/Notifications.jsx";
import NotFound from "./pages/NotFound.jsx";
import Verify from "./pages/Verify.jsx";

export default function App() {
    const prefersDark = useMediaQuery("(prefers-color-scheme: dark)");
    const theme = useMemo(() => buildTheme(prefersDark ? "dark" : "light"), [prefersDark]);

    return (
        <ThemeProvider theme={theme}>
            <CssBaseline />
            <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                <Routes>
                    {/* Pública, para el paciente: fuera del layout de operación (sin menú ni clave). */}
                    <Route path="verificar" element={<Verify />} />
                    <Route element={<Layout />}>
                        <Route index element={<Dashboard />} />
                        <Route path="batches/:batchId?" element={<Batches />} />
                        <Route path="register" element={<Register />} />
                        <Route path="cargo/:cargoId?" element={<Cargo />} />
                        <Route path="coldchain/:cargoId?" element={<ColdChain />} />
                        <Route path="notifications" element={<Notifications />} />
                        <Route path="*" element={<NotFound />} />
                    </Route>
                </Routes>
            </BrowserRouter>
        </ThemeProvider>
    );
}
