# Dataset findings and handling

Source: <https://hiring.safeai.global/datasets/service-usage.json>

The original file is committed at `data/service-usage.json`, without record edits.
SHA-256: `b819e48538d09905f4a7a8b7c9cafab2da390ae0dc642480c698ec87220412c3`.
Source row references below are one-based positions in its JSON array.

## Coverage and schema

- 241 source rows; 240 usable daily observations after excluding one exact copy.
- October 1–30, 2026: 30 distinct dates, with no globally missing dates.
- Nine literal service identifiers, despite the brief describing eight services:
  `auth-api`, `payments-api`, `Payments-API`, `search`, `notifications`,
  `reports`, `media-resize`, `web-gateway`, `ledger`.
- Four regions: `ap-south-1`, `ap-southeast-1`, `eu-west-1`, `us-east-1`.
- Fields: `date`, `service`, `region` are strings; `requests` and `errors` are
  integers; `p95_ms` is an integer or null; `cost_usd` is numeric.
- Every identifier occurs in one region. Seven identifiers have all 30 days;
  `web-gateway` has 29, and `Payments-API` has one.

## Confirmed observations and decisions

| Finding | Affected rows/dates | Handling and rationale |
| --- | --- | --- |
| Exact repeated observation | Rows 90 and 91: payments-api, October 12 | Assume each `(date, service, region)` identifies a daily aggregate. All raw fields match, so retain row 90 for calculations and report row 91 as excluded. Both remain in the raw file. |
| Missing reported latency | Row 38: media-resize, October 5; row 114: auth-api, October 15 | Return unavailable latency; retain valid counts and cost. Never substitute zero. |
| Negative cost | Row 67: search, October 9, −$130.28 | Retain in **net reported cost** and warn. A billing credit is possible; its meaning cannot be confirmed from this file. |
| Ambiguous service identity | Row 152: Payments-API, October 19 | Preserve its spelling and keep it separate from payments-api. That day already has a payments-api observation, and web-gateway is absent. A labeling error is plausible but unproven. Neither lowercasing nor reassignment is justified. |
| Incomplete identifier coverage | web-gateway: October 19; Payments-API: 29 dates | Report gaps relative to the dataset's daily coverage. Do not imply zero usage or fabricate rows. No authoritative service inventory or operating schedule is supplied. |

No conflicting duplicates under the literal identity, missing keys, invalid dates,
unexpected field types, negative counts, errors exceeding requests, zero requests
or negative latency were found. Null latency is the only missing field value.

## Unusual operational observations, retained as reported

Search's weighted error rate increases from 0.8405% during October 17–23 to 2.6951%
during October 24–30: **+1.8546 percentage points**. Its average reported daily p95
increases from 330.86 ms to 1,058.71 ms. The final day's reported p95 is 1,389 ms.
These observations warrant investigation but are not proof of corrupt data or a
particular cause. No arbitrary outlier exclusion is applied.

Independent Python calculations on the source, counting the exact repeat once,
give 44,817,354 requests, 168,255 errors, a 0.37542377% weighted error rate and
$16,730.00 net reported cost. The API's regression tests compare its aggregates
against these independently calculated reference totals.

## Validation contract and limitations

`validateDataset(unknown)` returns usable records, separate issues and metadata.
Every usable row carries its original `sourceRow`; metadata accounts for every
excluded row. Issue objects contain source rows, services, dates, a description
and a handling explanation. A missing date has no source row, so coverage issues
use an empty `sourceRows` array and list the absent dates.

- Validate fields without string-to-number coercion. Counts must be nonnegative
  safe integers; latency must be finite and nonnegative; cost must be finite.
- Invalid numeric fields become explicitly unavailable (`null`) with an issue;
  valid fields in that observation remain available.
- Errors greater than valid requests become unavailable, preserving requests.
  Later error-rate calculations must use only records with both eligible fields.
- Invalid identity or non-object rows are excluded with explicit issues because
  they cannot be reliably assigned to service/date filters. Raw rows are retained.
- Identical raw objects count once regardless of JSON key order. Different regions
  remain separate. Conflicting values for one identity quarantine the entire
  group; no source establishes which observation should win. Full raw values,
  including additional fields, participate in comparison.
- A malformed dataset root raises a clear error rather than pretending the data
  is empty. The API handler catches unexpected load failures and returns a generic
  HTTP 500. Empty arrays are supported.
- Coverage metadata includes valid observed identities, including quarantined
  conflicts, so omissions remain visible. Gap warnings use usable observations.
- Reported p95 values cannot reconstruct the overall request-level percentile.
  Missing latency never contributes a zero. Any later summary must say maximum
  or average **reported** p95, with its eligible observation count.

Daily identity and expected daily coverage are documented assumptions, not claims
of an upstream data contract. A region-specific reporting schedule and an
authoritative service-name mapping would be the next inputs to confirm.
