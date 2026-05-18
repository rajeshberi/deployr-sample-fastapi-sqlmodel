"use strict";
// deployr injects PORT (public, behind Traefik) and BACKEND_URL (the
// private FastAPI backend on the internal network). This server is
// the ONLY public surface: it serves the UI and reverse-proxies
// /api/* -> BACKEND_URL with the /api prefix stripped, so the browser
// never talks to the backend directly.
const http = require("http");
const { URL } = require("url");

const PORT = Number(process.env.PORT) || 8080;
const BACKEND = process.env.BACKEND_URL || "http://localhost:8000";
const target = new URL(BACKEND);

function proxy(req, res) {
  const path = req.url.slice(4) || "/"; // strip leading "/api"
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    const body = Buffer.concat(chunks);
    const opts = {
      protocol: target.protocol,
      hostname: target.hostname,
      port: target.port,
      method: req.method,
      path,
      headers: {
        "content-type": req.headers["content-type"] || "application/json",
        "content-length": body.length,
      },
    };
    const up = http.request(opts, (br) => {
      res.writeHead(br.statusCode || 502, {
        "content-type": br.headers["content-type"] || "application/json",
      });
      br.pipe(res);
    });
    up.on("error", (e) => {
      res.writeHead(502, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "backend unreachable: " + e.code }));
    });
    up.end(body);
  });
}

const PAGE = `<!doctype html><html><head><meta charset="utf-8">
<title>deployr sample · FastAPI + SQLModel + Postgres</title>
<style>
 body{font:14px/1.5 system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 16px;color:#111}
 h1{font-size:20px} h2{font-size:15px;margin-top:26px}
 button{font:inherit;padding:6px 12px;border:1px solid #888;border-radius:6px;background:#f6f6f6;cursor:pointer}
 input{font:inherit;padding:6px;border:1px solid #ccc;border-radius:6px;margin:2px}
 pre{background:#0d1117;color:#d1d5db;padding:12px;border-radius:8px;overflow:auto;font-size:12px}
 .muted{color:#666} li{margin:4px 0} ul{padding-left:18px}
</style></head><body>
<h1>FastAPI + SQLModel + Postgres <span class="muted">— deployed by deployr</span></h1>
<p class="muted">This Node frontend proxies <code>/api/*</code> to a private
FastAPI backend (SQLModel) talking to a deployr-provisioned Postgres.
Adapted from the official SQLModel + FastAPI tutorial (the "Hero" CRUD).</p>

<div><button onclick="demo()">▶ Run demo (add a few heroes, then list)</button></div>

<h2>Add a hero</h2>
<div>
 <input id="n" placeholder="name" value="Deadpond">
 <input id="s" placeholder="secret name" value="Dive Wilson">
 <input id="a" placeholder="age" value="" style="width:70px">
 <button onclick="add()">POST /api/heroes</button>
</div>

<h2>Heroes <button onclick="load()">refresh</button></h2>
<ul id="list"></ul>
<h2>Raw GET /api/heroes</h2>
<pre id="raw">…</pre>

<script>
const j=(u,m,b)=>fetch(u,{method:m||'GET',headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(r=>r.json());
async function load(){
  const hs=await j('/api/heroes');
  document.getElementById('raw').textContent=JSON.stringify(hs,null,2);
  document.getElementById('list').innerHTML=hs.map(h=>
    '<li>#'+h.id+' <b>'+h.name+'</b> ('+h.secret_name+(h.age?(', '+h.age):'')+') '+
    '<button onclick="del('+h.id+')">delete</button></li>').join('')||'<li class=muted>none yet</li>';
}
async function add(){
  const age=document.getElementById('a').value;
  await j('/api/heroes','POST',{name:n.value,secret_name:s.value,age:age?Number(age):null});
  load();
}
async function del(id){ await fetch('/api/heroes/'+id,{method:'DELETE'}); load(); }
async function demo(){
  const t=Date.now();
  await j('/api/heroes','POST',{name:'Spider-Boy '+t,secret_name:'Pedro Parqueador',age:16});
  await j('/api/heroes','POST',{name:'Rusty-Man '+t,secret_name:'Tommy Sharp',age:48});
  load();
}
load();
</script>
</body></html>`;

http
  .createServer((req, res) => {
    if (req.url === "/api" || req.url.startsWith("/api/")) return proxy(req, res);
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(PAGE);
  })
  .listen(PORT, () => console.log("frontend on :" + PORT + " -> " + BACKEND));
