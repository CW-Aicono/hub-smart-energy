# Shared control rules

- Resolve ELMI register limits and fixed send scaling through `elmiRegisterSettings.ts` in automatic, manual and PV commands; absent live limits fail closed per direction — hidden inputs must never leave stale manual power limits active.

- Resolve Loxone reference-meter power through `meterPower.ts` from a fresh, tenant/integration-scoped exact-sensor snapshot before legacy sources; keep live freshness separate from history-bucket tolerance — avoids aggregation gaps without extending OCPP freshness or retaining setpoints on missing data.

- Resolve a storage's state of charge through `storageSoc.ts`: ELMI reads only the register-table binding written by the Miniserver sync, assigned sources are never overwritten by ingest or discovery, and a missing or over-age value is unknown — a wrong or stale state of charge must never permit discharging.

- Write control history through `storageControlLog.ts` only after the setpoint was sent and never let it throw; control and history share `resolveMeterPower` — history must not change control behaviour and must show exactly the value the control used.

- Battery protection applies to automatic and manual setpoints alike (no discharge at minimum or unknown state of charge, no charge when full; minimum power is automatic-only), and the charge-import guard may only lower a setpoint — protection rules must never differ by operating mode.
