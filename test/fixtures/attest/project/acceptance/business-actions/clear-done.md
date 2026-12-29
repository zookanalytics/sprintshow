---
aliases:
  primary:
    - "{persona} clears the done tasks"
---

# {persona} clears the done tasks

```yaml runspec=primary
version: 2
source:
  kind: action
  id: clear-done
operations:
  - call:
      surface: web
      module: tasks
      verb: clearDone
    assert:
      - expr: ".data.asked == true"
        check: Clear done asked for a confirmation
      - expr: ".data.confirmed == true"
        check: Remove answered the confirmation
```
