# Raw tool output for CR #1087

- `jdeps-class-dependencies.txt`: the complete output of `jdeps -verbose:class -filter:none` on the `target/classes` folders of 8 modules at commit `ccac72955` (15,594 lines). Screenshot 02 filters it. A re-run on 3 Dec 2026 gave an identical file.
- `cochange-RoundaboutInstruction.txt`: the 26 commits that changed `RoundaboutInstruction.java`, each with the files it changed. Screenshot 05 counts these. Commits with more than 60 files are project-wide reformatting; they are listed with their file count only, because the count skips them.

The scripts that produced the screenshots are in [`../scripts/`](../scripts/).
