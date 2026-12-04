/**
 * Envoi automatique d'une demande sur WhatsApp APRÈS son enregistrement.
 *
 * 1. `openWhatsAppTab()` — à appeler tout au début du clic/submit (geste utilisateur),
 *    sinon le navigateur bloque l'ouverture de l'onglet.
 * 2. La demande est enregistrée (API / Supabase).
 * 3. `sendToWhatsApp(tab, url)` — redirige l'onglet vers WhatsApp (ou, si les popups
 *    sont bloquées, ouvre WhatsApp dans l'onglet courant).
 * En cas d'échec de l'enregistrement : `cancelWhatsAppTab(tab)`.
 */
export function openWhatsAppTab(): Window | null {
  if (typeof window === "undefined") return null;
  const tab = window.open("", "_blank");
  if (tab) tab.opener = null;
  return tab;
}

export function sendToWhatsApp(tab: Window | null, url: string): void {
  if (tab && !tab.closed) {
    tab.location.href = url;
  } else {
    window.location.href = url;
  }
}

export function cancelWhatsAppTab(tab: Window | null): void {
  tab?.close();
}
