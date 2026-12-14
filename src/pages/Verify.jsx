import { useCallback, useEffect, useRef, useState } from "react";
import { Link as RouterLink, useSearchParams } from "react-router-dom";
import { Alert, Box, Button, CircularProgress, Container, Link, Paper, Stack, TextField, Typography } from "@mui/material";
import QrCodeScannerIcon from "@mui/icons-material/QrCodeScanner";
import CheckCircleIcon from "@mui/icons-material/CheckCircleOutline";
import InfoIcon from "@mui/icons-material/InfoOutlined";
import WarningIcon from "@mui/icons-material/WarningAmber";
import ErrorIcon from "@mui/icons-material/ErrorOutline";
import HelpIcon from "@mui/icons-material/HelpOutline";
import * as api from "../api.js";

// Verificación pública: el paciente escanea la caja (o carga los datos a mano) y ve si el lote está
// en regla. El texto de cada chequeo lo arma el backend (backend/verify/verdict.js), así la web y
// la app dicen lo mismo; acá solo se muestra.

const STATUS = {
    ok: { color: "success", Icon: CheckCircleIcon },
    warning: { color: "warning", Icon: WarningIcon },
    danger: { color: "error", Icon: ErrorIcon },
    unknown: { color: "info", Icon: HelpIcon },
};
const CHECK = {
    ok: { color: "success.main", Icon: CheckCircleIcon, label: "En regla" },
    info: { color: "info.main", Icon: InfoIcon, label: "Para tener en cuenta" },
    warning: { color: "warning.main", Icon: WarningIcon, label: "Atención" },
    danger: { color: "error.main", Icon: ErrorIcon, label: "Alerta" },
};
const ORG = { LabMSP: "Laboratorio", DistMSP: "Droguería", FarmaMSP: "Farmacia", RegMSP: "Regulador" };

const hasDetector = () => typeof window !== "undefined" && "BarcodeDetector" in window;
const formatDate = (iso) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("es-AR", { day: "numeric", month: "long", year: "numeric" }) : "");

// Lee DataMatrix y QR con la cámara, con el detector del navegador (Chrome en Android, entre otros).
function Scanner({ onCode, onClose }) {
    const video = useRef(null);
    const [error, setError] = useState("");
    useEffect(() => {
        let stream;
        let timer;
        let stopped = false;
        (async () => {
            try {
                const detector = new window.BarcodeDetector({ formats: ["data_matrix", "qr_code"] });
                stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
                if (stopped) return;
                video.current.srcObject = stream;
                await video.current.play();
                const tick = async () => {
                    if (stopped) return;
                    try {
                        const [found] = await detector.detect(video.current);
                        if (found?.rawValue) return onCode(found.rawValue);
                    } catch {
                        // un cuadro que no se pudo analizar: sigue con el próximo
                    }
                    timer = setTimeout(tick, 250);
                };
                tick();
            } catch {
                setError("No pudimos usar la cámara. Revisá el permiso del navegador, o cargá los datos a mano.");
            }
        })();
        return () => {
            stopped = true;
            clearTimeout(timer);
            stream?.getTracks().forEach((t) => t.stop());
        };
    }, [onCode]);
    return (
        <Stack spacing={1.5}>
            {error ? (
                <Alert severity="warning">{error}</Alert>
            ) : (
                <Box sx={{ position: "relative", borderRadius: 2, overflow: "hidden", bgcolor: "common.black", aspectRatio: "4 / 3" }}>
                    <Box component="video" ref={video} muted playsInline aria-label="Cámara" sx={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    <Box aria-hidden sx={{ position: "absolute", inset: "22%", border: "3px solid", borderColor: "common.white", borderRadius: 2, opacity: 0.8 }} />
                </Box>
            )}
            <Typography variant="body2" color="text.secondary">
                Apuntá al código cuadrado de la caja (DataMatrix), cerca del lote y el vencimiento.
            </Typography>
            <Button onClick={onClose}>Cancelar</Button>
        </Stack>
    );
}

function ManualForm({ onSubmit, busy }) {
    const [form, setForm] = useState({ gtin: "", lot: "", expiry: "" });
    const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
    return (
        <Stack
            component="form"
            spacing={2}
            onSubmit={(e) => {
                e.preventDefault();
                onSubmit({ gtin: form.gtin.replace(/\D/g, ""), lot: form.lot.trim(), expiry: form.expiry || undefined });
            }}
        >
            <TextField label="GTIN" value={form.gtin} onChange={set("gtin")} required helperText="El número de 13 o 14 dígitos junto a (01) en la caja." slotProps={{ htmlInput: { inputMode: "numeric" } }} />
            <TextField label="Lote" value={form.lot} onChange={set("lot")} required helperText="Junto a (10) o «Lote» en la caja." />
            <TextField label="Vencimiento" type="date" value={form.expiry} onChange={set("expiry")} helperText="Opcional: se compara con el registrado." slotProps={{ inputLabel: { shrink: true } }} />
            <Box>
                <Button type="submit" variant="contained" disabled={busy || !form.gtin.trim() || !form.lot.trim()}>
                    Verificar
                </Button>
            </Box>
        </Stack>
    );
}

function Result({ result, onAgain }) {
    const { color, Icon } = STATUS[result.status] ?? STATUS.unknown;
    return (
        <Stack spacing={2.5}>
            <Paper variant="outlined" sx={{ overflow: "hidden", borderColor: `${color}.main` }}>
                <Box sx={{ bgcolor: `${color}.main`, color: `${color}.contrastText`, px: 2.5, py: 2, display: "flex", gap: 1.5, alignItems: "center" }}>
                    <Icon sx={{ fontSize: 36 }} aria-hidden />
                    <Typography component="h2" variant="h5" sx={{ fontWeight: 600 }}>
                        {result.headline}
                    </Typography>
                </Box>
                <Box sx={{ px: 2.5, py: 2 }}>
                    {result.product && (
                        <Typography variant="h6" component="p">
                            {result.product}
                        </Typography>
                    )}
                    <Typography color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
                        Lote {result.lot}
                        {result.expiryDate && ` · vence el ${formatDate(result.expiryDate)}`}
                        {result.gtin && ` · GTIN ${result.gtin}`}
                    </Typography>
                    <Typography sx={{ mt: 1.5 }}>{result.advice}</Typography>
                </Box>
            </Paper>

            <Box component="ul" aria-label="Lo que se revisó" sx={{ listStyle: "none", m: 0, p: 0 }}>
                {result.checks.map((c, i) => {
                    const check = CHECK[c.result] ?? CHECK.info;
                    return (
                        <Box component="li" key={`${c.id}-${i}`} sx={{ display: "flex", gap: 1.5, py: 1.25, borderTop: 1, borderColor: "divider", "&:first-of-type": { borderTop: 0 } }}>
                            <check.Icon sx={{ color: check.color, mt: "2px" }} titleAccess={check.label} />
                            <Typography>{c.text}</Typography>
                        </Box>
                    );
                })}
            </Box>

            {result.shipments?.length > 0 && (
                <Box>
                    <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
                        Recorrido
                    </Typography>
                    <Box component="ol" sx={{ m: 0, pl: 2.5 }}>
                        {result.shipments.map((s, i) => (
                            <Typography component="li" key={i} variant="body2" color="text.secondary">
                                {ORG[s.from] ?? s.from} → {ORG[s.to] ?? s.to}:{" "}
                                {!s.monitored ? "sin sensor de temperatura" : s.verdict === "COMPROMISED" ? "la temperatura salió de rango" : s.verdict === "COMPLIANT" ? "temperatura en rango" : "monitoreándose"}
                            </Typography>
                        ))}
                    </Box>
                </Box>
            )}

            <Typography variant="body2" color="text.secondary">
                Esta verificación revisa el registro del lote, no la caja en sí: no reemplaza la consulta con tu farmacéutico.
            </Typography>
            <Box>
                <Button variant="outlined" onClick={onAgain}>
                    Verificar otro medicamento
                </Button>
            </Box>
        </Stack>
    );
}

export default function Verify() {
    const [params, setParams] = useSearchParams();
    const [mode, setMode] = useState("start"); // start | scan | manual
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const [result, setResult] = useState(null);

    const run = useCallback(async (query) => {
        setBusy(true);
        setError(null);
        setResult(null);
        try {
            setResult(await api.verifyMedicine(query));
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
            setMode("start");
        }
    }, []);

    // /verificar?code=... : un QR o un enlace que ya trae el código.
    const linked = params.get("code");
    useEffect(() => {
        if (linked) run({ code: linked });
    }, [linked, run]);

    const onCode = useCallback((code) => run({ code }), [run]);
    const again = () => {
        setResult(null);
        setError(null);
        if (linked) setParams({});
    };

    return (
        <Box sx={{ minHeight: "100vh", bgcolor: "background.default" }}>
            <Container maxWidth="sm" sx={{ py: { xs: 3, sm: 5 } }}>
                <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", mb: 3 }}>
                    {/* Fuera del Layout no hay --brand: el color sale del tema. */}
                    <Box component="svg" viewBox="0 0 32 32" aria-hidden sx={{ width: 30, height: 30, color: "primary.main" }}>
                        <rect width="32" height="32" rx="6" fill="currentColor" />
                        <path d="M13 6h6v7h7v6h-7v7h-6v-7H6v-6h7z" fill="#fff" />
                    </Box>
                    <Typography component="span" sx={{ fontFamily: (t) => t.typography.h6.fontFamily, fontWeight: 600, fontSize: "1.2rem" }}>
                        PharmaTrace
                    </Typography>
                </Stack>

                {!result && (
                    <>
                        <Typography component="h1" variant="h4" sx={{ mb: 1 }}>
                            Verificá tu medicamento
                        </Typography>
                        <Typography color="text.secondary" sx={{ mb: 3 }}>
                            Escaneá el código de la caja para ver si el lote está registrado, si fue retirado del mercado, si está vencido y cómo viajó.
                        </Typography>
                    </>
                )}

                {error && (
                    <Alert severity="error" sx={{ mb: 2 }}>
                        {error}
                    </Alert>
                )}
                {busy && (
                    <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", py: 3 }}>
                        <CircularProgress size={24} />
                        <Typography>Consultando la red…</Typography>
                    </Stack>
                )}

                {!busy && result && <Result result={result} onAgain={again} />}

                {!busy && !result && mode === "start" && (
                    <Stack spacing={1.5} sx={{ alignItems: "flex-start" }}>
                        {hasDetector() && (
                            <Button size="large" variant="contained" startIcon={<QrCodeScannerIcon />} onClick={() => setMode("scan")}>
                                Escanear la caja
                            </Button>
                        )}
                        <Button onClick={() => setMode("manual")} variant={hasDetector() ? "text" : "contained"}>
                            Cargar los datos a mano
                        </Button>
                        {!hasDetector() && (
                            <Typography variant="body2" color="text.secondary">
                                Este navegador no lee códigos con la cámara. Copiá el GTIN y el lote impresos en la caja.
                            </Typography>
                        )}
                    </Stack>
                )}
                {!busy && !result && mode === "scan" && <Scanner onCode={onCode} onClose={() => setMode("start")} />}
                {!busy && !result && mode === "manual" && <ManualForm onSubmit={run} busy={busy} />}

                <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 5 }}>
                    ¿Trabajás en la red?{" "}
                    <Link component={RouterLink} to="/">
                        Entrá al panel
                    </Link>
                    .
                </Typography>
            </Container>
        </Box>
    );
}
