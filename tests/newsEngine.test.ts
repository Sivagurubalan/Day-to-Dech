import assert from 'node:assert/strict';
import {
  canonicalizeUrl,
  classifyNewsCategoryHeuristic,
  computeImportanceScore,
  deduplicateArticles,
  detectEventPlaceFromGazetteer,
  haversineKm,
  isArticleOutdated,
  titleSimilarity,
} from '../server/newsEngine.ts';
import {SMART_NEWS_CATEGORIES} from '../src/shared/newsTypes.ts';

// 1. Exact 17 news categories
assert.equal(SMART_NEWS_CATEGORIES.length, 17, 'Must define exactly 17 news categories');

// 2. Haversine distance accuracy (Chennai -> Chengalpattu ~55 km, Chennai -> Madurai ~420 km)
const chengDist = haversineKm(13.0827, 80.2707, 12.6921, 79.9765);
assert.ok(chengDist > 45 && chengDist < 65, `Expected ~55km, got ${chengDist.toFixed(1)}km`);
const maduraiDist = haversineKm(13.0827, 80.2707, 9.9252, 78.1198);
assert.ok(maduraiDist > 380 && maduraiDist < 460, `Expected ~420km, got ${maduraiDist.toFixed(1)}km`);
assert.ok(chengDist <= 100, 'Chengalpattu must be inside 100 km of Chennai');
assert.ok(maduraiDist > 100, 'Madurai must be outside 100 km of Chennai');

// 3. Event location detection (never assumes publisher HQ)
const chennaiEvent = detectEventPlaceFromGazetteer('Heavy rain causes traffic jam in Velachery Chennai');
assert.equal(chennaiEvent?.city, 'Chennai');
const globalEvent = detectEventPlaceFromGazetteer('Scientists announce new fusion breakthrough in Tokyo');
assert.equal(globalEvent?.city, 'Tokyo');
const unknownEvent = detectEventPlaceFromGazetteer('Global shipping costs fluctuate across major trade lanes');
assert.equal(unknownEvent, null, 'Must return null when no event location is stated');

// 4. Canonical URL & duplicate detection
const u1 = canonicalizeUrl('https://example.com/story?id=42&utm_source=rss&utm_medium=feed#top');
const u2 = canonicalizeUrl('https://example.com/story?id=42');
assert.equal(u1, u2);
assert.ok(
  titleSimilarity(
    'Chennai Metro Phase 2 opens new underground station',
    'New underground station opens on Chennai Metro Phase 2',
  ) >= 0.56,
);

const deduped = deduplicateArticles([
  {url: 'https://a.com/1?utm_source=x', title: 'Heavy rain alert issued for Chennai district', sourceName: 'LocalBlog', sourceReliability: 55},
  {url: 'https://b.com/2', title: 'Chennai district heavy rain alert issued by IMD', sourceName: 'The Hindu', sourceReliability: 92},
  {url: 'https://c.com/3', title: 'Stock market rallies after quarterly GDP data', sourceName: 'Mint', sourceReliability: 84},
]);
assert.equal(deduped.length, 2, 'Duplicate headlines should merge into one cluster');
assert.equal(deduped[0].sourceName, 'The Hindu', 'Higher reliability source should lead cluster');
assert.equal(deduped[0].duplicateCount, 2);

// 5. Category classification across domains
assert.equal(classifyNewsCategoryHeuristic('IMD issues cyclone warning and red rain alert'), 'weather');
assert.equal(classifyNewsCategoryHeuristic('TNPSC announces recruitment vacancies for 2027'), 'employment');
assert.equal(classifyNewsCategoryHeuristic('University exam results declared for engineering students'), 'education');
assert.equal(classifyNewsCategoryHeuristic('Metro rail delay causes highway traffic congestion'), 'traffic');
assert.equal(classifyNewsCategoryHeuristic('ISRO schedules satellite launch mission'), 'science');
assert.equal(classifyNewsCategoryHeuristic('RBI holds interest rate steady amid inflation'), 'economy');

// 6. Outdated detection
const oldIso = new Date(Date.now() - 15 * 24 * 3_600_000).toISOString();
const freshIso = new Date(Date.now() - 2 * 3_600_000).toISOString();
assert.equal(isArticleOutdated(oldIso, 'weather', 'breaking'), true);
assert.equal(isArticleOutdated(freshIso, 'weather', 'breaking'), false);

// 7. Importance score favors fresh high-reliability breaking local updates
const highImp = computeImportanceScore({
  publishedAtIso: freshIso,
  sourceReliability: 92,
  stage: 'breaking',
  categoryKey: 'weather',
  hasEventLocation: true,
  distanceKm: 12,
});
const lowImp = computeImportanceScore({
  publishedAtIso: oldIso,
  sourceReliability: 52,
  stage: 'routine',
  categoryKey: 'entertainment',
  hasEventLocation: false,
});
assert.ok(highImp > lowImp && highImp >= 80, `Expected high=${highImp} > low=${lowImp}`);

console.log('All Smart News Engine unit tests passed!');
