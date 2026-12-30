# Extra looks for the web page

Each `*.json` file here adds looks to the picker on the web page. They are offered but not selected by default
and are not part of the release's starter pack.

```json
{
  "group": "Name of the filter chip",
  "looks": [
    {"name": "Up to 15 chars", "text": "One sentence, with the source and its licence",
     "hue": [0,0,0,0,0,0,0,0,0,0,0,0], "light": [0,0,0,0,0,0,0,0,0,0,0,0], "sat": [0,0,0,0,0,0,0,0,0,0,0,0],
     "curve": "standard"}
  ]
}
```

The fields are those of `STARTER_LOOKS` in `port/scripts/make_starter_looks.py`. Names must be unique.
Give `hue` as the Control Panel means it. The site build flips it for firmware before v0.5.4, which turns
hues the other way. `rgb` curves go into `CURVES.BIN`; `wb` and `sharpness` are kept for packers that know them.

The `ep7_*` and `om3_*` files are generated: `python3 port/web/import_catalogue.py catalogue.json`.
Only add looks whose licence allows it, and keep their notices in `NOTICE`.
