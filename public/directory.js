export function normalizeDirectorySearch(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export function directorySearchMatches(contact, query) {
  const needle = normalizeDirectorySearch(query);
  if (!needle) return true;
  return [
    contact.callsign,
    contact.name,
    contact.clubName,
    contact.city,
    contact.province,
    contact.country,
    contact.gridLocator,
    contact.personalNotes,
  ].some((value) => normalizeDirectorySearch(value).includes(needle));
}
