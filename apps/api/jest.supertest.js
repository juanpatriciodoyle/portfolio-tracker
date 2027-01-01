// supertest starts a server of its own for every request, on the wildcard address, and now and then the request reaches
// some other program's port (404, no body, ECONNRESET). Here each test file has one server, on 127.0.0.1, and every app
// handed to `request(...)` is served through it under a prefix of its own. A server a test listens on itself is left alone.
const http = require('http');
const { Test } = require('supertest');

const apps = [];
const prefixes = new Map();
let shared;

beforeAll(async () => {
    shared = http.createServer((req, res) => {
        const [, index, url] = /^\/__app(\d+)(\/.*)$/.exec(req.url) ?? [];
        req.url = url;
        apps[index](req, res);
    });
    await new Promise((resolve) => shared.listen(0, '127.0.0.1', resolve));
});

afterAll(() => {
    shared.closeAllConnections();
    shared.close();
});

const original = Test.prototype.serverAddress;
Test.prototype.serverAddress = function serverAddress(server, path) {
    if (server.address()) return original.call(this, server, path);
    const [app] = server.listeners('request');
    if (!prefixes.has(app)) prefixes.set(app, apps.push(app) - 1);
    return `http://127.0.0.1:${shared.address().port}/__app${prefixes.get(app)}${path}`;
};
