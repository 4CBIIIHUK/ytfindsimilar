import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const MAX_RESULTS = 100;
const MAX_PER_SEED = 60;
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";

type JsonRecord = Record<string, unknown>;

type InnertubeConfig = {
  apiKey: string;
  clientVersion: string;
  visitorData?: string;
};

type VideoCard = {
  id: string;
  title: string;
  channel: string;
  viewCount: number | null;
  thumbnail: string;
};

type Candidate = VideoCard & {
  sourceIds: string[];
  firstSeen: number;
};

let cachedConfig: InnertubeConfig | null = null;
let cachedConfigAt = 0;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function read(value: unknown, key: string): unknown {
  if (Array.isArray(value) && /^\d+$/.test(key)) return value[Number(key)];
  return isRecord(value) ? value[key] : undefined;
}

function readPath(value: unknown, ...keys: string[]): unknown {
  return keys.reduce<unknown>((current, key) => read(current, key), value);
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function textFrom(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) {
    return value.map(textFrom).filter(Boolean).join("").trim();
  }
  if (!isRecord(value)) return "";

  for (const key of ["simpleText", "content"]) {
    const candidate = value[key];
    if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
  }

  if (Array.isArray(value.runs)) {
    return value.runs.map(textFrom).filter(Boolean).join("").trim();
  }
  if (typeof value.text === "string") return value.text.trim();
  return "";
}

function parseViewCount(value: string): number | null {
  const normalized = value.toLowerCase().replace(/[\u00a0\u202f]/g, " ").trim();
  if (!normalized) return null;

  let multiplier = 1;
  if (/млрд|миллиард|billion|\d[\d.,]*\s*b(?:n)?(?:\b|$)/i.test(normalized)) {
    multiplier = 1_000_000_000;
  } else if (/млн|миллион|million|\d[\d.,]*\s*m(?:m)?(?:\b|$)/i.test(normalized)) {
    multiplier = 1_000_000;
  } else if (/тыс|тысяч|thousand|\d[\d.,]*\s*k(?:\b|$)/i.test(normalized)) {
    multiplier = 1_000;
  }

  const hasViewLabel = /просмотр|views?/i.test(normalized);
  if (multiplier === 1 && !hasViewLabel) return null;

  const numberMatch = normalized.match(/\d[\d\s.,]*/);
  if (!numberMatch) return null;

  const token = numberMatch[0].replace(/\s/g, "").replace(/[.,]+$/, "");
  let amount: number;

  if (multiplier > 1) {
    const decimalIndex = Math.max(token.lastIndexOf("."), token.lastIndexOf(","));
    if (decimalIndex >= 0) {
      const whole = token.slice(0, decimalIndex).replace(/[.,]/g, "");
      const fraction = token.slice(decimalIndex + 1).replace(/[.,]/g, "");
      amount = Number(`${whole || "0"}.${fraction || "0"}`);
    } else {
      amount = Number(token.replace(/[.,]/g, ""));
    }
  } else {
    amount = Number(token.replace(/[.,]/g, ""));
  }

  if (!Number.isFinite(amount) || amount < 0) return null;
  return Math.round(amount * multiplier);
}

function getViewCount(...values: unknown[]): number | null {
  for (const value of values) {
    const count = parseViewCount(textFrom(value));
    if (count !== null) return count;
  }
  return null;
}

function imageUrls(value: unknown, found: Array<{ url: string; area: number }> = []) {
  if (Array.isArray(value)) {
    for (const item of value) imageUrls(item, found);
    return found;
  }
  if (!isRecord(value)) return found;

  const url = value.url;
  if (typeof url === "string" && url.includes("i.ytimg.com/")) {
    const width = typeof value.width === "number" ? value.width : 0;
    const height = typeof value.height === "number" ? value.height : 0;
    found.push({ url, area: width * height });
  }

  for (const child of Object.values(value)) imageUrls(child, found);
  return found;
}

function getThumbnail(value: unknown, id: string): string {
  const candidates = imageUrls(value).sort((a, b) => b.area - a.area);
  return candidates[0]?.url ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

function fromLockup(lockup: JsonRecord): VideoCard | null {
  if (asString(lockup.contentType) !== "LOCKUP_CONTENT_TYPE_VIDEO") return null;

  const metadata = readPath(lockup, "metadata", "lockupMetadataViewModel");
  const title = textFrom(read(metadata, "title"));
  const rawId = asString(lockup.contentId);
  const fallbackId = readPath(
    lockup,
    "rendererContext",
    "commandContext",
    "onTap",
    "innertubeCommand",
    "watchEndpoint",
    "videoId",
  );
  const id = VIDEO_ID_PATTERN.test(rawId) ? rawId : asString(fallbackId);
  if (!VIDEO_ID_PATTERN.test(id) || !title) return null;

  const rows = readPath(metadata, "metadata", "contentMetadataViewModel", "metadataRows");
  const firstRow = Array.isArray(rows) ? rows[0] : undefined;
  const secondRow = Array.isArray(rows) ? rows[1] : undefined;
  const channel = textFrom(readPath(firstRow, "metadataParts", "0", "text"));
  const viewPart = readPath(secondRow, "metadataParts", "0");
  const viewCount = getViewCount(
    read(viewPart, "accessibilityLabel"),
    read(viewPart, "text"),
  );

  return {
    id,
    title,
    channel,
    viewCount,
    thumbnail: getThumbnail(read(lockup, "contentImage"), id),
  };
}

function fromLegacyRenderer(renderer: JsonRecord): VideoCard | null {
  const id = asString(renderer.videoId);
  const title = textFrom(renderer.title);
  if (!VIDEO_ID_PATTERN.test(id) || !title) return null;

  const viewNode = renderer.viewCountText ?? renderer.shortViewCountText;
  const channel =
    textFrom(renderer.ownerText) ||
    textFrom(renderer.shortBylineText) ||
    textFrom(renderer.longBylineText);

  return {
    id,
    title,
    channel,
    viewCount: getViewCount(
      viewNode,
      readPath(viewNode, "accessibility", "accessibilityData", "label"),
      readPath(viewNode, "accessibility", "label"),
    ),
    thumbnail: getThumbnail(read(renderer, "thumbnail"), id),
  };
}

const LEGACY_RENDERER_KEYS = [
  "videoRenderer",
  "compactVideoRenderer",
  "gridVideoRenderer",
  "videoWithContextRenderer",
];

function collectVideos(root: unknown): VideoCard[] {
  const found: VideoCard[] = [];
  const seen = new Set<string>();

  function add(card: VideoCard | null) {
    if (!card || seen.has(card.id)) return;
    seen.add(card.id);
    found.push(card);
  }

  function visit(value: unknown) {
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }
    if (!isRecord(value)) return;

    const lockup = value.lockupViewModel;
    if (isRecord(lockup)) add(fromLockup(lockup));

    for (const key of LEGACY_RENDERER_KEYS) {
      const renderer = value[key];
      if (isRecord(renderer)) add(fromLegacyRenderer(renderer));
    }

    for (const child of Object.values(value)) visit(child);
  }

  visit(root);
  return found.slice(0, MAX_PER_SEED);
}

async function getInnertubeConfig(): Promise<InnertubeConfig> {
  if (cachedConfig && Date.now() - cachedConfigAt < 60 * 60 * 1000) {
    return cachedConfig;
  }

  const response = await fetch("https://www.youtube.com", {
    headers: {
      "user-agent": USER_AGENT,
      "accept-language": "ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7",
      accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });

  if (!response.ok) {
    throw new Error("Не удалось получить настройки YouTube.");
  }

  const html = await response.text();
  const configValue = (name: string) =>
    html.match(new RegExp(`"${name}"\\s*:\\s*"([^"]+)"`))?.[1];
  const apiKey = configValue("INNERTUBE_API_KEY");
  const clientVersion = configValue("INNERTUBE_CLIENT_VERSION");
  const visitorData = configValue("VISITOR_DATA");

  if (!apiKey || !clientVersion) {
    throw new Error("YouTube не передал актуальную конфигурацию.");
  }

  cachedConfig = { apiKey, clientVersion, visitorData };
  cachedConfigAt = Date.now();
  return cachedConfig;
}

async function getRelatedVideos(
  videoId: string,
  config: InnertubeConfig,
): Promise<VideoCard[]> {
  const endpoint = new URL("https://www.youtube.com/youtubei/v1/next");
  endpoint.searchParams.set("key", config.apiKey);
  endpoint.searchParams.set("prettyPrint", "false");

  const client: JsonRecord = {
    clientName: "WEB",
    clientVersion: config.clientVersion,
    hl: "ru",
    gl: "RU",
  };
  if (config.visitorData) client.visitorData = config.visitorData;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "user-agent": USER_AGENT,
      "accept-language": "ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7",
      origin: "https://www.youtube.com",
      referer: `https://www.youtube.com/watch?v=${videoId}`,
    },
    body: JSON.stringify({
      context: { client },
      videoId,
      racyCheckOk: true,
      contentCheckOk: true,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    throw new Error(`YouTube ответил кодом ${response.status}.`);
  }

  const data: unknown = await response.json();
  const watchResults = readPath(data, "contents", "twoColumnWatchNextResults");
  const secondaryResults = read(watchResults, "secondaryResults");
  const nestedResults = read(secondaryResults, "secondaryResults");
  const videos = collectVideos(nestedResults ?? secondaryResults ?? watchResults);

  if (!videos.length) {
    throw new Error("YouTube не вернул рекомендации для этого ролика.");
  }
  return videos;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Не удалось прочитать список ссылок." }, { status: 400 });
  }

  const rawIds = read(body, "videoIds");
  if (!Array.isArray(rawIds) || rawIds.length < 3 || rawIds.length > 10) {
    return NextResponse.json(
      { error: "Добавьте от 3 до 10 ссылок на YouTube." },
      { status: 400 },
    );
  }

  const videoIds = rawIds.map((id) => (typeof id === "string" ? id.trim() : ""));
  if (videoIds.some((id) => !VIDEO_ID_PATTERN.test(id))) {
    return NextResponse.json(
      { error: "В списке есть ссылка, которую YouTube не распознал." },
      { status: 400 },
    );
  }

  const uniqueIds = [...new Set(videoIds)];
  if (uniqueIds.length < 3) {
    return NextResponse.json(
      { error: "Добавьте минимум 3 разных видео." },
      { status: 400 },
    );
  }

  try {
    const config = await getInnertubeConfig();
    const settled = await Promise.allSettled(
      uniqueIds.map(async (seedId) => ({
        seedId,
        videos: await getRelatedVideos(seedId, config),
      })),
    );

    const candidates = new Map<string, Candidate>();
    const failedSeedIds: string[] = [];
    let firstSeen = 0;

    for (let index = 0; index < settled.length; index += 1) {
      const result = settled[index];
      if (result.status === "rejected") {
        failedSeedIds.push(uniqueIds[index]);
        continue;
      }

      for (const video of result.value.videos) {
        if (uniqueIds.includes(video.id)) continue;
        const existing = candidates.get(video.id);
        if (existing) {
          if (!existing.sourceIds.includes(result.value.seedId)) {
            existing.sourceIds.push(result.value.seedId);
          }
          if (!existing.viewCount && video.viewCount) existing.viewCount = video.viewCount;
          if (!existing.channel && video.channel) existing.channel = video.channel;
          continue;
        }

        candidates.set(video.id, {
          ...video,
          sourceIds: [result.value.seedId],
          firstSeen: firstSeen++,
        });
      }
    }

    if (!candidates.size) {
      return NextResponse.json(
        {
          error:
            "YouTube не вернул похожие ролики. Проверьте ссылки: некоторые видео могут быть удалены, закрыты или недоступны в вашем регионе.",
          failedSeedIds,
        },
        { status: 502 },
      );
    }

    const videos = [...candidates.values()]
      .sort((a, b) => b.sourceIds.length - a.sourceIds.length || a.firstSeen - b.firstSeen)
      .slice(0, MAX_RESULTS)
      .map(({ firstSeen: _firstSeen, ...video }) => ({
        ...video,
        sourceCount: video.sourceIds.length,
      }));

    return NextResponse.json(
      {
        videos,
        seedCount: uniqueIds.length,
        scannedCount: candidates.size,
        failedSeedIds,
        generatedAt: new Date().toISOString(),
      },
      {
        headers: { "Cache-Control": "no-store, max-age=0" },
      },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Не удалось связаться с YouTube.";
    return NextResponse.json(
      { error: `Не получилось получить рекомендации: ${message}` },
      { status: 502 },
    );
  }
}
