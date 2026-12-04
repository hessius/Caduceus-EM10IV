#!/usr/bin/env bash
# Build the GNU binutils MN10300 (AM33) cross-toolchain used by the patch assembler.
#
#   bash port/scripts/setup_toolchain.sh
#
# Installs to ${TC_DIR:-$HOME/ep7fw-toolchains}/mn10300/bin, which is where
# port/scripts/build_em10iv.py looks for as/ld/objcopy/objdump/nm.
# Only needed for `--release` / `--module` builds; `--from-edits` does not use it.
set -euo pipefail

BU_URL="${BU_URL:-https://archive.ubuntu.com/ubuntu/pool/main/b/binutils/binutils_2.42.orig.tar.xz}"
BU_SHA="${BU_SHA:-f6e4d41fd5fc778b06b7891457b3620da5ecea1006c6a4a41ae998109f85a800}"
WORK="${TC_DIR:-$HOME/ep7fw-toolchains}"
PREFIX="$WORK/mn10300"
SRC="$WORK/src"
TAR="$SRC/binutils_2.42.orig.tar.xz"
BUILD="$SRC/binutils-2.42-build"

say() { printf '\n== %s\n' "$*"; }
die() { printf 'error: %s\n' "$*" >&2; exit 1; }

say "1/4 prerequisites"
for c in python3 make gcc curl tar xz; do
  command -v "$c" >/dev/null 2>&1 || die "missing '$c' (install build tools: Xcode CLI tools / build-essential)"
done

if [ -x "$PREFIX/bin/mn10300-elf-as" ] && [ -x "$PREFIX/bin/mn10300-elf-objdump" ]; then
  echo "already installed: $PREFIX/bin/mn10300-elf-*"
  exit 0
fi

say "2/4 download binutils 2.42"
mkdir -p "$SRC"
if [ ! -f "$TAR" ]; then
  curl -fL --retry 3 -o "$TAR.part" "$BU_URL"
  mv "$TAR.part" "$TAR"
fi
if command -v sha256sum >/dev/null 2>&1; then
  GOT=$(sha256sum "$TAR" | cut -d' ' -f1)
else
  GOT=$(shasum -a 256 "$TAR" | cut -d' ' -f1)
fi
[ "$GOT" = "$BU_SHA" ] || die "binutils archive checksum mismatch: $GOT != $BU_SHA"
[ -d "$SRC/binutils-2.42" ] || tar -xJf "$TAR" -C "$SRC"

say "3/4 configure"
mkdir -p "$BUILD"
if [ ! -f "$BUILD/Makefile" ]; then
  (cd "$BUILD" && "$SRC/binutils-2.42/configure" \
    --target=mn10300-elf \
    --prefix="$PREFIX" \
    --disable-nls --disable-werror --disable-gdb --disable-sim \
    --disable-gprof --disable-gold --disable-libctf --disable-gprofng \
    --disable-shared --with-system-zlib >configure.log 2>&1) || die "configure failed: see $BUILD/configure.log"
fi

say "4/4 build + install (several minutes)"
(cd "$BUILD" && make -j"$(getconf _NPROCESSORS_ONLN 2>/dev/null || echo 4)" \
  MAKEINFO=true all-gas all-ld all-binutils >make.log 2>&1) \
  || die "build failed: see $BUILD/make.log"
(cd "$BUILD" && make MAKEINFO=true install-gas install-ld install-binutils >install.log 2>&1) \
  || die "install failed: see $BUILD/install.log"

"$PREFIX/bin/mn10300-elf-as" --version | head -1
"$PREFIX/bin/mn10300-elf-objdump" --version | head -1
printf '\ninstalled: %s\n' "$PREFIX/bin"
