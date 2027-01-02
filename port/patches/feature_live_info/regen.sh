#!/bin/sh
# Compiles live_info.c to live_info.gen.s (the builder needs only the assembler). Run after every change of live_info.c.
# usage: regen.sh path/to/mn10300-elf-gcc [-DLI_DIAG]      LI_DIAG: one more line with numbers about the autofocus, for tests
set -e
cd "$(dirname "$0")"
gcc=${1:?path of mn10300-elf-gcc}; shift
"$gcc" "$@" -std=gnu17 -Os -ffreestanding -mno-mult-bug -fno-common -fno-jump-tables -fno-merge-constants \
	-fno-unwind-tables -fno-asynchronous-unwind-tables -fno-tree-loop-distribute-patterns -ffunction-sections \
	-Wall -Wextra -Werror -Wno-parentheses -S -o live_info.gen.s live_info.c
