# Firmware download helper

A single Vercel function that redirects to OM's download of the official firmware, so visitors of the web page
don't need a terminal. It serves no file itself.

Set up once, with a free (Hobby) Vercel account:

1. **Add New → Project**, import this GitHub repository.
2. Set **Root Directory** to `port/web/firmware-link` and keep the preset **Other**. Deploy.
3. Open `https://<project>.vercel.app/api/firmware`. A download of the 111 MB file should start.
4. Put that address in `data-helper` of the download link in `port/web/index.html`. While it is empty, the
   page shows only the terminal command.
