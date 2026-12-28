---
aliases:
  verification:
    - "{persona} is offered Clear done"
---

# {persona} is offered Clear done

```yaml runspec=verification
version: 2
source:
  kind: verification
  id: clear-done-offered
operations:
  - call:
      surface: web
      module: tasks
      verb: clearDoneOffered
    assert:
      - expr: ".data.offered == true"
        check: the board shows a Clear done button
```
