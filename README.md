# Trip Board

A private trip planner. Trips are stored in the browser on each device. There are no analytics. If you turn on sync, an encrypted copy is also kept in your own private GitHub repository.

## Run it
- **Windows:** double-click `Start Trip Board.cmd`. It opens http://localhost:5180 in your browser. Close the black window to stop it.
- **Mac:** open Terminal in this folder and run `node server.mjs --open`.

Both need [Node.js](https://nodejs.org). In Chrome, choose Install in the address bar for its own window and icon. After the first visit it also opens without the server or internet.

**Z Fold, or any device:** once published, open `https://YOUR-GITHUB-NAME.github.io/trip-board/` in Chrome and choose Add to Home screen, then Install.

The web address and localhost keep separate trips. Use Export and Import to move between them.

## Sync between devices
Open **Sync**, choose **Set up sync** and follow the steps. You need an empty **private** repository (`trip-board-data`), one GitHub access key per device limited to that repository with Contents set to Read and write, and one passphrase used on every device.

- Trips are encrypted on the device before upload. The app checks the repository is private before every sync and stops if it is not.
- The passphrase is never stored and cannot be recovered. If you lose it, delete `trips.encrypted.json` from the private repository and set up sync again on a device that still has your trips, then on the others.
- Lost a device? Delete its key on GitHub under Settings, Developer settings, Personal access tokens. Anyone who can unlock the device can still see trips already on it.
- GitHub keeps earlier encrypted versions in the repository history.

## Back up or move trips by file
Open **Sync**, choose **Export everything**, send the file to the other device, then choose it there and press **Merge**. To send one trip, open it and choose **Export trip**. Exported files are not encrypted.

## For developers
- Pushing to `main` tests the app and publishes the `app/` folder (`.github/workflows/pages.yml`). In the repository, Settings, Pages, Source must be "GitHub Actions".
- `npm test` runs the checks. No packages to install.
- After changing anything in `app/`, run `npm run stamp` so installed copies pick up the update.
- `app/js/` holds the logic (`time.js`, `money.js`, `model.js`, `sync-core.js`) and `app/views/` the screens.
- Booking times are stored as local clock time plus a time zone name, never converted to the device's zone.
- `trip-board-summary.json` is for Life Hub. Amounts are in normal currency units and dates are `YYYY-MM-DD`.
