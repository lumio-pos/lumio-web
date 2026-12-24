// Cloudflare serves the files of the build and answers the address of a page
// with index.html. Only a request of the app for a file that is not there
// reaches this code. Without it a missing file under /assets/ would get
// index.html with the caching of that folder, and a browser would keep that page
// under the name of a script for a year, also after a rollback has put the
// script back. An address under /assets/ that somebody opens by hand counts as a
// page and still gets that answer (docs/stack.md, layer 21).
export default {
  fetch: () =>
    new Response("Not found", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    }),
};
