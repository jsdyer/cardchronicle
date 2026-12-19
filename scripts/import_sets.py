"""Convert a reviewed SetList archive into a narrow static edition, offline or by HTTPS."""
from datetime import date
from hashlib import sha256
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.request import Request, urlopen
import argparse
import json
import lzma
import re

ROOT = Path(__file__).resolve().parents[1]
CONFIG = json.loads((ROOT / "scripts/edition.json").read_text())
OUTPUT = ROOT / "web/data/sets.json"
FIELDS = ("code", "name", "type", "releaseDate", "baseSetSize", "totalSetSize", "isOnlineOnly")
FLAGS = ("isForeignOnly", "isPartialPreview")


def require(valid, message):
    if not valid:
        raise ValueError(message)


def iso(value):
    require(isinstance(value, str) and date.fromisoformat(value).isoformat() == value, "Expected ISO date")
    return value


def clean(row):
    out = {field: row[field] for field in FIELDS}
    require(isinstance(row["code"], str) and re.fullmatch(r"[A-Z0-9]+", row["code"]), "Invalid set code")
    require(isinstance(row["name"], str) and row["name"].strip(), "Empty set name")
    require(isinstance(row["type"], str) and re.fullmatch(r"[a-z_]+", row["type"]), "Invalid set type")
    iso(row["releaseDate"])
    for key in ("totalSetSize", "baseSetSize"):
        require(type(row[key]) is int and row[key] >= 0, f"Invalid size for {row['code']}")
    require(type(row["isOnlineOnly"]) is bool, "Expected online flag")
    for key in FLAGS:
        if key in row:
            require(type(row[key]) is bool, "Invalid flag")
            out[key] = row[key]
    if "block" in row:
        require(isinstance(row["block"], str) and row["block"].strip(), "Empty block")
        out["block"] = row["block"]
    return out


def normalize(raw, config):
    meta = raw["meta"]
    require(iso(meta["date"]) == config["edition"] and meta["version"] == config["version"],
            "Unexpected edition or version")
    sets = [clean(row) for row in raw["data"]]
    require(len(sets) == config["count"] and len(sets) > 0, "Review changed row count")
    require(len({row["code"] for row in sets}) == len(sets), "Duplicate code")
    sets.sort(key=lambda row: (row["releaseDate"], row["code"]))
    previews = sum(bool(row.get("isPartialPreview") or row["releaseDate"] > meta["date"]) for row in sets)
    require(previews == config["previewCount"], "Review previews")
    return {key: config[key] for key in ("source", "sha256", "edition", "version", "count", "previewCount")} | {"sets": sets}


def unpack(blob, config):
    require(len(blob) <= config["maxDownloadBytes"], "Archive too large")
    require(sha256(blob).hexdigest() == config["sha256"], "Unexpected archive checksum")
    reader = lzma.LZMADecompressor(format=lzma.FORMAT_XZ, memlimit=256 * 1024 * 1024)
    raw = reader.decompress(blob, max_length=config["maxUnpackedBytes"] + 1)
    require(reader.eof and not reader.unused_data and len(raw) <= config["maxUnpackedBytes"],
            "Truncated, concatenated or oversized archive")
    return normalize(json.loads(raw), config)


def check_snapshot(path=OUTPUT):
    require(sha256(path.read_bytes()).hexdigest() == CONFIG["outputSha256"], "Snapshot checksum mismatch")
    snapshot = json.loads(path.read_text(encoding="utf-8"))
    raw = {"meta": {"date": snapshot["edition"], "version": snapshot["version"]}, "data": snapshot["sets"]}
    require(normalize(raw, CONFIG) == snapshot, "Stored edition does not match review")
    return snapshot


def publish(data, path=OUTPUT):
    path.parent.mkdir(exist_ok=True, parents=True)
    # One record per line makes a reviewable diff. Only publish after validation.
    meta = {key: value for key, value in data.items() if key != "sets"}
    text = json.dumps(meta, indent=2)[:-2] + ',\n  "sets": [\n'
    text += ',\n'.join("    " + json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in data["sets"])
    text += '\n  ]\n}\n'
    require(json.loads(text) == data, "Serialization changed the source")
    with NamedTemporaryFile(mode="w", dir=path.parent, encoding="utf-8", delete=False) as f:
        f.write(text)
    tmp = Path(f.name)
    tmp.chmod(0o644)
    tmp.replace(path)


def fetch(url, limit):
    request = Request(url, headers={"User-Agent": "CoolCode Card Chronicle (+https://coolcode.ca/cardchronicle/)"})
    with urlopen(request, timeout=45) as response:
        return response.read(limit + 1)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, help="Use a saved .xz file instead of the current MTGJSON download")
    args = parser.parse_args()
    if args.archive:
        archive = args.archive.read_bytes()
    else:
        checksum = fetch(CONFIG["source"] + ".sha256", 512).decode().strip()
        require(checksum == CONFIG["sha256"], "Current edition has changed. Review it before updating.")
        archive = fetch(CONFIG["source"], CONFIG["maxDownloadBytes"])
    result = unpack(archive, CONFIG)
    publish(result)
    print(f"{result['edition']} · {result['count']} set codes, including {result['previewCount']} previews")
