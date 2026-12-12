const http = require('http');
const port = Number(process.env.PORT || 3000);
http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end('<!doctype html><html lang="vi"><body><h1>BusFlow Intercity Coach Platform</h1></body></html>');
}).listen(port, '0.0.0.0');
