import assert from "node:assert/strict";
import test from "node:test";
import {
  formatBarangayWithDetails,
  getPsgcBarangaysByCity,
  getPsgcCitiesByProvince,
  getPsgcProvinces,
  NCR_PROVINCE_CODE,
  resolveAndValidatePsgcAddress,
  validatePsgcAddressHierarchy,
} from "../psgc";

test("formatBarangayWithDetails combines street/purok cleanly and respects 80-char limit", () => {
  assert.equal(formatBarangayWithDetails("Ibaba East"), "Ibaba East");
  assert.equal(
    formatBarangayWithDetails("Ibaba East", "Purok 3, Maharlika St."),
    "Purok 3, Maharlika St., Ibaba East"
  );
  assert.equal(formatBarangayWithDetails("Ibaba East", "   "), "Ibaba East");
  const longResult = formatBarangayWithDetails("Long Barangay Name", "A".repeat(75));
  assert.equal(longResult.length, 80);
});

test("PSGC API adapters load provinces (including NCR and leading-zero codes), Calapan, and barangays", async () => {
  const provinces = await getPsgcProvinces();
  assert.ok(provinces.length >= 80, "Expected at least 80 provinces");

  const ncr = provinces.find((p) => p.code === NCR_PROVINCE_CODE);
  assert.ok(ncr, "Expected NCR entry in provinces list");

  const ilocos = provinces.find((p) => p.name === "Ilocos Norte");
  assert.ok(ilocos, "Expected Ilocos Norte");
  assert.equal(ilocos.code, "012800000", "Leading zeros must be preserved as string");

  const orientalMindoro = provinces.find((p) => p.code === "175200000");
  assert.ok(orientalMindoro, "Expected Oriental Mindoro (175200000)");

  const cities = await getPsgcCitiesByProvince("175200000");
  const calapan = cities.find((c) => c.code === "175205000");
  assert.ok(calapan, "Expected City of Calapan (175205000)");

  const barangays = await getPsgcBarangaysByCity("175205000");
  assert.ok(barangays.length > 0, "Expected Calapan barangays");
  const firstBrgy = barangays[0]!;

  const validHierarchy = await validatePsgcAddressHierarchy({
    provinceCode: "175200000",
    cityCode: "175205000",
    barangayCode: firstBrgy.code,
    province: orientalMindoro.name,
    municipality: calapan.name,
    barangay: firstBrgy.name,
  });
  assert.equal(validHierarchy.valid, true);

  const ncrCities = await getPsgcCitiesByProvince(NCR_PROVINCE_CODE);
  assert.ok(ncrCities.some((c) => c.name === "City of Manila"), "Expected City of Manila in NCR");
});

test("validatePsgcAddressHierarchy rejects mismatched province/city/barangay", async () => {
  const wrongCity = await validatePsgcAddressHierarchy({
    provinceCode: "175200000", // Oriental Mindoro
    cityCode: "133900000", // City of Manila
    barangayCode: "175205001",
    province: "Oriental Mindoro",
    municipality: "City of Manila",
    barangay: "Balingayan",
  });
  assert.equal(wrongCity.valid, false);
  assert.match(wrongCity.reason || "", /does not belong to the selected province/i);

  const wrongBrgy = await validatePsgcAddressHierarchy({
    provinceCode: "175200000",
    cityCode: "175205000", // City of Calapan
    barangayCode: "999999999",
    province: "Oriental Mindoro",
    municipality: "City of Calapan",
    barangay: "Nonexistent",
  });
  assert.equal(wrongBrgy.valid, false);
  assert.match(wrongBrgy.reason || "", /does not belong to the selected city/i);
});

test("resolveAndValidatePsgcAddress formats addressDetails and allows manual fallback", async () => {
  const manual = await resolveAndValidatePsgcAddress({
    province: "Oriental Mindoro",
    municipality: "Calapan City",
    barangay: "Ibaba East",
    addressDetails: "Purok 2",
    manualAddressFallback: true,
  });
  assert.equal(manual.ok, true);
  if (manual.ok) {
    assert.equal(manual.barangay, "Purok 2, Ibaba East");
  }
});
