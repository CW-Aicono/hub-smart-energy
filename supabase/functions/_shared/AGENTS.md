# Shared control rules

- Decide the station setpoint (register 1200) only in `storageEms.ts` (`decideEms`), called from `zeroGrid.ts` under the per-storage run lock; zero-grid maths stays in `elmiAio.ts` and settings are saved only through `storage-control` with `validateEmsSettings` — one writer and one rule set for UI, server and control.

- Every positive station setpoint is capped by `availableGridKw` (house fuse reserve, station limit, register limit) and new charging modes send 0 kW without configured fuses or a current meter value — fuse limits must never depend on which mode is active.

- OCPP control services filter charge points with `isOcppControlled`; Modbus stations are controlled only by the station energy management — two controllers on one station must not exist.

- Resolve ELMI register limits and fixed send scaling through `elmiRegisterSettings.ts` in automatic, manual and PV commands; absent live limits fail closed per direction — hidden inputs must never leave stale manual power limits active.

- Resolve Loxone reference-meter power through `meterPower.ts` from a fresh, tenant/integration-scoped exact-sensor snapshot before legacy sources; keep live freshness separate from history-bucket tolerance — avoids aggregation gaps without extending OCPP freshness or retaining setpoints on missing data.

- Resolve a storage's state of charge through `storageSoc.ts`: ELMI reads only the register-table binding written by the Miniserver sync, assigned sources are never overwritten by ingest or discovery, and a missing or over-age value is unknown — a wrong or stale state of charge must never permit discharging.

- Write control history through `storageControlLog.ts` only after the setpoint was sent and never let it throw; control and history share `resolveMeterPower`. The history influences control in exactly one place, the repeated-deviation guard (`readMinGuardTrigger`/`resolveMinGuard`): if the history cannot be read the run proceeds normally and the guard keeps its state — history must otherwise show the control's values without changing them.

- Battery protection applies to automatic and manual setpoints alike (no discharge at minimum or unknown state of charge, no charge when full; minimum power is automatic-only), and the charge-import guard may only lower a setpoint — protection rules must never differ by operating mode.

- Save an ELMI station's setup only through `storage-control` `station_setup`: validate with `validateStationSetup` (same rule in UI and server), then write charge point, location fuse and station settings in the single `save_station_energy_setup` transaction, which also audits safety values; "no battery" is refused while a current state of charge is reported — partial saves and an accidental switch must never leave a battery unprotected.
- The operating mode per time comes only from the weekly schedule `energy_storages.ems_schedule` (`activeScheduleMode`: non-overlapping windows, else default mode; with a battery the saved default is always idle, other defaults are converted by `fillDefaultMode` and its database twin `ems_schedule_fill_default`); legacy zero-grid/charge-plan/PV fields are deprecated inputs converted by `scheduleFromLegacy` and its database twin — one schedule, so modes cannot shadow each other, while protections never depend on the mode.

- Station power for surplus and house-connection reserve comes from `stationPower`: the measured value (1070 import, 1072 export) only when it belongs to the same delivery as the reference meter, otherwise the last setpoint — a stale or unverified measurement must not be mistaken for building load.

- The station's minimum power is the per-storage setting (`min_setpoint_kw`, floor `EMS_MIN_POWER_FLOOR_KW`), checked against the smaller live register limit only when both limits are available, and values under the confirmation threshold need `minPowerConfirmed`; a register limit below the minimum sends 0 kW in that direction — the ELMI raises small setpoints to its own minimum, so an unconfirmed low value could export to the grid.

- The per-phase house-connection limit lives in `phaseLimit.ts` and is applied only inside `availableGridKw`, which returns the smaller of the total and the phase result; signed active power per phase is the basis, currents count only on import, and missing or implausible phase values (sum vs. total) fall back to the total calculation with a logged status. Regulator and fast-run precheck call the same function; station currents 1030–1034 are display-only — a phase measurement may only tighten the limit and must never pause control.

- ELMI heartbeat send evidence and polled 1052 feedback use separate UI fields; `heartbeatFeedbackSeenAt`/`heartbeatAckOnline` define the shared five-minute display/uptime grace, and only matching deliveries advance the persisted feedback time. Feedback availability never changes the heartbeat-enabled regulator input — slow polling must not masquerade as transport failure or pause control.

- The PV account (`pvCredit.ts`) is booked only by `book_storage_pv_credit`, called once per regulator run before the decision for the time since the last booking; deposits count only the real PV share (station import minus house import, same delivery, no vehicle, never in charge-plan), withdrawals cover the whole time a setpoint can act, and an unreadable account idles only `pv_zero_grid` — when in doubt credit less and debit more, and never let the account change any other mode.

- ELMI storages are excluded from energy trading, peak shaving and the Copilot capacity sum (database trigger plus filters in those functions) — capacity and efficiency entered for the PV account must not start a second controller or change unrelated recommendations.

- Charging modes per connector live in `chargingMode.ts` (effective mode, allocation, meter sample reading) and are enforced by database triggers (`enforce_connector_charging_mode`, `enforce_charge_point_usage_type`); public charge points always charge immediately and `isOcppControlled` also excludes entries marked `controlled_by_charge_point_id` — the rule must hold on every write path, and one physical station must never get OCPP profiles and Modbus control together.
- `charge_point_active_profile` rows are keyed by charge point, connector, purpose and `source`; each controller reads and writes only its own source — controllers must not overwrite each other's markers.
- PV surplus for wallboxes is feed-in plus the freshly measured charging power of connectors in a PV mode, never the sent limit; without a fresh sample the limit is held and only lowered on grid import — counting the sent limit would raise power the car does not draw.
- A station's OCPP connection is `charge_points.ocpp_link` (`none`/`aicono`/`external`) while `data_source` stays the control source; sessions built from Modbus (`modbusSessions.ts`, run after the setpoints in its own try/catch) exist only without OCPP to AICONO, carry `source = 'modbus'` and are never invoiced (database trigger plus invoice filters) — one source per session, and informational values must never reach billing.
- Grid-operator curtailment reaches Modbus stations only as `curtailmentKw` inside `availableGridKw` (`gridCurtailment.ts`); it can only tighten the fuse-based limit and never replaces missing fuse limits — a legal limit must not unlock grid charging that the fuse rule refuses.
