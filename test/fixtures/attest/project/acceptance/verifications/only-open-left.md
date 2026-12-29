---
aliases:
  verification:
    - "only the open task is left"
---

# Only the open task is left

```yaml runspec=verification
version: 2
source:
  kind: verification
  id: only-open-left
operations:
  - call:
      surface: web
      module: tasks
      verb: listedTasks
    assert:
      - expr: ".data.count == 1"
        check: the list holds one task
      - expr: ".data.done == 0"
        check: no done task is listed
      - expr: ".data.first == \"Fix the login bug\""
        check: the task left is the open one
```
