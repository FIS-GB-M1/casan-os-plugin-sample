---
name: log-analysis
description: Find what went wrong in an application's logs. Use when someone asks why a service failed, or what errors a log shows.
---

# Log analysis

1. Ask for the service and the time window if they are not given.
2. Call the plugin tool `query_logs` with a short query (for example `level:error service:checkout`).
3. Group the lines it returns by error message and count each group.
4. Answer with the most frequent errors first, each with one example line and its time.

When you have a shell (`workspace.session`), you can summarise a log file with the script of this skill:

```sh
python3 scripts/summarize.py <file>
```

It prints one line per log level with its count, then the five most frequent messages.
To record a finding on the log store, use `annotate_log`; a person approves it first.
