"use client";

import { useMemo, useState } from "react";

type Recommendation = {
  id: string;
  title: string;
  channel: string;
  viewCount: number | null;
  thumbnail: string;
  sourceIds: string[];
  sourceCount: number;
};

type RecommendationsResponse = {
  error?: string;
  videos?: Recommendation[];
  seedCount?: number;
  scannedCount?: number;
  failedSeedIds?: string[];
  generatedAt?: string;
};

type IconName =
  | "arrow"
  | "arrowUpRight"
  | "check"
  | "close"
  | "external"
  | "filter"
  | "play"
  | "plus"
  | "search"
  | "sparkle"
  | "youtube";

const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  switch (name) {
    case "arrow":
      return (
        <svg {...common}>
          <path d="M5 12h14M13 5l7 7-7 7" />
        </svg>
      );
    case "arrowUpRight":
      return (
        <svg {...common}>
          <path d="M7 17 17 7M8 7h9v9" />
        </svg>
      );
    case "check":
      return (
        <svg {...common}>
          <path d="m5 12 4 4L19 6" />
        </svg>
      );
    case "close":
      return (
        <svg {...common}>
          <path d="m18 6-12 12M6 6l12 12" />
        </svg>
      );
    case "external":
      return (
        <svg {...common}>
          <path d="M14 4h6v6M20 4l-9 9" />
          <path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5" />
        </svg>
      );
    case "filter":
      return (
        <svg {...common}>
          <path d="M4 6h16M7 12h10m-7 6h4" />
          <circle cx="8" cy="6" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="15" cy="12" r="1.5" fill="currentColor" stroke="none" />
        </svg>
      );
    case "play":
      return (
        <svg {...common}>
          <path d="m9 6 10 6-10 6V6Z" fill="currentColor" stroke="none" />
        </svg>
      );
    case "plus":
      return (
        <svg {...common}>
          <path d="M12 5v14M5 12h14" />
        </svg>
      );
    case "search":
      return (
        <svg {...common}>
          <circle cx="10.8" cy="10.8" r="6.8" />
          <path d="m16 16 4 4" />
        </svg>
      );
    case "sparkle":
      return (
        <svg {...common}>
          <path d="m12 3 1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6L12 3Z" />
          <path d="m19 14 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14Z" />
        </svg>
      );
    case "youtube":
      return (
        <svg {...common} viewBox="0 0 24 24">
          <path
            d="M23.2 6.2a3 3 0 0 0-2.1-2.1C19.2 3.6 12 3.6 12 3.6s-7.2 0-9.1.5A3 3 0 0 0 .8 6.2C.3 8.1.3 12 .3 12s0 3.9.5 5.8a3 3 0 0 0 2.1 2.1c1.9.5 9.1.5 9.1.5s7.2 0 9.1-.5a3 3 0 0 0 2.1-2.1c.5-1.9.5-5.8.5-5.8s0-3.9-.5-5.8ZM9.7 15.6V8.4l6.2 3.6-6.2 3.6Z"
            fill="currentColor"
            stroke="none"
          />
        </svg>
      );
  }
}

function getVideoId(value: string): string | null {
  const input = value.trim().replace(/^<|>$/g, "");
  if (VIDEO_ID_PATTERN.test(input)) return input;

  const urlValue = /^https?:\/\//i.test(input) ? input : `https://${input}`;
  try {
    const url = new URL(urlValue);
    const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
    const isYouTubeHost =
      host === "youtube.com" ||
      host.endsWith(".youtube.com") ||
      host === "youtu.be" ||
      host === "youtube-nocookie.com" ||
      host.endsWith(".youtube-nocookie.com");
    if (!isYouTubeHost) return null;

    let candidate = "";
    if (host === "youtu.be") {
      candidate = url.pathname.split("/").filter(Boolean)[0] ?? "";
    } else if (url.pathname === "/watch") {
      candidate = url.searchParams.get("v") ?? "";
    } else {
      const parts = url.pathname.split("/").filter(Boolean);
      if (["shorts", "embed", "live", "v"].includes(parts[0] ?? "")) {
        candidate = parts[1] ?? "";
      }
    }
    return VIDEO_ID_PATTERN.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

function compactViews(value: number): string {
  return new Intl.NumberFormat("ru-RU", {
    notation: value >= 1_000 ? "compact" : "standard",
    maximumFractionDigits: 1,
  }).format(value);
}

function pluralViews(value: number): string {
  if (value >= 1_000) return "просмотров";
  const lastTwo = value % 100;
  const last = value % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return "просмотров";
  if (last === 1) return "просмотр";
  if (last >= 2 && last <= 4) return "просмотра";
  return "просмотров";
}

function formatViewCount(value: number | null): string {
  if (value === null) return "Просмотры не указаны";
  return `${compactViews(value)} ${pluralViews(value)}`;
}

export default function HomePage() {
  const [draft, setDraft] = useState("");
  const [seedIds, setSeedIds] = useState<string[]>([]);
  const [inputMessage, setInputMessage] = useState("");
  const [minViews, setMinViews] = useState("");
  const [maxViews, setMaxViews] = useState("");
  const [sortBy, setSortBy] = useState<"relevance" | "views">("relevance");
  const [videos, setVideos] = useState<Recommendation[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [failedCount, setFailedCount] = useState(0);
  const [scannedCount, setScannedCount] = useState(0);

  const parsedMin = minViews.trim() ? Number(minViews) : null;
  const parsedMax = maxViews.trim() ? Number(maxViews) : null;
  const invalidRange =
    (parsedMin !== null && (!Number.isFinite(parsedMin) || parsedMin < 0)) ||
    (parsedMax !== null && (!Number.isFinite(parsedMax) || parsedMax < 0)) ||
    (parsedMin !== null && parsedMax !== null && parsedMin > parsedMax);

  const visibleVideos = useMemo(() => {
    const filtered = videos.filter((video) => {
      if (parsedMin !== null && (video.viewCount === null || video.viewCount < parsedMin)) {
        return false;
      }
      if (parsedMax !== null && (video.viewCount === null || video.viewCount > parsedMax)) {
        return false;
      }
      return true;
    });

    if (sortBy === "views") {
      return filtered.sort(
        (a, b) =>
          (b.viewCount ?? -1) - (a.viewCount ?? -1) || b.sourceCount - a.sourceCount,
      );
    }
    return filtered.sort((a, b) => b.sourceCount - a.sourceCount);
  }, [videos, parsedMin, parsedMax, sortBy]);

  function clearResults() {
    setVideos([]);
    setHasSearched(false);
    setRequestError("");
    setFailedCount(0);
    setScannedCount(0);
  }

  function addLinks() {
    const tokens = draft.split(/[\s,;]+/).filter(Boolean);
    if (!tokens.length) {
      setInputMessage("Вставьте одну или несколько ссылок на YouTube.");
      return;
    }

    const next = [...seedIds];
    let invalid = 0;
    let duplicate = 0;
    let overflow = 0;

    for (const token of tokens) {
      const id = getVideoId(token);
      if (!id) {
        invalid += 1;
        continue;
      }
      if (next.includes(id)) {
        duplicate += 1;
        continue;
      }
      if (next.length >= 10) {
        overflow += 1;
        continue;
      }
      next.push(id);
    }

    if (next.length !== seedIds.length) {
      setSeedIds(next);
      clearResults();
    }
    setDraft("");

    if (invalid > 0) {
      setInputMessage(
        `Добавлено ${next.length - seedIds.length}. Не распознано ссылок: ${invalid}. Проверьте формат YouTube-ссылки.`,
      );
    } else if (overflow > 0) {
      setInputMessage(`Лимит — 10 источников. Добавлено ${next.length - seedIds.length}.`);
    } else if (duplicate > 0 && next.length === seedIds.length) {
      setInputMessage("Эти видео уже есть в списке.");
    } else if (next.length === seedIds.length) {
      setInputMessage("Поддерживаются обычные видео, Shorts и ссылки youtu.be.");
    } else {
      setInputMessage(
        `${next.length - seedIds.length} ${next.length - seedIds.length === 1 ? "видео добавлено" : "видео добавлено"}. Можно добавить ещё ${10 - next.length}.`,
      );
    }
  }

  function removeSeed(id: string) {
    setSeedIds((current) => current.filter((seed) => seed !== id));
    setInputMessage("Источник удалён.");
    clearResults();
  }

  async function findRecommendations() {
    if (seedIds.length < 3 || loading || invalidRange) return;

    setLoading(true);
    setRequestError("");
    setVideos([]);
    setHasSearched(false);
    setFailedCount(0);
    setScannedCount(0);

    try {
      const response = await fetch("/api/recommendations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ videoIds: seedIds }),
      });
      const data = (await response.json()) as RecommendationsResponse;

      if (!response.ok) {
        throw new Error(data.error || "Не удалось получить рекомендации.");
      }

      setVideos(data.videos ?? []);
      setFailedCount(data.failedSeedIds?.length ?? 0);
      setScannedCount(data.scannedCount ?? data.videos?.length ?? 0);
      setHasSearched(true);
    } catch (error) {
      setRequestError(
        error instanceof Error
          ? error.message
          : "Не удалось связаться с YouTube. Попробуйте ещё раз.",
      );
    } finally {
      setLoading(false);
    }
  }

  const filterIsActive = minViews.trim() !== "" || maxViews.trim() !== "";

  return (
    <main className="site-shell">
      <div className="page-grain" aria-hidden="true" />
      <div className="page-wrap">
        <header className="site-header">
          <a className="brand" href="#top" aria-label="Похожее — на главную">
            <span className="brand-mark">
              <Icon name="play" size={19} />
            </span>
            <span className="brand-word">похожее<span>.</span></span>
            <span className="brand-divider" />
            <span className="brand-note">ВИДЕОПОИСК</span>
          </a>
          <nav className="header-nav" aria-label="Навигация">
            <a href="#how-it-works">Как это работает</a>
            <span className="header-live"><span className="live-dot" /> данные YouTube</span>
          </nav>
        </header>

        <section className="hero" id="top">
          <div className="hero-copy">
            <div className="eyebrow">
              <span className="eyebrow-rule" />
              ПОИСК ПО РЕКОМЕНДАЦИЯМ YOUTUBE
            </div>
            <h1>
              Найди, что
              <br />
              посмотреть <span>дальше.</span>
            </h1>
            <p className="hero-description">
              Добавь несколько похожих роликов — соберём связанные видео с YouTube и
              отсеем всё лишнее по просмотрам.
            </p>
            <div className="hero-promises">
              <span><Icon name="check" size={15} /> реальные ролики</span>
              <span><Icon name="check" size={15} /> до 100 находок</span>
              <span><Icon name="check" size={15} /> без API-ключа</span>
            </div>
          </div>
          <div className="hero-note" aria-label="Как работает подборка">
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />
            <div className="orbit-core"><Icon name="sparkle" size={25} /></div>
            <div className="orbit-label orbit-label-top"><span>01</span> твои видео</div>
            <div className="orbit-label orbit-label-bottom"><span>02</span> новые находки</div>
            <div className="orbit-dot orbit-dot-a" />
            <div className="orbit-dot orbit-dot-b" />
            <div className="orbit-dot orbit-dot-c" />
          </div>
        </section>

        <section className="workspace" aria-label="Поиск похожих видео">
          <aside className="control-card">
            <div className="card-heading">
              <div className="step-mark">01</div>
              <div className="card-heading-copy">
                <h2>Твои источники</h2>
                <p>Добавь от 3 до 10 видео</p>
              </div>
              <span className={`seed-counter ${seedIds.length >= 3 ? "is-ready" : ""}`}>
                {seedIds.length}<span>/10</span>
              </span>
            </div>

            <label className="input-label" htmlFor="video-links">
              ССЫЛКИ НА YOUTUBE
            </label>
            <div className="textarea-shell">
              <textarea
                id="video-links"
                value={draft}
                onChange={(event) => {
                  setDraft(event.target.value);
                  if (inputMessage) setInputMessage("");
                }}
                placeholder={
                  "https://youtu.be/…\nhttps://www.youtube.com/watch?v=…\nВставь несколько ссылок сразу"
                }
                rows={4}
                aria-describedby="link-hint"
              />
              <div className="textarea-footer" id="link-hint">
                <span>Можно вставить списком</span>
                <span>любые ссылки YouTube</span>
              </div>
            </div>
            <button
              className="add-links-button"
              type="button"
              onClick={addLinks}
              disabled={!draft.trim() || seedIds.length >= 10}
            >
              <Icon name="plus" size={16} />
              Добавить ссылки
            </button>
            {inputMessage && (
              <p className="input-feedback" role="status">
                {inputMessage}
              </p>
            )}

            <div className="seed-list-area">
              <div className="list-heading">
                <span>ИСТОЧНИКИ</span>
                <span>{seedIds.length === 0 ? "пока пусто" : `${seedIds.length} добавлено`}</span>
              </div>
              {seedIds.length > 0 ? (
                <ul className="seed-list">
                  {seedIds.map((id, index) => (
                    <li key={id} className="seed-row">
                      <span className="seed-number">{String(index + 1).padStart(2, "0")}</span>
                      <span className="seed-youtube-icon"><Icon name="youtube" size={15} /></span>
                      <a
                        className="seed-id"
                        href={`https://www.youtube.com/watch?v=${id}`}
                        target="_blank"
                        rel="noreferrer"
                        title={`Открыть видео ${id} на YouTube`}
                      >
                        {id}
                      </a>
                      <a
                        className="seed-open"
                        href={`https://www.youtube.com/watch?v=${id}`}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="Открыть исходное видео на YouTube"
                      >
                        <Icon name="arrowUpRight" size={14} />
                      </a>
                      <button
                        className="seed-remove"
                        type="button"
                        onClick={() => removeSeed(id)}
                        aria-label={`Убрать видео ${id}`}
                        title="Убрать из списка"
                      >
                        <Icon name="close" size={14} />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="seed-empty">
                  <span className="seed-empty-icon"><Icon name="youtube" size={15} /></span>
                  <span>Здесь появятся добавленные видео</span>
                </div>
              )}
            </div>

            <div className="filter-block">
              <div className="filter-title-row">
                <span className="filter-icon"><Icon name="filter" size={16} /></span>
                <span>Фильтр просмотров</span>
                <span className="optional-label">НЕОБЯЗАТЕЛЬНО</span>
              </div>
              <div className="range-fields">
                <label className="range-field">
                  <span>ОТ</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    value={minViews}
                    onChange={(event) => setMinViews(event.target.value)}
                    placeholder="без минимума"
                    aria-label="Минимальное количество просмотров"
                  />
                </label>
                <span className="range-dash">—</span>
                <label className="range-field">
                  <span>ДО</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    value={maxViews}
                    onChange={(event) => setMaxViews(event.target.value)}
                    placeholder="без лимита"
                    aria-label="Максимальное количество просмотров"
                  />
                </label>
              </div>
              {invalidRange ? (
                <p className="range-hint range-error">Проверь диапазон: «от» не может быть больше «до».</p>
              ) : (
                <p className="range-hint">Укажи число просмотров. Фильтр можно изменить после поиска.</p>
              )}
            </div>

            <button
              className="search-button"
              type="button"
              onClick={() => void findRecommendations()}
              disabled={seedIds.length < 3 || loading || invalidRange}
            >
              <span className="search-button-icon">
                {loading ? <span className="spinner" /> : <Icon name="search" size={19} />}
              </span>
              <span>{loading ? "Ищем рекомендации…" : "Найти похожие видео"}</span>
              {!loading && <span className="search-arrow"><Icon name="arrow" size={18} /></span>}
            </button>
            <div className="search-footnote">
              {seedIds.length < 3 ? (
                <><span className="footnote-dot" /> Добавь ещё {3 - seedIds.length} для старта</>
              ) : (
                <><Icon name="check" size={13} /> {seedIds.length} источника готовы к поиску</>
              )}
            </div>
            {requestError && (
              <div className="request-error" role="alert">
                <span className="error-mark">!</span>
                <span>{requestError}</span>
              </div>
            )}
          </aside>

          <section className="results-card" aria-live="polite" aria-label="Результаты поиска">
            <div className="results-heading">
              <div className="results-title-group">
                <div className="step-mark step-mark-results">02</div>
                <div>
                  <div className="results-title-row">
                    <h2>Похожие видео</h2>
                    {videos.length > 0 && !loading && (
                      <span className="result-count-pill">{visibleVideos.length}</span>
                    )}
                  </div>
                  <p>Рекомендации YouTube по твоим источникам</p>
                </div>
              </div>
              <div className="results-live"><span className="live-dot" /> LIVE</div>
            </div>

            {videos.length > 0 && !loading && (
              <div className="results-toolbar">
                <div className="toolbar-summary">
                  {filterIsActive ? (
                    <><Icon name="filter" size={14} /> Фильтр применён</>
                  ) : (
                    <><Icon name="sparkle" size={14} /> {scannedCount} найдено</>
                  )}
                  {scannedCount > 100 && <span className="toolbar-limit">показаны первые 100</span>}
                </div>
                <label className="sort-control">
                  <span>Сортировка</span>
                  <select
                    value={sortBy}
                    onChange={(event) => setSortBy(event.target.value as "relevance" | "views")}
                    aria-label="Сортировка рекомендаций"
                  >
                    <option value="relevance">По совпадениям</option>
                    <option value="views">По просмотрам</option>
                  </select>
                </label>
              </div>
            )}

            {failedCount > 0 && videos.length > 0 && !loading && (
              <div className="partial-warning">
                <span className="warning-dot" />
                Для {failedCount} {failedCount === 1 ? "источника" : "источников"} YouTube не
                вернул рекомендации; остальные обработаны.
              </div>
            )}

            {loading ? (
              <div className="loading-state">
                <div className="loading-message">
                  <span className="loading-orbit"><Icon name="sparkle" size={19} /></span>
                  <div>
                    <strong>Собираем рекомендации</strong>
                    <span>Запрашиваем актуальные данные YouTube</span>
                  </div>
                </div>
                <div className="skeleton-grid" aria-hidden="true">
                  {[0, 1, 2, 3].map((item) => (
                    <div className="skeleton-card" key={item}>
                      <div className="skeleton-thumb" />
                      <div className="skeleton-line skeleton-line-short" />
                      <div className="skeleton-line" />
                      <div className="skeleton-line skeleton-line-small" />
                    </div>
                  ))}
                </div>
              </div>
            ) : requestError ? (
              <div className="results-error-state">
                <div className="error-illustration"><Icon name="youtube" size={28} /></div>
                <span className="empty-kicker">СОЕДИНЕНИЕ С YOUTUBE</span>
                <h3>Не получилось загрузить подборку</h3>
                <p>{requestError}</p>
                <button className="retry-button" type="button" onClick={() => void findRecommendations()} disabled={seedIds.length < 3 || invalidRange}>
                  Попробовать ещё раз <Icon name="arrow" size={16} />
                </button>
              </div>
            ) : !hasSearched ? (
              <div className="initial-empty-state">
                <div className="empty-illustration">
                  <div className="empty-halo empty-halo-back" />
                  <div className="empty-halo empty-halo-front" />
                  <div className="empty-tile empty-tile-back"><span>···</span></div>
                  <div className="empty-tile empty-tile-front"><Icon name="play" size={24} /></div>
                  <span className="empty-star empty-star-one">✳</span>
                  <span className="empty-star empty-star-two">✦</span>
                </div>
                <span className="empty-kicker">ПОДБОРКА НАЧИНАЕТСЯ ЗДЕСЬ</span>
                <h3>Пока чистый лист</h3>
                <p>
                  Добавь три или больше похожих видео — здесь появятся настоящие рекомендации,
                  обложки и счётчики просмотров.
                </p>
                <div className="empty-flow">
                  <span>3–10 видео</span>
                  <span className="flow-arrow">→</span>
                  <span>до 100 находок</span>
                </div>
              </div>
            ) : visibleVideos.length === 0 ? (
              <div className="filter-empty-state">
                <span className="filter-empty-icon"><Icon name="filter" size={21} /></span>
                <h3>{invalidRange ? "Проверь диапазон просмотров" : "В этом диапазоне ничего нет"}</h3>
                <p>
                  {invalidRange
                    ? "Минимальное значение не может превышать максимальное."
                    : "Попробуй изменить границы фильтра — или сбросить их, чтобы увидеть все найденные видео."}
                </p>
                {filterIsActive && (
                  <button
                    className="reset-filter-button"
                    type="button"
                    onClick={() => {
                      setMinViews("");
                      setMaxViews("");
                    }}
                  >
                    Сбросить фильтр <Icon name="arrow" size={15} />
                  </button>
                )}
              </div>
            ) : (
              <div className="video-grid">
                {visibleVideos.map((video, index) => (
                  <article className="video-card" key={video.id}>
                    <a
                      className="video-thumbnail"
                      href={`https://www.youtube.com/watch?v=${video.id}`}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Смотреть ${video.title} на YouTube`}
                    >
                      <img
                        src={video.thumbnail || `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`}
                        alt=""
                        loading={index < 4 ? "eager" : "lazy"}
                        referrerPolicy="strict-origin-when-cross-origin"
                      />
                      <span className="thumbnail-shade" />
                      <span className="thumbnail-play"><Icon name="play" size={19} /></span>
                      <span className="thumbnail-youtube"><Icon name="youtube" size={14} /> YOUTUBE</span>
                    </a>
                    <div className="video-card-body">
                      <div className="video-card-overline">
                        {video.sourceCount > 1 ? (
                          <span className="match-tag match-tag-strong">
                            <Icon name="sparkle" size={12} /> Совпало с {video.sourceCount} источниками
                          </span>
                        ) : (
                          <span className="match-tag">ПОХОЖАЯ РЕКОМЕНДАЦИЯ</span>
                        )}
                        <a
                          className="video-external"
                          href={`https://www.youtube.com/watch?v=${video.id}`}
                          target="_blank"
                          rel="noreferrer"
                          aria-label="Открыть на YouTube"
                        >
                          <Icon name="external" size={14} />
                        </a>
                      </div>
                      <a
                        className="video-title-link"
                        href={`https://www.youtube.com/watch?v=${video.id}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <h3>{video.title}</h3>
                      </a>
                      <div className="video-card-meta">
                        <span className="video-channel" title={video.channel || "YouTube"}>
                          <span className="channel-avatar"><Icon name="youtube" size={11} /></span>
                          <span>{video.channel || "YouTube"}</span>
                        </span>
                        <span className="video-views">
                          <span className="views-dot" />
                          {formatViewCount(video.viewCount)}
                        </span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {videos.length > 0 && !loading && visibleVideos.length > 0 && (
              <div className="results-bottom-note">
                <span><Icon name="check" size={14} /> Публичные счётчики просмотров YouTube</span>
                <span>{visibleVideos.length} из {videos.length} показано</span>
              </div>
            )}
          </section>
        </section>

        <section className="how-section" id="how-it-works">
          <div className="how-heading">
            <div>
              <span className="eyebrow"><span className="eyebrow-rule" /> ПРОСТО И ПО ДЕЛУ</span>
              <h2>От знакомого — к новому.</h2>
            </div>
            <p>Рекомендации и статистика загружаются прямо с YouTube, а не из заранее подготовленной подборки.</p>
          </div>
          <div className="how-grid">
            <article className="how-card">
              <span className="how-number">01</span>
              <span className="how-icon how-icon-peach"><Icon name="youtube" size={19} /></span>
              <h3>Добавь источники</h3>
              <p>От 3 до 10 ссылок на видео, Shorts или youtu.be.</p>
            </article>
            <article className="how-card">
              <span className="how-number">02</span>
              <span className="how-icon how-icon-lilac"><Icon name="sparkle" size={19} /></span>
              <h3>Собери похожее</h3>
              <p>Сопоставим рекомендации YouTube и уберём повторы.</p>
            </article>
            <article className="how-card">
              <span className="how-number">03</span>
              <span className="how-icon how-icon-mint"><Icon name="filter" size={19} /></span>
              <h3>Оставь нужное</h3>
              <p>Отфильтруй выдачу по просмотрам и открой ролик одним кликом.</p>
            </article>
          </div>
        </section>

        <footer className="site-footer">
          <a className="footer-brand" href="#top"><span className="footer-mark"><Icon name="play" size={12} /></span> похожее.</a>
          <span>Сервис использует публичные рекомендации YouTube. Ключ, аккаунт и настройка не нужны.</span>
          <a href="https://www.youtube.com" target="_blank" rel="noreferrer">На YouTube <Icon name="arrowUpRight" size={13} /></a>
        </footer>
      </div>
    </main>
  );
}
