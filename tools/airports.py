"""Rebuild the airport and runway index from OurAirports public domain CSVs."""
import csv
import gzip
import json
import sys
from pathlib import Path

def rows(path):
    with open(path, encoding="utf-8-sig", newline="") as source:
        yield from csv.DictReader(source)

def point(row, prefix=""):
    return [round(float(row[prefix + field + "_deg"]), 5) for field in ("latitude", "longitude")]

airports = {}
for row in rows(sys.argv[1]):
    if row["type"] not in ("medium_airport", "large_airport") and not (
        row["type"] == "small_airport" and row["iata_code"]
    ):
        continue
    airports[row["ident"]] = dict(
        code=row["ident"], iata=row["iata_code"], name=row["name"], country=row["iso_country"],
        terms=" ".join((row["municipality"], row["keywords"], row["icao_code"])),
        position=point(row), runways=[])
for row in rows(sys.argv[2]):
    airport = airports.get(row["airport_ident"])
    if airport and row["closed"] == "0":
        try:
            segment = [point(row, "le_"), point(row, "he_")]
        except ValueError:
            continue
        airport["runways"].append(segment)
assert len(airports) > 4000 and airports["KJFK"]["runways"] and airports["ZSPD"]["runways"]
payload = json.dumps(list(airports.values()), ensure_ascii=False, separators=(",", ":")).encode()
Path("data/airports.json.gz").write_bytes(gzip.compress(payload, mtime=0))
print(len(airports), sum(len(a["runways"]) for a in airports.values()))
