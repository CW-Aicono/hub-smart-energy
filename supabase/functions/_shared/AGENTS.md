# Shared control rules

- Resolve ELMI register limits and fixed send scaling through `elmiRegisterSettings.ts` in automatic, manual and PV commands; absent live limits fail closed per direction — hidden inputs must never leave stale manual power limits active.

- Resolve Loxone reference-meter power through `meterPower.ts` from a fresh, tenant/integration-scoped exact-sensor snapshot before legacy sources; keep live freshness separate from history-bucket tolerance — avoids aggregation gaps without extending OCPP freshness or retaining setpoints on missing data.