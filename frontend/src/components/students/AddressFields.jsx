import { useEffect, useState } from "react";
import api from "../../api/axios";
import { Field, LocationSelect } from "./Fields";
import { LINK_LABELS, addressText } from "./profile";
export default function AddressFields({
  addressKey,
  label,
  value = {},
  linked,
  onLink,
  onChange,
  errors = {},
}) {
  const [regionCount, setRegionCount] = useState(null);
  const [regionLabel, setRegionLabel] = useState("Division / State / Province");
  useEffect(() => {
    let alive = true;
    setRegionCount(null);
    if (value.countryCode)
      api
        .get("/students/locations", {
          params: { kind: "regions", country: value.countryCode },
        })
        .then((r) => {
          if (alive) {
            setRegionCount(r.data.data.total);
            const type = r.data.data.items[0]?.type;
            setRegionLabel(
              {
                BD: "Division",
                US: "State",
                AU: "State",
                MY: "State",
                IN: "State",
                CA: "Province",
              }[value.countryCode] ||
                { division: "Division", state: "State", province: "Province" }[
                  type
                ] ||
                "Division / State / Province",
            );
          }
        })
        .catch(() => {
          if (alive) setRegionCount(null);
        });
    return () => {
      alive = false;
    };
  }, [value.countryCode]);
  const key = `addresses.${addressKey}`;
  const set = (k, v) => onChange({ ...value, [k]: v });
  return (
    <fieldset className="profile-address min-w-0 space-y-4 rounded-xl border p-4">
      <legend className="px-1 text-sm font-semibold">{label}</legend>
      {LINK_LABELS[addressKey] && (
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={!!linked}
            onChange={(e) => onLink(e.target.checked)}
          />
          {LINK_LABELS[addressKey]}
        </label>
      )}
      {linked ? (
        <div className="rounded bg-muted/50 p-3 text-sm">
          <p className="font-medium">Inherited address · read-only</p>
          <p className="mt-1 whitespace-pre-wrap break-words">
            {addressText(value)}
          </p>
        </div>
      ) : (
        <>
          <LocationSelect
            name={`${key}.countryCode`}
            label="Country"
            value={value.countryCode}
            displayValue={value.countryName}
            error={errors[`${key}.countryCode`]}
            onChange={(c) =>
              onChange({
                ...value,
                countryCode: c.value,
                countryName: c.label,
                regionCode: "",
                regionName: "",
                cityId: "",
                cityName: "",
                manualRegion: false,
                manualCity: false,
              })
            }
          />
          {value.countryCode && regionCount !== 0 && (
            <>
              <LocationSelect
                name={`${key}.regionCode`}
                label={regionLabel}
                kind="regions"
                country={value.countryCode}
                value={value.regionCode}
                displayValue={value.regionName}
                disabled={value.manualRegion}
                error={errors[`${key}.regionCode`]}
                onChange={(r) =>
                  onChange({
                    ...value,
                    regionCode: r.value,
                    regionName: r.label,
                    cityId: "",
                    cityName: "",
                  })
                }
              />
              <label className="flex gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={!!value.manualRegion}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      manualRegion: e.target.checked,
                      regionCode: "",
                      regionName: "",
                      cityId: "",
                      cityName: "",
                      manualCity: e.target.checked,
                    })
                  }
                />
                Enter administrative area manually if it is missing
              </label>
              {value.manualRegion && (
                <Field
                  label={`${regionLabel} (manual entry)`}
                  value={value.regionName}
                  onChange={(v) => set("regionName", v)}
                />
              )}
            </>
          )}
          {value.countryCode && (
            <>
              {!value.manualCity && !value.manualRegion && (
                <LocationSelect
                  name={`${key}.cityId`}
                  label="City"
                  kind="cities"
                  country={value.countryCode}
                  region={value.regionCode}
                  value={value.cityId}
                  displayValue={value.cityName}
                  disabled={regionCount !== 0 && !value.regionCode}
                  error={errors[`${key}.cityId`]}
                  onChange={(c) =>
                    onChange({ ...value, cityId: c.value, cityName: c.label })
                  }
                />
              )}
              <label className="flex gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={!!value.manualCity || !!value.manualRegion}
                  disabled={value.manualRegion}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      manualCity: e.target.checked,
                      cityId: "",
                      cityName: "",
                    })
                  }
                />
                Enter city manually if it is missing
              </label>
              {(value.manualCity || value.manualRegion) && (
                <Field
                  label="City (manual entry)"
                  name={`${key}.cityName`}
                  value={value.cityName}
                  onChange={(v) => set("cityName", v)}
                />
              )}
            </>
          )}
          <div className="space-y-1">
            <label htmlFor={`${key}.line1`} className="text-sm font-medium">
              Detailed Address
            </label>
            <textarea
              id={`${key}.line1`}
              rows={3}
              className="w-full rounded-md border bg-background p-3 text-sm"
              value={value.line1 || ""}
              onChange={(e) => set("line1", e.target.value)}
            />
            {errors[`${key}.line1`] && (
              <p id={`${key}.line1-error`} role="alert" className="text-sm text-destructive">
                {errors[`${key}.line1`]}
              </p>
            )}
          </div>
          <Field
            label="Postcode (optional)"
            name={`${key}.postcode`}
            value={value.postcode}
            onChange={(v) => set("postcode", v)}
          />
          {value.legacyText && (
            <p className="break-words text-xs text-muted-foreground">
              Preserved original address: {value.legacyText}
            </p>
          )}
        </>
      )}
    </fieldset>
  );
}
