# Scripts behind the screenshots

These scripts made screenshots 01–06 in the pull request for CR #1087. Each script runs the real tool from the repository root inside a PowerShell window and prints a condensed view of the output. `capture.ps1` then saves the window as a PNG. The scripts were written with the AI assistant described in section B2 of the pull request.

The ripple-effect graph (`07-ripple-effect-graph.png`) was drawn in draw.io, not by a script.

| Script | Produces | Tool it runs |
|---|---|---|
| `s1-current-behaviour.ps1` | `01-current-behaviour-route-api.png` | `curl.exe` against a local GraphHopper server (Berlin map, port 8989) |
| `s2-jdeps.ps1` | `02-tool1-jdeps.png` | `jdeps -verbose:class -filter:none` on the `target/classes` folders of 8 modules |
| `s3-git-grep.ps1` | `03-tool2-git-grep-callers.png` | `git grep` |
| `s3b-translation-files.ps1` | `04-tool2-git-grep-translation-files.png` | `git grep`, `Get-Content` |
| `s4-git-cochange.ps1` | `05-tool3-git-cochange-counts.png` | `git log --follow`, `git show --name-only` |
| `s4b-latest-change.ps1` | `06-tool3-git-show-3180.png` | `git show --stat` |
| `common.ps1`, `capture.ps1` | shared setup, and the helper that saves the window as a PNG | none |

## Reading the screenshots

- The yellow `PS ...>` line is printed by `Show-Command` in `common.ps1`. It shows the equivalent command; the script runs the tool itself and filters the output in PowerShell.
- `<8 modules>` in screenshot 02 stands for the eight module folders listed under it.
- Paths are shortened to `.../` by `Short` in `common.ps1`. Grey lines are notes, not tool output; cyan lines highlight a note or a key result.

## Running them again

They were run with Windows PowerShell 5.1 at commit `ccac72955`, after the project was built with Maven, so each module had a `target/classes` folder. To run them on another machine, change three paths: `$repo` in `common.ps1`, the `capture.ps1` path in `Save-Shot` (same file), and the `jdeps.exe` path in `s2-jdeps.ps1`.

## Raw output

The [`../raw/`](../raw/) folder holds the full data that two of the screenshots condense:

- `jdeps-class-dependencies.txt`: the complete `jdeps` output (15,594 lines) that screenshot 02 filters. A re-run on 3 Dec 2026 gave an identical file.
- `cochange-RoundaboutInstruction.txt`: the 26 commits that changed `RoundaboutInstruction.java`, each with the files it changed. Screenshot 05 counts these.
