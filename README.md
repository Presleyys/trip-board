# Trip Board

A private trip planner. Trips are stored only in the browser on each device. There are no accounts, analytics or cloud services.

## Run it
- **Windows:** double-click `Start Trip Board.cmd`. It opens http://localhost:5180 in your browser. Close the black window to stop it.
- **Mac:** open Terminal in this folder and run `node server.mjs --open`.

Both need [Node.js](https://nodejs.org). In Chrome, choose Install in the address bar for its own window and icon. After the first visit it also opens without the server or internet.

**Z Fold:** needs the app at a secure web address first. This is not set up yet.

## Move or back up trips
Open **Backup**, choose **Export everything**, send the file to the other device, then choose it there and press **Merge**. To send one trip, open it and choose **Export trip**. Exported files are not encrypted.

## For developers
- `npm test` runs the checks. No packages to install.
- After changing anything in `app/`, run `npm run stamp` so installed copies pick up the update.
- `app/js/` holds the logic (`time.js`, `money.js`, `model.js`) and `app/views/` the screens.
- Booking times are stored as local clock time plus a time zone name, never converted to the device's zone.
- `trip-board-summary.json` is for Life Hub. Amounts are in normal currency units and dates are `YYYY-MM-DD`.
