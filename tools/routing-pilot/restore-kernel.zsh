#!/bin/zsh
# Fetch the official ARM64 bundle and extract only the pinned guest kernel.
set -eu
set -o pipefail
umask 077
cd "${0:A:h}/../.."
git check-ignore -q docs/plans/routing-pilot/kernel/vmlinux || { print -u2 "Expected ignored kernel directory"; exit 1; }
mkdir -p docs/plans/routing-pilot
cd docs/plans/routing-pilot
case "${1:-}" in
  --verify-source|--restore) ;;
  *) print -u2 'Choose --verify-source or --restore'; exit 2 ;;
esac
mkdir -p kernel
tmp=$(mktemp -d kernel/.fetch.XXXXXXXX)
trap 'rm -f -- "$tmp/archive" "$tmp/kernel"; rmdir "$tmp"' EXIT
url=https://github.com/kata-containers/kata-containers/releases/download/4.3.1/kata-static-4.3.1-arm64.tar.zst
curl --proto '=https' --proto-redir '=https' --fail --silent --show-error --location --max-time 300 --output "$tmp/archive" "$url"
print "2c5bf7cde334ad5307d482f45cceda496f91c9b6b96f5278c47f4f4eac1bbae6  $tmp/archive" | shasum -a 256 -c -
member=./opt/kata/share/kata-containers/vmlinux-6.18.56-208
zstd -dc "$tmp/archive" | tar -xOf - "$member" > "$tmp/kernel"
print "dece388830720fe8bddb41552fff5f486240aeece5acc0aebc1812761e3e3f66  $tmp/kernel" | shasum -a 256 -c -
print "Verified $member"
if [[ $1 == --restore ]]; then
  if [[ -e kernel/vmlinux || -L kernel/vmlinux ]]; then
    cmp "$tmp/kernel" kernel/vmlinux
  else
    ln "$tmp/kernel" kernel/vmlinux
  fi
fi
