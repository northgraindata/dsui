import { describe, expect, test } from "bun:test";
import { fieldLabel, healthLabel, pageLabel } from "./service-pages";

describe("pageLabel", () => {
  test("names a section", () => {
    expect(pageLabel("/")).toBe("Overview");
    expect(pageLabel("/event-logs")).toBe("Event logs");
  });

  test("keeps an object's name as the tool writes it", () => {
    expect(pageLabel("/dags/customer_360")).toBe("customer_360");
    expect(pageLabel("/data/app/public/order-lines")).toBe("order-lines");
    expect(pageLabel("/dags/team%2Fdaily")).toBe("team/daily");
    expect(pageLabel("/dags/100%")).toBe("100%");
  });
});

describe("fieldLabel", () => {
  test("keeps abbreviations in capitals", () => {
    expect(fieldLabel("baseUrl")).toBe("Base URL");
    expect(fieldLabel("accountId")).toBe("Account ID");
    expect(fieldLabel("apiKey")).toBe("API Key");
    expect(fieldLabel("useSsl")).toBe("Use SSL");
    expect(fieldLabel("identityFile")).toBe("Identity File");
    expect(fieldLabel("host")).toBe("Host");
  });
});

describe("healthLabel", () => {
  test("says what a connection's state means", () => {
    expect(healthLabel.healthy).toBe("Connected");
    expect(healthLabel.unavailable).toBe("Unavailable");
  });
});
