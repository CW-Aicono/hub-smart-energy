ALTER TABLE public.energy_storages ADD COLUMN IF NOT EXISTS cp_power_unit text;
COMMENT ON COLUMN public.energy_storages.cp_power_unit IS 'Explicit Loxone output unit for charge point A/B power; W or kW, distinct from Modbus raw scaling.';
UPDATE public.energy_storages SET cp_power_unit = 'kW' WHERE charge_point_id = '8ae1e377-7f97-497a-b2d1-389e42ef3d50' AND cp_power_unit IS NULL;
UPDATE public.energy_storages SET register_bindings = register_bindings - 'cp_power_unit' WHERE register_bindings ? 'cp_power_unit';