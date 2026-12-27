import crypto from 'node:crypto';
import type {DatabaseSync} from 'node:sqlite';
import type {GoogleGenAI} from '@google/genai';
import type {Express, Request, Response} from 'express';
import {
  SMART_NEWS_CATEGORIES,
  type ArticleLocationStatus,
  type LocationSuggestion,
  type NewsDateRange,
  type NewsNotificationFrequency,
  type NewsNotificationKind,
  type NewsSearchScope,
  type NewsSortMode,
  type NewsStage,
  type NewsVerificationStatus,
  type SmartNewsArticle,
  type SmartNewsCategoryKey,
  type TrendingTopicItem,
} from '../src/shared/newsTypes.ts';

export interface AuthSessionLike {
  sub: string;
}

export interface SmartNewsDeps {
  db: DatabaseSync;
  verifySession: (
    req: Request,
    opts?: {allowCookie?: boolean; requireCsrfOnCookie?: boolean},
  ) => AuthSessionLike | null;
  getAiClient: () => GoogleGenAI | null;
}

// ---- Pure Geographic, Deduplication & Classification Utilities (Unit-Testable) ----

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371.0088;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function decodeHtml(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&hellip;/gi, '...');
}

export function stripHtml(input: string): string {
  return decodeHtml(input)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeUrl(raw?: string | null): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw.trim());
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
  } catch {
    return null;
  }
  return null;
}

export function canonicalizeUrl(raw: string): string {
  try {
    const u = new URL(raw);
    u.hash = '';
    const drop = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'oc', 'ref', 'fbclid', 'gclid'];
    for (const p of drop) u.searchParams.delete(p);
    return u.toString().toLowerCase();
  } catch {
    return raw.trim().toLowerCase();
  }
}

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'at', 'by', 'with',
  'from', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'will', 'has', 'have',
  'had', 'over', 'after', 'before', 'into', 'new', 'says', 'amid', 'reports', 'report',
  'news', 'live', 'updates', 'update', 'today', 'latest', 'how', 'why', 'what', 'who',
]);

export function tokenizeTitle(title: string): Set<string> {
  const cleaned = title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
  return new Set(cleaned);
}

export function titleSimilarity(a: string, b: string): number {
  const sa = tokenizeTitle(a);
  const sb = tokenizeTitle(b);
  if (sa.size === 0 || sb.size === 0) return 0;
  let inter = 0;
  for (const t of sa) {
    if (sb.has(t)) inter += 1;
  }
  const union = sa.size + sb.size - inter;
  return union > 0 ? inter / union : 0;
}

export function isArticleOutdated(
  publishedAtIso: string,
  categoryKey: SmartNewsCategoryKey,
  stage: NewsStage,
): boolean {
  const ts = new Date(publishedAtIso).getTime();
  if (!Number.isFinite(ts)) return false;
  const ageHours = (Date.now() - ts) / 3_600_000;
  if (stage === 'breaking' || categoryKey === 'weather' || categoryKey === 'traffic') {
    return ageHours > 72;
  }
  return ageHours > 24 * 10;
}

export function estimateSourceReliability(sourceName: string, domain: string): number {
  const s = `${sourceName} ${domain}`.toLowerCase();
  if (/(reuters|associated press|apnews|bbc|the hindu|indian express|open-meteo|pti|ani|pib|gov\.in|who\.int|nasa|noaa|imd)/.test(s)) {
    return 92;
  }
  if (/(times of india|hindustan times|ndtv|deccan herald|mint|economic times|financial times|guardian|bloomberg|cnbc|wsj|nytimes|washington post|npr|al jazeera|dw\.com|france24|techcrunch|nature|science\.org)/.test(s)) {
    return 84;
  }
  if (/(dina|vikatan|puthiya|sun news|news18|india today|business standard|scroll|the news minute|firstpost|moneycontrol|livemint|espn|espncricinfo)/.test(s)) {
    return 78;
  }
  if (/(blog|forum|reddit|rumor|viral|gossip|buzz)/.test(s)) {
    return 52;
  }
  return 70;
}

export function classifyNewsCategoryHeuristic(text: string): SmartNewsCategoryKey {
  const t = text.toLowerCase();
  if (/(cyclone|rain|rainfall|storm|monsoon|weather|heatwave|flood|aqi|air quality|forecast|temperature|humidity|thunderstorm|fog|snow|wind|drought|imd)/.test(t)) return 'weather';
  if (/(traffic|metro|train|rail|railway|highway|airport|flight|bus|commute|road closure|flyover|toll|parking|transport|accident|congestion|jam)/.test(t)) return 'traffic';
  if (/(police|murder|robbery|theft|arrest|crime|scam|fraud|cybercrime|fire|rescue|missing|attack|safety|harassment|court|verdict|bail|smuggl)/.test(t)) return 'crime_safety';
  if (/(corporation|municipality|panchayat|mayor|collector|civic|ward|ration|water supply|drainage|public works|district admin|local government|tn govt|g\.o\.|gazette)/.test(t)) return 'local_government';
  if (/(election|minister|parliament|assembly|bjp|dmk|aiadmk|congress|senate|president|prime minister|mp |mla |opposition|cabinet|coalition|vote|ballot|party)/.test(t)) return 'politics';
  if (/(school|college|university|exam|neet|jee|cbse|anna university|iit|iim|scholarship|student|teacher|admission|syllabus|result|campus|education)/.test(t)) return 'education';
  if (/(job|recruitment|vacancy|hiring|placement|layoff|salary|workforce|apprentice|upsc|tnpsc|ssc|employment|career|walk-in|interview)/.test(t)) return 'employment';
  if (/(ai |artificial intelligence|software|tech|cyber|cloud|chip|semiconductor|apple|google|microsoft|nvidia|meta|openai|5g|telecom|smartphone|app |startup)/.test(t)) return 'technology';
  if (/(isro|nasa|space|rocket|satellite|moon|mars|discovery|scientist|physics|biology|research|study finds|genome|telescope|quantum)/.test(t)) return 'science';
  if (/(health|hospital|doctor|medical|vaccine|virus|dengue|covid|cancer|diabetes|mental health|who |clinic|medicine|outbreak|patient)/.test(t)) return 'health';
  if (/(gdp|inflation|interest rate|rbi|fed |economy|recession|fiscal|budget|exports|imports|rupee|currency|bond|tariff|unemployment)/.test(t)) return 'economy';
  if (/(revenue|profit|merger|acquisition|ipo|company|shares|stock|sensex|nifty|earnings|retail|auto|manufacturing|ceo|business|investment)/.test(t)) return 'business';
  if (/(highway|bridge|dam|port|substation|power plant|expressway|smart city|corridor|infrastructure|construction|pipeline|solar park|grid|housing project)/.test(t)) return 'infrastructure';
  if (/(climate|pollution|plastic|forest|wildlife|conservation|emission|carbon|renewable|solar|wind energy|lake|river|wetland|ecology|environment|green)/.test(t)) return 'environment';
  if (/(cricket|ipl|football|soccer|tennis|badminton|hockey|chess|olympic|match|tournament|goal|wicket|stadium|athlete|coach|sports)/.test(t)) return 'sports';
  if (/(movie|film|cinema|actor|actress|trailer|box office|music|concert|netflix|ott|series|album|award|festival|kollywood|bollywood|hollywood)/.test(t)) return 'entertainment';
  return 'community_events';
}

export function detectStageHeuristic(text: string, publishedAtIso: string): NewsStage {
  const ageHrs = Math.max(0, (Date.now() - new Date(publishedAtIso).getTime()) / 3_600_000);
  const t = text.toLowerCase();
  if (ageHrs <= 6 && /(breaking|urgent|alert|just in|red alert|orange alert|evacuat|major fire|earthquake|tsunami|flash flood|dead|killed|collapse|strike|shutdown)/.test(t)) {
    return 'breaking';
  }
  if (ageHrs <= 24 && /(developing|latest|live|ongoing|probe|investigation|talks|update|continues|search|warning|advisory|expected)/.test(t)) {
    return 'developing';
  }
  return 'routine';
}

export function computeImportanceScore(params: {
  publishedAtIso: string;
  sourceReliability: number;
  stage: NewsStage;
  categoryKey: SmartNewsCategoryKey;
  hasEventLocation: boolean;
  distanceKm?: number | null;
}): number {
  const ts = new Date(params.publishedAtIso).getTime();
  const ageHrs = Number.isFinite(ts) ? Math.max(0, (Date.now() - ts) / 3_600_000) : 48;
  const recencyPts = Math.max(0, Math.round(35 * Math.exp(-ageHrs / 28)));
  const reliabilityPts = Math.round((params.sourceReliability / 100) * 25);
  const stagePts = params.stage === 'breaking' ? 22 : params.stage === 'developing' ? 12 : 4;
  const highImpactCats = new Set<SmartNewsCategoryKey>([
    'weather', 'traffic', 'crime_safety', 'local_government', 'health', 'economy', 'infrastructure', 'education',
  ]);
  const impactPts = highImpactCats.has(params.categoryKey) ? 10 : 5;
  const proximityPts =
    params.hasEventLocation && typeof params.distanceKm === 'number' && params.distanceKm <= 100
      ? Math.max(0, Math.round(8 * (1 - params.distanceKm / 120)))
      : 0;
  return Math.max(10, Math.min(100, recencyPts + reliabilityPts + stagePts + impactPts + proximityPts));
}

// ---- Rich Verified Gazetteer for Event Location Resolution (Never Publisher HQ!) ----

interface GazetteerPlace {
  name: string;
  aliases?: string[];
  city: string;
  district: string;
  state: string;
  country: string;
  lat: number;
  lon: number;
}

const GAZETTEER_PLACES: ReadonlyArray<GazetteerPlace> = [
  // Tamil Nadu & South India (detailed district coverage)
  {name: 'Chennai', aliases: ['Madras', 'Tambaram', 'Velachery', 'Adyar', 'T Nagar', 'Anna Nagar', 'OMR', 'Guindy', 'Avadi', 'Ambattur'], city: 'Chennai', district: 'Chennai', state: 'Tamil Nadu', country: 'India', lat: 13.0827, lon: 80.2707},
  {name: 'Chengalpattu', aliases: ['Mahabalipuram', 'Maraimalai Nagar', 'Kelambakkam'], city: 'Chengalpattu', district: 'Chengalpattu', state: 'Tamil Nadu', country: 'India', lat: 12.6921, lon: 79.9765},
  {name: 'Kanchipuram', aliases: ['Kancheepuram', 'Sriperumbudur'], city: 'Kanchipuram', district: 'Kanchipuram', state: 'Tamil Nadu', country: 'India', lat: 12.8342, lon: 79.7036},
  {name: 'Tiruvallur', aliases: ['Thiruvallur', 'Ennore', 'Ponneri'], city: 'Tiruvallur', district: 'Tiruvallur', state: 'Tamil Nadu', country: 'India', lat: 13.1438, lon: 79.9089},
  {name: 'Coimbatore', aliases: ['Kovai', 'Pollachi', 'Mettupalayam'], city: 'Coimbatore', district: 'Coimbatore', state: 'Tamil Nadu', country: 'India', lat: 11.0168, lon: 76.9558},
  {name: 'Madurai', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', country: 'India', lat: 9.9252, lon: 78.1198},
  {name: 'Tiruchirappalli', aliases: ['Trichy', 'Srirangam'], city: 'Tiruchirappalli', district: 'Tiruchirappalli', state: 'Tamil Nadu', country: 'India', lat: 10.7905, lon: 78.7047},
  {name: 'Salem', aliases: ['Mettur', 'Attur'], city: 'Salem', district: 'Salem', state: 'Tamil Nadu', country: 'India', lat: 11.6643, lon: 78.146},
  {name: 'Tirunelveli', aliases: ['Nellai'], city: 'Tirunelveli', district: 'Tirunelveli', state: 'Tamil Nadu', country: 'India', lat: 8.7139, lon: 77.7567},
  {name: 'Thoothukudi', aliases: ['Tuticorin'], city: 'Thoothukudi', district: 'Thoothukudi', state: 'Tamil Nadu', country: 'India', lat: 8.7642, lon: 78.1348},
  {name: 'Vellore', aliases: ['Katpadi'], city: 'Vellore', district: 'Vellore', state: 'Tamil Nadu', country: 'India', lat: 12.9165, lon: 79.1325},
  {name: 'Erode', aliases: ['Bhavani', 'Gobichettipalayam'], city: 'Erode', district: 'Erode', state: 'Tamil Nadu', country: 'India', lat: 11.341, lon: 77.7172},
  {name: 'Thanjavur', aliases: ['Kumbakonam'], city: 'Thanjavur', district: 'Thanjavur', state: 'Tamil Nadu', country: 'India', lat: 10.787, lon: 79.1378},
  {name: 'Tiruppur', aliases: ['Tirupur'], city: 'Tiruppur', district: 'Tiruppur', state: 'Tamil Nadu', country: 'India', lat: 11.1085, lon: 77.3411},
  {name: 'Dindigul', aliases: ['Kodaikanal'], city: 'Dindigul', district: 'Dindigul', state: 'Tamil Nadu', country: 'India', lat: 10.3673, lon: 77.9803},
  {name: 'Cuddalore', aliases: ['Neyveli', 'Chidambaram'], city: 'Cuddalore', district: 'Cuddalore', state: 'Tamil Nadu', country: 'India', lat: 11.748, lon: 79.7714},
  {name: 'Villupuram', aliases: ['Tindivanam'], city: 'Villupuram', district: 'Villupuram', state: 'Tamil Nadu', country: 'India', lat: 11.9401, lon: 79.4861},
  {name: 'Ranipet', aliases: ['Arcot', 'Walajah'], city: 'Ranipet', district: 'Ranipet', state: 'Tamil Nadu', country: 'India', lat: 12.9277, lon: 79.333},
  {name: 'Puducherry', aliases: ['Pondicherry'], city: 'Puducherry', district: 'Puducherry', state: 'Puducherry', country: 'India', lat: 11.9416, lon: 79.8083},
  {name: 'Kanyakumari', aliases: ['Nagercoil'], city: 'Nagercoil', district: 'Kanyakumari', state: 'Tamil Nadu', country: 'India', lat: 8.1833, lon: 77.4119},
  {name: 'Ooty', aliases: ['Udhagamandalam', 'Nilgiris', 'Coonoor'], city: 'Ooty', district: 'Nilgiris', state: 'Tamil Nadu', country: 'India', lat: 11.4102, lon: 76.695},
  {name: 'Hosur', aliases: ['Krishnagiri'], city: 'Hosur', district: 'Krishnagiri', state: 'Tamil Nadu', country: 'India', lat: 12.7409, lon: 77.8253},
  {name: 'Tirupati', aliases: ['Chittoor', 'Sri City'], city: 'Tirupati', district: 'Tirupati', state: 'Andhra Pradesh', country: 'India', lat: 13.6288, lon: 79.4192},
  {name: 'Nellore', aliases: ['Sriharikota'], city: 'Nellore', district: 'Nellore', state: 'Andhra Pradesh', country: 'India', lat: 14.4426, lon: 79.9865},
  // Major Indian Cities
  {name: 'Bengaluru', aliases: ['Bangalore', 'Electronic City', 'Whitefield'], city: 'Bengaluru', district: 'Bengaluru Urban', state: 'Karnataka', country: 'India', lat: 12.9716, lon: 77.5946},
  {name: 'Hyderabad', aliases: ['Secunderabad'], city: 'Hyderabad', district: 'Hyderabad', state: 'Telangana', country: 'India', lat: 17.385, lon: 78.4867},
  {name: 'Kochi', aliases: ['Cochin', 'Ernakulam'], city: 'Kochi', district: 'Ernakulam', state: 'Kerala', country: 'India', lat: 9.9312, lon: 76.2673},
  {name: 'Thiruvananthapuram', aliases: ['Trivandrum'], city: 'Thiruvananthapuram', district: 'Thiruvananthapuram', state: 'Kerala', country: 'India', lat: 8.5241, lon: 76.9366},
  {name: 'Mumbai', aliases: ['Navi Mumbai', 'Thane'], city: 'Mumbai', district: 'Mumbai', state: 'Maharashtra', country: 'India', lat: 19.076, lon: 72.8777},
  {name: 'Pune', city: 'Pune', district: 'Pune', state: 'Maharashtra', country: 'India', lat: 18.5204, lon: 73.8567},
  {name: 'New Delhi', aliases: ['Delhi', 'Noida', 'Gurugram', 'Gurgaon'], city: 'New Delhi', district: 'New Delhi', state: 'Delhi', country: 'India', lat: 28.6139, lon: 77.209},
  {name: 'Kolkata', aliases: ['Calcutta'], city: 'Kolkata', district: 'Kolkata', state: 'West Bengal', country: 'India', lat: 22.5726, lon: 88.3639},
  {name: 'Ahmedabad', aliases: ['Gandhinagar'], city: 'Ahmedabad', district: 'Ahmedabad', state: 'Gujarat', country: 'India', lat: 23.0225, lon: 72.5714},
  {name: 'Jaipur', city: 'Jaipur', district: 'Jaipur', state: 'Rajasthan', country: 'India', lat: 26.9124, lon: 75.7873},
  {name: 'Visakhapatnam', aliases: ['Vizag'], city: 'Visakhapatnam', district: 'Visakhapatnam', state: 'Andhra Pradesh', country: 'India', lat: 17.6868, lon: 83.2185},
  {name: 'Mysuru', aliases: ['Mysore'], city: 'Mysuru', district: 'Mysuru', state: 'Karnataka', country: 'India', lat: 12.2958, lon: 76.6394},
  // Global Hubs
  {name: 'London', city: 'London', district: 'Greater London', state: 'England', country: 'United Kingdom', lat: 51.5072, lon: -0.1276},
  {name: 'New York', aliases: ['Manhattan', 'Brooklyn', 'NYC'], city: 'New York', district: 'New York', state: 'New York', country: 'United States', lat: 40.7128, lon: -74.006},
  {name: 'San Francisco', aliases: ['Silicon Valley', 'Bay Area'], city: 'San Francisco', district: 'San Francisco', state: 'California', country: 'United States', lat: 37.7749, lon: -122.4194},
  {name: 'Washington', aliases: ['Washington DC', 'Capitol Hill', 'White House'], city: 'Washington', district: 'DC', state: 'District of Columbia', country: 'United States', lat: 38.9072, lon: -77.0369},
  {name: 'Los Angeles', aliases: ['Hollywood'], city: 'Los Angeles', district: 'Los Angeles', state: 'California', country: 'United States', lat: 34.0522, lon: -118.2437},
  {name: 'Tokyo', city: 'Tokyo', district: 'Tokyo', state: 'Kanto', country: 'Japan', lat: 35.6762, lon: 139.6503},
  {name: 'Singapore', city: 'Singapore', district: 'Singapore', state: 'Singapore', country: 'Singapore', lat: 1.3521, lon: 103.8198},
  {name: 'Dubai', city: 'Dubai', district: 'Dubai', state: 'Dubai', country: 'UAE', lat: 25.2048, lon: 55.2708},
  {name: 'Paris', city: 'Paris', district: 'Ile-de-France', state: 'Ile-de-France', country: 'France', lat: 48.8566, lon: 2.3522},
  {name: 'Berlin', city: 'Berlin', district: 'Berlin', state: 'Berlin', country: 'Germany', lat: 52.52, lon: 13.405},
  {name: 'Sydney', city: 'Sydney', district: 'Sydney', state: 'NSW', country: 'Australia', lat: -33.8688, lon: 151.2093},
  {name: 'Toronto', city: 'Toronto', district: 'Toronto', state: 'Ontario', country: 'Canada', lat: 43.6532, lon: -79.3832},
  {name: 'Colombo', city: 'Colombo', district: 'Colombo', state: 'Western', country: 'Sri Lanka', lat: 6.9271, lon: 79.8612},
  {name: 'Kyiv', aliases: ['Kiev'], city: 'Kyiv', district: 'Kyiv', state: 'Kyiv', country: 'Ukraine', lat: 50.4501, lon: 30.5234},
  {name: 'Gaza', city: 'Gaza', district: 'Gaza', state: 'Gaza', country: 'Palestine', lat: 31.5017, lon: 34.4668},
  {name: 'Beijing', city: 'Beijing', district: 'Beijing', state: 'Beijing', country: 'China', lat: 39.9042, lon: 116.4074},
  {name: 'Seoul', city: 'Seoul', district: 'Seoul', state: 'Seoul', country: 'South Korea', lat: 37.5665, lon: 126.978},
];

export function detectEventPlaceFromGazetteer(articleTitleAndSnippet: string): GazetteerPlace | null {
  const hay = ` ${articleTitleAndSnippet.toLowerCase()} `;
  // Match longer / more specific names first
  let best: {place: GazetteerPlace; score: number} | null = null;
  for (const place of GAZETTEER_PLACES) {
    const terms = [place.name, ...(place.aliases ?? [])];
    for (const rawTerm of terms) {
      const term = rawTerm.toLowerCase();
      const re = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (re.test(hay)) {
        const idx = hay.indexOf(term);
        // Prefer matches appearing earlier in headline & longer specific place names
        const score = term.length * 2 + (idx >= 0 && idx < 60 ? 20 : 5);
        if (!best || score > best.score) {
          best = {place, score};
        }
      }
    }
  }
  return best ? best.place : null;
}

// ---- Publisher Location Lookup (Clearly Kept Separate from Event Location!) ----

function inferPublisherLocation(sourceName: string): string | null {
  const s = sourceName.toLowerCase();
  if (/(the hindu|dina thanthi|dinamalar|puthiya thalaimurai|sun news|news minute|dt next)/.test(s)) return 'Chennai, India (Publisher HQ)';
  if (/(times of india|economic times|mint|livemint|moneycontrol|mid-day)/.test(s)) return 'Mumbai, India (Publisher HQ)';
  if (/(hindustan times|ndtv|indian express|india today|pti|ani)/.test(s)) return 'New Delhi, India (Publisher HQ)';
  if (/(deccan herald|deccan chronicle)/.test(s)) return 'Bengaluru / Hyderabad, India (Publisher HQ)';
  if (/(bbc|guardian|financial times|sky news)/.test(s)) return 'London, UK (Publisher HQ)';
  if (/(reuters|ap news|associated press|nytimes|wsj|bloomberg|cnbc|npr)/.test(s)) return 'United States (Publisher HQ)';
  if (/(al jazeera)/.test(s)) return 'Doha, Qatar (Publisher HQ)';
  if (/(open-meteo)/.test(s)) return 'Zurich, Switzerland (Weather Telemetry)';
  return null;
}

interface RawRssItem {
  title: string;
  url: string;
  snippet: string;
  sourceName: string;
  sourceDomain: string;
  publishedAt: string;
  imageUrl?: string | null;
}

function extractXmlTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = block.match(re);
  return m ? m[1] : '';
}

function extractXmlAttr(block: string, tag: string, attr: string): string {
  const re = new RegExp(`<${tag}[^>]*\\b${attr}=["']([^"']+)["'][^>]*>`, 'i');
  const m = block.match(re);
  return m ? decodeHtml(m[1]).trim() : '';
}

async function fetchRssFeed(url: string, fallbackSource: string, maxItems = 15): Promise<{items: RawRssItem[]; error?: string}> {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Day-to-Dech-News/1.0 (+https://day-to-dech.local)',
        Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      },
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) {
      return {items: [], error: `${fallbackSource} returned HTTP ${res.status}`};
    }
    const xml = await res.text();
    const blocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
    const items: RawRssItem[] = [];
    for (const block of blocks) {
      if (items.length >= maxItems) break;
      const rawTitle = extractXmlTag(block, 'title');
      const rawLink = stripHtml(extractXmlTag(block, 'link'));
      const cleanUrl = sanitizeUrl(rawLink);
      if (!rawTitle || !cleanUrl) continue;

      const sourceRaw = stripHtml(extractXmlTag(block, 'source')) || fallbackSource;
      const sourceUrl = sanitizeUrl(extractXmlAttr(block, 'source', 'url'));
      let domain = '';
      try {
        domain = new URL(sourceUrl || cleanUrl).hostname.replace(/^www\./, '');
      } catch {
        domain = '';
      }

      let title = stripHtml(rawTitle);
      const suffix = ` - ${sourceRaw}`;
      if (sourceRaw && title.endsWith(suffix) && title.length > suffix.length + 10) {
        title = title.slice(0, -suffix.length).trim();
      }
      if (title.length < 10) continue;

      const rawDesc = extractXmlTag(block, 'description');
      const cleanSnippet = stripHtml(rawDesc).slice(0, 420);
      const pubRaw = stripHtml(extractXmlTag(block, 'pubDate'));
      const parsedDate = pubRaw ? new Date(pubRaw) : null;
      const publishedAt =
        parsedDate && Number.isFinite(parsedDate.getTime())
          ? parsedDate.toISOString()
          : new Date().toISOString();

      const imgUrl =
        sanitizeUrl(extractXmlAttr(block, 'media:content', 'url')) ||
        sanitizeUrl(extractXmlAttr(block, 'media:thumbnail', 'url')) ||
        sanitizeUrl(extractXmlAttr(block, 'enclosure', 'url')) ||
        null;

      items.push({
        title: title.slice(0, 320),
        url: cleanUrl,
        snippet:
          cleanSnippet && cleanSnippet.toLowerCase() !== title.toLowerCase()
            ? cleanSnippet
            : `Reported by ${sourceRaw}. Open the original article for full coverage.`,
        sourceName: sourceRaw.slice(0, 90),
        sourceDomain: domain.slice(0, 90),
        publishedAt,
        imageUrl: imgUrl,
      });
    }
    return {items};
  } catch (err) {
    return {
      items: [],
      error: `${fallbackSource} unavailable (${err instanceof Error ? err.message : 'timeout'})`,
    };
  }
}

export function deduplicateArticles<T extends {url: string; title: string; sourceName: string; sourceReliability?: number}>(
  items: T[],
): Array<T & {duplicateClusterId: string; duplicateCount: number; relatedSources: Array<{source: string; url: string; title: string}>}> {
  const clusters: Array<{
    primary: T;
    clusterId: string;
    members: Array<{source: string; url: string; title: string}>;
    seenUrls: Set<string>;
  }> = [];

  for (const item of items) {
    const canon = canonicalizeUrl(item.url);
    let matchedCluster = clusters.find(
      (c) => c.seenUrls.has(canon) || titleSimilarity(c.primary.title, item.title) >= 0.56,
    );
    if (!matchedCluster) {
      clusters.push({
        primary: item,
        clusterId: `cl_${crypto.createHash('sha1').update(canon).digest('hex').slice(0, 12)}`,
        members: [{source: item.sourceName, url: item.url, title: item.title}],
        seenUrls: new Set([canon]),
      });
    } else if (!matchedCluster.seenUrls.has(canon)) {
      matchedCluster.seenUrls.add(canon);
      matchedCluster.members.push({source: item.sourceName, url: item.url, title: item.title});
      // Prefer higher-reliability source as primary cluster representative
      if ((item.sourceReliability ?? 0) > (matchedCluster.primary.sourceReliability ?? 0)) {
        matchedCluster.primary = item;
      }
    }
  }

  return clusters.map((c) => ({
    ...c.primary,
    duplicateClusterId: c.clusterId,
    duplicateCount: c.members.length,
    relatedSources: c.members.slice(0, 6),
  }));
}

function stableArticleId(canonicalUrl: string): string {
  return `art_${crypto.createHash('sha256').update(canonicalUrl).digest('hex').slice(0, 16)}`;
}

// ---- Main Registration Function ----

export function registerSmartNewsRoutes(app: Express, deps: SmartNewsDeps): void {
  const {db, verifySession, getAiClient} = deps;

  // 1. Initialize SQLite relational & spatial-indexed schema (PostgreSQL/PostGIS equivalent inside existing SQLite engine)
  db.exec(`
    CREATE TABLE IF NOT EXISTS news_sources (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      domain TEXT NOT NULL,
      reliability_score INTEGER NOT NULL DEFAULT 70,
      publisher_location TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS news_categories (
      key TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      short_label TEXT NOT NULL,
      color TEXT NOT NULL,
      description TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS news_articles (
      id TEXT PRIMARY KEY,
      canonical_url TEXT UNIQUE NOT NULL,
      url TEXT NOT NULL,
      title TEXT NOT NULL,
      raw_snippet TEXT NOT NULL,
      source_id TEXT NOT NULL,
      source_name TEXT NOT NULL,
      source_domain TEXT NOT NULL,
      source_reliability INTEGER NOT NULL DEFAULT 70,
      published_at TEXT NOT NULL,
      collected_at TEXT NOT NULL,
      image_url TEXT,
      duplicate_cluster_id TEXT,
      duplicate_count INTEGER NOT NULL DEFAULT 1,
      related_sources_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE INDEX IF NOT EXISTS idx_news_articles_published ON news_articles(published_at DESC);
    CREATE INDEX IF NOT EXISTS idx_news_articles_cluster ON news_articles(duplicate_cluster_id);

    CREATE TABLE IF NOT EXISTS article_locations (
      article_id TEXT PRIMARY KEY,
      location_status TEXT NOT NULL DEFAULT 'unestablished',
      event_location_label TEXT,
      event_city TEXT,
      event_district TEXT,
      event_state TEXT,
      event_country TEXT,
      event_lat REAL,
      event_lon REAL,
      publisher_location_label TEXT,
      FOREIGN KEY (article_id) REFERENCES news_articles(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_article_locations_geo ON article_locations(event_lat, event_lon);
    CREATE INDEX IF NOT EXISTS idx_article_locations_status ON article_locations(location_status);

    CREATE TABLE IF NOT EXISTS article_summaries (
      article_id TEXT PRIMARY KEY,
      category_key TEXT NOT NULL,
      summary TEXT NOT NULL,
      entities_json TEXT NOT NULL DEFAULT '[]',
      news_stage TEXT NOT NULL DEFAULT 'routine',
      verification_status TEXT NOT NULL DEFAULT 'developing_info',
      claim_notes TEXT,
      importance_score INTEGER NOT NULL DEFAULT 50,
      ai_analyzed INTEGER NOT NULL DEFAULT 0,
      engine TEXT NOT NULL DEFAULT 'heuristic',
      analyzed_at TEXT NOT NULL,
      FOREIGN KEY (article_id) REFERENCES news_articles(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_article_summaries_cat ON article_summaries(category_key);
    CREATE INDEX IF NOT EXISTS idx_article_summaries_imp ON article_summaries(importance_score DESC);

    CREATE TABLE IF NOT EXISTS user_location_prefs (
      user_id TEXT PRIMARY KEY,
      mode TEXT NOT NULL DEFAULT 'unset',
      permission_status TEXT NOT NULL DEFAULT 'prompt',
      city TEXT NOT NULL DEFAULT '',
      district TEXT NOT NULL DEFAULT '',
      state TEXT NOT NULL DEFAULT '',
      country TEXT NOT NULL DEFAULT '',
      country_code TEXT NOT NULL DEFAULT '',
      latitude REAL,
      longitude REAL,
      accuracy_meters REAL,
      radius_km INTEGER NOT NULL DEFAULT 100,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_interests (
      user_id TEXT PRIMARY KEY,
      preferred_categories_json TEXT NOT NULL DEFAULT '[]',
      followed_topics_json TEXT NOT NULL DEFAULT '[]',
      followed_locations_json TEXT NOT NULL DEFAULT '[]',
      notification_frequency TEXT NOT NULL DEFAULT 'realtime',
      notify_categories_json TEXT NOT NULL DEFAULT '["breaking","local","weather","government"]',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS saved_articles (
      user_id TEXT NOT NULL,
      article_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, article_id)
    );

    CREATE TABLE IF NOT EXISTS news_search_history (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      query_text TEXT NOT NULL,
      scope TEXT NOT NULL,
      region TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_news_search_hist_user ON news_search_history(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS news_notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      kind TEXT NOT NULL,
      article_id TEXT,
      article_url TEXT,
      read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_news_notifs_user ON news_notifications(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS geocode_cache (
      query_key TEXT PRIMARY KEY,
      lat REAL,
      lon REAL,
      city TEXT,
      district TEXT,
      state TEXT,
      country TEXT,
      label TEXT,
      updated_at TEXT NOT NULL
    );
  `);

  const stmtSeedCat = db.prepare(`
    INSERT INTO news_categories (key, label, short_label, color, description)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET
      label = excluded.label,
      short_label = excluded.short_label,
      color = excluded.color,
      description = excluded.description
  `);
  for (const cat of SMART_NEWS_CATEGORIES) {
    stmtSeedCat.run(cat.key, cat.label, cat.shortLabel, cat.color, cat.description);
  }

  // Sliding-window rate limiter per IP + route bucket (bounded to prevent memory growth)
  const rateBuckets = new Map<string, {count: number; resetAt: number}>();
  const MAX_RATE_BUCKETS = 2000;
  function checkRateLimit(req: Request, res: Response, bucket: string, maxReq: number, windowMs: number): boolean {
    const key = `${bucket}:${req.ip || 'local'}`;
    const now = Date.now();
    const cur = rateBuckets.get(key);
    if (!cur || cur.resetAt <= now) {
      if (rateBuckets.size >= MAX_RATE_BUCKETS) {
        const oldest = rateBuckets.keys().next().value;
        if (oldest) rateBuckets.delete(oldest);
      }
      rateBuckets.set(key, {count: 1, resetAt: now + windowMs});
      return true;
    }
    if (cur.count >= maxReq) {
      res.status(429).json({error: 'Too many requests. Please wait a moment and try again.'});
      return false;
    }
    cur.count += 1;
    return true;
  }

  // Bounded in-memory caches + single-flight coalescing to prevent thundering herd under concurrent users
  type FeedCachePayload = {at: number; items: SmartNewsArticle[]; warnings: string[]; sources: string[]; weatherLive: boolean};
  const feedCache = new Map<string, FeedCachePayload>();
  const inFlightFeeds = new Map<string, Promise<FeedCachePayload>>();
  const FEED_CACHE_TTL_MS = 4 * 60_000;
  const MAX_FEED_CACHE_ENTRIES = 120;

  function setBoundedFeedCache(key: string, value: FeedCachePayload): void {
    if (feedCache.has(key)) feedCache.delete(key);
    while (feedCache.size >= MAX_FEED_CACHE_ENTRIES) {
      const oldest = feedCache.keys().next().value;
      if (!oldest) break;
      feedCache.delete(oldest);
    }
    feedCache.set(key, value);
  }

  function runSingleFlightFeed(
    cacheKey: string,
    force: boolean,
    loader: () => Promise<FeedCachePayload>,
  ): Promise<{entry: FeedCachePayload; cached: boolean}> {
    const existing = feedCache.get(cacheKey);
    if (!force && existing && Date.now() - existing.at < FEED_CACHE_TTL_MS) {
      return Promise.resolve({entry: existing, cached: true});
    }
    const inflight = inFlightFeeds.get(cacheKey);
    if (inflight) {
      return inflight.then((entry) => ({entry, cached: true}));
    }
    const p = loader()
      .then((entry) => {
        setBoundedFeedCache(cacheKey, entry);
        return entry;
      })
      .finally(() => {
        inFlightFeeds.delete(cacheKey);
      });
    inFlightFeeds.set(cacheKey, p);
    return p.then((entry) => ({entry, cached: false}));
  }

  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of rateBuckets.entries()) {
      if (v.resetAt <= now) rateBuckets.delete(k);
    }
    for (const [k, v] of feedCache.entries()) {
      if (now - v.at > FEED_CACHE_TTL_MS * 2) feedCache.delete(k);
    }
  }, 5 * 60_000).unref();

  // Prepared statements
  const stmtUpsertSource = db.prepare(`
    INSERT INTO news_sources (id, name, domain, reliability_score, publisher_location, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      domain = excluded.domain,
      reliability_score = excluded.reliability_score,
      updated_at = excluded.updated_at
  `);

  const stmtUpsertArticle = db.prepare(`
    INSERT INTO news_articles (
      id, canonical_url, url, title, raw_snippet, source_id, source_name, source_domain,
      source_reliability, published_at, collected_at, image_url, duplicate_cluster_id,
      duplicate_count, related_sources_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(canonical_url) DO UPDATE SET
      title = excluded.title,
      raw_snippet = excluded.raw_snippet,
      duplicate_cluster_id = excluded.duplicate_cluster_id,
      duplicate_count = excluded.duplicate_count,
      related_sources_json = excluded.related_sources_json,
      collected_at = excluded.collected_at
  `);

  const stmtUpsertLoc = db.prepare(`
    INSERT INTO article_locations (
      article_id, location_status, event_location_label, event_city, event_district,
      event_state, event_country, event_lat, event_lon, publisher_location_label
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(article_id) DO UPDATE SET
      location_status = excluded.location_status,
      event_location_label = excluded.event_location_label,
      event_city = excluded.event_city,
      event_district = excluded.event_district,
      event_state = excluded.event_state,
      event_country = excluded.event_country,
      event_lat = excluded.event_lat,
      event_lon = excluded.event_lon,
      publisher_location_label = excluded.publisher_location_label
  `);

  const stmtUpsertSummary = db.prepare(`
    INSERT INTO article_summaries (
      article_id, category_key, summary, entities_json, news_stage, verification_status,
      claim_notes, importance_score, ai_analyzed, engine, analyzed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(article_id) DO UPDATE SET
      category_key = CASE WHEN excluded.ai_analyzed = 1 OR article_summaries.ai_analyzed = 0 THEN excluded.category_key ELSE article_summaries.category_key END,
      summary = CASE WHEN excluded.ai_analyzed = 1 OR article_summaries.ai_analyzed = 0 THEN excluded.summary ELSE article_summaries.summary END,
      entities_json = CASE WHEN excluded.ai_analyzed = 1 OR article_summaries.ai_analyzed = 0 THEN excluded.entities_json ELSE article_summaries.entities_json END,
      news_stage = CASE WHEN excluded.ai_analyzed = 1 OR article_summaries.ai_analyzed = 0 THEN excluded.news_stage ELSE article_summaries.news_stage END,
      verification_status = CASE WHEN excluded.ai_analyzed = 1 OR article_summaries.ai_analyzed = 0 THEN excluded.verification_status ELSE article_summaries.verification_status END,
      claim_notes = CASE WHEN excluded.ai_analyzed = 1 OR article_summaries.ai_analyzed = 0 THEN excluded.claim_notes ELSE article_summaries.claim_notes END,
      importance_score = CASE WHEN excluded.ai_analyzed = 1 OR article_summaries.ai_analyzed = 0 THEN excluded.importance_score ELSE article_summaries.importance_score END,
      ai_analyzed = MAX(article_summaries.ai_analyzed, excluded.ai_analyzed),
      engine = CASE WHEN excluded.ai_analyzed = 1 THEN excluded.engine ELSE article_summaries.engine END,
      analyzed_at = excluded.analyzed_at
  `);

  const stmtGetSavedIds = db.prepare('SELECT article_id FROM saved_articles WHERE user_id = ?');
  const stmtGetInterests = db.prepare('SELECT * FROM user_interests WHERE user_id = ?');
  const stmtGetLocationPrefs = db.prepare('SELECT * FROM user_location_prefs WHERE user_id = ?');
  const stmtGetHistory = db.prepare('SELECT * FROM news_search_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 30');
  const stmtGetExistingSummary = db.prepare('SELECT * FROM article_summaries WHERE article_id = ?');
  const stmtGetExistingLoc = db.prepare('SELECT * FROM article_locations WHERE article_id = ?');

  interface DbJoinedArticleRow {
    id: string;
    canonical_url: string;
    url: string;
    title: string;
    raw_snippet: string;
    source_name: string;
    source_domain: string;
    source_reliability: number;
    published_at: string;
    collected_at: string;
    image_url: string | null;
    duplicate_cluster_id: string | null;
    duplicate_count: number;
    related_sources_json: string;
    location_status: ArticleLocationStatus;
    event_location_label: string | null;
    event_city: string | null;
    event_district: string | null;
    event_state: string | null;
    event_country: string | null;
    event_lat: number | null;
    event_lon: number | null;
    publisher_location_label: string | null;
    category_key: SmartNewsCategoryKey;
    summary: string;
    entities_json: string;
    news_stage: NewsStage;
    verification_status: NewsVerificationStatus;
    claim_notes: string | null;
    importance_score: number;
    ai_analyzed: number;
    engine: 'gemini' | 'heuristic';
  }

  function safeJsonArray<T>(raw: string | null | undefined, fallback: T[] = []): T[] {
    if (!raw) return fallback;
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : fallback;
    } catch {
      return fallback;
    }
  }

  function getUserId(req: Request): string | null {
    const auth = verifySession(req, {allowCookie: true});
    return auth?.sub ?? null;
  }

  function loadUserInterests(userId: string | null): {
    preferredCategories: SmartNewsCategoryKey[];
    followedTopics: string[];
    followedLocations: string[];
    notificationFrequency: NewsNotificationFrequency;
    notifyCategories: NewsNotificationKind[];
    updatedAt: string | null;
  } {
    if (!userId) {
      return {
        preferredCategories: [],
        followedTopics: [],
        followedLocations: [],
        notificationFrequency: 'realtime',
        notifyCategories: ['breaking', 'local', 'weather', 'government'],
        updatedAt: null,
      };
    }
    const row = stmtGetInterests.get(userId) as unknown as {
      preferred_categories_json: string;
      followed_topics_json: string;
      followed_locations_json: string;
      notification_frequency: NewsNotificationFrequency;
      notify_categories_json: string;
      updated_at: string;
    } | undefined;
    if (!row) {
      return {
        preferredCategories: [],
        followedTopics: [],
        followedLocations: [],
        notificationFrequency: 'realtime',
        notifyCategories: ['breaking', 'local', 'weather', 'government'],
        updatedAt: null,
      };
    }
    return {
      preferredCategories: safeJsonArray<SmartNewsCategoryKey>(row.preferred_categories_json),
      followedTopics: safeJsonArray<string>(row.followed_topics_json),
      followedLocations: safeJsonArray<string>(row.followed_locations_json),
      notificationFrequency: row.notification_frequency || 'realtime',
      notifyCategories: safeJsonArray<NewsNotificationKind>(row.notify_categories_json, ['breaking', 'local', 'weather', 'government']),
      updatedAt: row.updated_at || null,
    };
  }

  function loadSavedSet(userId: string | null): Set<string> {
    if (!userId) return new Set();
    const rows = stmtGetSavedIds.all(userId) as unknown as Array<{article_id: string}>;
    return new Set(rows.map((r) => r.article_id));
  }

  function enrichArticleForUser(
    art: SmartNewsArticle,
    userLat: number | null,
    userLon: number | null,
    savedSet: Set<string>,
    interests: ReturnType<typeof loadUserInterests>,
    historyQueries: string[],
  ): SmartNewsArticle {
    const distanceKm =
      art.locationStatus === 'event_verified' &&
      userLat !== null &&
      userLon !== null &&
      art.eventLat !== null &&
      art.eventLon !== null
        ? Math.round(haversineKm(userLat, userLon, art.eventLat, art.eventLon) * 10) / 10
        : null;

    let relevance = Math.round(art.importanceScore * 0.55);
    const reasons: string[] = [];
    const hay = `${art.title} ${art.summary} ${art.entities.join(' ')} ${art.eventLocationLabel ?? ''}`.toLowerCase();

    if (interests.preferredCategories.includes(art.categoryKey)) {
      relevance += 22;
      reasons.push(`Matches ${art.categoryLabel}`);
    }
    for (const topic of interests.followedTopics) {
      if (topic.length >= 2 && hay.includes(topic.toLowerCase())) {
        relevance += 16;
        reasons.push(`Follows "${topic}"`);
        break;
      }
    }
    for (const loc of interests.followedLocations) {
      if (loc.length >= 2 && hay.includes(loc.toLowerCase())) {
        relevance += 14;
        reasons.push(`Near followed place: ${loc}`);
        break;
      }
    }
    for (const q of historyQueries.slice(0, 8)) {
      if (q.length >= 3 && hay.includes(q.toLowerCase())) {
        relevance += 10;
        reasons.push(`Related to recent search "${q}"`);
        break;
      }
    }
    if (distanceKm !== null && distanceKm <= 100) {
      relevance += Math.round(14 * (1 - distanceKm / 120));
      reasons.push(`Within ${Math.max(1, Math.round(distanceKm))} km`);
    }
    if (art.newsStage === 'breaking') {
      relevance += 10;
      reasons.push('Breaking update');
    }

    return {
      ...art,
      distanceKm,
      relevanceScore: Math.max(10, Math.min(100, relevance)),
      recommendationReasons: Array.from(new Set(reasons)).slice(0, 3),
      saved: savedSet.has(art.id),
    };
  }

  function mapJoinedRow(row: DbJoinedArticleRow): SmartNewsArticle {
    const cat =
      SMART_NEWS_CATEGORIES.find((c) => c.key === row.category_key) ??
      SMART_NEWS_CATEGORIES[SMART_NEWS_CATEGORIES.length - 1];
    return {
      id: row.id,
      canonicalUrl: row.canonical_url,
      url: row.url,
      title: row.title,
      rawSnippet: row.raw_snippet,
      summary: row.summary,
      categoryKey: cat.key,
      categoryLabel: cat.label,
      sourceName: row.source_name,
      sourceDomain: row.source_domain,
      sourceReliability: row.source_reliability,
      publisherLocationLabel: row.publisher_location_label,
      eventLocationLabel: row.event_location_label,
      eventCity: row.event_city,
      eventDistrict: row.event_district,
      eventState: row.event_state,
      eventCountry: row.event_country,
      eventLat: row.event_lat,
      eventLon: row.event_lon,
      locationStatus: row.location_status,
      distanceKm: null,
      publishedAt: row.published_at,
      collectedAt: row.collected_at,
      isOutdated: isArticleOutdated(row.published_at, cat.key, row.news_stage),
      newsStage: row.news_stage,
      verificationStatus: row.verification_status,
      claimNotes: row.claim_notes,
      entities: safeJsonArray<string>(row.entities_json),
      importanceScore: row.importance_score,
      relevanceScore: row.importance_score,
      recommendationReasons: [],
      duplicateClusterId: row.duplicate_cluster_id,
      duplicateCount: row.duplicate_count || 1,
      relatedSources: safeJsonArray<{source: string; url: string; title: string}>(row.related_sources_json),
      aiAnalyzed: Boolean(row.ai_analyzed),
      analysisEngine: row.engine,
      saved: false,
      imageUrl: row.image_url,
    };
  }

  // Persistent Nominatim geocode helper with strict caching (never calls publisher HQ!)
  async function geocodePlaceName(placeName: string): Promise<GazetteerPlace | null> {
    const clean = placeName.trim().slice(0, 100);
    if (clean.length < 3) return null;

    // 1. Check gazetteer first (instant, zero network)
    const gaz = detectEventPlaceFromGazetteer(clean);
    if (gaz) return gaz;

    // 2. Check SQLite geocode_cache
    const key = clean.toLowerCase();
    const cached = db.prepare('SELECT * FROM geocode_cache WHERE query_key = ?').get(key) as unknown as {
      lat: number | null;
      lon: number | null;
      city: string | null;
      district: string | null;
      state: string | null;
      country: string | null;
      label: string | null;
    } | undefined;
    if (cached) {
      if (typeof cached.lat === 'number' && typeof cached.lon === 'number') {
        return {
          name: cached.label || clean,
          city: cached.city || clean,
          district: cached.district || '',
          state: cached.state || '',
          country: cached.country || '',
          lat: cached.lat,
          lon: cached.lon,
        };
      }
      return null;
    }

    // 3. Query OpenStreetMap Nominatim
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=en&addressdetails=1&q=${encodeURIComponent(clean)}`;
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'Day-to-Dech-News/1.0 (+https://day-to-dech.local)',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(3800),
      });
      if (!res.ok) return null;
      const arr = (await res.json()) as Array<{
        lat?: string;
        lon?: string;
        display_name?: string;
        address?: Record<string, string>;
      }>;
      const top = arr[0];
      if (!top) {
        db.prepare(
          'INSERT OR REPLACE INTO geocode_cache (query_key, lat, lon, city, district, state, country, label, updated_at) VALUES (?, NULL, NULL, NULL, NULL, NULL, NULL, NULL, ?)',
        ).run(key, new Date().toISOString());
        return null;
      }
      const lat = Number(top.lat);
      const lon = Number(top.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
      const addr = top.address ?? {};
      const city = addr.city || addr.town || addr.village || addr.municipality || clean;
      const district = addr.state_district || addr.county || city;
      const state = addr.state || addr.region || '';
      const country = addr.country || '';
      const label = [city, state, country].filter(Boolean).slice(0, 2).join(', ');
      db.prepare(
        'INSERT OR REPLACE INTO geocode_cache (query_key, lat, lon, city, district, state, country, label, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(key, lat, lon, city, district, state, country, label, new Date().toISOString());
      return {name: label, city, district, state, country, lat, lon};
    } catch {
      return null;
    }
  }

  // Gemini AI Batch Analysis (classifies category, summary, event location, stage, verification cues, importance)
  interface AiNewsResult {
    categoryKey: SmartNewsCategoryKey;
    summary: string;
    entities: string[];
    eventPlaceName: string | null;
    newsStage: NewsStage;
    verificationStatus: NewsVerificationStatus;
    claimNotes: string | null;
    importanceScore: number;
  }

  const ALLOWED_CAT_KEYS = new Set<string>(SMART_NEWS_CATEGORIES.map((c) => c.key));

  async function runGeminiNewsBatch(
    articles: Array<{id: string; title: string; snippet: string; sourceName: string; publishedAt: string}>,
  ): Promise<Map<string, AiNewsResult>> {
    const out = new Map<string, AiNewsResult>();
    const ai = getAiClient();
    if (!ai || articles.length === 0) return out;

    const batch = articles.slice(0, 10);
    const promptItems = batch
      .map(
        (a, i) =>
          `[${i}] Title: ${a.title}\nSource: ${a.sourceName}\nPublished: ${a.publishedAt}\nSnippet: ${a.snippet.slice(0, 280)}`,
      )
      .join('\n\n');

    try {
      const interaction = await Promise.race([
        ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are a careful news intelligence analyst. Classify each article into EXACTLY one of the 17 categories: local_government, politics, education, employment, business, economy, technology, science, health, weather, traffic, crime_safety, sports, entertainment, community_events, infrastructure, environment. IMPORTANT: For eventPlaceName, ONLY extract the geographical location where the EVENT occurred based on title/snippet; NEVER assume the publisher HQ is the event location (return null if not stated). NEVER label an article confirmed_reporting merely because you summarized it—use developing_info or needs_verification when claims are uncorroborated, attributed to rumors, or early breaking reports. Respond strictly as JSON.',
        input: `Analyze these ${batch.length} news items:\n\n${promptItems}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    index: {type: 'number'},
                    categoryKey: {type: 'string'},
                    summary: {type: 'string'},
                    entities: {type: 'array', items: {type: 'string'}},
                    eventPlaceName: {type: 'string', nullable: true},
                    newsStage: {type: 'string', enum: ['breaking', 'developing', 'routine']},
                    verificationStatus: {
                      type: 'string',
                      enum: ['confirmed_reporting', 'developing_info', 'needs_verification'],
                    },
                    claimNotes: {type: 'string', nullable: true},
                    importanceScore: {type: 'number'},
                  },
                  required: [
                    'index',
                    'categoryKey',
                    'summary',
                    'entities',
                    'newsStage',
                    'verificationStatus',
                    'importanceScore',
                  ],
                },
              },
            },
            required: ['items'],
          },
        },
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('AI_NEWS_TIMEOUT')), 8000),
        ),
      ]);

      const rawText = (interaction.output_text ?? '').trim();
      const jsonText = rawText.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
      const parsed = JSON.parse(jsonText) as {
        items?: Array<{
          index: number;
          categoryKey: string;
          summary: string;
          entities?: string[];
          eventPlaceName?: string | null;
          newsStage?: NewsStage;
          verificationStatus?: NewsVerificationStatus;
          claimNotes?: string | null;
          importanceScore?: number;
        }>;
      };

      for (const item of parsed.items ?? []) {
        const target = batch[item.index];
        if (!target) continue;
        const catKey: SmartNewsCategoryKey = ALLOWED_CAT_KEYS.has(item.categoryKey)
          ? (item.categoryKey as SmartNewsCategoryKey)
          : classifyNewsCategoryHeuristic(`${target.title} ${target.snippet}`);
        out.set(target.id, {
          categoryKey: catKey,
          summary: String(item.summary || target.snippet).slice(0, 360),
          entities: Array.isArray(item.entities)
            ? item.entities.map((e) => String(e).slice(0, 48)).filter(Boolean).slice(0, 6)
            : [],
          eventPlaceName:
            typeof item.eventPlaceName === 'string' && item.eventPlaceName.trim().length >= 3
              ? item.eventPlaceName.trim().slice(0, 80)
              : null,
          newsStage:
            item.newsStage === 'breaking' || item.newsStage === 'developing' || item.newsStage === 'routine'
              ? item.newsStage
              : detectStageHeuristic(`${target.title} ${target.snippet}`, target.publishedAt),
          verificationStatus:
            item.verificationStatus === 'confirmed_reporting' ||
            item.verificationStatus === 'developing_info' ||
            item.verificationStatus === 'needs_verification'
              ? item.verificationStatus
              : 'developing_info',
          claimNotes:
            typeof item.claimNotes === 'string' && item.claimNotes.trim()
              ? item.claimNotes.trim().slice(0, 260)
              : null,
          importanceScore:
            typeof item.importanceScore === 'number' && Number.isFinite(item.importanceScore)
              ? Math.max(10, Math.min(100, Math.round(item.importanceScore)))
              : 55,
        });
      }
    } catch {
      // Fall back cleanly to heuristic analysis without fabricating content
    }
    return out;
  }

  // Persist deduplicated RSS items, resolve event locations, optionally run Gemini AI, and return SmartNewsArticles
  async function ingestAndAnalyze(
    rawItems: RawRssItem[],
    options: {
      runAi?: boolean;
      maxAi?: number;
      fallbackEventPlace?: {city: string; district: string; state: string; country: string; lat: number; lon: number} | null;
      isWeatherTelemetry?: Set<string>;
    } = {},
  ): Promise<{articles: SmartNewsArticle[]; aiAnalyzedCount: number}> {
    const nowIso = new Date().toISOString();
    const withReliability = rawItems.map((r) => ({
      ...r,
      sourceReliability: estimateSourceReliability(r.sourceName, r.sourceDomain),
    }));
    const deduped = deduplicateArticles(withReliability);
    const ids = deduped.map((d) => stableArticleId(canonicalizeUrl(d.url)));

    // Find items needing AI analysis (not yet analyzed by Gemini)
    const needAi: Array<{id: string; title: string; snippet: string; sourceName: string; publishedAt: string}> = [];
    if (options.runAi && getAiClient()) {
      for (let i = 0; i < deduped.length; i += 1) {
        if (needAi.length >= (options.maxAi ?? 10)) break;
        const existingSum = stmtGetExistingSummary.get(ids[i]) as unknown as {ai_analyzed: number} | undefined;
        if (!existingSum || existingSum.ai_analyzed === 0) {
          needAi.push({
            id: ids[i],
            title: deduped[i].title,
            snippet: deduped[i].snippet,
            sourceName: deduped[i].sourceName,
            publishedAt: deduped[i].publishedAt,
          });
        }
      }
    }

    const aiResults = needAi.length > 0 ? await runGeminiNewsBatch(needAi) : new Map<string, AiNewsResult>();
    const out: SmartNewsArticle[] = [];

    for (let i = 0; i < deduped.length; i += 1) {
      const item = deduped[i];
      const canon = canonicalizeUrl(item.url);
      const id = ids[i];
      const sourceId = `src_${crypto.createHash('sha1').update((item.sourceDomain || item.sourceName).toLowerCase()).digest('hex').slice(0, 12)}`;
      const pubLoc = inferPublisherLocation(item.sourceName);
      const aiRes = aiResults.get(id);

      const categoryKey: SmartNewsCategoryKey =
        aiRes?.categoryKey ?? classifyNewsCategoryHeuristic(`${item.title} ${item.snippet}`);
      const stage: NewsStage =
        aiRes?.newsStage ?? detectStageHeuristic(`${item.title} ${item.snippet}`, item.publishedAt);

      // Resolve EVENT location strictly from article text or weather telemetry coordinates — NEVER publisher HQ!
      let locStatus: ArticleLocationStatus = 'unestablished';
      let eventLabel: string | null = null;
      let eventCity: string | null = null;
      let eventDistrict: string | null = null;
      let eventState: string | null = null;
      let eventCountry: string | null = null;
      let eventLat: number | null = null;
      let eventLon: number | null = null;

      if (options.isWeatherTelemetry?.has(item.url) && options.fallbackEventPlace) {
        const fp = options.fallbackEventPlace;
        locStatus = 'event_verified';
        eventCity = fp.city;
        eventDistrict = fp.district;
        eventState = fp.state;
        eventCountry = fp.country;
        eventLat = fp.lat;
        eventLon = fp.lon;
        eventLabel = [fp.city, fp.state].filter(Boolean).join(', ') || 'Selected coordinates';
      } else {
        const existingLoc = stmtGetExistingLoc.get(id) as unknown as {
          location_status: ArticleLocationStatus;
          event_location_label: string | null;
          event_city: string | null;
          event_district: string | null;
          event_state: string | null;
          event_country: string | null;
          event_lat: number | null;
          event_lon: number | null;
        } | undefined;

        if (existingLoc && existingLoc.location_status === 'event_verified' && existingLoc.event_lat !== null) {
          locStatus = 'event_verified';
          eventLabel = existingLoc.event_location_label;
          eventCity = existingLoc.event_city;
          eventDistrict = existingLoc.event_district;
          eventState = existingLoc.event_state;
          eventCountry = existingLoc.event_country;
          eventLat = existingLoc.event_lat;
          eventLon = existingLoc.event_lon;
        } else {
          // Try article headline/snippet against gazetteer first
          const gazMatch = detectEventPlaceFromGazetteer(`${item.title} ${item.snippet}`);
          const aiPlace = aiRes?.eventPlaceName ?? null;
          const resolved = gazMatch ?? (aiPlace ? await geocodePlaceName(aiPlace) : null);

          if (resolved) {
            locStatus = 'event_verified';
            eventCity = resolved.city;
            eventDistrict = resolved.district;
            eventState = resolved.state;
            eventCountry = resolved.country;
            eventLat = resolved.lat;
            eventLon = resolved.lon;
            eventLabel = [resolved.city, resolved.state || resolved.country]
              .filter(Boolean)
              .slice(0, 2)
              .join(', ');
          } else if (pubLoc) {
            locStatus = 'publisher_only';
          } else {
            locStatus = 'unestablished';
          }
        }
      }

      const importanceScore =
        aiRes?.importanceScore ??
        computeImportanceScore({
          publishedAtIso: item.publishedAt,
          sourceReliability: item.sourceReliability,
          stage,
          categoryKey,
          hasEventLocation: locStatus === 'event_verified',
        });

      const summary = aiRes?.summary ?? item.snippet.slice(0, 320);
      const entities = aiRes?.entities ?? [];
      const verificationStatus: NewsVerificationStatus =
        aiRes?.verificationStatus ??
        (item.sourceReliability >= 86 && stage !== 'breaking'
          ? 'confirmed_reporting'
          : 'developing_info');
      const claimNotes =
        aiRes?.claimNotes ??
        (stage === 'breaking'
          ? 'Early breaking report — cross-check with additional authoritative sources as details develop.'
          : null);

      stmtUpsertSource.run(sourceId, item.sourceName, item.sourceDomain, item.sourceReliability, pubLoc, nowIso);
      stmtUpsertArticle.run(
        id,
        canon,
        item.url,
        item.title,
        item.snippet,
        sourceId,
        item.sourceName,
        item.sourceDomain,
        item.sourceReliability,
        item.publishedAt,
        nowIso,
        item.imageUrl ?? null,
        item.duplicateClusterId,
        item.duplicateCount,
        JSON.stringify(item.relatedSources),
      );
      stmtUpsertLoc.run(
        id,
        locStatus,
        eventLabel,
        eventCity,
        eventDistrict,
        eventState,
        eventCountry,
        eventLat,
        eventLon,
        pubLoc,
      );
      stmtUpsertSummary.run(
        id,
        categoryKey,
        summary,
        JSON.stringify(entities),
        stage,
        verificationStatus,
        claimNotes,
        importanceScore,
        aiRes ? 1 : 0,
        aiRes ? 'gemini' : 'heuristic',
        nowIso,
      );

      const catDef =
        SMART_NEWS_CATEGORIES.find((c) => c.key === categoryKey) ?? SMART_NEWS_CATEGORIES[0];
      out.push({
        id,
        canonicalUrl: canon,
        url: item.url,
        title: item.title,
        rawSnippet: item.snippet,
        summary,
        categoryKey,
        categoryLabel: catDef.label,
        sourceName: item.sourceName,
        sourceDomain: item.sourceDomain,
        sourceReliability: item.sourceReliability,
        publisherLocationLabel: pubLoc,
        eventLocationLabel: eventLabel,
        eventCity,
        eventDistrict,
        eventState,
        eventCountry,
        eventLat,
        eventLon,
        locationStatus: locStatus,
        distanceKm: null,
        publishedAt: item.publishedAt,
        collectedAt: nowIso,
        isOutdated: isArticleOutdated(item.publishedAt, categoryKey, stage),
        newsStage: stage,
        verificationStatus,
        claimNotes,
        entities,
        importanceScore,
        relevanceScore: importanceScore,
        recommendationReasons: [],
        duplicateClusterId: item.duplicateClusterId,
        duplicateCount: item.duplicateCount,
        relatedSources: item.relatedSources,
        aiAnalyzed: Boolean(aiRes),
        analysisEngine: aiRes ? 'gemini' : 'heuristic',
        saved: false,
        imageUrl: item.imageUrl ?? null,
      });
    }

    return {articles: out, aiAnalyzedCount: aiResults.size};
  }

  // Generate non-repetitive user notifications for major breaking/weather/topic updates
  function maybeCreateNotifications(userId: string | null, articles: SmartNewsArticle[]): void {
    if (!userId || articles.length === 0) return;
    const interests = loadUserInterests(userId);
    if (interests.notificationFrequency === 'off') return;
    const allowedKinds = new Set<NewsNotificationKind>(interests.notifyCategories);
    const stmtExists = db.prepare('SELECT id FROM news_notifications WHERE user_id = ? AND article_id = ? LIMIT 1');
    const stmtInsert = db.prepare(`
      INSERT INTO news_notifications (id, user_id, title, body, kind, article_id, article_url, read, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
    `);

    let created = 0;
    for (const art of articles) {
      if (created >= 3) break;
      let kind: NewsNotificationKind | null = null;
      if (art.newsStage === 'breaking' && art.importanceScore >= 72 && allowedKinds.has('breaking')) {
        kind = 'breaking';
      } else if (art.categoryKey === 'weather' && art.sourceName.includes('Open-Meteo') && allowedKinds.has('weather')) {
        kind = 'weather';
      } else if (art.categoryKey === 'local_government' && typeof art.distanceKm === 'number' && art.distanceKm <= 100 && allowedKinds.has('government')) {
        kind = 'government';
      } else if (typeof art.distanceKm === 'number' && art.distanceKm <= 100 && art.importanceScore >= 78 && allowedKinds.has('local')) {
        kind = 'local';
      } else if (
        allowedKinds.has('topic') &&
        interests.followedTopics.some((t) => `${art.title} ${art.summary}`.toLowerCase().includes(t.toLowerCase()))
      ) {
        kind = 'topic';
      }
      if (!kind) continue;
      if (stmtExists.get(userId, art.id)) continue;
      stmtInsert.run(
        `ntf_${crypto.randomBytes(6).toString('hex')}`,
        userId,
        art.title.slice(0, 200),
        (art.summary || art.rawSnippet).slice(0, 320),
        kind,
        art.id,
        art.url,
        new Date().toISOString(),
      );
      created += 1;
    }
  }

  function applyFiltersAndPagination(
    list: SmartNewsArticle[],
    opts: {
      category?: string;
      dateRange?: NewsDateRange;
      source?: string;
      sort?: NewsSortMode;
      page: number;
      limit: number;
    },
  ): {pageItems: SmartNewsArticle[]; total: number; hasMore: boolean} {
    let filtered = list.slice();
    if (opts.category && opts.category !== 'all') {
      filtered = filtered.filter((a) => a.categoryKey === opts.category);
    }
    if (opts.source && opts.source !== 'all') {
      const s = opts.source.toLowerCase();
      filtered = filtered.filter((a) => a.sourceName.toLowerCase().includes(s));
    }
    if (opts.dateRange && opts.dateRange !== 'any') {
      const maxHrs = opts.dateRange === '24h' ? 24 : opts.dateRange === '7d' ? 24 * 7 : 24 * 30;
      const cutoff = Date.now() - maxHrs * 3_600_000;
      filtered = filtered.filter((a) => new Date(a.publishedAt).getTime() >= cutoff);
    }

    const sort = opts.sort || 'relevance';
    filtered.sort((a, b) => {
      if (sort === 'distance') {
        const da = a.distanceKm ?? 999_999;
        const db = b.distanceKm ?? 999_999;
        if (da !== db) return da - db;
        return b.importanceScore - a.importanceScore;
      }
      if (sort === 'importance') {
        return b.importanceScore - a.importanceScore;
      }
      if (sort === 'recency') {
        return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
      }
      // relevance: blend relevanceScore + recency tie-breaker
      if (b.relevanceScore !== a.relevanceScore) return b.relevanceScore - a.relevanceScore;
      return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
    });

    const total = filtered.length;
    const offset = (opts.page - 1) * opts.limit;
    const pageItems = filtered.slice(offset, offset + opts.limit);
    return {pageItems, total, hasMore: offset + opts.limit < total};
  }

  function inferCountryCodeFromCoords(lat: number | null, lon: number | null, raw?: string): string {
    const cleaned = (raw || '').trim().toUpperCase().replace(/[^A-Z]/g, '');
    if (cleaned.length === 2) return cleaned;
    if (lat !== null && lon !== null && lat >= 6 && lat <= 37.5 && lon >= 68 && lon <= 97.5) return 'IN';
    return 'US';
  }

  function buildTrendingTopics(articles: SmartNewsArticle[]): TrendingTopicItem[] {
    const counts = new Map<string, {count: number; cat: SmartNewsCategoryKey; stage: NewsStage}>();
    for (const art of articles) {
      const seeds = art.entities.length > 0 ? art.entities : Array.from(tokenizeTitle(art.title)).slice(0, 3);
      for (const raw of seeds) {
        const label = raw.trim();
        if (label.length < 3) continue;
        const k = label.toLowerCase();
        const prev = counts.get(k);
        if (prev) {
          prev.count += 1;
          if (art.newsStage === 'breaking') prev.stage = 'breaking';
        } else {
          counts.set(k, {count: 1, cat: art.categoryKey, stage: art.newsStage});
        }
      }
    }
    return Array.from(counts.entries())
      .map(([k, v]) => ({
        topic: k.charAt(0).toUpperCase() + k.slice(1),
        count: v.count,
        categoryKey: v.cat,
        stage: v.stage,
      }))
      .filter((t) => t.count >= 2 || t.stage === 'breaking')
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);
  }

  // ---- REST API ROUTES ----

  // 1. Categories catalog (all 17)
  app.get('/api/news/categories', (_req: Request, res: Response) => {
    const countRows = db
      .prepare('SELECT category_key, COUNT(*) as cnt FROM article_summaries GROUP BY category_key')
      .all() as unknown as Array<{category_key: string; cnt: number}>;
    const countMap = new Map(countRows.map((r) => [r.category_key, Number(r.cnt)]));
    res.json({
      categories: SMART_NEWS_CATEGORIES.map((c) => ({
        ...c,
        articleCount: countMap.get(c.key) ?? 0,
      })),
    });
  });

  // 2. Manual location search autocomplete (OpenStreetMap Nominatim)
  app.get('/api/location/search', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, res, 'loc-search', 30, 60_000)) return;
    const q = String(req.query.q || '').trim().slice(0, 100);
    if (q.length < 2) {
      res.json({suggestions: []});
      return;
    }

    const gazMatches: LocationSuggestion[] = GAZETTEER_PLACES.filter(
      (p) =>
        p.name.toLowerCase().includes(q.toLowerCase()) ||
        p.city.toLowerCase().includes(q.toLowerCase()) ||
        p.district.toLowerCase().includes(q.toLowerCase()) ||
        p.state.toLowerCase().includes(q.toLowerCase()),
    )
      .slice(0, 4)
      .map((p) => ({
        label: [p.city, p.state, p.country].filter(Boolean).join(', '),
        city: p.city,
        district: p.district,
        state: p.state,
        country: p.country,
        countryCode: p.country === 'India' ? 'IN' : p.country === 'United Kingdom' ? 'GB' : p.country === 'United States' ? 'US' : '',
        latitude: p.lat,
        longitude: p.lon,
      }));

    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=en&addressdetails=1&q=${encodeURIComponent(q)}`;
      const r = await fetch(url, {
        headers: {
          'User-Agent': 'Day-to-Dech-News/1.0 (+https://day-to-dech.local)',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(4500),
      });
      if (r.ok) {
        const list = (await r.json()) as Array<{
          lat?: string;
          lon?: string;
          display_name?: string;
          address?: Record<string, string>;
        }>;
        const nomMatches: LocationSuggestion[] = [];
        for (const item of list) {
          const lat = Number(item.lat);
          const lon = Number(item.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
          const a = item.address ?? {};
          const city = a.city || a.town || a.village || a.municipality || a.county || '';
          const district = a.state_district || a.county || city;
          const state = a.state || a.region || '';
          const country = a.country || '';
          const label =
            [city, district !== city ? district : '', state, country].filter(Boolean).join(', ') ||
            item.display_name ||
            q;
          nomMatches.push({
            label,
            city: city || q,
            district,
            state,
            country,
            countryCode: (a.country_code || '').toUpperCase(),
            latitude: lat,
            longitude: lon,
          });
        }
        const merged = [...nomMatches, ...gazMatches].filter(
          (v, idx, arr) => arr.findIndex((x) => x.label.toLowerCase() === v.label.toLowerCase()) === idx,
        );
        res.json({suggestions: merged.slice(0, 6)});
        return;
      }
    } catch {
      // Return gazetteer fallback
    }
    res.json({suggestions: gazMatches});
  });

  // 3. Location preferences CRUD + revoke
  app.get('/api/location/preferences', (req: Request, res: Response) => {
    const userId = getUserId(req);
    if (!userId) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }
    const row = stmtGetLocationPrefs.get(userId) as unknown as {
      mode: 'gps' | 'manual' | 'unset';
      permission_status: 'prompt' | 'granted' | 'denied' | 'unavailable';
      city: string;
      district: string;
      state: string;
      country: string;
      country_code: string;
      latitude: number | null;
      longitude: number | null;
      accuracy_meters: number | null;
      radius_km: number;
      updated_at: string;
    } | undefined;
    if (!row) {
      res.json({
        preferences: {
          mode: 'unset',
          permissionStatus: 'prompt',
          city: '',
          district: '',
          state: '',
          country: '',
          countryCode: '',
          latitude: null,
          longitude: null,
          accuracyMeters: null,
          radiusKm: 100,
          updatedAt: null,
        },
      });
      return;
    }
    res.json({
      preferences: {
        mode: row.mode,
        permissionStatus: row.permission_status,
        city: row.city,
        district: row.district,
        state: row.state,
        country: row.country,
        countryCode: row.country_code,
        latitude: row.latitude,
        longitude: row.longitude,
        accuracyMeters: row.accuracy_meters,
        radiusKm: row.radius_km || 100,
        updatedAt: row.updated_at,
      },
    });
  });

  app.post('/api/location/update', (req: Request, res: Response) => {
    const auth = verifySession(req, {allowCookie: true, requireCsrfOnCookie: true});
    if (!auth) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const mode = body.mode === 'gps' || body.mode === 'manual' ? body.mode : 'unset';
    const perm =
      body.permissionStatus === 'granted' ||
      body.permissionStatus === 'denied' ||
      body.permissionStatus === 'unavailable'
        ? body.permissionStatus
        : 'prompt';
    const lat = body.latitude !== undefined && body.latitude !== null ? Number(body.latitude) : null;
    const lon = body.longitude !== undefined && body.longitude !== null ? Number(body.longitude) : null;
    if ((lat !== null && (!Number.isFinite(lat) || Math.abs(lat) > 90)) || (lon !== null && (!Number.isFinite(lon) || Math.abs(lon) > 180))) {
      res.status(400).json({error: 'Invalid latitude or longitude coordinates.'});
      return;
    }
    const acc = body.accuracyMeters !== undefined && body.accuracyMeters !== null ? Number(body.accuracyMeters) : null;
    const radiusKm = Math.min(500, Math.max(10, Math.round(Number(body.radiusKm || 100))));
    const city = String(body.city || '').trim().slice(0, 120);
    const district = String(body.district || '').trim().slice(0, 120);
    const state = String(body.state || '').trim().slice(0, 120);
    const country = String(body.country || '').trim().slice(0, 120);
    const countryCode = String(body.countryCode || '').trim().toUpperCase().slice(0, 8);
    const updatedAt = new Date().toISOString();

    db.prepare(`
      INSERT INTO user_location_prefs (
        user_id, mode, permission_status, city, district, state, country, country_code,
        latitude, longitude, accuracy_meters, radius_km, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        mode = excluded.mode,
        permission_status = excluded.permission_status,
        city = excluded.city,
        district = excluded.district,
        state = excluded.state,
        country = excluded.country,
        country_code = excluded.country_code,
        latitude = excluded.latitude,
        longitude = excluded.longitude,
        accuracy_meters = excluded.accuracy_meters,
        radius_km = excluded.radius_km,
        updated_at = excluded.updated_at
    `).run(auth.sub, mode, perm, city, district, state, country, countryCode, lat, lon, Number.isFinite(acc as number) ? acc : null, radiusKm, updatedAt);

    res.json({
      ok: true,
      preferences: {
        mode,
        permissionStatus: perm,
        city,
        district,
        state,
        country,
        countryCode,
        latitude: lat,
        longitude: lon,
        accuracyMeters: Number.isFinite(acc as number) ? acc : null,
        radiusKm,
        updatedAt,
      },
    });
  });

  app.delete('/api/location/revoke', (req: Request, res: Response) => {
    const auth = verifySession(req, {allowCookie: true, requireCsrfOnCookie: true});
    if (!auth) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }
    db.prepare('DELETE FROM user_location_prefs WHERE user_id = ?').run(auth.sub);
    res.json({ok: true});
  });

  // 4. Nearby News (strictly within 100 km radius for event_verified articles + clearly labeled regional items)
  app.get('/api/news/nearby', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, res, 'news-nearby', 45, 60_000)) return;
    const userId = getUserId(req);
    const latRaw = req.query.lat !== undefined ? Number(req.query.lat) : NaN;
    const lonRaw = req.query.lon !== undefined ? Number(req.query.lon) : NaN;
    const hasCoords = Number.isFinite(latRaw) && Number.isFinite(lonRaw) && Math.abs(latRaw) <= 90 && Math.abs(lonRaw) <= 180;
    const radiusKm = Math.min(500, Math.max(10, Number(req.query.radiusKm || 100)));
    const city = String(req.query.city || '').trim().slice(0, 60);
    const district = String(req.query.district || '').trim().slice(0, 60);
    const state = String(req.query.state || '').trim().slice(0, 60);
    const country = String(req.query.country || '').trim().slice(0, 60);
    const countryCode = inferCountryCodeFromCoords(hasCoords ? latRaw : null, hasCoords ? lonRaw : null, String(req.query.countryCode || ''));
    const category = String(req.query.category || 'all').trim();
    const sort = (String(req.query.sort || 'distance') as NewsSortMode);
    const page = Math.max(1, Math.floor(Number(req.query.page || 1)));
    const limit = Math.min(60, Math.max(1, Math.floor(Number(req.query.limit || 24))));
    const force = req.query.force === '1' || req.query.force === 'true';

    const cacheKey = `nearby:${hasCoords ? `${latRaw.toFixed(2)},${lonRaw.toFixed(2)}` : 'noc'}:${city.toLowerCase()}:${district.toLowerCase()}:${state.toLowerCase()}:${countryCode}`;
    let baseArticles: SmartNewsArticle[] = [];
    let warnings: string[] = [];
    let sources: string[] = [];
    let weatherLive = false;
    let usedCache = false;

    try {
      const loaded = await runSingleFlightFeed(cacheKey, force, async () => {
        const hl = `en-${countryCode}`;
        const ceid = `${countryCode}:en`;
        const placePrimary = city || district || state || (countryCode === 'IN' ? 'India' : 'local');
        const placeSecondary = [district, state].filter(Boolean).join(' ').trim() || placePrimary;

        const feeds: Array<{url: string; label: string; max: number}> = [
          {
            url: `https://news.google.com/rss/search?q=${encodeURIComponent(`${placePrimary} when:7d`)}&hl=${encodeURIComponent(hl)}&gl=${encodeURIComponent(countryCode)}&ceid=${encodeURIComponent(ceid)}`,
            label: `Google News (${placePrimary})`,
            max: 18,
          },
          {
            url: `https://news.google.com/rss/search?q=${encodeURIComponent(`${placePrimary} (traffic OR weather OR government OR education OR crime OR jobs) when:7d`)}&hl=${encodeURIComponent(hl)}&gl=${encodeURIComponent(countryCode)}&ceid=${encodeURIComponent(ceid)}`,
            label: `Google News Local Civic`,
            max: 14,
          },
        ];
        if (placeSecondary.toLowerCase() !== placePrimary.toLowerCase()) {
          feeds.push({
            url: `https://news.google.com/rss/search?q=${encodeURIComponent(`${placeSecondary} news when:7d`)}&hl=${encodeURIComponent(hl)}&gl=${encodeURIComponent(countryCode)}&ceid=${encodeURIComponent(ceid)}`,
            label: `Google News (${placeSecondary})`,
            max: 14,
          });
        }

        const [feedResults, weatherJson] = await Promise.all([
          Promise.all(feeds.map((f) => fetchRssFeed(f.url, f.label, f.max))),
          hasCoords
            ? fetch(
                `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(latRaw.toFixed(4))}&longitude=${encodeURIComponent(lonRaw.toFixed(4))}&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m&timezone=auto`,
                {signal: AbortSignal.timeout(5000)},
              )
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null)
            : Promise.resolve(null),
        ]);

        const rawCombined: RawRssItem[] = [];
        const localWarnings: string[] = [];
        const weatherUrls = new Set<string>();
        let localWeatherLive = false;
        for (const fr of feedResults) {
          if (fr.error) localWarnings.push(fr.error);
          rawCombined.push(...fr.items);
        }

        if (weatherJson && typeof weatherJson === 'object' && 'current' in weatherJson) {
          const c = (weatherJson as {current?: {temperature_2m?: number; apparent_temperature?: number; relative_humidity_2m?: number; precipitation?: number; wind_speed_10m?: number; weather_code?: number}}).current;
          if (c && typeof c.temperature_2m === 'number') {
            localWeatherLive = true;
            const temp = Math.round(c.temperature_2m);
            const precip = Number(c.precipitation ?? 0);
            const wind = Math.round(Number(c.wind_speed_10m ?? 0));
            const hum = Math.round(Number(c.relative_humidity_2m ?? 0));
            const wUrl = `https://open-meteo.com/en/docs#latitude=${latRaw.toFixed(3)}&longitude=${lonRaw.toFixed(3)}`;
            weatherUrls.add(wUrl);
            rawCombined.unshift({
              title: `Live Weather Advisory: ${temp}°C in ${placePrimary}${precip > 0 ? ` with ${precip} mm rain` : ''}`,
              url: wUrl,
              snippet: `Live Open-Meteo station telemetry near ${placePrimary}: Temperature ${temp}°C (feels like ${Math.round(Number(c.apparent_temperature ?? temp))}°C), humidity ${hum}%, wind ${wind} km/h, precipitation ${precip} mm.`,
              sourceName: 'Open-Meteo Live Weather',
              sourceDomain: 'open-meteo.com',
              publishedAt: new Date().toISOString(),
            });
          }
        }

        if (rawCombined.length === 0) {
          localWarnings.push('No live regional articles could be retrieved right now. Check your network connection or switch to Global News.');
        }

        const fallbackPlace = hasCoords
          ? {city: city || placePrimary, district, state, country, lat: latRaw, lon: lonRaw}
          : null;
        const ingested = await ingestAndAnalyze(rawCombined, {
          runAi: true,
          maxAi: 10,
          fallbackEventPlace: fallbackPlace,
          isWeatherTelemetry: weatherUrls,
        });
        return {
          at: Date.now(),
          items: ingested.articles,
          warnings: localWarnings,
          sources: Array.from(new Set(ingested.articles.map((a) => a.sourceName))).slice(0, 12),
          weatherLive: localWeatherLive,
        };
      });
      baseArticles = loaded.entry.items;
      warnings = loaded.entry.warnings;
      sources = loaded.entry.sources;
      weatherLive = loaded.entry.weatherLive;
      usedCache = loaded.cached;
    } catch {
      warnings = ['Upstream news feeds are temporarily busy. Showing cached articles if available.'];
    }

    // Spatial bounding-box + exact Haversine 100 km query from DB too so cached geographically verified articles appear
    const savedSet = loadSavedSet(userId);
    const interests = loadUserInterests(userId);
    const histRows = userId
      ? (stmtGetHistory.all(userId) as unknown as Array<{query_text: string}>)
      : [];
    const histQueries = histRows.map((h) => h.query_text);

    const enrichedMap = new Map<string, SmartNewsArticle>();
    for (const art of baseArticles) {
      enrichedMap.set(
        art.id,
        enrichArticleForUser(art, hasCoords ? latRaw : null, hasCoords ? lonRaw : null, savedSet, interests, histQueries),
      );
    }

    if (hasCoords) {
      // Fast spatial bounding box pre-filter (SQL equivalent of PostGIS ST_DWithin)
      const latDelta = radiusKm / 111.0;
      const lonDelta = radiusKm / Math.max(20, 111.0 * Math.cos((latRaw * Math.PI) / 180));
      const dbGeoRows = db
        .prepare(`
          SELECT a.*, l.location_status, l.event_location_label, l.event_city, l.event_district,
                 l.event_state, l.event_country, l.event_lat, l.event_lon, l.publisher_location_label,
                 s.category_key, s.summary, s.entities_json, s.news_stage, s.verification_status,
                 s.claim_notes, s.importance_score, s.ai_analyzed, s.engine
          FROM news_articles a
          JOIN article_locations l ON l.article_id = a.id
          JOIN article_summaries s ON s.article_id = a.id
          WHERE l.location_status = 'event_verified'
            AND l.event_lat BETWEEN ? AND ?
            AND l.event_lon BETWEEN ? AND ?
          ORDER BY a.published_at DESC
          LIMIT 120
        `)
        .all(latRaw - latDelta, latRaw + latDelta, lonRaw - lonDelta, lonRaw + lonDelta) as unknown as DbJoinedArticleRow[];

      for (const row of dbGeoRows) {
        if (enrichedMap.has(row.id)) continue;
        const enriched = enrichArticleForUser(mapJoinedRow(row), latRaw, lonRaw, savedSet, interests, histQueries);
        if (enriched.distanceKm !== null && enriched.distanceKm <= radiusKm) {
          enrichedMap.set(enriched.id, enriched);
        }
      }
    }

    // Separate strictly verified within-radius items vs unverified regional matches
    const allItems = Array.from(enrichedMap.values());
    const withinRadius = hasCoords
      ? allItems.filter((a) => a.locationStatus === 'event_verified' && a.distanceKm !== null && a.distanceKm <= radiusKm)
      : allItems;
    const unlocatedRegional = hasCoords
      ? allItems.filter((a) => a.locationStatus !== 'event_verified')
      : [];

    const includeUnlocated = req.query.includeUnlocated === '1' || req.query.includeUnlocated === 'true';
    const combined = includeUnlocated ? [...withinRadius, ...unlocatedRegional] : withinRadius;
    const {pageItems, total, hasMore} = applyFiltersAndPagination(combined, {
      category,
      sort,
      page,
      limit,
    });

    maybeCreateNotifications(userId, withinRadius);

    res.json({
      items: pageItems,
      nearbyVerifiedCount: withinRadius.length,
      unlocatedCount: unlocatedRegional.length,
      meta: {
        fetchedAt: new Date().toISOString(),
        total,
        page,
        limit,
        hasMore,
        radiusKm,
        scope: 'nearby' as NewsSearchScope,
        sources: Array.from(new Set([...sources, ...pageItems.map((a) => a.sourceName)])).slice(0, 12),
        warnings,
        weatherLive,
        cached: usedCache,
      },
    });
  });

  // 5. Global News (Worldwide / Country / State / District / City)
  app.get('/api/news/global', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, res, 'news-global', 45, 60_000)) return;
    const userId = getUserId(req);
    const scope = (String(req.query.scope || 'worldwide') as NewsSearchScope);
    const region = String(req.query.region || '').trim().slice(0, 80);
    const category = String(req.query.category || 'all').trim();
    const dateRange = (String(req.query.dateRange || 'any') as NewsDateRange);
    const source = String(req.query.source || 'all').trim();
    const sort = (String(req.query.sort || 'recency') as NewsSortMode);
    const page = Math.max(1, Math.floor(Number(req.query.page || 1)));
    const limit = Math.min(60, Math.max(1, Math.floor(Number(req.query.limit || 24))));
    const force = req.query.force === '1' || req.query.force === 'true';

    const cacheKey = `global:${scope}:${region.toLowerCase()}:${category}`;
    let baseArticles: SmartNewsArticle[] = [];
    let warnings: string[] = [];
    let usedCache = false;

    try {
      const loaded = await runSingleFlightFeed(cacheKey, force, async () => {
        const catDef = category !== 'all' ? SMART_NEWS_CATEGORIES.find((c) => c.key === category) : undefined;
        const queryParts = [region, catDef ? catDef.label.replace(' news', '') : ''].filter(Boolean).join(' ').trim();
        const feeds: Array<{url: string; label: string; max: number}> = [];

        if (scope === 'worldwide' && !queryParts) {
          feeds.push(
            {url: 'https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en', label: 'Google News World', max: 18},
            {url: 'https://feeds.bbci.co.uk/news/world/rss.xml', label: 'BBC World News', max: 14},
            {url: 'https://feeds.bbci.co.uk/news/technology/rss.xml', label: 'BBC Technology', max: 8},
            {url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml', label: 'BBC Science', max: 8},
          );
        } else {
          const searchQ = queryParts || (scope === 'country' ? 'India' : 'World news');
          const cc = /india|chennai|tamil|delhi|mumbai|bengaluru|kerala/i.test(searchQ) ? 'IN' : 'US';
          feeds.push(
            {
              url: `https://news.google.com/rss/search?q=${encodeURIComponent(`${searchQ} when:14d`)}&hl=en-${cc}&gl=${cc}&ceid=${cc}:en`,
              label: `Google News (${searchQ})`,
              max: 24,
            },
            {
              url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
              label: 'BBC World News',
              max: 10,
            },
          );
        }

        const results = await Promise.all(feeds.map((f) => fetchRssFeed(f.url, f.label, f.max)));
        const raw: RawRssItem[] = [];
        const localWarnings: string[] = [];
        for (const r of results) {
          if (r.error) localWarnings.push(r.error);
          raw.push(...r.items);
        }
        const ingested = await ingestAndAnalyze(raw, {runAi: true, maxAi: 10});
        return {
          at: Date.now(),
          items: ingested.articles,
          warnings: localWarnings,
          sources: Array.from(new Set(ingested.articles.map((a) => a.sourceName))),
          weatherLive: false,
        };
      });
      baseArticles = loaded.entry.items;
      warnings = loaded.entry.warnings;
      usedCache = loaded.cached;
    } catch {
      warnings = ['Global news feeds are temporarily busy. Please try again in a moment.'];
    }

    const savedSet = loadSavedSet(userId);
    const interests = loadUserInterests(userId);
    const histQueries = userId
      ? (stmtGetHistory.all(userId) as unknown as Array<{query_text: string}>).map((h) => h.query_text)
      : [];
    const latRaw = req.query.lat !== undefined ? Number(req.query.lat) : NaN;
    const lonRaw = req.query.lon !== undefined ? Number(req.query.lon) : NaN;
    const userLat = Number.isFinite(latRaw) ? latRaw : null;
    const userLon = Number.isFinite(lonRaw) ? lonRaw : null;

    const enriched = baseArticles.map((a) =>
      enrichArticleForUser(a, userLat, userLon, savedSet, interests, histQueries),
    );
    const {pageItems, total, hasMore} = applyFiltersAndPagination(enriched, {
      category,
      dateRange,
      source,
      sort,
      page,
      limit,
    });

    res.json({
      items: pageItems,
      meta: {
        fetchedAt: new Date().toISOString(),
        total,
        page,
        limit,
        hasMore,
        scope,
        sources: Array.from(new Set(enriched.map((a) => a.sourceName))).slice(0, 20),
        warnings,
        cached: usedCache,
      },
    });
  });

  // 6. Global News Search Engine (cross-region, never restricted to 100 km!)
  app.get('/api/news/search', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, res, 'news-search', 35, 60_000)) return;
    const userId = getUserId(req);
    const q = String(req.query.q || '').trim().slice(0, 140);
    const scope = (String(req.query.scope || 'worldwide') as NewsSearchScope);
    const region = String(req.query.region || '').trim().slice(0, 80);
    const category = String(req.query.category || 'all').trim();
    const dateRange = (String(req.query.dateRange || 'any') as NewsDateRange);
    const source = String(req.query.source || 'all').trim();
    const sort = (String(req.query.sort || 'relevance') as NewsSortMode);
    const page = Math.max(1, Math.floor(Number(req.query.page || 1)));
    const limit = Math.min(60, Math.max(1, Math.floor(Number(req.query.limit || 24))));

    if (!q && !region) {
      res.status(400).json({error: 'Enter a topic, person, event, organization, or place to search.'});
      return;
    }

    try {
      // Record search history for signed-in user personalization
      if (userId && q) {
        db.prepare(`
          INSERT INTO news_search_history (id, user_id, query_text, scope, region, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(`sh_${crypto.randomBytes(6).toString('hex')}`, userId, q, scope, region || null, new Date().toISOString());
      }

      const searchParts = [q, region, category !== 'all' ? SMART_NEWS_CATEGORIES.find((c) => c.key === category)?.shortLabel : '']
        .filter(Boolean)
        .join(' ')
        .trim();
      const whenClause = dateRange === '24h' ? 'when:1d' : dateRange === '7d' ? 'when:7d' : dateRange === '30d' ? 'when:30d' : '';
      const cc = /india|chennai|tamil|delhi|mumbai|bengaluru|hyderabad|kolkata|kerala/i.test(searchParts) ? 'IN' : 'US';
      const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(
        `${searchParts}${whenClause ? ` ${whenClause}` : ''}`,
      )}&hl=en-${cc}&gl=${cc}&ceid=${cc}:en`;

      const warnings: string[] = [];
      let ingested: {articles: SmartNewsArticle[]; aiAnalyzedCount: number} = {articles: [], aiAnalyzedCount: 0};
      try {
        const fetched = await fetchRssFeed(rssUrl, `Google News Search`, 30);
        if (fetched.error) warnings.push(fetched.error);
        ingested = await ingestAndAnalyze(fetched.items, {runAi: true, maxAi: 8});
      } catch {
        warnings.push('Live news search is temporarily busy. Showing cached matching articles.');
      }

      // Also include matching cached articles from SQLite DB
      const likeTerm = `%${q || region}%`;
      const dbRows = db
        .prepare(`
          SELECT a.*, l.location_status, l.event_location_label, l.event_city, l.event_district,
                 l.event_state, l.event_country, l.event_lat, l.event_lon, l.publisher_location_label,
                 s.category_key, s.summary, s.entities_json, s.news_stage, s.verification_status,
                 s.claim_notes, s.importance_score, s.ai_analyzed, s.engine
          FROM news_articles a
          JOIN article_locations l ON l.article_id = a.id
          JOIN article_summaries s ON s.article_id = a.id
          WHERE (a.title LIKE ? OR a.raw_snippet LIKE ? OR s.summary LIKE ? OR l.event_location_label LIKE ?)
          ORDER BY a.published_at DESC
          LIMIT 40
        `)
        .all(likeTerm, likeTerm, likeTerm, likeTerm) as unknown as DbJoinedArticleRow[];

      const mergedMap = new Map<string, SmartNewsArticle>();
      for (const art of ingested.articles) mergedMap.set(art.id, art);
      for (const row of dbRows) {
        if (!mergedMap.has(row.id)) mergedMap.set(row.id, mapJoinedRow(row));
      }

      const savedSet = loadSavedSet(userId);
      const interests = loadUserInterests(userId);
      const histQueries = userId
        ? (stmtGetHistory.all(userId) as unknown as Array<{query_text: string}>).map((h) => h.query_text)
        : [];
      const latRaw = req.query.lat !== undefined ? Number(req.query.lat) : NaN;
      const lonRaw = req.query.lon !== undefined ? Number(req.query.lon) : NaN;

      const enriched = Array.from(mergedMap.values()).map((a) =>
        enrichArticleForUser(
          a,
          Number.isFinite(latRaw) ? latRaw : null,
          Number.isFinite(lonRaw) ? lonRaw : null,
          savedSet,
          interests,
          histQueries,
        ),
      );
      const {pageItems, total, hasMore} = applyFiltersAndPagination(enriched, {
        category,
        dateRange,
        source,
        sort,
        page,
        limit,
      });

      res.json({
        items: pageItems,
        meta: {
          fetchedAt: new Date().toISOString(),
          total,
          page,
          limit,
          hasMore,
          scope,
          sources: Array.from(new Set(enriched.map((a) => a.sourceName))).slice(0, 20),
          warnings,
          aiAnalyzedCount: ingested.aiAnalyzedCount,
        },
      });
    } catch (err) {
      console.error('[news-search] error:', err instanceof Error ? err.message : err);
      res.status(500).json({error: 'Unable to complete news search right now. Please try again.'});
    }
  });

  // 7. Trending Topics
  app.get('/api/news/trending', (req: Request, res: Response) => {
    const rows = db
      .prepare(`
        SELECT a.*, l.location_status, l.event_location_label, l.event_city, l.event_district,
               l.event_state, l.event_country, l.event_lat, l.event_lon, l.publisher_location_label,
               s.category_key, s.summary, s.entities_json, s.news_stage, s.verification_status,
               s.claim_notes, s.importance_score, s.ai_analyzed, s.engine
        FROM news_articles a
        JOIN article_locations l ON l.article_id = a.id
        JOIN article_summaries s ON s.article_id = a.id
        ORDER BY a.published_at DESC
        LIMIT 80
      `)
      .all() as unknown as DbJoinedArticleRow[];
    const articles = rows.map(mapJoinedRow);
    const breaking = articles
      .filter((a) => a.newsStage === 'breaking' || a.newsStage === 'developing')
      .sort((a, b) => b.importanceScore - a.importanceScore)
      .slice(0, 12);
    void req;
    res.json({
      topics: buildTrendingTopics(articles),
      breaking,
    });
  });

  // 8. Saved Articles
  app.get('/api/articles/saved', (req: Request, res: Response) => {
    const userId = getUserId(req);
    if (!userId) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }
    const rows = db
      .prepare(`
        SELECT a.*, l.location_status, l.event_location_label, l.event_city, l.event_district,
               l.event_state, l.event_country, l.event_lat, l.event_lon, l.publisher_location_label,
               s.category_key, s.summary, s.entities_json, s.news_stage, s.verification_status,
               s.claim_notes, s.importance_score, s.ai_analyzed, s.engine
        FROM saved_articles sv
        JOIN news_articles a ON a.id = sv.article_id
        JOIN article_locations l ON l.article_id = a.id
        JOIN article_summaries s ON s.article_id = a.id
        WHERE sv.user_id = ?
        ORDER BY sv.created_at DESC
      `)
      .all(userId) as unknown as DbJoinedArticleRow[];
    res.json({items: rows.map((r) => ({...mapJoinedRow(r), saved: true}))});
  });

  app.post('/api/articles/:id/save', (req: Request, res: Response) => {
    const auth = verifySession(req, {allowCookie: true, requireCsrfOnCookie: true});
    if (!auth) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }
    const articleId = String(req.params.id || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(articleId)) {
      res.status(400).json({error: 'Invalid article id.'});
      return;
    }
    const exists = db
      .prepare('SELECT 1 FROM saved_articles WHERE user_id = ? AND article_id = ?')
      .get(auth.sub, articleId);
    if (exists) {
      db.prepare('DELETE FROM saved_articles WHERE user_id = ? AND article_id = ?').run(auth.sub, articleId);
      res.json({ok: true, saved: false});
      return;
    }
    const articleRow = db.prepare('SELECT id FROM news_articles WHERE id = ?').get(articleId);
    if (!articleRow) {
      res.status(404).json({error: 'Article not found.'});
      return;
    }
    db.prepare('INSERT OR IGNORE INTO saved_articles (user_id, article_id, created_at) VALUES (?, ?, ?)').run(
      auth.sub,
      articleId,
      new Date().toISOString(),
    );
    res.json({ok: true, saved: true});
  });

  // 9. Preferences & Search History Management
  app.get('/api/preferences/interests', (req: Request, res: Response) => {
    const userId = getUserId(req);
    if (!userId) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }
    const interests = loadUserInterests(userId);
    const history = stmtGetHistory.all(userId) as unknown as Array<{
      id: string;
      query_text: string;
      scope: NewsSearchScope;
      region: string | null;
      created_at: string;
    }>;
    res.json({
      interests,
      searchHistory: history.map((h) => ({
        id: h.id,
        queryText: h.query_text,
        scope: h.scope,
        region: h.region,
        createdAt: h.created_at,
      })),
    });
  });

  app.post('/api/preferences/interests', (req: Request, res: Response) => {
    const auth = verifySession(req, {allowCookie: true, requireCsrfOnCookie: true});
    if (!auth) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const preferredCategories = Array.isArray(body.preferredCategories)
      ? body.preferredCategories
          .map((c) => String(c))
          .filter((c): c is SmartNewsCategoryKey => ALLOWED_CAT_KEYS.has(c))
          .slice(0, 17)
      : [];
    const followedTopics = Array.isArray(body.followedTopics)
      ? body.followedTopics
          .map((t) => String(t).trim().slice(0, 60))
          .filter(Boolean)
          .slice(0, 25)
      : [];
    const followedLocations = Array.isArray(body.followedLocations)
      ? body.followedLocations
          .map((l) => String(l).trim().slice(0, 80))
          .filter(Boolean)
          .slice(0, 15)
      : [];
    const freq: NewsNotificationFrequency =
      body.notificationFrequency === 'realtime' ||
      body.notificationFrequency === 'hourly' ||
      body.notificationFrequency === 'daily' ||
      body.notificationFrequency === 'off'
        ? body.notificationFrequency
        : 'realtime';
    const validKinds = new Set<string>(['breaking', 'local', 'topic', 'government', 'weather']);
    const notifyCategories = Array.isArray(body.notifyCategories)
      ? body.notifyCategories
          .map((k) => String(k))
          .filter((k): k is NewsNotificationKind => validKinds.has(k))
      : ['breaking', 'local', 'weather', 'government'];
    const updatedAt = new Date().toISOString();

    db.prepare(`
      INSERT INTO user_interests (
        user_id, preferred_categories_json, followed_topics_json, followed_locations_json,
        notification_frequency, notify_categories_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        preferred_categories_json = excluded.preferred_categories_json,
        followed_topics_json = excluded.followed_topics_json,
        followed_locations_json = excluded.followed_locations_json,
        notification_frequency = excluded.notification_frequency,
        notify_categories_json = excluded.notify_categories_json,
        updated_at = excluded.updated_at
    `).run(
      auth.sub,
      JSON.stringify(preferredCategories),
      JSON.stringify(followedTopics),
      JSON.stringify(followedLocations),
      freq,
      JSON.stringify(notifyCategories),
      updatedAt,
    );

    res.json({
      ok: true,
      interests: {
        preferredCategories,
        followedTopics,
        followedLocations,
        notificationFrequency: freq,
        notifyCategories,
        updatedAt,
      },
    });
  });

  app.delete('/api/preferences/history', (req: Request, res: Response) => {
    const auth = verifySession(req, {allowCookie: true, requireCsrfOnCookie: true});
    if (!auth) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }
    db.prepare('DELETE FROM news_search_history WHERE user_id = ?').run(auth.sub);
    res.json({ok: true});
  });

  app.delete('/api/preferences/history/:id', (req: Request, res: Response) => {
    const auth = verifySession(req, {allowCookie: true, requireCsrfOnCookie: true});
    if (!auth) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }
    db.prepare('DELETE FROM news_search_history WHERE id = ? AND user_id = ?').run(
      String(req.params.id || ''),
      auth.sub,
    );
    res.json({ok: true});
  });

  // 10. AI Personalized Recommendations
  app.get('/api/recommendations', (req: Request, res: Response) => {
    const userId = getUserId(req);
    const savedSet = loadSavedSet(userId);
    const interests = loadUserInterests(userId);
    const histQueries = userId
      ? (stmtGetHistory.all(userId) as unknown as Array<{query_text: string}>).map((h) => h.query_text)
      : [];
    const locRow = userId
      ? (stmtGetLocationPrefs.get(userId) as unknown as {latitude: number | null; longitude: number | null} | undefined)
      : undefined;
    const lat = locRow?.latitude ?? null;
    const lon = locRow?.longitude ?? null;

    const rows = db
      .prepare(`
        SELECT a.*, l.location_status, l.event_location_label, l.event_city, l.event_district,
               l.event_state, l.event_country, l.event_lat, l.event_lon, l.publisher_location_label,
               s.category_key, s.summary, s.entities_json, s.news_stage, s.verification_status,
               s.claim_notes, s.importance_score, s.ai_analyzed, s.engine
        FROM news_articles a
        JOIN article_locations l ON l.article_id = a.id
        JOIN article_summaries s ON s.article_id = a.id
        ORDER BY a.published_at DESC
        LIMIT 80
      `)
      .all() as unknown as DbJoinedArticleRow[];

    const scored = rows
      .map((r) => enrichArticleForUser(mapJoinedRow(r), lat, lon, savedSet, interests, histQueries))
      .sort((a, b) => b.relevanceScore - a.relevanceScore)
      .slice(0, 16);

    res.json({items: scored});
  });

  // 11. News Notifications
  app.get('/api/notifications', (req: Request, res: Response) => {
    const userId = getUserId(req);
    if (!userId) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }
    const rows = db
      .prepare('SELECT * FROM news_notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 40')
      .all(userId) as unknown as Array<{
      id: string;
      title: string;
      body: string;
      kind: NewsNotificationKind;
      article_id: string | null;
      article_url: string | null;
      read: number;
      created_at: string;
    }>;
    res.json({
      notifications: rows.map((r) => ({
        id: r.id,
        title: r.title,
        body: r.body,
        kind: r.kind,
        articleId: r.article_id,
        articleUrl: r.article_url,
        read: Boolean(r.read),
        createdAt: r.created_at,
      })),
    });
  });

  app.post('/api/notifications/:id/read', (req: Request, res: Response) => {
    const auth = verifySession(req, {allowCookie: true, requireCsrfOnCookie: true});
    if (!auth) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }
    db.prepare('UPDATE news_notifications SET read = 1 WHERE id = ? AND user_id = ?').run(
      String(req.params.id || ''),
      auth.sub,
    );
    res.json({ok: true});
  });

  app.post('/api/notifications/read-all', (req: Request, res: Response) => {
    const auth = verifySession(req, {allowCookie: true, requireCsrfOnCookie: true});
    if (!auth) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }
    db.prepare('UPDATE news_notifications SET read = 1 WHERE user_id = ?').run(auth.sub);
    res.json({ok: true});
  });

  // 12. Manual AI Re-Analysis for a single article
  app.post('/api/news/analyze', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, res, 'news-analyze', 15, 60_000)) return;
    const auth = verifySession(req, {allowCookie: true, requireCsrfOnCookie: true});
    if (!auth) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }
    try {
      const articleId = String((req.body as {articleId?: string})?.articleId || '').trim();
      const row = db
        .prepare(`
          SELECT a.*, l.location_status, l.event_location_label, l.event_city, l.event_district,
                 l.event_state, l.event_country, l.event_lat, l.event_lon, l.publisher_location_label,
                 s.category_key, s.summary, s.entities_json, s.news_stage, s.verification_status,
                 s.claim_notes, s.importance_score, s.ai_analyzed, s.engine
          FROM news_articles a
          JOIN article_locations l ON l.article_id = a.id
          JOIN article_summaries s ON s.article_id = a.id
          WHERE a.id = ?
        `)
        .get(articleId) as unknown as DbJoinedArticleRow | undefined;
      if (!row) {
        res.status(404).json({error: 'Article not found.'});
        return;
      }
      if (!getAiClient()) {
        res.status(503).json({error: 'AI analysis engine is currently unavailable.'});
        return;
      }
      const results = await runGeminiNewsBatch([
        {id: row.id, title: row.title, snippet: row.raw_snippet, sourceName: row.source_name, publishedAt: row.published_at},
      ]);
      const aiRes = results.get(row.id);
      if (!aiRes) {
        res.status(502).json({error: 'AI analysis could not be completed. Please try again.'});
        return;
      }
      stmtUpsertSummary.run(
        row.id,
        aiRes.categoryKey,
        aiRes.summary,
        JSON.stringify(aiRes.entities),
        aiRes.newsStage,
        aiRes.verificationStatus,
        aiRes.claimNotes,
        aiRes.importanceScore,
        1,
        'gemini',
        new Date().toISOString(),
      );
      const updatedRow = db
        .prepare(`
          SELECT a.*, l.location_status, l.event_location_label, l.event_city, l.event_district,
                 l.event_state, l.event_country, l.event_lat, l.event_lon, l.publisher_location_label,
                 s.category_key, s.summary, s.entities_json, s.news_stage, s.verification_status,
                 s.claim_notes, s.importance_score, s.ai_analyzed, s.engine
          FROM news_articles a
          JOIN article_locations l ON l.article_id = a.id
          JOIN article_summaries s ON s.article_id = a.id
          WHERE a.id = ?
        `)
        .get(articleId) as unknown as DbJoinedArticleRow;
      res.json({article: mapJoinedRow(updatedRow)});
    } catch (err) {
      console.error('[news-analyze] error:', err instanceof Error ? err.message : err);
      res.status(500).json({error: 'AI analysis encountered an error. Please try again.'});
    }
  });

  // 13. Single article detail (placed after literal /api/news/* routes)
  app.get('/api/news/:id', (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id)) {
      res.status(400).json({error: 'Invalid article id.'});
      return;
    }
    const row = db
      .prepare(`
        SELECT a.*, l.location_status, l.event_location_label, l.event_city, l.event_district,
               l.event_state, l.event_country, l.event_lat, l.event_lon, l.publisher_location_label,
               s.category_key, s.summary, s.entities_json, s.news_stage, s.verification_status,
               s.claim_notes, s.importance_score, s.ai_analyzed, s.engine
        FROM news_articles a
        JOIN article_locations l ON l.article_id = a.id
        JOIN article_summaries s ON s.article_id = a.id
        WHERE a.id = ?
      `)
      .get(id) as unknown as DbJoinedArticleRow | undefined;
    if (!row) {
      res.status(404).json({error: 'Article not found.'});
      return;
    }
    const userId = getUserId(req);
    const savedSet = loadSavedSet(userId);
    res.json({article: {...mapJoinedRow(row), saved: savedSet.has(row.id)}});
  });
}
