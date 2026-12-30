"""Summarise a log file: lines per level, then the five most frequent messages.

Usage: python3 summarize.py <file>   (reads stdin without a file)
"""

import collections
import re
import sys

LINE = re.compile(r"^\S+\s+(?P<level>DEBUG|INFO|WARN|WARNING|ERROR|FATAL)\s+(?P<message>.*)$")


def main() -> int:
    source = open(sys.argv[1], encoding="utf-8") if len(sys.argv) > 1 else sys.stdin
    levels: collections.Counter[str] = collections.Counter()
    messages: collections.Counter[str] = collections.Counter()
    for raw in source:
        match = LINE.match(raw.strip())
        if match is None:
            continue
        levels[match["level"]] += 1
        messages[match["message"]] += 1
    print("log-summary")
    for level, count in sorted(levels.items()):
        print(f"{level}: {count}")
    for message, count in messages.most_common(5):
        print(f"{count} x {message}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
