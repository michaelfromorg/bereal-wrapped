#!/usr/bin/env bash
# Build a fake BeReal data export ZIP for tests and manual testing.
# Needs ffmpeg, ImageMagick (with webp) and zip.
#
# The layout follows what open-source export parsers expect from real exports
# (see client/src/export/README.md). It deliberately includes the awkward
# cases: user-id path segments, leading slashes, a legacy entry without
# mediaType, a missing selfie, a missing main photo and a duplicate entry.
#
# Usage: scripts/make-fixture-export.sh <output.zip> [extra days]
#   extra days: add that many ordinary memories in 2025 (for manual testing
#   of long videos); defaults to 0, which is what the committed fixture uses.
set -euo pipefail

output="$(realpath "$1")"
extra_days="${2:-0}"
user_id="Xk3pQ9vT2mN8rL5wY7aB1cD4eF6g"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
export_dir="$work/bereal-export"
mkdir -p "$export_dir/Photos/bereal" "$export_dir/Photos/post" "$export_dir/Photos/$user_id/post" "$export_dir/Photos/profile"

# Back camera: a test pattern tinted per day. Front camera: colour bars.
# Real exports are mostly webp; ffmpeg builds often lack a webp encoder, so
# render a PNG and convert it with ImageMagick.
photo() {
  local out="$1" hue="$2" source="$3"
  ffmpeg -loglevel error -y -f lavfi -i "$source=s=300x400" -vf "hue=h=$hue" -frames:v 1 "$work/frame.png"
  magick "$work/frame.png" -quality 80 "$out"
}

memories=()
add_memory() {
  memories+=("$1")
}

# 1. Typical modern entry: leading slash and user id in the JSON path only.
photo "$export_dir/Photos/bereal/a1-back.webp" 0 testsrc2
photo "$export_dir/Photos/bereal/a1-front.webp" 0 smptebars
add_memory '{"frontImage":{"bucket":"storage.bere.al","height":2000,"width":1500,"path":"/Photos/'"$user_id"'/bereal/a1-front.webp","mediaType":"image","mimeType":"image/webp"},"backImage":{"bucket":"storage.bere.al","height":2000,"width":1500,"path":"/Photos/'"$user_id"'/bereal/a1-back.webp","mediaType":"image","mimeType":"image/webp"},"isLate":false,"date":"2024-03-10","takenTime":"2024-03-10T18:42:11.204Z","berealMoment":"2024-03-10T18:40:00.000Z","location":{"latitude":49.2827,"longitude":-123.1207}}'

# 2. No leading slash, late post.
photo "$export_dir/Photos/bereal/a2-back.webp" 60 testsrc2
photo "$export_dir/Photos/bereal/a2-front.webp" 60 smptebars
add_memory '{"frontImage":{"bucket":"storage.bere.al","height":2000,"width":1500,"path":"Photos/'"$user_id"'/bereal/a2-front.webp","mediaType":"image","mimeType":"image/webp"},"backImage":{"bucket":"storage.bere.al","height":2000,"width":1500,"path":"Photos/'"$user_id"'/bereal/a2-back.webp","mediaType":"image","mimeType":"image/webp"},"isLate":true,"date":"2024-11-02","takenTime":"2024-11-02T21:05:37.918Z","berealMoment":"2024-11-02T13:12:00.000Z"}'

# 3. Legacy entry: no mediaType, jpg, and the file really is under the user id folder.
photo "$export_dir/Photos/$user_id/post/b1-back.jpg" 120 testsrc2
photo "$export_dir/Photos/$user_id/post/b1-front.jpg" 120 smptebars
add_memory '{"frontImage":{"bucket":"storage.bere.al","height":2000,"width":1500,"path":"Photos/'"$user_id"'/post/b1-front.jpg"},"backImage":{"bucket":"storage.bere.al","height":2000,"width":1500,"path":"Photos/'"$user_id"'/post/b1-back.jpg"},"isLate":false,"date":"2025-01-15","takenTime":"2025-01-15T12:00:03.000Z","berealMoment":"2025-01-15T11:58:00.000Z"}'

# 4. Entry with a BTS video and a caption.
photo "$export_dir/Photos/post/c1-back.webp" 180 testsrc2
photo "$export_dir/Photos/post/c1-front.webp" 180 smptebars
ffmpeg -loglevel error -y -f lavfi -i "testsrc2=s=150x200:d=1" -pix_fmt yuv420p "$export_dir/Photos/post/c1-bts.mp4"
add_memory '{"frontImage":{"bucket":"storage.bere.al","height":2000,"width":1500,"path":"/Photos/'"$user_id"'/post/c1-front.webp","mediaType":"image","mimeType":"image/webp"},"backImage":{"bucket":"storage.bere.al","height":2000,"width":1500,"path":"/Photos/'"$user_id"'/post/c1-back.webp","mediaType":"image","mimeType":"image/webp"},"btsMedia":{"bucket":"storage.bere.al","height":200,"width":150,"path":"/Photos/'"$user_id"'/post/c1-bts.mp4","mediaType":"video","mimeType":"video/mp4"},"isLate":false,"date":"2025-06-01","takenTime":"2025-06-01T16:20:45.511Z","berealMoment":"2025-06-01T16:19:00.000Z","caption":"beach day"}'

# 5. Selfie missing from the ZIP: still usable, without the inset.
photo "$export_dir/Photos/post/d1-back.webp" 240 testsrc2
add_memory '{"frontImage":{"bucket":"storage.bere.al","height":2000,"width":1500,"path":"/Photos/'"$user_id"'/post/d1-front.webp","mediaType":"image","mimeType":"image/webp"},"backImage":{"bucket":"storage.bere.al","height":2000,"width":1500,"path":"/Photos/'"$user_id"'/post/d1-back.webp","mediaType":"image","mimeType":"image/webp"},"isLate":false,"date":"2025-08-20","takenTime":"2025-08-20T09:31:00.000Z","berealMoment":"2025-08-20T09:30:00.000Z"}'

# 6. Main photo missing from the ZIP: skipped.
photo "$export_dir/Photos/post/e1-front.webp" 300 smptebars
add_memory '{"frontImage":{"bucket":"storage.bere.al","height":2000,"width":1500,"path":"/Photos/'"$user_id"'/post/e1-front.webp","mediaType":"image","mimeType":"image/webp"},"backImage":{"bucket":"storage.bere.al","height":2000,"width":1500,"path":"/Photos/'"$user_id"'/post/e1-back.webp","mediaType":"image","mimeType":"image/webp"},"isLate":false,"date":"2025-09-09","takenTime":"2025-09-09T19:00:00.000Z","berealMoment":"2025-09-09T18:59:00.000Z"}'

# 7. Duplicate of entry 4 (same photos): skipped.
add_memory '{"frontImage":{"bucket":"storage.bere.al","height":2000,"width":1500,"path":"/Photos/'"$user_id"'/post/c1-front.webp","mediaType":"image","mimeType":"image/webp"},"backImage":{"bucket":"storage.bere.al","height":2000,"width":1500,"path":"/Photos/'"$user_id"'/post/c1-back.webp","mediaType":"image","mimeType":"image/webp"},"isLate":false,"date":"2025-06-01","takenTime":"2025-06-01T16:20:45.511Z","berealMoment":"2025-06-01T16:19:00.000Z"}'

for ((day = 0; day < extra_days; day++)); do
  name="x$day"
  hue=$(((day * 37) % 360))
  date="$(date -u -d "2025-02-01 + $day days" +%Y-%m-%d)"
  photo "$export_dir/Photos/post/$name-back.webp" "$hue" testsrc2
  photo "$export_dir/Photos/post/$name-front.webp" "$hue" smptebars
  add_memory '{"frontImage":{"bucket":"storage.bere.al","height":2000,"width":1500,"path":"/Photos/'"$user_id"'/post/'"$name"'-front.webp","mediaType":"image","mimeType":"image/webp"},"backImage":{"bucket":"storage.bere.al","height":2000,"width":1500,"path":"/Photos/'"$user_id"'/post/'"$name"'-back.webp","mediaType":"image","mimeType":"image/webp"},"isLate":false,"date":"'"$date"'","takenTime":"'"$date"'T17:00:00.000Z","berealMoment":"'"$date"'T16:58:00.000Z"}'
done

(IFS=,; printf '[%s]\n' "${memories[*]}") > "$export_dir/memories.json"

photo "$export_dir/Photos/profile/profile.webp" 0 smptebars
cat > "$export_dir/user.json" <<EOF
{"username":"fixtureuser","fullname":"Fixture User","timezone":"America/Vancouver","profilePicture":{"bucket":"storage.bere.al","height":400,"width":400,"path":"/Photos/$user_id/profile/profile.webp"}}
EOF
# posts.json mostly duplicates memories.json; the app ignores it, but real exports have it.
echo '[]' > "$export_dir/posts.json"
echo '[]' > "$export_dir/friends.json"

rm -f "$output"
(cd "$work" && zip -qr -X "$output" bereal-export)
echo "Wrote $output"
