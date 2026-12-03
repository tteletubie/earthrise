# EarthRise [bank books 💰]

## Usage
Install with: `npm install`, and <br>
Usage with: `npm start`
<br>
(**Requirements:** NodeJS (with npm))

## Default story seeds

The app imports each JSON file in `database/seeds/` into a local SQLite database on startup. To add a story:

1. Add a JSON manifest with a unique `key`, story metadata, category and grade names, a cover filename, and its ordered pages (`image` and `text`).
2. Put the cover and page images in `assets/stories/<key>/`.

The seed key is recorded after the first import, so later launches do not overwrite edits made to an imported story. The Canterville manifest is an example. The internal system owner used for seeded books is hidden from the active teacher profile.