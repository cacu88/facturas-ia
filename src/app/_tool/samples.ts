// Facturas de ejemplo (inventadas) en public/samples/, generadas con `npm run samples`.
export const SAMPLES = [
  { file: "panaderia-la-espiga.pdf", label: "Panadería · IVA 22% y 10%" },
  { file: "distribuidora-andina-usd.pdf", label: "Distribuidora · en dólares" },
  { file: "ticket-ferreteria-foto.png", label: "Ticket · foto torcida" },
  { file: "imprenta-con-error.pdf", label: "Imprenta · total con error" },
] as const;
