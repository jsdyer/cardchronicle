# Card Chronicle

By Jeffrey Dyer · [Compare Magic release years](https://coolcode.ca/cardchronicle/)

<!-- coolcode:guide -->
Compare 1993 with 2023. MTGJSON lists four core or expansion codes in 1993 and five in 2023. Choose All types to see why two collectors’ editions raise the 1993 count to six. Search for ARN to see why Arabian Nights has a base size of 78 and a total size of 92.
<!-- /coolcode:guide -->

## Explore a year or a set

- [Thirty years apart](https://coolcode.ca/cardchronicle/#year=1993&compare=2023) compares annual counts, monthly calendars and the underlying sets. Pick a bar to change the first year. Choosing an already selected year swaps the pair.
- [Arabian Nights](https://coolcode.ca/cardchronicle/#set=ARN) opens its record, with the listed date, both sizes and a link to [MTGJSON’s current ARN data](https://mtgjson.com/api/v5/ARN.json). The source fields can differ between editions. MTGJSON’s total can include extra cards. The set list alone cannot identify exactly which extras explain a difference.
- [Commander releases](https://coolcode.ca/cardchronicle/#year=2011&compare=2022&type=commander) compares the one code in 2011 with six in 2022. Codes count sets, not the individual decks inside them.
- [Digital-only sets](https://coolcode.ca/cardchronicle/#year=2015&compare=2025&type=all&medium=digital) uses the online-only field. Some entries have a smaller total than base size. For example [OM1](https://coolcode.ca/cardchronicle/#set=OM1) reports 194 base cards and 189 total. Look for the Check label.

Search covers every year, set code, name, block and type. Try Mirage, a three-letter code, or a year and type together. Press Enter for the first result. A selection can broaden the type and format filters so the record is visible. Partial previews open in a separate list. **Copy link** shares the comparison. Open a set to get a link to its specific row.

## Source and limits

The fixed [MTGJSON SetList](https://mtgjson.com/downloads/all-files/#setlist) edition dated **18 December 2026**, version 5.3.0+20261218, contains 885 distinct codes. [Our saved extract](web/data/sets.json) keeps the codes, names, release dates, types, available blocks, online and regional flags, partial preview flags and both reported sizes. No card images, card text, deck lists, affiliate links or prices are included.

- Historical comparisons cover 879 codes. The first listed date is 5 August 1993 for LEA. The last year, 2026, is partial. The six other rows carry a partial preview flag and a 2027 date. The tool excludes a row from history if **either** condition holds at the edition date. The browser clock never promotes a preview.
- Each row counts once by release date. Same-day and regional codes remain separate. The default follows the source types core and expansion. All types includes promotional sets, tokens, memorabilia and other records. Changes in catalogue coverage can affect counts.
- Digital only follows the true value of isOnlineOnly. Paper / mixed covers the false value, which cannot establish availability at a particular shop or on a particular platform. Outside US follows isForeignOnly where supplied. A missing flag makes no geographic claim.
- The calendars show matching code counts per month with a common vertical scale. Yearly base sizes add every matching baseSetSize. The four 1993 core and expansion records are LEA 295, LEB 302, 2ED 302 and ARN 78, for a sum of 977. Reprinted cards count again. These sums cannot tell you how many different card designs existed.
- MTGJSON may substitute totalSetSize when a base size is unavailable. There are 98 recorded zeros for base size and 70 records with a total below the base size in this edition. Both remain visible and flagged. Treat sums with these entries cautiously. See the [field definitions](https://mtgjson.com/data-models/set-list/).

Search and calculations run in the browser. No local storage, API keys or sign-in are needed. Links store only selected years, filters and optional set codes in the URL fragment. Searches stay in memory. The CoolCode counter gets a tool ID. Opening a publisher link contacts that site.

## Expand or customize

Edit [web/config.mjs](web/config.mjs) to change the default comparison, core group, suggestion limit or examples. For instance, add the following entry inside the examples array.

```js
['Two expansion years', {year:'1996', compare:'2006', type:'expansion'}]
```

The app derives available years, individual set types, counts and limits from the edition. No scheduled collection occurs. A manual review keeps later corrections and preview reclassifications from silently changing historical comparisons. Git preserves previous editions.

The normal build uses the checked-in extract and makes no network request. To reproduce this extract from an original saved file, run the following command.

```sh
python3 scripts/import_sets.py --archive /path/to/SetList.json.xz
```

For a **new edition**, download the current [XZ file](https://mtgjson.com/api/v5/SetList.json.xz) and its [publisher checksum](https://mtgjson.com/api/v5/SetList.json.xz.sha256). Work outside the repository for the raw file. The following example prints the edition, inventory and digest for review.

```sh
curl -fsSL https://mtgjson.com/api/v5/SetList.json.xz -o /tmp/SetList.json.xz
curl -fsSL https://mtgjson.com/api/v5/SetList.json.xz.sha256 -o /tmp/SetList.json.xz.sha256
python3 - <<'PY'
import hashlib, json, lzma, pathlib
p = pathlib.Path('/tmp/SetList.json.xz')
digest = hashlib.sha256(p.read_bytes()).hexdigest()
assert digest == pathlib.Path(str(p) + '.sha256').read_text().strip()
raw = json.load(lzma.open(p))
rows, meta = raw['data'], raw['meta']
pending = [r['code'] for r in rows if r.get('isPartialPreview') or r['releaseDate'] > meta['date']]
print(meta, digest, len(rows), len(pending), pending)
PY
```

1. Review the source changes and use the verified date, version, digest, row count and preview count in [scripts/edition.json](scripts/edition.json). Keep the size limits unless you have checked the size change.
2. Run `python3 scripts/import_sets.py --archive /tmp/SetList.json.xz`. Omitting the archive downloads the current file only when its published checksum matches the reviewed edition. Check `git diff web/data/sets.json` for code additions, removed records, dates, size conflicts and changes to the example sets.
3. Run `sha256sum web/data/sets.json` and update outputSha256 only after checking the generated extract. Review the tests and this guide for dated assertions. Reconcile the two calendars with the row lists. An invalid or unreviewed extract blocks the offline build.

## Verify and publish

Use Python 3.12 and Node 24. Only the browser checks need external packages.

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 -m pip install -r tests/browser-requirements.txt
python3 -m playwright install chromium
python3 tests/browser_smoke.py
python3 -m http.server 8000 --directory dist
```

Set CHROMIUM_PATH to an existing Chromium executable if available. Verify the populated comparison, search, partial previews, navigation and print at desktop and phone widths. Push only reviewed source, tests and data to main using the GitHub noreply identity. The Pages workflow checks changes and publishes the generated site after a passing main build. Pull requests only test and package previews. Follow the [CoolCode lifecycle](https://github.com/jsdyer/jsdyer.github.io/blob/main/docs/tool-lifecycle.md) for live comparisons, guide, repository inventory, fixed edition review, visitor registration and sitemap.

## Credits

See the [MTGJSON MIT notice and source credits](web/data/NOTICE.txt).

Card Chronicle is unofficial Fan Content permitted under the [Fan Content Policy](https://company.wizards.com/en/legal/fancontentpolicy). Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.
