const test = require("node:test");
const assert = require("node:assert/strict");

const { selectCastleSearchResult, selectCastleEpisode } = require("../providers/castle.js");

test("Castle chooses the exact same-name series with the matching year", () => {
  const older = { id: "old", title: "The Office", year: 2001 };
  const newer = { id: "new", title: "The Office", first_air_date: "2005-03-24" };

  assert.equal(selectCastleSearchResult([older, newer], "The Office", 2005), newer);
});

test("Castle refuses an undated duplicate when another same-name series has a conflicting year", () => {
  const results = [
    { id: "dated", title: "The Flash", year: 1990 },
    { id: "undated", title: "The Flash" },
  ];

  assert.equal(selectCastleSearchResult(results, "The Flash", 2014), null);
});

test("Castle accepts a unique exact-title result with no year metadata", () => {
  const result = { id: "unique", title: "Breaking Bad" };

  assert.equal(selectCastleSearchResult([result], "Breaking Bad", 2008), result);
});

test("Castle uses season-local episode coordinates after opening a season detail", () => {
  const episodes = [
    { id: "season-2-episode-1", number: 1 },
    { id: "other-episode", number: 6 },
  ];

  assert.equal(selectCastleEpisode(episodes, 2, 1, { seasons: [{ season_number: 1, episode_count: 5 }] }, true), episodes[0]);
});

test("Castle uses show-wide episode coordinates when only show details are available", () => {
  const episodes = [
    { id: "wrong-season-1-episode-1", number: 1 },
    { id: "season-2-episode-1", number: 6 },
  ];

  assert.equal(selectCastleEpisode(episodes, 2, 1, { seasons: [{ season_number: 1, episode_count: 5 }] }, false), episodes[1]);
});

test("Castle prefers explicit season and episode fields in a combined episode list", () => {
  const episodes = [
    { id: "wrong", season_number: 1, episode_number: 1 },
    { id: "right", season_number: 2, episode_number: 1 },
  ];

  assert.equal(selectCastleEpisode(episodes, 2, 1, {}, false), episodes[1]);
});

test("Castle refuses duplicate episode coordinates instead of choosing the first row", () => {
  const episodes = [
    { id: "one", number: 1 },
    { id: "two", number: 1 },
  ];

  assert.equal(selectCastleEpisode(episodes, 1, 1, {}, true), null);
});
