# Performance Regression Suite Results

- Execution ID: performance_regression_20261110T163123Z
- Started (UTC): 2026-11-10T16:31:23.770Z
- Total Duration: 3781 ms
- Node: v22.22.1, ICU: 78.2

## Rollup
- Total Scenarios: 5
- Passed: 5
- Failed: 0
- Average Duration (ms): 755
- Budget Breaches: 0

## Scenario Results

| Scenario | Category | Status | Duration (ms) | Budget (ms) | Budget Use | Log |
| --- | --- | --- | --- | --- | --- | --- |
| ui-search-component-performance | UI | PASS | 1281 | 4000 | 32% | logs/integration/performance/ui-search-component-performance_20261110T163123Z.log |
| ui-task-list-performance | UI | PASS | 2310 | 6000 | 39% | logs/integration/performance/ui-task-list-performance_20261110T163125Z.log |
| backend-query-optimization-tests | Backend | PASS | 49 | 8000 | 1% | logs/integration/performance/backend-query-optimization-tests_20261110T163127Z.log |
| backend-search-regression-tests | Backend | PASS | 55 | 10000 | 1% | logs/integration/performance/backend-search-regression-tests_20261110T163127Z.log |
| backend-performance-tests | Backend | PASS | 81 | 8000 | 1% | logs/integration/performance/backend-performance-tests_20261110T163127Z.log |