import http from "k6/http";
import { check, sleep } from "k6";
import { Counter, Rate } from "k6/metrics";

const BASE_URL = (__ENV.BASE_URL || "http://nginx").replace(/\/+$/, "");
const PROFILE = (__ENV.PROFILE || "exam-spike").toLowerCase();
const NO_SLEEP = PROFILE === "burst-300";

const cacheHitRate = new Rate("nginx_cache_hit_rate");
const cacheHits = new Counter("nginx_cache_hits");
const serverErrors = new Counter("server_5xx_errors");

function buildStages() {
  if (PROFILE === "smoke") {
    return [
      { duration: "5s", target: 10 },
      { duration: "10s", target: 10 },
      { duration: "3s", target: 0 },
    ];
  }
  if (PROFILE === "burst-300") {
    return [
      { duration: "3s", target: 150 },
      { duration: "12s", target: 300 },
      { duration: "3s", target: 0 },
    ];
  }
  if (PROFILE === "stress-500") {
    return [
      { duration: "5s", target: 100 },
      { duration: "10s", target: 300 },
      { duration: "15s", target: 500 },
      { duration: "5s", target: 0 },
    ];
  }
  // Default: exam-spike (simulates 250 students entering the exam hub at once)
  return [
    { duration: "5s", target: 50 },
    { duration: "10s", target: 150 },
    { duration: "15s", target: 250 },
    { duration: "5s", target: 0 },
  ];
}

export const options = {
  stages: buildStages(),
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<500"],
  },
  summaryTrendStats: ["avg", "min", "med", "p(90)", "p(95)", "p(99)", "max"],
};

export function setup() {
  const res = http.get(`${BASE_URL}/api/public-content/exams`, {
    timeout: "10s",
  });
  let examSlug = null;
  if (res.status === 200) {
    try {
      const list = res.json();
      if (Array.isArray(list) && list.length > 0 && list[0]?.slug) {
        examSlug = String(list[0].slug);
      }
    } catch {
      examSlug = null;
    }
  }
  return { examSlug };
}

function recordCacheHeader(res) {
  const status = (res.headers["X-Cache-Status"] || res.headers["x-cache-status"] || "").toUpperCase();
  const isHit = status === "HIT" || status === "STALE" || status === "REVALIDATED";
  cacheHitRate.add(isHit);
  if (isHit) {
    cacheHits.add(1);
  }
  if (res.status >= 500) {
    serverErrors.add(1);
  }
}

export default function (data) {
  const roll = Math.random();
  let url = `${BASE_URL}/api/public-content/exams`;
  let tag = "public_exams_list";

  if (roll < 0.35) {
    url = `${BASE_URL}/api/public-content/exams`;
    tag = "public_exams_list";
  } else if (roll < 0.60 && data.examSlug) {
    url = `${BASE_URL}/api/public-content/exams/${encodeURIComponent(data.examSlug)}`;
    tag = "public_exam_detail";
  } else if (roll < 0.75) {
    url = `${BASE_URL}/api/courses`;
    tag = "public_courses";
  } else if (roll < 0.90) {
    url = `${BASE_URL}/api/public-content/materials`;
    tag = "public_materials";
  } else {
    url = `${BASE_URL}/api/health`;
    tag = "health";
  }

  const res = http.get(url, {
    tags: { endpoint: tag },
    timeout: "10s",
  });

  if (tag !== "health") {
    recordCacheHeader(res);
  }

  check(res, {
    "status is 200": (r) => r.status === 200,
  });

  // Short think-time between requests (100-250ms) unless running max-RPS burst profile
  if (!NO_SLEEP) {
    sleep(0.1 + Math.random() * 0.15);
  }
}
