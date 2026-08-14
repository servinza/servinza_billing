// Custom server so the app can run socket.io alongside Next.js in the same
// process — this is what makes the MR/PR/PO/Invoice/Quotation duplicate
// check "real time": every browser tab holds a live copy of every number
// already in use, pushed over this socket the instant anything is saved,
// so a clash is flagged in milliseconds as the user types instead of only
// after they hit save.
const { createServer } = require("http");
const { parse } = require("url");
const next = require("next");
const { Server } = require("socket.io");

const dev = process.env.NODE_ENV !== "production";
const hostname = "localhost";
const port = parseInt(process.env.PORT || "3000", 10);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    const parsedUrl = parse(req.url, true);
    handle(req, res, parsedUrl);
  });

  const io = new Server(httpServer, {
    path: "/api/socket.io",
  });

  // Shared with API route handlers via the Node global — see lib/socket.ts.
  global.__dowIO = io;

  io.on("connection", (socket) => {
    // Nothing to do here on connect — the client fetches the initial
    // registry over a normal HTTP GET (/api/registry) right after it
    // connects, then this socket streams every update after that.
    socket.on("disconnect", () => {});
  });

  httpServer
    .once("error", (err) => {
      console.error(err);
      process.exit(1);
    })
    .listen(port, () => {
      console.log(`> Servinza Billing ready on http://${hostname}:${port} (socket.io live)`);
    });
});
