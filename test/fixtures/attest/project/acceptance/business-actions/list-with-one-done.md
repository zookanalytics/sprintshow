---
aliases:
  fast:
    - "{persona} has a list with one open task and one done task"
---

# {persona} has a list with one open task and one done task

```yaml runspec=fast
version: 2
source:
  kind: action
  id: list-with-one-done
operations:
  - call:
      surface: web
      module: tasks
      verb: listWithOneDone
    assert:
      - expr: ".data.added == 2"
        check: both tasks were added
      - expr: ".data.markedDone == true"
        check: the first task was marked done
```
