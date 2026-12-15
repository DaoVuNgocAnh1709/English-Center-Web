# HECFlash Load Testing Suite (Grafana k6 — $0 Open Source)

Script giả lập lưu lượng học viên truy cập đồng thời vào hệ thống (danh sách đề, chi tiết đề thi, khóa học, học liệu, health check) và đo tỷ lệ **Nginx Micro-Cache HIT**, độ trễ `p50 / p95 / p99`, tốc độ `RPS` và tỷ lệ lỗi.

## Cách chạy trên Local (Docker)

### 1. Smoke test (10 người dùng ảo, ~18 giây)
```bash
docker run --rm --network english-center-web_default \
  -v "${PWD}/infrastructure/loadtest:/scripts:ro" \
  -e BASE_URL=http://nginx \
  -e PROFILE=smoke \
  grafana/k6 run /scripts/k6-load-test.js
```

### 2. Exam Spike test (leo tải 50 -> 150 -> 250 CCU, có think-time)
```bash
docker run --rm --network english-center-web_default \
  -v "${PWD}/infrastructure/loadtest:/scripts:ro" \
  -e BASE_URL=http://nginx \
  -e PROFILE=exam-spike \
  grafana/k6 run /scripts/k6-load-test.js
```

### 3. Max-RPS Burst test (300 CCU liên tục không nghỉ — đo trần chịu tải)
```bash
docker run --rm --network english-center-web_default \
  -v "${PWD}/infrastructure/loadtest:/scripts:ro" \
  -e BASE_URL=http://nginx \
  -e PROFILE=burst-300 \
  grafana/k6 run /scripts/k6-load-test.js
```

### 4. Stress test (leo tải 100 -> 300 -> 500 CCU)
```bash
docker run --rm --network english-center-web_default \
  -v "${PWD}/infrastructure/loadtest:/scripts:ro" \
  -e BASE_URL=http://nginx \
  -e PROFILE=stress-500 \
  grafana/k6 run /scripts/k6-load-test.js
```

## Cách chạy test vào Production (từ máy cá nhân — 0 MB RAM trên EC2)

> Chỉ nên chạy `smoke` hoặc `exam-spike` vào giờ thấp điểm để không ảnh hưởng học viên đang thi.

```bash
docker run --rm -i \
  -e BASE_URL=https://officestaging.id.vn \
  -e PROFILE=smoke \
  grafana/k6 run - < infrastructure/loadtest/k6-load-test.js
```
