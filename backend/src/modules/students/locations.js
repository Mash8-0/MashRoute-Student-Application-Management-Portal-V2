const dataset = require("@countrystatecity/countries");
const {
  fail,
  str,
  ADDRESS_KEYS,
  LINKS,
  resolveAddresses,
} = require("./profileRules");
const cache = new Map();
function cached(key, load) {
  if (!cache.has(key))
    cache.set(
      key,
      load().catch((e) => {
        cache.delete(key);
        throw e;
      }),
    );
  return cache.get(key);
}
const countries = () => cached("countries", () => dataset.getCountries());
const regions = (code) =>
  cached(`regions:${code}`, () => dataset.getStatesOfCountry(code));
const cities = (code, region) =>
  cached(`cities:${code}:${region || ""}`, () =>
    dataset.getCitiesOfState(code, region || null),
  );
async function lookup(query = {}) {
  const country = String(query.country || "").toUpperCase();
  const region = String(query.region || "");
  if (country && !(await countries()).some((c) => c.iso2 === country))
    fail("country", "Select a valid country");
  let rows,
    kind = query.kind || "countries";
  if (kind === "countries")
    rows = (await countries()).map((c) => ({
      value: c.iso2,
      label: c.name,
      nationality: c.nationality,
      callingCode: c.phonecode,
    }));
  else if (kind === "regions")
    rows = (await regions(country)).map((r) => ({
      value: r.iso2 || String(r.id),
      label: r.name,
      type: r.type,
    }));
  else if (kind === "cities")
    rows = (await cities(country, region)).map((c) => ({
      value: String(c.id),
      label: c.name,
    }));
  else fail("kind", "Unsupported location query");
  const q = String(query.q || "")
    .trim()
    .toLowerCase();
  const filtered = rows.filter(
    (r) => !q || `${r.label} ${r.nationality || ""}`.toLowerCase().includes(q),
  );
  const offset = Math.max(0, Math.min(100000, Number(query.offset) || 0));
  return {
    items: filtered.slice(offset, offset + (kind === "countries" ? 300 : 100)),
    total: filtered.length,
    source: "Countries States Cities Database",
    license: "ODbL-1.0",
    version: dataset.getDataVersion(),
  };
}
async function cleanAddress(input = {}, previous = {}, field) {
  const a = {};
  for (const key of [
    "countryCode",
    "countryName",
    "regionCode",
    "regionName",
    "cityId",
    "cityName",
    "line1",
    "postcode",
    "legacyText",
  ])
    a[key] = str(input[key]);
  a.manualRegion = !!input.manualRegion;
  a.manualCity = !!input.manualCity;
  // Ignore stale dependent IDs when a client changes the parent selection.
  if (
    a.countryCode !== previous.countryCode &&
    a.regionCode &&
    a.regionCode === previous.regionCode
  ) {
    a.regionCode = null;
    a.regionName = null;
    a.cityId = null;
    a.cityName = null;
  }
  if (
    (a.countryCode !== previous.countryCode ||
      a.regionCode !== previous.regionCode) &&
    a.cityId &&
    a.cityId === previous.cityId
  ) {
    a.cityId = null;
    a.cityName = null;
  }
  if (a.countryCode) {
    const c = (await countries()).find((c) => c.iso2 === a.countryCode);
    if (!c) fail(`${field}.countryCode`, "Select a valid country");
    a.countryName = c.name;
    if (a.regionCode) {
      const r = (await regions(a.countryCode)).find(
        (r) => (r.iso2 || String(r.id)) === a.regionCode,
      );
      if (!r)
        fail(
          `${field}.regionCode`,
          "Administrative area does not belong to this country",
        );
      a.regionName = r.name;
      a.manualRegion = false;
    }
    if (a.cityId) {
      const city = (await cities(a.countryCode, a.regionCode)).find(
        (c) => String(c.id) === a.cityId,
      );
      if (!city)
        fail(
          `${field}.cityId`,
          "City does not belong to this country and administrative area",
        );
      a.cityName = city.name;
      a.manualCity = false;
    }
  } else if (a.regionCode || a.cityId)
    fail(`${field}.countryCode`, "Select a country before choosing a location");
  return a;
}
async function cleanAddresses(input, links, previous = {}) {
  for (const key of Object.keys(links))
    if (!Object.hasOwn(LINKS, key) || typeof links[key] !== "boolean")
      fail("addressLinks", "Invalid address relationship");
  const clean = {};
  for (const key of ADDRESS_KEYS)
    if (!links[key])
      clean[key] = await cleanAddress(
        input[key] || {},
        previous[key] || {},
        `addresses.${key}`,
      );
  return resolveAddresses(clean, links);
}
module.exports = { lookup, countries, regions, cities, cleanAddresses };
