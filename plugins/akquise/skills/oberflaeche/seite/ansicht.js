// Which view the page shows (KL-16, docs/weboberflaeche-start-profil-design.md):
// "start" on the first start (no profile, no run), "profil" while a profile run is active,
// "normal" otherwise. Pure functions of the page state, so they can be tested in Node.

// profilKey is null until GET /api/profil answered: until then the page keeps the normal view.
export function chooseView({ profilKey, profil, aktiv, modul }) {
  if (profilKey === null) return "normal";
  if (aktiv && modul === "profil") return "profil";
  if (!aktiv && profil === null) return "start";
  return "normal";
}

// The run does not end by itself once the profile is saved (Claude just waits), so the page
// offers "Weiter zur Übersicht" as soon as a profile exists that changed during this run.
export function showFinishCard({ aktiv, modul, wartet, openCard, profil, profilKey, profilKeyAtStart }) {
  return Boolean(aktiv && modul === "profil" && wartet && !openCard && profil !== null && profilKey !== profilKeyAtStart);
}
