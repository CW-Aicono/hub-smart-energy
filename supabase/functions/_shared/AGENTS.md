# Shared control rules

- Resolve Loxone reference-meter power through `meterPower.ts` from a fresh, tenant/integration-scoped exact-sensor snapshot before legacy sources; keep live freshness separate from history-bucket tolerance — avoids aggregation gaps without extending OCPP freshness or retaining setpoints on missing data.