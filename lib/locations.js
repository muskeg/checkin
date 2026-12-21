function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

function isDisclosedAddress(value) {
  const address = text(value);
  return Boolean(address) &&
    !/^(address not disclosed|not disclosed|undisclosed|withheld|private|not available|n\/a)$/i.test(address);
}

export function resolveMapLocation(submitted, directory = null) {
  const locator = text(submitted.gridLocator);
  if (locator) {
    return { source: "locator", locator, label: `Locator ${locator.toUpperCase()}` };
  }

  const customLocation = [
    text(submitted.city),
    text(submitted.province),
    text(submitted.country),
  ].filter(Boolean);
  if (customLocation.length) {
    return {
      source: "custom",
      query: customLocation.join(", "),
      label: customLocation.join(" · "),
    };
  }

  if (!directory || !isDisclosedAddress(directory.address)) return null;
  const address = [
    directory.address,
    directory.city,
    directory.province,
    directory.postalCode,
    directory.country,
  ].map(text).filter(Boolean);
  if (!address.length) return null;
  return {
    source: "ISED",
    query: address.join(", "),
    label: [directory.city, directory.province, directory.country].map(text).filter(Boolean).join(" · "),
  };
}
