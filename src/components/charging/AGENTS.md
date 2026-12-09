# Charging components

- ELMI stations render the energy tab through `StationEnergySetup` with section visibility from `stationEnergySections` in `src/lib/chargePointConnection.ts`; other templates keep their own cards — page order and battery-dependent visibility have one tested source and stay bound to the template.
