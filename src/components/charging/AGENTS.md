# Charging components

- ELMI stations render the energy tab through `StationEnergySetup` with section visibility from `stationEnergySections` in `src/lib/chargePointConnection.ts`; other templates keep their own cards — page order and battery-dependent visibility have one tested source and stay bound to the template.
- With a battery the automatic/manual switch lives inside the storage section (no separate `mode` section) and only toggles which fields are shown; switching still goes through `storage-control` — zero-grid control is switched where it is configured, without a second switching path.
