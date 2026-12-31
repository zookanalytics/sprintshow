---
aliases:
  fast:
    - "{persona} opens the board"
---

# {persona} opens the board

```yaml runspec=fast
version: 2
source:
  kind: action
  id: open-board
operations:
  - call:
      surface: web
      module: tasks
      verb: openBoard
    assert:
      - expr: ".data.opened == true"
        check: the board opened
```
