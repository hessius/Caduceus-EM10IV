#!/bin/sh
# Compiles shot.c to shot.gen.s (the builder needs only the assembler). Run after every change of shot.c.
# usage: regen.sh path/to/mn10300-elf-gcc
set -e
cd "$(dirname "$0")"
"${1:?path of mn10300-elf-gcc}" -std=gnu17 -Os -ffreestanding -mno-mult-bug -fno-common -fno-jump-tables -fno-merge-constants \
	-fno-unwind-tables -fno-asynchronous-unwind-tables -fno-tree-loop-distribute-patterns -ffunction-sections \
	-Wall -Wextra -Werror -Wno-parentheses -S -o shot.gen.s shot.c
