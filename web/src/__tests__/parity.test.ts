// The logic that exists twice, in TypeScript for the pages and in Python for the crons (#817).
//
// Both suites read the same cases from tests/parity/*.json: this file and tests/test_parity.py.
// To change a rule, change the case, and both sides fail until both follow. When the copies drift
// nothing errors: the page and the push just disagree.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { computeScorecard } from "../lib/scorecard.ts";
import { cadenceLabelWithEnd, warningDays } from "../lib/tasks/recurrence.ts";
import { COMPLETED_RETENTION_DAYS, retentionFloor } from "../lib/tasks/retention.ts";
import { isSilent } from "../lib/tasks/series-health.ts";
import { occurrenceDates } from "../lib/tasks/series.ts";
import {
  addressCountry,
  findCurrentStay,
  geocodeCandidates,
  stayCity,
  stayDays,
} from "../lib/travel/stay.ts";

const load = (name: string) =>
  JSON.parse(readFileSync(new URL(`../../../tests/parity/${name}.json`, import.meta.url), "utf8"));

describe("travel", () => {
  const cases = load("travel");
  for (const c of cases.current_stay) {
    it(c.name, () => assert.deepEqual(findCurrentStay(c.events, c.today, c.tz), c.expect));
  }
  for (const c of cases.stay_days) {
    it(c.name, () => assert.deepEqual(stayDays(c.events, c.start, c.end), c.expect));
  }
  for (const c of cases.address) {
    it(`address ${c.location}`, () => {
      assert.deepEqual(geocodeCandidates(c.location), c.candidates);
      assert.equal(addressCountry(c.location), c.country);
    });
  }
  it("city", () => {
    for (const c of cases.stay_city) assert.equal(stayCity(c.stay), c.expect);
  });
});

it("retention", () => {
  const cases = load("retention");
  assert.equal(COMPLETED_RETENTION_DAYS, cases.days);
  for (const c of cases.floor) {
    assert.equal(retentionFloor(new Date(`${c.today}T12:00:00`)), c.expect);
  }
});

describe("silent series", () => {
  for (const c of load("series_health").silent) {
    it(c.name, () => assert.equal(isSilent(c.window, c.rows), c.expect));
  }
});

describe("recurrence", () => {
  const cases = load("recurrence");
  for (const c of cases.occurrences) {
    it(c.name, () => {
      const got = occurrenceDates({
        ...c,
        startsOn: c.starts_on,
        windowStart: c.window_start,
        windowEnd: c.window_end,
      });
      assert.deepEqual(got, c.expect);
    });
  }
  it("labels", () => {
    for (const c of cases.labels) assert.equal(cadenceLabelWithEnd(c), c.expect);
  });
  it("days of warning", () => {
    for (const c of cases.warning_days) {
      assert.equal(warningDays(c.freq, c.interval), c.expect);
    }
  });
});

describe("scorecard", () => {
  const cases = load("scorecard");
  /** The page's names for the push's fields. */
  const camel = (key: string) => key.replace(/_(\w)/g, (_, c: string) => c.toUpperCase());

  for (const { name, input, expect } of cases.cases) {
    it(name, () => {
      const got = computeScorecard({
        today: cases.today,
        profile: input.profile ?? {},
        fitness: input.fitness ?? [],
        sessions: input.sessions ?? [],
        recovery: input.recovery ?? [],
        meals: input.meals ?? [],
        plans: input.plans ?? [],
        excludedWeighIns: new Set(input.excluded ?? []),
      }) as unknown as Record<string, unknown>;
      for (const [key, want] of Object.entries(expect)) {
        const value = got[camel(key)];
        if (typeof want === "number" && !Number.isInteger(want)) {
          assert.ok(Math.abs((value as number) - want) < 1e-9, `${key}: ${value} != ${want}`);
        } else {
          assert.deepEqual(value, want, key);
        }
      }
    });
  }
});
