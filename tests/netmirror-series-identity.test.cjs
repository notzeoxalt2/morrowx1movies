const test = require("node:test");
const assert = require("node:assert/strict");

const { selectNetMirrorSearchResult } = require("../providers/netmirror.js");

test("NetMirror selects the exact same-name series by TMDB first-air year", () => {
  const older = { id: "old", t: "The Office", year: "2001" };
  const newer = { id: "new", title: "The Office", first_air_date: "2005-03-24" };

  assert.equal(selectNetMirrorSearchResult([older, newer], ["The Office", "The Office (US)"], 2005), newer);
});

test("NetMirror accepts an exact original-title alias", () => {
  const result = { id: "jp", original_name: "Shingeki no Kyojin", first_air_date: "2013-04-07" };

  assert.equal(selectNetMirrorSearchResult([result], ["Attack on Titan", "Shingeki no Kyojin"], 2013), result);
});

test("NetMirror does not match a title that only contains the requested title", () => {
  const sequel = { id: "sequel", t: "Naruto Shippuden", year: 2007 };

  assert.equal(selectNetMirrorSearchResult([sequel], ["Naruto"], 2002), null);
});

test("NetMirror refuses ambiguous same-name results when no year matches", () => {
  const results = [
    { id: "one", t: "The Flash", year: 1990 },
    { id: "two", t: "The Flash", year: 2014 },
  ];

  assert.equal(selectNetMirrorSearchResult(results, ["The Flash"], 2023), null);
  assert.equal(selectNetMirrorSearchResult(results, ["The Flash"], null), null);
});

test("NetMirror allows a single exact catalog result when its date is absent", () => {
  const result = { id: "unique", name: "Breaking Bad" };

  assert.equal(selectNetMirrorSearchResult([result], ["Breaking Bad"], 2008), result);
});
