#!/bin/sh
# MusicBrainz's whole database in one download (7 GB, twice a week, public domain: musicbrainz.org/doc/MusicBrainz_Database/Download), and of that the few columns
# dump.mjs reads. For GitHub's machines (music.yml): asking for the same things one search at a time took a day. The download is held to about 2 MB a second, so an hour.
#   sh scripts/streams/dump.sh <folder>
set -e
if [ -n "$TAR_FILENAME" ]; then # tar calls this script again for each table
  t=$(basename "$TAR_FILENAME")
  case $t in
    artist|release_group_secondary_type_join|release_group_secondary_type|medium_format) f=1-3 ;;
    artist_credit_name) f=1-5 ;;
    recording) f=1,3,4,6,9 ;;
    release) f=1,3-6 ;;
    release_country) f=1,3-5 ;;
    release_unknown_country) f=1-4 ;;
    release_group) f=1,3-5 ;;
    medium) f=1,2,4,8 ;;
    track) f=3,4 ;;
  esac
  LC_ALL=C cut -f$f > "$OUT/$t"
  exit
fi
OUT=$1; export OUT; mkdir -p "$OUT"
from=https://data.metabrainz.org/pub/musicbrainz/data/fullexport
day=$(curl -fsSL "$from/LATEST")
echo "$day"
curl -fsSL -C - --retry 20 --retry-delay 10 --retry-all-errors -o "$OUT/mbdump.tar.bz2" "$from/$day/mbdump.tar.bz2"
curl -fsSL "$from/$day/SHA256SUMS" | grep ' \*\?mbdump.tar.bz2$' | (cd "$OUT" && sha256sum -c -)
ls -l "$OUT"
tar -xf "$OUT/mbdump.tar.bz2" -I "$(command -v lbzip2 || command -v pbzip2 || echo bzip2)" --to-command="sh $0" \
  $(for t in artist artist_credit_name medium medium_format recording release release_country release_group release_group_secondary_type release_group_secondary_type_join release_unknown_country track; do echo mbdump/$t; done)
rm "$OUT/mbdump.tar.bz2"
echo "$day" > "$OUT/day"
ls -l "$OUT"
