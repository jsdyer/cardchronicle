import hashlib
import json
import lzma
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from import_sets import CONFIG, OUTPUT, check_snapshot, normalize, publish, unpack


class SetEdition(unittest.TestCase):
    def setUp(self):
        self.saved = json.loads(OUTPUT.read_text())
        self.rows = self.saved["sets"]
        self.raw = {"meta": {"date": CONFIG["edition"], "version": CONFIG["version"]}, "data": self.rows}

    def test_full_edition_reconciles_and_is_canonical(self):
        check_snapshot()
        self.assertEqual(len(self.rows), 885)
        self.assertEqual(len({row["code"] for row in self.rows}), 885)
        self.assertEqual(self.rows[0]["code"], "LEA")
        self.assertEqual(self.rows[0]["baseSetSize"], 295)
        self.assertEqual(sum(bool(i.get("isPartialPreview")) for i in self.rows), 6)
        self.assertEqual(sum(i["releaseDate"] > CONFIG["edition"] for i in self.rows), 6)
        self.assertEqual(sum(i["isOnlineOnly"] for i in self.rows), 62)
        self.rows.reverse()
        ordered = normalize(self.raw, CONFIG)
        with tempfile.TemporaryDirectory() as temp:
            target = Path(temp) / "sets.json"
            publish(ordered, target)
            self.assertEqual(target.read_bytes(), OUTPUT.read_bytes())
            target.write_text(target.read_text().replace("Alpha", "Altered"))
            with self.assertRaisesRegex(ValueError, "checksum"):
                check_snapshot(target)

    def test_reject_incomplete_repeated_and_invalid_records(self):
        for records in (self.rows[:-1], [self.rows[1], *self.rows[1:]], [],
                        [*self.rows[:-1], self.rows[0] | {"code": "ZZZ1"}]):
            with self.assertRaises(ValueError):
                normalize(self.raw | {"data": records}, CONFIG)
        for key, value in (("code", "LEA/"), ("releaseDate", "1994-02-29"), ("name", " "),
                           ("isOnlineOnly", "true"), ("baseSetSize", -1), ("totalSetSize", True),
                           ("type", 1), ("isPartialPreview", None), ("block", "")):
            with self.subTest(key=key), self.assertRaises(ValueError):
                normalize(self.raw | {"data": [self.rows[0] | {key: value}, *self.rows[1:]]}, CONFIG)
        with self.assertRaisesRegex(ValueError, "edition"):
            normalize(self.raw, CONFIG | {"edition":"2026-12-17"})

    def test_no_decklists_translations_or_affiliate_urls(self):
        saved = normalize(self.raw, CONFIG)
        self.rows[0].update(decks=["example"], purchaseUrls={"link":"test"}, sealedProduct=[1],
                            translations={"example":"test"}, cards=["example"])
        self.assertEqual(saved, normalize(self.raw, CONFIG))

    def test_extra_code_requires_review(self):
        self.rows.append(self.rows[0] | {"code":"TEST2", "name":"Another edition"})
        with self.assertRaises(ValueError):
            normalize(self.raw, CONFIG)
        rows = normalize(self.raw, CONFIG | {"count":len(self.rows)})["sets"]
        self.assertEqual(rows[1]["code"], "TEST2")

    def test_xz_boundaries_and_checksum(self):
        blob = lzma.compress(json.dumps(self.raw).encode())
        config = CONFIG | {"sha256": hashlib.sha256(blob).hexdigest()}
        self.assertEqual(unpack(blob, config)["sets"], self.rows)
        for bad in (config | {"maxUnpackedBytes": 16}, config | {"maxDownloadBytes": 12}, CONFIG):
            with self.assertRaises(ValueError):
                unpack(blob, bad)
        for bad in (blob[:-7], blob + blob):
            with self.assertRaises(ValueError):
                unpack(bad, config | {"sha256": hashlib.sha256(bad).hexdigest()})
