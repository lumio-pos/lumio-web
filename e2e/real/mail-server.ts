// Runs in the mail container. Port 443 stands in for https://api.resend.com/emails and keeps each
// mail in memory. Port 8025 lists the kept mails, for the tests and for people.
import { readFileSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { json } from "node:stream/consumers";

const mails: unknown[] = [];
const pem = readFileSync("/certs/tls.pem");

createHttpsServer({ cert: pem, key: pem }, (request, response) => {
  void json(request).then((mail) => {
    mails.push(mail);
    response.end();
  });
}).listen(443);

createHttpServer((_request, response) => {
  response.setHeader("content-type", "application/json; charset=utf-8");
  response.end(JSON.stringify(mails, null, 2));
}).listen(8025);
