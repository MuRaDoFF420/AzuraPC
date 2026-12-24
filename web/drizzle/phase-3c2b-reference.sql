-- Additive vocabulary extension only. Existing rows, identity indexes, review,
-- publication functions, view grants and function OID/owner/ACL are preserved.
CREATE OR REPLACE FUNCTION catalog.valid_specs(cat catalog.category, specs jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE allowed jsonb; k text; v jsonb; kind text;
BEGIN
  allowed := '{"family":"text","series":"text","subtype":"text","revision":"text","color":"text","region":"text","orderingVariant":"text","coolingVariant":"text","interfaceVariant":"text","summaryAz":"text","constraints":"list"}'::jsonb || CASE cat
    WHEN 'cpu' THEN '{"socket":"text","generation":"text","integratedGraphics":"boolean","basePowerW":"positive","maxPowerW":"positive","memoryTypes":"list","maxMemoryGb":"positive","architecture":"text","packaging":"text","coreCount":"positiveInteger","threadCount":"positiveInteger","performanceCores":"count","efficiencyCores":"count","baseFrequencyMhz":"positive","boostFrequencyMhz":"positive","cacheMb":"positive","thermalRatingW":"positive","thermalRatingName":"text","memorySpeedsMtS":"list","pcieSupport":"text","integratedGraphicsModel":"text"}'::jsonb
    WHEN 'gpu' THEN '{"chipset":"text","lengthMm":"positive","heightMm":"positive","thicknessMm":"positive","slotWidth":"positive","memoryGb":"positive","boardPowerW":"positive","recommendedPsuW":"positive","pcie6PinCount":"count","pcie8PinCount":"count","power12VhpwrCount":"count","power12V2x6Count":"count","identityKind":"text","architecture":"text","chipsetManufacturer":"text","ocVariant":"text","memoryType":"text","memoryBusBits":"positiveInteger","memorySpeedGbps":"positive","baseFrequencyMhz":"positive","boostFrequencyMhz":"positive","pcieInterface":"text","nativeConnectorStandard":"text","coolingDesign":"text","fanCount":"count","displayOutputs":"list","firmware":"text"}'::jsonb
    WHEN 'motherboard' THEN '{"socket":"text","chipset":"text","formFactor":"text","memoryType":"text","memorySlots":"count","maxMemoryGb":"positive","maxMemoryMtS":"positive","pcieSlots":"list","m2Slots":"list","sataPorts":"count","biosSupportReference":"text","memorySpeedsMtS":"list","eccSupport":"text","usbConnectivity":"list","networkControllers":"list","wireless":"text","audio":"text","cpuPowerConnectors":"list","fanHeaders":"list","lightingHeaders":"list","biosRequirements":"list","widthMm":"positive","heightMm":"positive"}'::jsonb
    WHEN 'ram' THEN '{"generation":"text","capacityGb":"positive","moduleCapacityGb":"positive","moduleCount":"positiveInteger","speedMtS":"positive","heightMm":"positive","formFactor":"text","ecc":"boolean","registered":"boolean","voltageV":"positive","profiles":"list","casLatency":"positive","timings":"text","rgb":"boolean","heatsink":"text","platformQualification":"list"}'::jsonb
    WHEN 'storage' THEN '{"interface":"text","protocol":"text","formFactor":"text","capacityGb":"positive","lengthMm":"positive","widthMm":"positive","thicknessMm":"positive","keying":"text","pcieGeneration":"text","nvmeVersion":"text","sataGeneration":"text","technology":"text","readMbS":"positive","writeMbS":"positive","enduranceTbw":"positive","cache":"text","controller":"text","powerW":"positive","heatsink":"boolean"}'::jsonb
    WHEN 'psu' THEN '{"wattageW":"positive","formFactor":"text","lengthMm":"positive","atx24PinCount":"count","eps8PinCount":"count","pcie6PinCount":"count","pcie8PinCount":"count","power12VhpwrCount":"count","power12V2x6Count":"count","sataPowerCount":"count","widthMm":"positive","heightMm":"positive","atxVersion":"text","pciePowerVersion":"text","modularity":"text","efficiencyCertification":"text","certification80Plus":"text","certificationCybenetics":"text","peripheralPowerCount":"count","rail12V":"text","fanSizeMm":"positive","fanControl":"text","protections":"list","cableRequirements":"list"}'::jsonb
    WHEN 'case' THEN '{"motherboardFormFactors":"list","maxGpuLengthMm":"positive","maxCoolerHeightMm":"positive","psuFormFactors":"list","maxPsuLengthMm":"positive","radiatorMounts":"list","storageMounts":"list","widthMm":"positive","heightMm":"positive","depthMm":"positive","panelDesign":"text","gpuSlotClearance":"positive","fanMounts":"list","includedFans":"list","frontConnectors":"list","expansionSlots":"count","verticalGpuRequirements":"list","cableClearanceMm":"positive","dustFilters":"list","conditionalClearances":"list"}'::jsonb
    WHEN 'cooling' THEN '{"type":"text","supportedSockets":"list","heightMm":"positive","widthMm":"positive","depthMm":"positive","radiatorLengthMm":"positive","radiatorWidthMm":"positive","radiatorThicknessMm":"positive","fanThicknessMm":"positive","radiatorMountSizeMm":"positive","fanSizeMm":"positive","fanCount":"count","combinedThicknessMm":"positive","pump":"text","minSpeedRpm":"positive","maxSpeedRpm":"positive","airflowM3H":"positive","staticPressureMmH2O":"positive","noiseDbA":"positive","connector":"text","pwm":"boolean","lighting":"text","ramClearance":"text","mountingKitRequirements":"list"}'::jsonb
    WHEN 'accessory' THEN '{"subtype":"text","interfaces":"list","supportedFormFactors":"list","requiredHeaders":"list","lengthMm":"positive","widthMm":"positive","heightMm":"positive","powerW":"positive","constraints":"list","connector":"text","standard":"text","mountingRequirements":"list"}'::jsonb
  END;
  IF cat IS NULL OR specs IS NULL OR jsonb_typeof(specs)<>'object' OR octet_length(specs::text)>32768 THEN RETURN false; END IF;
  FOR k,v IN SELECT * FROM jsonb_each(specs) LOOP
    kind:=allowed->>k;
    IF kind IS NULL THEN RETURN false; END IF;
    IF v='null'::jsonb THEN CONTINUE; END IF;
    IF kind='text' THEN
      IF jsonb_typeof(v)<>'string' OR length(btrim(v#>>'{}')) NOT BETWEEN 1 AND 200 THEN RETURN false; END IF;
    ELSIF kind='boolean' THEN
      IF jsonb_typeof(v)<>'boolean' THEN RETURN false; END IF;
    ELSIF kind='list' THEN
      IF jsonb_typeof(v)<>'array' THEN RETURN false; END IF;
      IF jsonb_array_length(v)>64 OR EXISTS(SELECT 1 FROM jsonb_array_elements(v) e WHERE jsonb_typeof(e)<>'string' OR length(btrim(e#>>'{}')) NOT BETWEEN 1 AND 200) THEN RETURN false; END IF;
      IF (SELECT count(*)<>count(DISTINCT e) FROM jsonb_array_elements(v) e) THEN RETURN false; END IF;
    ELSE
      IF jsonb_typeof(v)<>'number' THEN RETURN false; END IF;
      IF kind='count' THEN
        IF v::text::numeric<0 OR v::text::numeric>1000 OR trunc(v::text::numeric)<>v::text::numeric THEN RETURN false; END IF;
      ELSE
        IF v::text::numeric<=0 OR v::text::numeric>1000000 THEN RETURN false; END IF;
        IF kind='positiveInteger' AND trunc(v::text::numeric)<>v::text::numeric THEN RETURN false; END IF;
      END IF;
    END IF;
  END LOOP;
  RETURN true;
END $$;
